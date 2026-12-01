"""API tests for /api/v1/assistant: the function-calling loop, roles, store data and failures.

The language model is replaced by a scripted stand-in, so no test calls a real model or costs
anything. What is tested is our side: which reports are offered, what they return, and what the
person gets back in every case. How Gemini itself is read is in test_llm_gemini.py.
"""

import json
from collections.abc import Iterator
from datetime import UTC, date, datetime, timedelta
from typing import Any

import pytest
from fastapi.testclient import TestClient
from sqlalchemy.orm import Session

from app.core.config import get_settings
from app.core.exceptions import AssistantFailedError, AssistantUnavailableError
from app.core.llm import ModelTurn, ToolCall, ToolResult, get_assistant_model
from app.main import app
from app.models import Product, Store, User
from app.models.user import UserRole
from app.services.assistant_service import question_limit
from tests.conftest import OWNER_PASSWORD, OWNER_PASSWORD_HASH

API = "/api/v1"
ASK = f"{API}/assistant/ask"


def says(words: str) -> ModelTurn:
    return ModelTurn(text=words)


def calls(name: str, args: dict[str, Any], call_id: str = "call-1") -> ModelTurn:
    # The model's own turn is something only the model understands; we keep it as it came.
    return ModelTurn(text="", calls=[ToolCall(call_id, name, args)], turn={"model-turn": name})


class FakeModel:
    """Answers with the turns it was given, in order, and remembers every request."""

    def __init__(self, *turns: Any) -> None:
        self.turns = list(turns)
        self.requests: list[dict[str, Any]] = []

    def question(self, text: str) -> Any:
        return {"role": "user", "text": text}

    def answer(self, text: str) -> Any:
        return {"role": "model", "text": text}

    def results(self, results: list[ToolResult]) -> Any:
        return {"role": "results", "results": results}

    def respond(self, system: str, tools: list[dict[str, Any]], history: list[Any]) -> ModelTurn:
        self.requests.append({"system": system, "tools": tools, "history": list(history)})
        turn = self.turns.pop(0)
        if isinstance(turn, Exception):
            raise turn
        return turn

    def offered(self, index: int = 0) -> set[str]:
        return {tool["name"] for tool in self.requests[index]["tools"]}

    def tool_results(self, index: int) -> list[ToolResult]:
        return self.requests[index]["history"][-1]["results"]


@pytest.fixture(autouse=True)
def fresh_limit() -> Iterator[None]:
    question_limit.asked.clear()
    yield
    question_limit.asked.clear()


def use(fake: FakeModel | None) -> None:
    app.dependency_overrides[get_assistant_model] = lambda: fake


def ask(client: TestClient, question: str, **headers: str) -> Any:
    return client.post(
        ASK, json={"messages": [{"role": "user", "text": question}]}, headers=headers
    )


def make_product(client: TestClient, name: str, **extra: object) -> dict:
    body = {"name": name, "purchase_price": "1.00", "sale_price": "1.50", **extra}
    response = client.post(f"{API}/products", json=body)
    assert response.status_code == 201, response.text
    return response.json()


def staff_client(db: Session, store: Store) -> TestClient:
    db.add(
        User(
            store_id=store.id,
            email="staff@test-store.example",
            password_hash=OWNER_PASSWORD_HASH,
            full_name="Test Staff",
            role=UserRole.STAFF,
            email_verified_at=datetime.now(UTC),
        )
    )
    db.flush()
    staff = TestClient(app, headers={"Accept-Language": "en"})
    login = {"email": "staff@test-store.example", "password": OWNER_PASSWORD}
    assert staff.post(f"{API}/auth/login", json=login).status_code == 200
    return staff


def test_the_status_says_whether_the_assistant_is_set_up(client: TestClient) -> None:
    use(None)
    assert client.get(f"{API}/assistant/status").json() == {"available": False}
    use(FakeModel())
    assert client.get(f"{API}/assistant/status").json() == {"available": True}


def test_without_an_api_key_asking_is_a_clear_error(client: TestClient) -> None:
    use(None)
    response = ask(client, "How much milk do I have?")
    assert response.status_code == 503
    assert response.json()["code"] == "assistant_unavailable"


def test_only_logged_in_people_can_ask(anon_client: TestClient) -> None:
    use(FakeModel(says("Hi")))
    assert ask(anon_client, "Hi").status_code == 401


def test_the_answer_comes_from_the_stores_own_report(client: TestClient) -> None:
    make_product(client, "Прясно мляко", category="Мляко")
    fake = FakeModel(
        calls("find_products", {"search": "мляко"}),
        says("You have **0 pcs** of fresh milk."),
    )
    use(fake)

    response = ask(client, "How much milk do I have?")

    assert response.status_code == 200, response.text
    assert response.json() == {
        "answer": "You have **0 pcs** of fresh milk.",
        "sources": ["products"],
    }
    [result] = fake.tool_results(1)
    assert result.is_error is False
    found = json.loads(result.text)
    assert [product["name"] for product in found["products"]] == ["Прясно мляко"]
    assert found["products"][0]["markup_percent"] == 50.0
    assert found["products"][0]["margin_percent"] == 33.3
    # The model's own turn went back unchanged, before the results (Gemini needs it whole).
    assert fake.requests[1]["history"][-2] == {"model-turn": "find_products"}


def test_another_stores_products_never_reach_the_assistant(client: TestClient, db: Session) -> None:
    other = Store(name="Someone else's store")
    db.add(other)
    db.flush()
    make_product(client, "Our milk")
    db.add(Product(store_id=other.id, name="Their milk", purchase_price=1, sale_price=2))
    db.flush()
    fake = FakeModel(
        calls("find_products", {"search": "milk"}),
        says("Done"),
    )
    use(fake)
    ask(client, "Which milk do we sell?")
    names = [p["name"] for p in json.loads(fake.tool_results(1)[0].text)["products"]]
    assert names == ["Our milk"]


def test_sales_numbers_are_the_same_as_on_the_sales_page(client: TestClient) -> None:
    product = make_product(client, "Bread")
    client.post(f"{API}/batches", json={"product_id": product["id"], "quantity": "10"})
    sale = {"items": [{"product_id": product["id"], "quantity": "4"}]}
    assert client.post(f"{API}/sales", json=sale).status_code == 201
    today = date.today().isoformat()
    fake = FakeModel(
        calls("sales_summary", {"date_from": today, "date_to": today}),
        says("Done"),
    )
    use(fake)
    ask(client, "How did today go?")
    summary = json.loads(fake.tool_results(1)[0].text)
    page = client.get(f"{API}/sales/summary", params={"date_from": today, "date_to": today}).json()
    assert (summary["sales"], summary["revenue"], summary["profit"]) == (
        page["sales"],
        float(page["revenue"]),
        float(page["profit"]),
    )
    assert (summary["markup_percent"], summary["margin_percent"]) == (50.0, 33.3)


def test_staff_are_offered_no_money_and_no_planning(
    client: TestClient, db: Session, store: Store
) -> None:
    staff = staff_client(db, store)
    fake = FakeModel(
        # Even if the model asks for the profit anyway, it gets nothing.
        calls("sales_summary", {"date_from": "2026-01-01", "date_to": "2026-01-02"}),
        says("I can't see the money."),
    )
    use(fake)

    response = ask(staff, "What was our profit?")

    assert response.status_code == 200, response.text
    assert fake.offered() == {"find_products", "stock_batches", "deliveries"}
    [result] = fake.tool_results(1)
    assert result.is_error is True
    assert "revenue" not in result.text
    assert response.json()["sources"] == []


def test_owners_get_every_report(client: TestClient) -> None:
    fake = FakeModel(says("Hello"))
    use(fake)
    ask(client, "Hello")
    assert fake.offered() == {
        "find_products",
        "stock_batches",
        "deliveries",
        "sales_summary",
        "daily_sales",
        "top_products",
        "waste_report",
        "todays_briefing",
        "forecast",
        "order_suggestions",
    }
    # Strict tools: the input always matches the schema.
    assert all(
        tool["input_schema"]["additionalProperties"] is False for tool in fake.requests[0]["tools"]
    )


def test_a_wrong_input_is_told_back_so_the_model_can_fix_it(client: TestClient) -> None:
    fake = FakeModel(
        calls("sales_summary", {"date_from": "yesterday", "date_to": "x"}),
        says("Sorry"),
    )
    use(fake)
    response = ask(client, "Sales yesterday?")
    assert response.status_code == 200
    [result] = fake.tool_results(1)
    assert result.is_error is True
    assert "not a date" in result.text


def test_a_period_longer_than_allowed_is_refused_in_words(client: TestClient) -> None:
    start = (date.today() - timedelta(days=90)).isoformat()
    fake = FakeModel(
        calls("daily_sales", {"date_from": start, "date_to": date.today().isoformat()}),
        says("Too long"),
    )
    use(fake)
    ask(client, "Every day of the last 3 months?")
    assert "62 days" in fake.tool_results(1)[0].text


def test_the_reply_follows_the_sites_language(client: TestClient) -> None:
    fake = FakeModel(says("Здравей"), says("Hi"))
    use(fake)
    ask(client, "Здравей", **{"Accept-Language": "bg"})
    ask(client, "Hi", **{"Accept-Language": "en"})
    assert "Reply in Bulgarian" in fake.requests[0]["system"]
    assert "Reply in English" in fake.requests[1]["system"]
    # It is told to stay on the store and the site, and how the site works.
    assert "You talk about nothing else" in fake.requests[0]["system"]
    assert "Guide to Inventra" in fake.requests[0]["system"]


def test_a_refusal_is_a_clear_error(client: TestClient) -> None:
    use(FakeModel(ModelTurn(text="", blocked=True)))
    response = ask(client, "Something it won't answer")
    assert response.status_code == 422
    assert response.json()["code"] == "assistant_refused"


def test_a_loop_that_goes_nowhere_is_stopped(client: TestClient) -> None:
    looping = [calls("deliveries", {"status": "ordered"}) for _ in range(6)]
    fake = FakeModel(*looping)
    use(fake)
    response = ask(client, "Deliveries?")
    assert response.status_code == 503
    assert response.json()["code"] == "assistant_failed"
    assert len(fake.requests) == 6


def test_an_empty_answer_is_an_error_not_a_blank_bubble(client: TestClient) -> None:
    use(FakeModel(says("  ")))
    response = ask(client, "Hi")
    assert response.status_code == 503
    assert response.json()["code"] == "assistant_failed"


@pytest.mark.parametrize(
    ("problem", "status", "code"),
    [
        (
            AssistantUnavailableError("The assistant is not set up on this server"),
            503,
            "assistant_unavailable",
        ),
        (
            AssistantFailedError("The assistant is busy right now. Try again in a minute"),
            503,
            "assistant_failed",
        ),
    ],
)
def test_problems_with_the_model_become_clear_errors(
    client: TestClient, problem: Exception, status: int, code: str
) -> None:
    use(FakeModel(problem))
    response = ask(client, "Hi")
    assert response.status_code == status
    assert response.json()["code"] == code


def test_too_many_questions_in_an_hour_are_stopped(
    client: TestClient, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(get_settings(), "assistant_questions_per_hour", 2)
    use(FakeModel(*[says("Hi") for _ in range(3)]))
    assert ask(client, "1").status_code == 200
    assert ask(client, "2").status_code == 200
    response = ask(client, "3")
    assert response.status_code == 429
    assert response.json()["code"] == "too_many_questions"


@pytest.mark.parametrize(
    "messages",
    [
        [{"role": "assistant", "text": "Hi"}],
        [{"role": "user", "text": "A"}, {"role": "user", "text": "B"}],
        [{"role": "user", "text": "A"}, {"role": "assistant", "text": "B"}],
        [{"role": "user", "text": "x" * 2001}],
        [],
    ],
)
def test_the_conversation_must_make_sense(client: TestClient, messages: list) -> None:
    use(FakeModel(says("Hi")))
    assert client.post(ASK, json={"messages": messages}).status_code == 422


def test_the_earlier_turns_are_sent_along(client: TestClient) -> None:
    fake = FakeModel(says("Yes, 3 days."))
    use(fake)
    conversation = [
        {"role": "user", "text": "How much milk?"},
        {"role": "assistant", "text": "24 pcs."},
        {"role": "user", "text": "Will it last?"},
    ]
    assert client.post(ASK, json={"messages": conversation}).status_code == 200
    assert fake.requests[0]["history"] == [
        {"role": "user", "text": "How much milk?"},
        {"role": "model", "text": "24 pcs."},
        {"role": "user", "text": "Will it last?"},
    ]
