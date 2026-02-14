import os

import requests
from dotenv import load_dotenv
from qdrant_client import QdrantClient

if os.getenv("APP_ENV") == "dev":
    root_env = os.path.join(os.path.dirname(__file__), "..", ".env")
    if os.path.exists(root_env):
        load_dotenv(root_env)
    else:
        load_dotenv()
API_KEY = os.getenv("API_KEY", "")

qd = QdrantClient(
    host="vectors.trytokio.in",
    grpc_port=443,
    api_key=API_KEY,
    https=True,
    prefer_grpc=True,
)

snapshot_path = "products.snapshot"
collection_name = "products"

try:
    print(f"Uploading snapshot for collection: {collection_name}")

    with open(snapshot_path, "rb") as f:
        snapshot_name = os.path.basename(snapshot_path)
        resp = requests.post(
            f"https://vectors.trytokio.in/collections/{collection_name}/snapshots/upload?priority=snapshot",
            headers={"api-key": API_KEY},
            files={"snapshot": (snapshot_name, f)},
        )
        resp.raise_for_status()

    print("✓ Snapshot uploaded and restored")

    info = qd.get_collection(collection_name)
    print(f"Collection points: {info.points_count}")

except Exception as e:
    print(f"✗ Error: {e}")
