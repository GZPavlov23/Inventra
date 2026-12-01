"""Application settings loaded from environment variables (and an optional .env file).

Every configurable value lives here, so no other module reads os.environ directly.
"""

from functools import lru_cache
from typing import Annotated

from pydantic import SecretStr, field_validator
from pydantic_settings import BaseSettings, NoDecode, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "Inventra"
    environment: str = "development"
    api_v1_prefix: str = "/api/v1"

    database_url: str = "postgresql+psycopg://inventra:inventra_dev@localhost:5432/inventra"
    test_database_url: str = (
        "postgresql+psycopg://inventra:inventra_dev@localhost:5432/inventra_test"
    )

    cors_origins: Annotated[list[str], NoDecode] = ["http://localhost:5173"]
    # Base address of the web app, used to build links in emails (e.g. email verification).
    web_app_url: str = "http://localhost:5173"

    # Sending emails. Without SMTP_HOST they are printed in the terminal instead of sent.
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    # SecretStr: never printed in logs or error messages by accident.
    smtp_password: SecretStr = SecretStr("")
    email_from: str = "Inventra <noreply@inventra.day>"

    # The in-app assistant (Gemini). Without GEMINI_API_KEY it is simply not offered.
    gemini_api_key: SecretStr = SecretStr("")
    # Tried in this order: on the free tier a model is often busy, and the next one answers.
    # Flash-Lite first: measured on 1 December, it answered a whole question in about 2 seconds
    # while the larger ones were out of quota or took 20 seconds to time out.
    assistant_models: Annotated[list[str], NoDecode] = [
        "gemini-3.5-flash-lite",
        "gemini-3.8-flash",
        "gemini-3.6-flash",
    ]
    # A cap per person, so a stuck tab or a curious visitor can't run up the bill.
    assistant_questions_per_hour: int = 40

    # Authentication
    session_cookie_name: str = "inventra_session"
    session_lifetime_days: int = 7
    email_verification_lifetime_hours: int = 24
    # Short on purpose: a reset link is as powerful as the password itself.
    password_reset_lifetime_minutes: int = 60
    # Long enough for someone who checks email once a week, still not forever.
    invitation_lifetime_days: int = 7
    # After this many wrong passwords in a row, the account is locked for lockout_minutes.
    max_failed_logins: int = 5
    lockout_minutes: int = 15

    # One short, readable line per request in the terminal: for showing the server at work.
    # scripts/serve.py turns it on; in development uvicorn's own log is enough.
    request_log: bool = False

    @property
    def cookie_secure(self) -> bool:
        # Secure cookies are only sent over HTTPS. Local development runs on plain HTTP.
        return self.environment != "development"

    @field_validator("cors_origins", "assistant_models", mode="before")
    @classmethod
    def split_origins(cls, value: object) -> object:
        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value


@lru_cache
def get_settings() -> Settings:
    return Settings()
