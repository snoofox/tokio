from typing import List, Optional, Any
from pydantic import BaseModel


class ChatMessage(BaseModel):
    role: str
    content: Any


class ChatReq(BaseModel):
    messages: List[ChatMessage]
    conversation_id: Optional[int] = None
    user_id: Optional[int] = None
    product_data: Optional[Any] = None


class ChatResp(BaseModel):
    reply: str
    conversation_id: Optional[int] = None
