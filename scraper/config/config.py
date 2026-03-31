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
BACKEND_URL = get_env_variable("BACKEND_URL")
SCRAPER_EMAIL = get_env_variable("SCRAPER_EMAIL")
SCRAPER_PASSWORD = get_env_variable("SCRAPER_PASSWORD")
REDIS_URL = get_env_variable("REDIS_URL")
S3_ENDPOINT = get_env_variable("S3_ENDPOINT")
S3_ACCESS_KEY = get_env_variable("S3_ACCESS_KEY")
S3_SECRET_KEY = get_env_variable("S3_SECRET_KEY")
S3_BUCKET = get_env_variable("S3_BUCKET")
S3_PUBLIC_URL = get_env_variable("S3_PUBLIC_URL")
SCRAPE_QUEUE = "scrape"
DEBUG = os.environ.get("DEBUG", "false").lower() == "true"
