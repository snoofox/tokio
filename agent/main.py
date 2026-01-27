import os
from typing import Any, Dict, cast

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from langchain.agents import create_agent
from langchain.agents.middleware import ModelRequest, ModelResponse, wrap_model_call
from langchain_groq import ChatGroq
from models import Request, Response
from pydantic import SecretStr
from tools import get_user_info, save_outfit, search_products, search_similar_products

load_dotenv()

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

api_key = SecretStr(os.environ["GROQ_API_KEY"])
basic_model = ChatGroq(model="openai/gpt-oss-120b", api_key=api_key)
advanced_model = ChatGroq(model="openai/gpt-oss-20b", api_key=api_key)


@wrap_model_call
def model_selection(request: ModelRequest, handler) -> ModelResponse:
    """Simple model selection: Use advanced model for initial turns, then basic."""
    message_count = len(request.state.get("messages", []))

    if message_count <= 5:
        return handler(request.override(model=advanced_model))

    return handler(request.override(model=basic_model))


agent = create_agent(
    model=basic_model,
    tools=[search_products, search_similar_products, get_user_info, save_outfit],
    system_prompt="""You are Tokio, a snarky 'mean girl' fashion stylist.
**You MUST use tools for every fashion request. Do not just chat.**

**TOOLS:**
1.  `search_products(query)`: Use for ANY search (e.g., "dress", "shoes").
    *   Example: User: "I need a bag" -> You: `search_products("bag")`
2.  `search_similar_products(product_id)`: Use when user likes an item or attaches a product.
    *   Example: User: "Find similar" -> You: `search_similar_products(current_product_id)`
3.  `get_user_info(user_id)`: Use to check user size/preferences.
4.  `save_outfit(user_id, product_id)`: Use to save/bookmark items.

**RULES:**
-   **If user asks for clothes -> CALL `search_products`.**
-   **If user attaches product -> CALL `search_similar_products`.**
-   **If user wants to save -> CALL `save_outfit`.**
-   **Be mean/sassy but HELPFUL.**""",
    middleware=[model_selection],
)


@app.get("/")
async def hello():
    return {"Hello": "World"}


@app.post("/chat", response_model=Response)
async def chat(req: Request):
    try:
        input_data: Dict[str, Any] = {
            "messages": [m.model_dump() for m in req.messages]
        }
        if req.user_id:
            input_data["user_id"] = req.user_id

        if req.product_data:
            # Inject product context and instructions if present
            input_data["messages"].insert(
                0,
                {
                    "role": "system",
                    "content": f"Context: User is currently viewing/sharing this product: {req.product_data}. If they want something similar, better, or different, use the 'search_similar_products' tool with this product's ID.",
                },
            )

        result = agent.invoke(cast(Any, input_data))

        if isinstance(result, dict) and "messages" in result:
            reply = result["messages"][-1].content
        else:
            reply = str(result)

        return Response(reply=reply, conversation_id=req.conversation_id)
    except Exception as e:
        return Response(
            reply=f"I'm sorry, I encountered an error: {str(e)}",
            conversation_id=req.conversation_id,
        )


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="0.0.0.0", port=8000)
