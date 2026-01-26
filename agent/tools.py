import json
import os
from datetime import datetime

import libsql
from langchain.tools import tool
from qdrant_client import QdrantClient

db_url = os.getenv("TURSO_DB", "")
db_token = os.getenv("TURSO_TOKEN", "")
qd_api_key = os.getenv("API_KEY", "")

db = libsql.connect(db_url, auth_token=db_token)  # type: ignore
qd = QdrantClient(
    host="vectors.trytokio.in",
    grpc_port=443,
    api_key=qd_api_key,
    https=True,
    prefer_grpc=True,
)


@tool
def search_products(query: str) -> str:
    """Search for fashion products by title, brand, category, or fabric. Returns a list of products."""
    try:
        conn = db.cursor()
        # Simple keyword search
        search_query = f"%{query}%"
        res = conn.execute(
            "SELECT id, title, brand, price, currency, category, images FROM products WHERE title LIKE ? OR brand LIKE ? OR category LIKE ? LIMIT 5",
            [search_query, search_query, search_query],
        )
        products = []
        for row in res.fetchall():
            products.append(
                {
                    "id": row[0],
                    "title": row[1],
                    "brand": row[2],
                    "price": f"{row[4]}{row[3]}",
                    "category": row[5],
                    "image": json.loads(row[6])[0] if row[6] else None,
                }
            )
        return json.dumps(products)
    except Exception as e:
        return f"Error searching products: {str(e)}"


@tool
def search_similar_products(product_id: int) -> str:
    """Find products similar to a given product ID using visual and text embeddings. Good for finding cheaper or higher quality alternatives."""
    try:
        # 1. Get the vector for the product from Qdrant
        points = qd.retrieve(
            collection_name="products", ids=[product_id], with_vectors=True
        )
        if not points or not points[0].vector:
            return "Product embedding not found."

        vector = points[0].vector

        # 2. Search for similar products
        results = qd.search(
            collection_name="products", query_vector=vector, limit=6, with_payload=True
        )  # type: ignore

        similar = []
        for res in results:
            if res.id == product_id:
                continue
            similar.append(
                {"id": res.id, "title": res.payload.get("title"), "score": res.score}
            )
        return json.dumps(similar)
    except Exception as e:
        return f"Error finding similar products: {str(e)}"


@tool
def get_user_info(user_id: int) -> str:
    """Get the user's age, gender, and fashion preferences to provide personalized recommendations."""
    try:
        conn = db.cursor()
        res = conn.execute(
            "SELECT age, gender, pref FROM users WHERE id = ?", [user_id]
        )
        row = res.fetchone()
        if not row:
            return "User not found."

        return json.dumps(
            {
                "age": row[0],
                "gender": row[1],
                "preferences": json.loads(row[2]) if row[2] else {},
            }
        )
    except Exception as e:
        return f"Error fetching user info: {str(e)}"


@tool
def save_outfit(user_id: int, product_id: int) -> str:
    """Bookmark/Save an outfit or product for the user."""
    try:
        conn = db.cursor()
        # Check if already bookmarked
        res = conn.execute(
            "SELECT id FROM bookmarks WHERE user_id = ? AND product_id = ?",
            [user_id, product_id],
        )
        if res.fetchone():
            return "Product already bookmarked."

        now = datetime.now().strftime("%Y-%m-%d %H:%M:%S")
        conn.execute(
            "INSERT INTO bookmarks (user_id, product_id, created_at, updated_at) VALUES (?, ?, ?, ?)",
            [user_id, product_id, now, now],
        )
        db.commit()
        return "Successfully bookmarked the product."
    except Exception as e:
        return f"Error saving outfit: {str(e)}"
