# Workspace Routing Service

A minimal, clean, and modular Node.js Workspace Routing Service built with Express and `http-proxy`. This service resolves incoming requests to their respective Kubernetes workspace service backends dynamically by looking up routes stored in Redis.

## Features

- **Hostname Parsing**: Dynamic resolution of target workspace subdomains and application ports.
- **Redis-Backed Resolution**: Fetches workspace metadata from Redis at runtime.
- **HTTP/HTTPS Reverse Proxy**: Seamless forwarding of methods, headers, request bodies, query parameters, and responses.
- **WebSocket Reverse Proxy**: Support for WebSocket upgrading for tools such as OpenVSCode Server, Vite HMR, React Fast Refresh, and terminal connections.
- **Error Handling**: Graceful responses for invalid hostnames (400), missing workspaces (404), and unreachable backends (502).

---

## How the Routing Works

The router intercepts all incoming requests and parses the `Host` header to determine the destination workspace name and port:

1. **Workspace UI**: `<workspace>.workspace.local` -> Defaults to port `3000` (e.g. `alice.workspace.local` proxies to `3000`).
2. **Application Ports**: `<port>.<workspace>.workspace.local` -> Proxies to `<port>` (e.g. `5173.alice.workspace.local` proxies to `5173`).

The router queries Redis using the key format `workspace:<workspace>` to retrieve a JSON object specifying the target Kubernetes service name and namespace:

```json
{
  "service": "workspace-alice",
  "namespace": "workspaces"
}
```

It then dynamically constructs the internal Kubernetes cluster target URL:

```text
http://<service>.<namespace>.svc.cluster.local:<port>
```

---

## Project Structure

```text
workspace-router/
│
├── src/
│   ├── config/
│   │   └── redis.js       # Redis client connection and workspace query utility
│   ├── services/
│   │   └── proxy.js       # Wrapper for http-proxy (handles HTTP/WS proxying & error safety)
│   ├── utils/
│   │   └── hostParser.js  # Domain parser & input validator
│   └── app.js             # Express server, HTTP request receiver & WebSocket upgrade handler
│
├── .env                 # Environment configuration variables
├── .dockerignore        # Docker build context exclusion rules
├── Dockerfile           # Docker containerization configuration
├── package.json         # Node.js dependencies and start scripts
└── README.md            # Documentation
```

---

## Installation & Setup

### 1. Install Dependencies

Ensure you have Node.js (v16+) installed. Run:

```bash
npm install
```

### 2. Run Redis Locally

If you do not have Redis installed, you can run it locally using Docker (for testing only) or your local package manager.

**Using Docker:**
```bash
docker run --name workspace-redis -p 6379:6379 -d redis
```

**Using local system service (Ubuntu/Debian):**
```bash
sudo apt update
sudo apt install redis-server
sudo systemctl start redis-server
```

### 3. Add Example Redis Keys

Use `redis-cli` to set up routing information for test workspaces.

```bash
# Connect to your local Redis instance
redis-cli

# Set routing mapping for workspace "alice"
set workspace:alice '{"service":"workspace-alice","namespace":"workspaces"}'

# Set routing mapping for workspace "bob"
set workspace:bob '{"service":"workspace-bob","namespace":"workspaces"}'
```

### 4. Configure Environment Variables

Create or inspect the `.env` file in the root directory:

```text
PORT=8080
REDIS_URL=redis://localhost:6379
DEFAULT_WORKSPACE_PORT=3000
```

### 5. Start the Router

Run the workspace router server:

```bash
npm start
```

### 6. Containerizing with Docker

**Build the Docker image:**
```bash
docker build -t workspace-router .
```

**Run the container:**
```bash
docker run -d \
  -p 8080:8080 \
  --name workspace-router \
  -e REDIS_URL=redis://host.docker.internal:6379 \
  workspace-router
```
> [!NOTE]
> On Linux systems, `host.docker.internal` might need to be replaced with your local machine's LAN IP address, or run the container with `--net=host` if you want it to directly share the host network space.

---

## Verification & Testing

To test routing locally, you can map the `.workspace.local` domains to your local machine (`127.0.0.1`) in your `/etc/hosts` file:

```text
127.0.0.1 alice.workspace.local
127.0.0.1 5173.alice.workspace.local
127.0.0.1 bob.workspace.local
```

Alternatively, you can test directly by sending the `Host` header using `curl`.

### Example HTTP curl Commands

#### 1. Valid Routing (Workspace Alice UI - Port 3000)
```bash
curl -H "Host: alice.workspace.local" http://localhost:8080/api/status
```
*(The router will attempt to forward this request to `http://workspace-alice.workspaces.svc.cluster.local:3000/api/status`)*

#### 2. Valid Routing with Specific Port (Vite dev server - Port 5173)
```bash
curl -H "Host: 5173.alice.workspace.local" http://localhost:8080/
```
*(The router will attempt to forward this request to `http://workspace-alice.workspaces.svc.cluster.local:5173/`)*

#### 3. Invalid Hostname (Returns 400 Bad Request)
```bash
curl -H "Host: invalid.domain.com" http://localhost:8080/
# Output: 400 Invalid hostname
```

#### 4. Missing Workspace in Redis (Returns 404 Not Found)
```bash
curl -H "Host: charlie.workspace.local" http://localhost:8080/
# Output: 404 Workspace not found
```

#### 5. Unreachable Backend (Returns 502 Bad Gateway)
If Redis contains a workspace mapping but the backend container cannot be resolved or is offline:
```bash
curl -H "Host: alice.workspace.local" http://localhost:8080/
# Output: 502 Bad Gateway
```

### Example WebSocket Requests

For testing WebSocket proxying, you can use a CLI tool like `wscat`:

```bash
npm install -g wscat

# Attempt to connect to workspace Alice WebSocket server
wscat -c ws://localhost:8080/socket.io/?EIO=4&transport=websocket -H "Host: alice.workspace.local"
```
*(The router will intercept the WebSocket upgrade request, query Redis, and proxy the upgrade handshake directly to `ws://workspace-alice.workspaces.svc.cluster.local:3000/socket.io/?EIO=4&transport=websocket`)*

---

### Running Automated Integration Tests

To run the automated integration test suite which sets up a mock backend, overrides Node's DNS lookups, pushes temporary routing values to Redis, and asserts HTTP/WebSocket proxying and error behaviors:

```bash
npm test
```
