import os

from dotenv import load_dotenv
from qdrant_client import QdrantClient

load_dotenv()
API_KEY = os.getenv("API_KEY", "")

collection_name = "users"

qd = QdrantClient(
    host="vectors.trytokio.in",
    grpc_port=443,
    api_key=API_KEY,
    https=True,
    prefer_grpc=True,
)

try:
    print(f"Deleting collection: {collection_name}")
    qd.delete_collection(collection_name=collection_name)
    print("✓ Collection deleted (nuked)")

except Exception as e:
    print(f"✗ Error: {e}")
