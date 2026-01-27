from typing import Any, List

from pydantic import BaseModel


class ChatMessage(BaseModel):
    role: str
    content: str


class Request(BaseModel):
    messages: List[ChatMessage]
    conversation_id: str
    user_id: int
    product_data: Any = None


class Response(BaseModel):
    reply: str
    conversation_id: str
