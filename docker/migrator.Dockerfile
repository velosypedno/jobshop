FROM golang:1.26.4 AS builder
WORKDIR /tools

# Install task runner and golang-migrate (postgres) once; never depends on app source
RUN CGO_ENABLED=0 go install github.com/go-task/task/v3/cmd/task@b5aef1c287a9be8038347a17646bdf4bc7185bce && \
    CGO_ENABLED=0 go install -tags 'postgres' github.com/golang-migrate/migrate/v4/cmd/migrate@v4.16.2

FROM debian:bookworm-slim
WORKDIR /app

RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates && \
    rm -rf /var/lib/apt/lists/*

COPY --from=builder /go/bin/task /usr/local/bin/task
COPY --from=builder /go/bin/migrate /usr/local/bin/migrate
COPY tasks/migrator.yml ./taskfile.yml

RUN useradd -m -u 1000 appuser && \
    chown -R appuser:appuser /app

USER appuser
