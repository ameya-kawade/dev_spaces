# Dev Spaces - Image Builder Worker

Production-quality **Image Builder Worker** for **Dev Spaces**. The worker consumes build jobs from a **BullMQ queue backed by Redis** and builds Docker-compatible OCI images using **Nix `dockerTools.buildLayeredImage`**.

## Architecture Overview

```text
Redis
  │
  ▼
BullMQ Queue ("image-build-queue")
  │
  ▼
Image Builder Worker Process (Express + BullMQ Worker)
  ├── Receive Job
  ├── Validate Job Payload
  ├── Generate flake.nix
  ├── Build OCI Image using Nix dockerTools.buildLayeredImage
  ├── Export Image (.tar)
  ├── Delete Temporary Files & Output Artifacts
  └── Mark Job Completed
```

## Features

- **Nix Flake Powered**: Programmatically generates `flake.nix` for reproducible, isolated OCI image builds without requiring Docker-in-Docker.
- **BullMQ Queue Management**: Built-in retries, exponential backoff, lifecycle event handling, and clean concurrency.
- **Strict Payload Validation**: Prevents execution of invalid or arbitrary user code.
- **Express Monitoring Endpoints**:
  - `GET /health` - Health status indicator.
  - `GET /metrics` - Real-time statistics (processed, active, completed, failed jobs, uptime).
- **Graceful Lifecycle Management**: Guaranteed temporary directory and file cleanup in `finally` blocks even when builds fail.
- **Containerized Deployment**: Docker & Docker Compose setup using Nix base image (`nixos/nix:latest`).

## Project Structure

```text
image-builder/
├── Dockerfile
├── docker-compose.yml
├── package.json
├── README.md
├── push-job.js
│
├── src/
│   ├── server.js          # Express app entrypoint & worker bootstrapper
│   ├── worker.js          # BullMQ worker setup & job lifecycle handling
│   ├── queue.js           # BullMQ queue & Redis connection definitions
│   ├── builder.js         # Nix build runner & cleanup orchestration
│   ├── flakeGenerator.js  # Flake template generator (dockerTools.buildLayeredImage)
│   ├── validator.js       # Job schema validator
│   ├── logger.js          # Structured logger
│   ├── metrics.js         # In-memory metrics collector
│   └── config.js          # Centralized configuration loader
└── tmp/
```

## Quick Start (Docker Compose)

Start Redis and the Image Builder container:

```bash
docker compose up --build
```

The Express API will be available at `http://localhost:3000`.

### Health & Metrics Endpoints

```bash
# Check service status
curl http://localhost:3000/health

# Check worker metrics
curl http://localhost:3000/metrics
```

## Pushing Test Jobs

Use the included producer script `push-job.js` to send build jobs to the queue:

```bash
# Install dependencies locally if running standalone producer
npm install

# Push default test job
node push-job.js

# Custom job ID & image name
node push-job.js custom-job-123 my-custom-workspace
```

## Sample Job Format

```json
{
  "jobId": "job-101",
  "imageName": "workspace-node",
  "language": "nodejs",
  "languageVersion": "22",
  "packages": [
    "git",
    "curl",
    "python3"
  ]
}
```

## Environment Variables

| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Port for Express server |
| `REDIS_HOST` | `127.0.0.1` | Redis hostname |
| `REDIS_PORT` | `6379` | Redis port |
| `QUEUE_NAME` | `image-build-queue` | BullMQ queue name |
| `WORKER_CONCURRENCY` | `1` | Number of concurrent jobs per worker |

## License

MIT - Dev Spaces
