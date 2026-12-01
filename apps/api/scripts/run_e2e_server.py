"""Starts the API for the Playwright browser tests (apps/web/e2e). Playwright runs this itself.

It uses the disposable test database: the schema is rebuilt from the migrations and filled with
the demo data, so every test run starts from the same state and development data is never
touched. Emails go to a file, where the tests read the links. That lives here on purpose: the
application itself has no test-only backdoor.

Environment: E2E_PORT (the port to listen on) and E2E_OUTBOX (the path of the email file).
"""

import json
import os
import sys
from pathlib import Path
from typing import Any

import uvicorn
from alembic import command
from alembic.config import Config

from app.core.config import get_settings
from app.core.email import Email

API_ROOT = Path(__file__).resolve().parents[1]


class FileEmailSender:
    def __init__(self, path: Path) -> None:
        self.path = path

    def send(self, email: Email) -> None:
        line = {"to": email.to, "subject": email.subject, "body": email.text}
        with self.path.open("a", encoding="utf-8") as outbox:
            outbox.write(json.dumps(line) + "\n")


class ScriptedModel:
    """Stands in for the language model: looks the question up with find_products and says what
    it found.

    So the browser tests go through the whole assistant (panel, API, the store's own report and
    back) without calling a real model or spending anything.
    """

    def question(self, text: str) -> Any:
        return {"question": text}

    def answer(self, text: str) -> Any:
        return {"answer": text}

    def results(self, results: list[Any]) -> Any:
        return {"results": [json.loads(result.text) for result in results]}

    def respond(self, system: str, tools: list[Any], history: list[Any]) -> Any:
        from app.core.llm import ModelTurn, ToolCall

        last = history[-1]
        if "question" in last:
            call = ToolCall(id="e2e", name="find_products", args={"search": last["question"]})
            return ModelTurn(text="", calls=[call], turn={"call": call.name})
        names = ", ".join(product["name"] for product in last["results"][0]["products"])
        # A page named the way the real model is told to, so the site's links are tested too.
        return ModelTurn(text=f"Found: **{names or 'nothing'}**. See [[Inventory]].")


def main() -> None:
    settings = get_settings()
    test_url = settings.test_database_url
    if test_url == settings.database_url:
        sys.exit("TEST_DATABASE_URL equals DATABASE_URL: refusing to wipe the development database")

    # Must be set before anything imports app.db.session, which connects using this setting.
    os.environ["DATABASE_URL"] = test_url
    get_settings.cache_clear()

    alembic_config = Config(str(API_ROOT / "alembic.ini"))
    alembic_config.set_main_option("sqlalchemy.url", test_url)
    command.downgrade(alembic_config, "base")
    command.upgrade(alembic_config, "head")

    from app.core.email import get_email_sender
    from app.core.llm import get_assistant_model
    from app.main import app
    from scripts.seed_demo import main as seed_demo

    seed_demo()

    outbox = Path(os.environ["E2E_OUTBOX"])
    outbox.write_text("", encoding="utf-8")
    app.dependency_overrides[get_email_sender] = lambda: FileEmailSender(outbox)
    app.dependency_overrides[get_assistant_model] = ScriptedModel

    uvicorn.run(app, host="127.0.0.1", port=int(os.environ["E2E_PORT"]), log_level="warning")


if __name__ == "__main__":
    main()
