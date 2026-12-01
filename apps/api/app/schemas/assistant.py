"""The in-app assistant: a question with the conversation so far, and the answer."""

from typing import Literal

from pydantic import BaseModel, Field, model_validator

# Enough for a real conversation; older turns matter less and only cost more.
MAX_TURNS = 20


class ChatTurn(BaseModel):
    role: Literal["user", "assistant"]
    text: str = Field(min_length=1, max_length=2000)


class AssistantQuestion(BaseModel):
    # The client keeps the conversation and sends it each time: the server stores nothing.
    messages: list[ChatTurn] = Field(min_length=1, max_length=MAX_TURNS)

    @model_validator(mode="after")
    def takes_turns(self) -> "AssistantQuestion":
        for index, turn in enumerate(self.messages):
            expected = "user" if index % 2 == 0 else "assistant"
            if turn.role != expected:
                raise ValueError("The conversation must start with a question and take turns")
        if self.messages[-1].role != "user":
            raise ValueError("The conversation must end with a question")
        return self


class AssistantAnswer(BaseModel):
    answer: str
    # The pages of the app with the same facts (products, sales, forecast, ...), to link to.
    sources: list[str]


class AssistantStatus(BaseModel):
    available: bool
