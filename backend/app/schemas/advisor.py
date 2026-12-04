from pydantic import BaseModel, Field


class ChatTurn(BaseModel):
    role: str  # "user" | "assistant"
    content: str


class AdvisorMessageIn(BaseModel):
    message: str
    history: list[ChatTurn] = Field(default_factory=list)  # last few turns, for follow-ups


class AdvisorMessageOut(BaseModel):
    reply: str
    source: str  # "llm" | "rule_based"
    suggestions: list[str] = Field(default_factory=list)  # follow-up chips
