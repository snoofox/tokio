.PHONY: db db-stop db-down

db:
	@if command -v podman >/dev/null 2>&1; then \
		podman run -d --name postgres-test -p 5432:5432 -e POSTGRES_USER=tokio -e POSTGRES_PASSWORD=tokio -e POSTGRES_DB=tokio_test docker.io/pgvector/pgvector:pg16 2>/dev/null || podman start postgres-test ; \
	else \
		docker run -d --name postgres-test -p 5432:5432 -e POSTGRES_USER=tokio -e POSTGRES_PASSWORD=tokio -e POSTGRES_DB=tokio_test docker.io/pgvector/pgvector:pg16 2>/dev/null || docker start postgres-test ; \
	fi

db-stop: db-down

db-down:
	@podman stop postgres-test 2>/dev/null || docker stop postgres-test 2>/dev/null || true
