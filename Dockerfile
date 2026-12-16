FROM golang:1.26.4 AS builder
WORKDIR /app

# Copy go mod files first for better caching
COPY go.mod go.sum ./

# Download dependencies
RUN go mod download

# Copy source code
COPY ./ .

# Ensure vendor directory is up-to-date after copying source
RUN go mod vendor

# Build the backend binary
RUN CGO_ENABLED=0 GOOS=linux go build -a -installsuffix cgo -ldflags '-extldflags "-static"' -o ./bin/backend cmd/backend/main.go

# Production stage
FROM debian:bookworm-slim
WORKDIR /app

RUN apt-get update && \
    apt-get install -y --no-install-recommends ca-certificates && \
    rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/bin/backend ./bin/backend

RUN useradd -m -u 1000 appuser && \
    chown -R appuser:appuser /app

USER appuser
