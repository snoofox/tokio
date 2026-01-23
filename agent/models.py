from pydantic import BaseModel


class ChatReq(BaseModel):
    msg: str
    user_id: str
    session_id: str


class ChatResp(BaseModel):
    reply: str
    session_id: str
