from fastapi import APIRouter

from app.api.deps import AssistantModelDep, AssistantServiceDep, CurrentUser
from app.schemas.assistant import AssistantAnswer, AssistantQuestion, AssistantStatus

router = APIRouter(prefix="/assistant", tags=["assistant"])


@router.get("/status", response_model=AssistantStatus)
def assistant_status(_: CurrentUser, model: AssistantModelDep) -> AssistantStatus:
    """Whether the assistant is set up, so the site shows its button only when it works."""
    return AssistantStatus(available=model is not None)


@router.post("/ask", response_model=AssistantAnswer)
def ask_assistant(question: AssistantQuestion, service: AssistantServiceDep) -> AssistantAnswer:
    # Every person may ask; what the assistant can look up follows their role.
    return service.ask(question.messages)
