import os
import sys

from dotenv import load_dotenv

load_dotenv()


def get_env_variable(name: str) -> str:
    value = os.environ.get(name)
    if value is None:
        print(f"Error: Environment variable '{name}' is missing.", file=sys.stderr)
        sys.exit(1)
    return value


DB_URL = get_env_variable("DATABASE_URL")
DEBUG = os.environ.get("DEBUG", "false").lower() == "true"
PUSH_INTERVAL = int(os.environ.get("PUSH_INTERVAL", "60"))
NATS_URL = get_env_variable("NATS_URL")
NATS_KEY = get_env_variable("NATS_KEY")
