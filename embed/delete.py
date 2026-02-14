import os
import sys

from dotenv import load_dotenv
from qdrant_client import QdrantClient

# Load .env from project root
if os.getenv("APP_ENV") != "production":
    root_env = os.path.join(os.path.dirname(__file__), "..", ".env")
    if os.path.exists(root_env):
        load_dotenv(root_env)
    else:
        load_dotenv()

QD_URL = os.getenv("QDRANT_URL")
QD_API_KEY = os.getenv("QDRANT_API_KEY")
QD_PORT = os.getenv("QDRANT_PORT")
QD_HTTPS = os.getenv("QDRANT_HTTPS")

if not all([QD_URL, QD_API_KEY, QD_PORT, QD_HTTPS]):
    print("Error: Missing required environment variables (QDRANT_URL, QDRANT_API_KEY, QDRANT_PORT, QDRANT_HTTPS)")
    sys.exit(1)

collection_name = "products"

qd = QdrantClient(
    host=QD_URL,
    grpc_port=int(QD_PORT),
    api_key=QD_API_KEY,
    https=QD_HTTPS.lower() == "true",
    prefer_grpc=True,
)

try:
    print(f"Deleting collection: {collection_name}")
    qd.delete_collection(collection_name=collection_name)
    print("✓ Collection deleted (nuked)")

except Exception as e:
    print(f"✗ Error: {e}")
