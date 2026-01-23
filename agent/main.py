import os

import libsql
from dotenv import load_dotenv
from fastapi import FastAPI
from langchain.agents import create_agent
from langchain.agents.middleware import ModelRequest, ModelResponse, wrap_model_call
from langchain_groq import ChatGroq
from models import ChatReq, ChatResp
from pydantic import SecretStr
from qdrant_client import QdrantClient
from tools import get_weather

load_dotenv()

app = FastAPI()
api_key = SecretStr(os.environ["GROQ_API_KEY"])
basic_model = ChatGroq(model="openai/gpt-oss-120b", api_key=api_key)
advanced_model = ChatGroq(model="openai/gpt-oss-20b", api_key=api_key)

db = libsql.connect(  # type: ignore
    os.getenv("TURSO_DB", ""), auth_token=os.getenv("TURSO_TOKEN", "")
)

qd = QdrantClient(
    host="vectors.trytokio.in",
    grpc_port=443,
    api_key=os.getenv("API_KEY", ""),
    https=True,
    prefer_grpc=True,
)


@wrap_model_call
def model_selection(request: ModelRequest, handler) -> ModelResponse:
    """Choose model based on conversation complexity."""
    message_count = len(request.state["messages"])

    if message_count > 10:
        model = advanced_model
    else:
        model = basic_model

    return handler(request.override(model=model))


agent = create_agent(
    model=basic_model,
    tools=[get_weather],
    system_prompt="You are a helpful assistant",
    middleware=[model_selection],
)


@app.get("/")
async def hello():
    return {"Hello": "World"}


@app.get("/chat", response_model=ChatResp)
async def chat(req: ChatReq):
    return
