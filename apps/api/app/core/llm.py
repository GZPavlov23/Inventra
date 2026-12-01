"""The language model behind the in-app assistant, behind a small interface of our own.

The assistant service speaks only this interface, so the model's company can change (it was
Claude, it is Gemini now) without touching the reports, the permissions or the tests, which put a
scripted stand-in in its place and never call a real model.

Each model keeps the conversation in its own format; the service only appends what the model
gives it. Gemini needs its own turns back unchanged (they carry a hidden "thought signature"),
so they are kept exactly as they arrived.
"""

import json
import logging
import threading
import time
from dataclasses import dataclass, field, replace
from functools import lru_cache
from typing import Any, Protocol

import httpx
from google import genai
from google.genai import errors, types

from app.core.config import get_settings
from app.core.exceptions import AssistantFailedError, AssistantUnavailableError

logger = logging.getLogger("inventra.assistant")

# Per model: a slow one is given up on, and the next one tried.
TIMEOUT_MS = 10_000
# A busy model is left alone this long, instead of being waited on for every question. Too many
# requests in a minute (429) clears quickly; an overloaded or slow model takes longer.
REST_SECONDS = 300
REST_AFTER_LIMIT_SECONDS = 60
# Room for the model's thinking as well as the answer.
MAX_OUTPUT_TOKENS = 8192
# Ways a model says no, rather than answers.
# A model that takes too long: given up on, and the next one tried. The SDK uses httpx, or httpx2
# where it is installed, so both kinds count.
SLOW: tuple[type[Exception], ...] = (TimeoutError, httpx.TimeoutException)
# No internet, or the service can't be reached at all.
UNREACHABLE: tuple[type[Exception], ...] = (OSError, httpx.TransportError)
try:
    import httpx2

    SLOW = (*SLOW, httpx2.TimeoutException)
    UNREACHABLE = (*UNREACHABLE, httpx2.TransportError)
except ImportError:
    pass
# Too many requests, overloaded, or too slow: worth trying another model.
BUSY = {429, 500, 503, 504}
BLOCKED = {
    types.FinishReason.SAFETY,
    types.FinishReason.PROHIBITED_CONTENT,
    types.FinishReason.BLOCKLIST,
    types.FinishReason.SPII,
}


@dataclass(frozen=True)
class ToolCall:
    id: str
    name: str
    args: dict[str, Any]


@dataclass(frozen=True)
class ToolResult:
    call: ToolCall
    text: str  # our JSON, or an error in words
    is_error: bool


@dataclass(frozen=True)
class ModelTurn:
    text: str
    calls: list[ToolCall] = field(default_factory=list)
    # The model's own turn, to append to the conversation unchanged.
    turn: Any = None
    blocked: bool = False


class AssistantModel(Protocol):
    def question(self, text: str) -> Any: ...
    def answer(self, text: str) -> Any: ...
    def results(self, results: list[ToolResult]) -> Any: ...
    def respond(
        self, system: str, tools: list[dict[str, Any]], history: list[Any]
    ) -> ModelTurn: ...


@dataclass(frozen=True)
class GeminiTurn:
    """One of Gemini's turns, as it came, and which model wrote it.

    Its thought signatures are only valid for that model, so the rest of the question stays on it.
    """

    content: types.Content
    model: str


class GeminiModel:
    def __init__(self, api_key: str, models: list[str]) -> None:
        self.client = genai.Client(
            api_key=api_key,
            # One attempt per model: when a model is busy, the next one is tried at once instead
            # of waiting and asking the same busy model again.
            http_options=types.HttpOptions(
                timeout=TIMEOUT_MS, retry_options=types.HttpRetryOptions(attempts=1)
            ),
        )
        self.models = models
        # Busy models and when they may be asked again.
        self.resting: dict[str, float] = {}
        self.lock = threading.Lock()

    def _available(self) -> list[str]:
        now = time.monotonic()
        with self.lock:
            awake = [model for model in self.models if self.resting.get(model, 0) <= now]
        # When every model is resting, all are tried anyway: better a wait than no answer.
        return awake or self.models

    def _rest(self, model: str, seconds: float = REST_SECONDS) -> None:
        with self.lock:
            self.resting[model] = time.monotonic() + seconds

    def question(self, text: str) -> types.Content:
        return types.Content(role="user", parts=[types.Part(text=text)])

    def answer(self, text: str) -> types.Content:
        return types.Content(role="model", parts=[types.Part(text=text)])

    def results(self, results: list[ToolResult]) -> types.Content:
        parts = [
            types.Part(
                function_response=types.FunctionResponse(
                    id=result.call.id,
                    name=result.call.name,
                    response={"error": result.text}
                    if result.is_error
                    else {"result": json.loads(result.text)},
                )
            )
            for result in results
        ]
        # All the results of one turn go back together, in one message.
        return types.Content(role="user", parts=parts)

    def respond(self, system: str, tools: list[dict[str, Any]], history: list[Any]) -> ModelTurn:
        declarations = [
            types.FunctionDeclaration(
                name=tool["name"],
                description=tool["description"],
                parameters_json_schema=tool["input_schema"],
            )
            for tool in tools
        ]
        config = types.GenerateContentConfig(
            system_instruction=system,
            tools=[types.Tool(function_declarations=declarations)] if declarations else None,
            # We run the reports ourselves, so each one goes through our permission check.
            automatic_function_calling=types.AutomaticFunctionCallingConfig(disable=True),
            max_output_tokens=MAX_OUTPUT_TOKENS,
        )
        contents = [item.content if isinstance(item, GeminiTurn) else item for item in history]
        # Once a model has answered within this question, the question stays with it.
        earlier = [item.model for item in history if isinstance(item, GeminiTurn)]
        models = earlier[-1:] or self._available()

        for model in models:
            try:
                response = self.client.models.generate_content(
                    model=model, contents=contents, config=config
                )
            except errors.APIError as error:
                if error.code in (401, 403) or "API key" in str(error):
                    logger.error("Gemini refused the API key (check GEMINI_API_KEY): %s", error)
                    raise AssistantUnavailableError(
                        "The assistant is not set up on this server"
                    ) from error
                if error.code in BUSY:
                    logger.warning(
                        "Gemini's %s is busy (%s), trying the next model", model, error.code
                    )
                    self._rest(
                        model, REST_AFTER_LIMIT_SECONDS if error.code == 429 else REST_SECONDS
                    )
                    continue
                logger.error("Gemini refused the request (%s): %s", error.code, error)
                raise AssistantFailedError(
                    "The assistant couldn't answer right now. Try again"
                ) from error
            except SLOW:
                logger.warning("Gemini's %s took too long, trying the next model", model)
                self._rest(model)
                continue
            except UNREACHABLE as error:
                logger.error("Gemini can't be reached: %s", error)
                raise AssistantFailedError(
                    "The assistant can't be reached. Check the internet connection"
                ) from error
            turn = read(response)
            return replace(turn, turn=GeminiTurn(turn.turn, model)) if turn.turn else turn

        raise AssistantFailedError("The assistant is busy right now. Try again in a minute")


def read(response: types.GenerateContentResponse) -> ModelTurn:
    """What the model said: its text, the reports it asks for, or that it declined."""
    if response.prompt_feedback and response.prompt_feedback.block_reason:
        return ModelTurn(text="", blocked=True)
    if not response.candidates:
        return ModelTurn(text="")
    candidate = response.candidates[0]
    if candidate.finish_reason in BLOCKED:
        return ModelTurn(text="", blocked=True)
    content = candidate.content or types.Content(role="model", parts=[])
    parts = content.parts or []
    calls = [
        ToolCall(
            id=part.function_call.id or f"{part.function_call.name}-{index}",
            name=part.function_call.name or "",
            args=dict(part.function_call.args or {}),
        )
        for index, part in enumerate(parts)
        if part.function_call
    ]
    # Thought summaries are the model's notes to itself, not part of the answer.
    text = "".join(part.text for part in parts if part.text and not part.thought)
    return ModelTurn(text=text, calls=calls, turn=content)


@lru_cache(maxsize=1)
def _model_for(api_key: str, models: tuple[str, ...]) -> GeminiModel:
    # One client for the whole server: it keeps its connections open between questions.
    return GeminiModel(api_key, list(models))


def get_assistant_model() -> AssistantModel | None:
    """None when no API key is set: the assistant is then switched off, nothing else changes."""
    settings = get_settings()
    key = settings.gemini_api_key.get_secret_value()
    return _model_for(key, tuple(settings.assistant_models)) if key else None
