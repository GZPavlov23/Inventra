"""How Inventra reads Gemini: its answers, its report requests, its refusals and its errors.

Built from the SDK's own types, with the request itself replaced, so nothing goes to Google.
"""

from typing import Any

import httpx
import pytest
from google.genai import errors, types

from app.core import llm
from app.core.config import get_settings
from app.core.exceptions import AssistantFailedError, AssistantUnavailableError
from app.core.llm import GeminiModel, ToolCall, ToolResult, get_assistant_model

TOOLS = [
    {
        "name": "find_products",
        "description": "Finds products.",
        "input_schema": {
            "type": "object",
            "properties": {"search": {"type": "string"}},
            "required": ["search"],
            "additionalProperties": False,
        },
        "strict": True,
    }
]


def response(*parts: types.Part, finish: types.FinishReason = types.FinishReason.STOP) -> Any:
    content = types.Content(role="model", parts=list(parts))
    return types.GenerateContentResponse(
        candidates=[types.Candidate(content=content, finish_reason=finish)]
    )


@pytest.fixture
def model(monkeypatch: pytest.MonkeyPatch) -> GeminiModel:
    gemini = GeminiModel("test-key", ["gemini-first", "gemini-second"])
    gemini.sent: list[dict[str, Any]] = []
    gemini.next: list[Any] = []

    def generate_content(**request: Any) -> Any:
        gemini.sent.append(request)
        answer = gemini.next.pop(0)
        if isinstance(answer, Exception):
            raise answer
        return answer

    monkeypatch.setattr(gemini.client.models, "generate_content", generate_content)
    return gemini


def test_a_report_request_is_read_and_its_turn_kept_whole(model: GeminiModel) -> None:
    call = types.Part(
        function_call=types.FunctionCall(id="c1", name="find_products", args={"search": "мляко"}),
        thought_signature=b"secret-signature",
    )
    model.next.append(response(call))

    turn = model.respond("Be helpful.", TOOLS, [model.question("Мляко?")])

    assert turn.calls == [ToolCall("c1", "find_products", {"search": "мляко"})]
    assert turn.text == ""
    # Sent back as it came, signature included, or Gemini refuses the next request.
    assert turn.turn.content.parts[0].thought_signature == b"secret-signature"
    assert turn.turn.model == "gemini-first"


def test_the_request_carries_the_instructions_and_our_reports(model: GeminiModel) -> None:
    model.next.append(response(types.Part(text="Здравей")))
    model.respond("Only the store.", TOOLS, [model.question("Hi")])

    [request] = model.sent
    assert request["model"] == "gemini-first"
    config = request["config"]
    assert config.system_instruction == "Only the store."
    [declaration] = config.tools[0].function_declarations
    assert declaration.name == "find_products"
    assert declaration.parameters_json_schema == TOOLS[0]["input_schema"]
    # Gemini doesn't run our functions itself: every report goes through our permission check.
    assert config.automatic_function_calling.disable is True


def test_the_answer_leaves_out_the_models_notes_to_itself(model: GeminiModel) -> None:
    model.next.append(
        response(types.Part(text="thinking…", thought=True), types.Part(text="Имаш **24 бр.**"))
    )
    turn = model.respond("x", TOOLS, [model.question("?")])
    assert (turn.text, turn.calls, turn.blocked) == ("Имаш **24 бр.**", [], False)


@pytest.mark.parametrize(
    "finish", [types.FinishReason.SAFETY, types.FinishReason.PROHIBITED_CONTENT]
)
def test_a_declined_answer_is_marked_blocked(
    model: GeminiModel, finish: types.FinishReason
) -> None:
    model.next.append(response(finish=finish))
    assert model.respond("x", TOOLS, [model.question("?")]).blocked is True


def test_a_blocked_question_is_marked_blocked(model: GeminiModel) -> None:
    model.next.append(
        types.GenerateContentResponse(
            prompt_feedback=types.GenerateContentResponsePromptFeedback(
                block_reason=types.BlockedReason.SAFETY
            )
        )
    )
    assert model.respond("x", TOOLS, [model.question("?")]).blocked is True


def test_report_results_go_back_together_with_their_ids(model: GeminiModel) -> None:
    found = ToolResult(ToolCall("c1", "find_products", {}), '{"found": 1}', False)
    refused = ToolResult(ToolCall("c2", "sales_summary", {}), "Unknown tool", True)

    content = model.results([found, refused])

    assert content.role == "user"
    first, second = (part.function_response for part in content.parts)
    assert (first.id, first.name, first.response) == (
        "c1",
        "find_products",
        {"result": {"found": 1}},
    )
    assert (second.id, second.response) == ("c2", {"error": "Unknown tool"})


def key_refused() -> errors.ClientError:
    body = {"error": {"code": 400, "message": "API key not valid", "status": "INVALID_ARGUMENT"}}
    return errors.ClientError(400, body)


@pytest.mark.parametrize(
    ("problem", "expected", "words"),
    [
        (key_refused(), AssistantUnavailableError, "not set up"),
        (
            errors.ClientError(403, {"error": {"message": "denied"}}),
            AssistantUnavailableError,
            "not set up",
        ),
        (
            errors.ClientError(400, {"error": {"message": "bad"}}),
            AssistantFailedError,
            "couldn't answer",
        ),
        (httpx.ConnectError("no internet"), AssistantFailedError, "can't be reached"),
    ],
)
def test_every_problem_becomes_one_of_our_errors(
    model: GeminiModel, problem: Exception, expected: type[Exception], words: str
) -> None:
    model.next.append(problem)
    with pytest.raises(expected, match=words):
        model.respond("x", TOOLS, [model.question("?")])


def test_without_a_key_there_is_no_assistant(monkeypatch: pytest.MonkeyPatch) -> None:
    llm._model_for.cache_clear()
    settings = get_settings()
    monkeypatch.setattr(settings, "gemini_api_key", type(settings.gemini_api_key)(""))
    assert get_assistant_model() is None
    monkeypatch.setattr(settings, "gemini_api_key", type(settings.gemini_api_key)("a-key"))
    chosen = get_assistant_model()
    assert isinstance(chosen, GeminiModel)
    assert chosen.models == settings.assistant_models
    llm._model_for.cache_clear()


def busy(code: int = 503) -> errors.APIError:
    error = errors.ServerError if code >= 500 else errors.ClientError
    return error(code, {"error": {"message": "This model is currently experiencing high demand"}})


@pytest.mark.parametrize("problem", [busy(503), busy(504), busy(429), TimeoutError("slow")])
def test_a_busy_or_slow_model_hands_over_to_the_next(
    model: GeminiModel, problem: Exception
) -> None:
    model.next += [problem, response(types.Part(text="Здравей"))]
    turn = model.respond("x", TOOLS, [model.question("?")])
    assert turn.text == "Здравей"
    assert [request["model"] for request in model.sent] == ["gemini-first", "gemini-second"]


def test_when_every_model_is_busy_the_person_is_told_to_wait(model: GeminiModel) -> None:
    model.next += [busy(), busy()]
    with pytest.raises(AssistantFailedError, match="busy"):
        model.respond("x", TOOLS, [model.question("?")])


def test_a_question_stays_with_the_model_that_started_it(model: GeminiModel) -> None:
    # The first model is busy, so the second one asks for a report...
    call = types.Part(function_call=types.FunctionCall(id="c1", name="find_products", args={}))
    model.next += [busy(), response(call)]
    history = [model.question("?")]
    first = model.respond("x", TOOLS, history)
    history += [first.turn, model.results([ToolResult(first.calls[0], "{}", False)])]

    # ...and reads the result itself: its thought signature means nothing to the first model.
    model.next.append(response(types.Part(text="Готово")))
    model.respond("x", TOOLS, history)

    assert [request["model"] for request in model.sent] == [
        "gemini-first",
        "gemini-second",
        "gemini-second",
    ]
    # Our wrapper never reaches Google: only Gemini's own content is sent.
    assert all(isinstance(item, types.Content) for item in model.sent[-1]["contents"])


def test_a_busy_model_rests_and_is_not_waited_on_again(
    model: GeminiModel, monkeypatch: pytest.MonkeyPatch
) -> None:
    clock = [1000.0]
    monkeypatch.setattr(llm.time, "monotonic", lambda: clock[0])
    model.next += [busy(), response(types.Part(text="1"))]
    model.respond("x", TOOLS, [model.question("?")])

    # The next question goes straight to the model that answered.
    model.next.append(response(types.Part(text="2")))
    model.respond("x", TOOLS, [model.question("?")])
    assert [request["model"] for request in model.sent] == [
        "gemini-first",
        "gemini-second",
        "gemini-second",
    ]

    # After its rest the first model is asked again.
    clock[0] += llm.REST_SECONDS + 1
    model.next.append(response(types.Part(text="3")))
    model.respond("x", TOOLS, [model.question("?")])
    assert model.sent[-1]["model"] == "gemini-first"


def test_when_every_model_rests_they_are_all_tried_anyway(
    model: GeminiModel, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(llm.time, "monotonic", lambda: 1000.0)
    model.next += [busy(), busy()]
    with pytest.raises(AssistantFailedError):
        model.respond("x", TOOLS, [model.question("?")])
    model.next.append(response(types.Part(text="Здравей")))
    assert model.respond("x", TOOLS, [model.question("?")]).text == "Здравей"
    assert model.sent[-1]["model"] == "gemini-first"


def test_a_model_over_its_minute_limit_rests_only_a_minute(
    model: GeminiModel, monkeypatch: pytest.MonkeyPatch
) -> None:
    clock = [1000.0]
    monkeypatch.setattr(llm.time, "monotonic", lambda: clock[0])
    model.next += [busy(429), response(types.Part(text="1"))]
    model.respond("x", TOOLS, [model.question("?")])
    clock[0] += llm.REST_AFTER_LIMIT_SECONDS + 1
    model.next.append(response(types.Part(text="2")))
    model.respond("x", TOOLS, [model.question("?")])
    assert model.sent[-1]["model"] == "gemini-first"
