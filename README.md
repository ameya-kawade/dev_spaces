# Dev Spaces — Cloud Development Environments (CDE) Platform

**Dev Spaces** is an end-to-end, Kubernetes-native Cloud Development Environment platform (akin to Gitpod and GitHub Codespaces). It provides on-demand, containerized developer workspaces equipped with in-browser OpenVSCode Server IDEs, customized reproducible toolchains powered by Nix packages, automated subdomain routing, and intelligent idle-resource suspension.

---

## 📑 Table of Contents
1. [System Architecture](#-system-architecture)
2. [Component Deep Dive](#-component-deep-dive)
   - [Frontend (`frontend/`)](#1-frontend-frontend)
   - [Backend Gateway (`backend/`)](#2-backend-api-gateway-backend)
   - [Kubernetes Workspace Manager (`workspace_service/`)](#3-kubernetes-workspace-manager-workspace_service)
   - [In-Pod Sidecar Proxy (`workspace-proxy/`)](#4-in-pod-sidecar-proxy-workspace-proxy)
   - [Central Ingress Router (`router-service/`)](#5-central-workspace-router-router-service)
   - [OCI Image Builder Worker (`image_builder/`)](#6-image-builder-worker-image_builder)
   - [Nix Package Populator (`package_populate_job/`)](#7-nix-package-populator-package_populate_job)
   - [Kubernetes Infrastructure & Networking (`k8s/`)](#8-kubernetes-infrastructure--networking-k8s)
3. [Network & In-Pod Mechanics](#-network--in-pod-mechanics)
4. [Compute vs. Storage Lifecycle](#-compute-vs-storage-lifecycle)
5. [End-to-End Application Lifecycle & Concrete Walkthrough](#-end-to-end-application-lifecycle--concrete-walkthrough)
   - [Phase 1: Workspace Creation & K8s Allocation](#phase-1-workspace-creation--k8s-allocation)
   - [Phase 2: IDE Ingress & WebSocket Streaming](#phase-2-ide-ingress--websocket-streaming)
   - [Phase 3: Multi-Port Dev Server Forwarding](#phase-3-multi-port-dev-server-forwarding)
   - [Phase 4: Inactivity Detection & Auto-Suspension](#phase-4-inactivity-detection--auto-suspension)
   - [Phase 5: Instant Resumption](#phase-5-instant-resumption)
   - [Phase 6: Permanent Deletion](#phase-6-permanent-deletion)
6. [Local Setup & Development](#-local-setup--development)
7. [Environment Variables Reference](#-environment-variables-reference)

---

## 🏛️ System Architecture

```mermaid
graph TB
    subgraph Client Layer
        Browser["User Browser / Client"]
    end

    subgraph Ingress & Central Routing Layer
        Gateway["K8s Gateway API / MetalLB LoadBalancer"]
        Router["Workspace Router (router-service:8080)"]
        Redis[("Redis (Routing Table & BullMQ Queue)")]
    end

    subgraph Control Plane
        Frontend["Frontend Web App (React 19 + Vite)"]
        Backend["API Gateway & Management (backend:4000)"]
        WSManager["Workspace Manager Service (workspace_service:3000)"]
        ImgBuilder["Image Builder Worker (image_builder)"]
        PkgJob["Nix Package Populator (package_populate_job)"]
        DB[("SQLite DBs (dev_spaces.db, packages.db)")]
    end

    subgraph Data Plane ["Kubernetes Cluster: 'workspaces' namespace"]
        subgraph Pod ["Workspace Pod (workspace-alice-pod)"]
            Proxy["Container 2: workspace-proxy (:8080)"]
            IDE["Container 1: workspace - OpenVSCode (:3000) + User Ports (:5173, :8000)"]
        end
        SVC["K8s Service: workspace-alice (:3000 -> :8080)"]
        PVC[("PersistentVolumeClaim (workspace-alice-pvc)")]
        PV[("PersistentVolume (NFS / Cloud Disk)")]
    end

    Browser -->|UI Interaction| Frontend
    Browser -->|REST API Requests| Backend
    Browser -->|"IDE & Dev Traffic (*.workspace.local)"| Gateway
    Gateway --> Router
    Router -->|1. Lookup Service Host| Redis
    Router -->|"2. Proxy HTTP / WebSockets (Inject x-target-port)"| SVC
    SVC --> Proxy
    Proxy -->|3. Route localhost:3000 or custom port| IDE
    Proxy -.->|Track User Activity Timestamp| Proxy

    Backend -->|Auth, Templates, Plans, Catalog| DB
    PkgJob -->|Index nixpkgs into DB| DB
    Backend -->|Enqueue OCI Build Jobs| Redis
    ImgBuilder -->|Consume Job & Run Nix Flake Build| Redis
    Backend -->|Workspace Lifecycle Calls| WSManager
    WSManager -->|K8s API: Create / Suspend / Delete| Pod
    WSManager -->|Register / Remove Routes| Redis
    WSManager -->|Poll /lastactivity on Cron| Proxy
    IDE --- PVC
    PVC --- PV
```

---

## 🧩 Component Deep Dive

The platform consists of decoupled microservices and background workers:

```
dev_spaces/
├── frontend/                 # React 19 + TypeScript + Vite + Tailwind UI
├── backend/                  # Express.js REST API Gateway, metadata service & Dockerfile
├── workspace_service/        # Kubernetes Workspace Orchestrator & idle cron
├── workspace-proxy/          # In-Pod sidecar reverse proxy & activity tracker
├── router-service/           # Central ingress reverse proxy (Redis-backed)
├── image_builder/            # Nix flake OCI image build worker (BullMQ)
├── package_populate_job/     # Python background job indexing Nix packages
├── k8s/                      # Kubernetes manifests, MetalLB & Gateway API configs
├── docs/architecture/        # Interactive architecture diagram & visual artifacts
└── local-registry-with-kata.sh # Kind cluster + local registry (:5000) + /dev/kvm setup
```

---

### 1. Frontend (`frontend/`)
* **Technology**: React 19, TypeScript, Vite, Tailwind CSS, Monaco Editor (`@monaco-editor/react`), Zustand, React Hook Form, TanStack React Query.
* **Responsibilities**:
  * **Interactive Workspace Builder**: Form-based UI allowing users to configure CPU, Memory, Persistent Storage, base environment (Python, Node.js, Rust, Go, etc.), environment variables, and pre-opened ports.
  * **Live Package Search**: Fast search interface connected to `/api/packages` allowing users to add thousands of Nix packages to their workspace environment.
  * **Bi-directional Devfile Sync**: Integrated Monaco Editor displaying the live Kubernetes/Devfile YAML specification, updating dynamically as form fields change and vice-versa.
  * **Workspace Management Dashboard**: Start, stop, restart, delete, inspect startup logs, view live event streams, and launch the embedded OpenVSCode browser editor.

---

### 2. Backend API Gateway (`backend/`)
* **Technology**: Node.js (ES Modules), Express.js, SQLite3 (`dev_spaces.db`), JWT, bcryptjs, Winston. Containerized via a multi-stage `node:22-alpine` [Dockerfile](file:///home/ameya/projects/dev_spaces/backend/Dockerfile).
* **Responsibilities**:
  * **Authentication & Authorization**: User registration, login, password hashing, and JWT token validation.
  * **Catalog & Template Management**: Manages pre-configured templates (Node.js fullstack, Python data science, Rust microservices, minimal) with default container `image` references (e.g., `localhost:5000/openvscode-python-dev:latest`) and compute plans.
  * **Plan & Package Validation**: Enforces that user-selected compute plans (CPU/RAM/storage) exist in the system and that requested Nix packages are valid entries in `packages.db`.
  * **Devfile / YAML Parser**: Converts between JSON configurations and standard Devfile/Kubernetes YAML format.
  * **Workspace Orchestration**: Records workspace metadata (including `image`) and lifecycle events, and forwards `image`, `cpu`, `memory`, `gpu`, `ports`, and `envVariables` to `workspace_service` on both custom and template-based workspace creation.

---

### 3. Kubernetes Workspace Manager (`workspace_service/`)
* **Technology**: Node.js, Express.js, `@kubernetes/client-node`, Redis (`redis`), SQLite3 (`workspace-manager.db`), `node-cron`.
* **Responsibilities**:
  * **Direct Kubernetes API Client**: Dynamically detects execution context (`kc.loadFromCluster()` in-cluster or `kc.loadFromDefault()` locally) to manage resources in the `workspaces` namespace.
  * **Lifecycle Operations**:
    * **Create (`POST /workspaces`)**: Accepts custom container config (`image`, `cpu`, `memory`, `gpu`, `ports`, `envVariables`), spawns PersistentVolumeClaim, Service, and dual-container Pod with those resource/env/port specs applied to the `workspace` container. Verifies Pod is in `Running` status, persists the config in `owned_workspaces`, and creates the routing entry in Redis.
    * **Suspend (`POST /workspaces/:name/suspend`)**: Deletes the ephemeral compute resources (`Pod` and `Service`) and removes the Redis key while preserving the `PersistentVolumeClaim` and stored workspace configuration.
    * **Resume (`POST /workspaces/:name/resume`)**: Re-creates the `Pod` and `Service` bound to the existing PVC using the persisted `image`, `cpu`, `memory`, `gpu`, `ports`, and `env_variables`, waits for `Running` state, and restores the Redis route.
    * **Delete (`DELETE /workspaces/:name`)**: Permanently cleans up `Pod`, `Service`, `PVC`, `PV`, Redis route, and database record.
  * **Idle Workspace Reaper (`src/jobs/idle-workspace.job.js`)**: Background cron job (runs every 5 minutes by default) that scans Redis for active workspaces, fetches `/lastactivity` from each pod's sidecar proxy, and automatically triggers `suspendWorkspace` if inactive beyond `WORKSPACE_IDLE_TIMEOUT_MINUTES`.

---

### 4. In-Pod Sidecar Proxy (`workspace-proxy/`)
* **Technology**: Node.js, `http-proxy`.
* **Responsibilities**:
  * Deployed alongside the `workspace` container inside every Workspace Pod, listening on port `8080`.
  * **Dynamic Local Port Forwarding**:
    * Reads the `x-target-port` header forwarded by the central router (or the Host header prefix like `5173.alice.workspace.local`).
    * Proxies requests to `127.0.0.1:<targetPort>` (defaulting to `3000` for OpenVSCode).
  * **Activity Tracking**: Listens for HTTP traffic and WebSocket data packets, updating `lastActivityTimestamp = Date.now()`.
  * **Reaper Endpoint**: Serves `GET /lastactivity` returning `{ "lastActivityTimestamp": <epoch_ms> }` to the Workspace Manager's idle reaper cron.

---

### 5. Central Workspace Router (`router-service/`)
* **Technology**: Node.js, Express.js, `http-proxy`, `ioredis`.
* **Responsibilities**:
  * Serves as the dynamic reverse proxy between the cluster Ingress and the internal workspace services.
  * **Hostname Resolution ([`hostParser.js`](file:///home/ameya/projects/dev_spaces/router-service/src/utils/hostParser.js))**:
    * `<workspace>.workspace.local` $\rightarrow$ Routes to default OpenVSCode port (`3000`).
    * `<port>.<workspace>.workspace.local` $\rightarrow$ Routes to application port (e.g. `5173.alice.workspace.local` $\rightarrow$ port `5173`).
  * **Redis Dynamic Lookup**: Queries `workspace:<workspace>` to retrieve `{ "service": "workspace-alice", "namespace": "workspaces" }`.
  * **Header Injection & Forwarding**: Injects `x-target-port: <port>` and proxies to `http://<service>.<namespace>.svc.cluster.local:3000`.
  * **WebSocket Upgrade Proxy**: Handles full bidirectional WebSocket streaming required for VS Code terminals, language servers, and dev server Hot Module Replacement (HMR).

---

### 6. Image Builder Worker (`image_builder/`)
* **Technology**: Node.js, BullMQ, Redis, Nix (`dockerTools.buildLayeredImage`), SQLite.
* **Responsibilities**:
  * Asynchronous queue worker processing custom workspace image builds.
  * Dynamically generates a reproducible `flake.nix` (`src/flakeGenerator.js`) layered on top of `gitpod/openvscode-server`, including a preconfigured Python environment (`pip`, `setuptools`, `wheel`, `virtualenv`, `ipython`), OpenVSCode Server entrypoint/flags/env, and user-selected Nix packages (supports both string and object package entries).
  * Runs inside a compact Nix image (`gitMinimal`, channel/cache cleanup, `nix-collect-garbage -d`, `nix-store --optimise`) to execute unprivileged Nix builds without requiring Docker-in-Docker or root privileges.
  * Pushes images to the internal container registry (e.g., `localhost:5000`) and sends JWT-authenticated webhook notifications back to the backend on build completion or failure.
  * Includes a `docker-compose.yml` that builds `backend-v2` from `../backend`.

---

### 7. Nix Package Populator (`package_populate_job/`)
* **Technology**: Python 3.12, asyncio, SQLAlchemy, `nix search --json`.
* **Responsibilities**:
  * Scrapes and synchronizes the upstream Nix package ecosystem (`nixpkgs/nixos-25.05`) into the `packages.db` SQLite database.
  * Applies prefix blocklists to exclude GUI/desktop suites (GNOME, KDE, Wayland, X11) and internal derivations unsuited for headless cloud containers.
  * Flags popular developer tools to power the frontend search and autocomplete.

---

### 8. Kubernetes Infrastructure & Networking (`k8s/`)
* **Technology**: Kubernetes Manifests, MetalLB (Layer 2 IP address pool), Gateway API (`GatewayClass`, `Gateway`, `HTTPRoute`).
* **Namespace Isolation**:
  * `workspaces-system`: Infrastructure services (Redis, Router Service, Workspace Manager).
  * `workspaces`: User developer pods, services, and persistent storage claims.

---

## 🌐 Network & In-Pod Mechanics

A key architectural design in Dev Spaces is how traffic routes from the external browser to user processes running inside a container:

```mermaid
sequenceDiagram
    autonumber
    participant Browser as User Browser
    participant Gateway as K8s Gateway / MetalLB
    participant Router as router-service (:8080)
    participant Redis as Redis Cache
    participant K8sSvc as K8s Service (workspace-alice:3000)
    participant Sidecar as workspace-proxy (:8080)
    participant IDE as OpenVSCode (:3000)
    participant DevServer as Vite / FastAPI (:5173)

    Browser->>Gateway: GET http://5173.alice.workspace.local/
    Gateway->>Router: Forward Request (Host: 5173.alice.workspace.local)
    
    Note over Router: 1. hostParser.js extracts workspace='alice', port=5173
    Router->>Redis: GET workspace:alice
    Redis-->>Router: {"service":"workspace-alice","namespace":"workspaces"}
    
    Note over Router: 2. Inject Header 'x-target-port: 5173'<br/>3. Target: http://workspace-alice.workspaces:3000
    Router->>K8sSvc: HTTP Forward
    K8sSvc->>Sidecar: K8s Port Mapping (port 3000 -> targetPort 8080)
    
    Note over Sidecar: 4. Record lastActivityTimestamp = Date.now()<br/>5. Read x-target-port (5173)
    Sidecar->>DevServer: Proxy to http://127.0.0.1:5173
    DevServer-->>Sidecar: HTTP 200 (Vite App HTML)
    Sidecar-->>Router: HTTP 200
    Router-->>Browser: HTTP 200
```

### Why a Sidecar Proxy?
1. **Unified In-Pod Ingress**: In Kubernetes, a Pod Service can only route to predefined static ports. Developers inside a workspace frequently start web servers on arbitrary ports (`3000`, `5173`, `8000`, `8080`, `9000`).
2. **Shared Loopback**: Because both containers share the Pod's network namespace, `workspace-proxy` can reach any process listening on `127.0.0.1:<port>`.
3. **Passive Activity Monitoring**: By having all traffic flow through `workspace-proxy`, the sidecar transparently captures all keystrokes, API calls, and file downloads to update `lastActivityTimestamp` without modifying OpenVSCode or user applications.

---

## 💾 Compute vs. Storage Lifecycle

Dev Spaces enforces a strict separation between ephemeral compute and persistent data:

| Lifecycle Action | Pod | Service | PVC & PV Storage | Database Record | Redis Route |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Create Workspace** | Created | Created | Provisioned | `running` | Created |
| **Suspend Workspace (Idle/Stop)** | **Deleted** | **Deleted** | **Preserved** | `suspended` | **Deleted** |
| **Resume Workspace (Start)** | **Recreated** | **Recreated** | **Reattached** | `running` | **Restored** |
| **Permanent Delete** | Deleted | Deleted | Deleted | Deleted | Deleted |

* **Suspension**: Reclaims CPU and RAM back to the Kubernetes cluster pool. Storage on NFS/Cloud Disk remains completely intact.
* **Resumption**: Takes under 3-5 seconds because the container image is already cached on the node and simply attaches to the existing PVC.

---

## 🔄 End-to-End Application Lifecycle & Concrete Walkthrough

Let's walk through an end-to-end scenario following developer **Alice** creating and using a workspace named **`py-data`**.

```mermaid
stateDiagram-v2
    [*] --> Creating: 1. User configures workspace in Frontend
    Creating --> Running: 2. K8s provisions PVC, Pod, Service & Redis route
    
    state Running {
        [*] --> WebIDE: User visits py-data.workspace.local
        WebIDE --> DevServer: User runs FastAPI on :8000
        DevServer --> WebIDE: User visits 8000.py-data.workspace.local
    }
    
    Running --> Suspended: 3. User inactive > 20m (Reaper deletes Pod/Service, preserves PVC)
    Suspended --> Running: 4. User clicks Start (Pod & Service recreated to same PVC)
    Suspended --> Deleted: 5. User clicks Delete (Pod, Service, PVC, Redis purged)
    Running --> Deleted: 5. User clicks Delete
    Deleted --> [*]
```

---

### Phase 1: Workspace Creation & K8s Allocation
1. **Frontend Action**: Alice logs in, opens the Workspace Builder, selects Python 3.11, adds `pandas` and `fastapi`, and names it `py-data`.
2. **Backend Gateway (`backend/`)**:
   - Validates that `pandas` and `fastapi` exist in `packages.db`.
   - Validates that the requested plan (`2 vCPU`, `4GiB RAM`, `10GiB Storage`) is valid.
   - Inserts row into `dev_spaces.db` (including `image`) with status `creating`.
   - Calls Workspace Manager: `POST http://workspace-manager:3000/workspaces` with `{ username, workspaceName, image, cpu, memory, gpu, ports, envVariables }`.
3. **Workspace Manager (`workspace_service/`)**:
   - `createPVC('workspace-py-data-pvc', 'workspaces')` $\rightarrow$ Requests 10Gi NFS volume.
   - `createPod('workspace-py-data-pod', ...)` $\rightarrow$ Applies the requested `image`, CPU/memory requests & limits, optional `nvidia.com/gpu` limit, env vars, and exposed ports to the `workspace` container:
     - `workspace`: e.g. `localhost:5000/openvscode-python-dev:latest` (mounts `/workspace`).
     - `proxy`: `workspace-proxy:latest` (listens on `:8080`).
   - `createService('workspace-py-data', ...)` $\rightarrow$ Maps `:3000` $\rightarrow$ `:8080`.
   - Waits until Pod status is `Running`.
   - Writes to Redis:
     ```json
     SET workspace:py-data '{"service":"workspace-py-data","namespace":"workspaces"}'
     ```
4. **Backend Gateway**: Updates database status to `running`. The Frontend UI updates to show the workspace as active.

---

### Phase 2: IDE Ingress & WebSocket Streaming
1. Alice navigates to `http://py-data.workspace.local` in her browser.
2. Ingress sends traffic to **[router-service](file:///home/ameya/projects/dev_spaces/router-service)** on port `8080`.
3. `hostParser.js` parses hostname: `workspace = "py-data"`, `targetPort = 3000`.
4. Router fetches Redis key `workspace:py-data` $\rightarrow$ `service = "workspace-py-data"`.
5. Router sets `req.headers["x-target-port"] = 3000` and proxies to `http://workspace-py-data.workspaces:3000`.
6. K8s Service forwards traffic to port `8080` on the Pod (**[workspace-proxy](file:///home/ameya/projects/dev_spaces/workspace-proxy)**).
7. `workspace-proxy` updates `lastActivityTimestamp = Date.now()` and proxies to `http://127.0.0.1:3000` (**OpenVSCode Server**).
8. VS Code loads inside Alice's browser. Interactive terminal WebSockets upgrade and stream data bidirectionally.

---

### Phase 3: Multi-Port Dev Server Forwarding
1. Inside the VS Code terminal, Alice writes `app.py` and runs:
   ```bash
   uvicorn app:app --port 8000 --host 0.0.0.0
   ```
2. Alice opens `http://8000.py-data.workspace.local` in a new browser tab.
3. Central Router parses: `workspace = "py-data"`, `targetPort = 8000`.
4. Router sets `x-target-port: 8000` and forwards to `http://workspace-py-data.workspaces:3000`.
5. Inside the Pod, `workspace-proxy` reads `x-target-port: 8000`, updates `lastActivityTimestamp`, and proxies to `http://127.0.0.1:8000`.
6. Alice receives her FastAPI JSON response directly in her browser.

---

### Phase 4: Inactivity Detection & Auto-Suspension
1. Alice closes her browser tabs and goes home.
2. Inside `workspace-proxy`, `lastActivityTimestamp` stops updating.
3. At the next 5-minute interval, the **Idle Reaper Cron** ([`idle-workspace.job.js`](file:///home/ameya/projects/dev_spaces/workspace_service/src/jobs/idle-workspace.job.js)) executes:
   - Scans Redis for all `workspace:*` keys.
   - For `workspace:py-data`, sends `GET http://workspace-py-data.workspaces:3000/lastactivity`.
   - Receives `{ "lastActivityTimestamp": 1772450000000 }`.
   - Computes: `Date.now() - 1772450000000 = 25 minutes` ($> 20\text{ min threshold}$).
4. Workspace Manager suspends the workspace:
   - Deletes Pod `workspace-py-data-pod` (releasing CPU and RAM).
   - Deletes Service `workspace-py-data`.
   - Deletes Redis key `workspace:py-data`.
   - **`workspace-py-data-pvc` remains untouched**.
   - Database record status becomes `suspended`.

---

### Phase 5: Instant Resumption
1. The next morning, Alice visits the dashboard and clicks **"Start"**.
2. **Backend** forwards `POST /workspaces/py-data/resume` to the **Workspace Manager**.
3. Workspace Manager:
   - Re-creates Pod `workspace-py-data-pod` mounting the existing `workspace-py-data-pvc` and applying the persisted container config (`image`, `cpu`, `memory`, `gpu`, `ports`, `env_variables`).
   - Re-creates Service `workspace-py-data`.
   - Restores Redis key `workspace:py-data`.
4. Within 3-5 seconds, Alice opens `http://py-data.workspace.local` and all her files, git branches, and workspace state are intact.

---

### Phase 6: Permanent Deletion
1. When the project is finished, Alice clicks **"Delete Workspace"**.
2. Workspace Manager deletes:
   - Pod `workspace-py-data-pod`.
   - Service `workspace-py-data`.
   - `PersistentVolumeClaim` `workspace-py-data-pvc` (Kubernetes NFS provisioner automatically purges the underlying PV).
   - Redis key `workspace:py-data`.
   - Database records in `dev_spaces.db`.

---

## 🚀 Local Setup & Development

### 1. Prerequisites
- **Node.js** (v20+ recommended)
- **Python** 3.11+
- **Docker & Docker Compose**
- **Kubernetes Cluster** (Minikube, Kind, or K3s)
- **Redis** running on `localhost:6379`

### 2. Local Kind Cluster & Registry (Optional)
Run [local-registry-with-kata.sh](file:///home/ameya/projects/dev_spaces/local-registry-with-kata.sh) to provision a local Kind cluster with `/dev/kvm` mounts and a local container registry accessible at `localhost:5000` (used for built OpenVSCode workspace images).

### 3. Local DNS Configuration
Add wildcard domain mappings to `/etc/hosts` for testing local routing:
```text
127.0.0.1 workspace.local
127.0.0.1 alice.workspace.local
127.0.0.1 5173.alice.workspace.local
127.0.0.1 8000.alice.workspace.local
127.0.0.1 py-data.workspace.local
127.0.0.1 8000.py-data.workspace.local
```

### 4. Running Services

#### A. Central Ingress Router
```bash
cd router-service
npm install
npm start
# Router listening on port 8080
```

#### B. Workspace Manager Service
```bash
cd workspace_service
npm install
npm run dev
# Workspace Manager listening on port 3000
```

#### C. Backend API Gateway
```bash
cd backend
npm install
npm run dev
# Backend running on port 4000
```

#### D. Frontend Web App
```bash
cd frontend
npm install
npm run dev
# Frontend accessible at http://localhost:5173
```

---

## ⚙️ Environment Variables Reference

### Backend Gateway (`backend/.env`)
| Variable | Default | Description |
|---|---|---|
| `PORT` | `4000` | HTTP port for the Express backend |
| `JWT_SECRET` | `dev_spaces_secret_key` | Secret used to sign user JWT authentication tokens |
| `WORKSPACE_MANAGER_URL` | `http://localhost:3000` | Address of the Kubernetes Workspace Manager microservice |
| `DB_PATH` | `./dev_spaces.db` | SQLite database filepath |

### Workspace Manager (`workspace_service/.env`)
| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | HTTP API port |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string for routing table |
| `WORKSPACE_NAMESPACE` | `workspaces` | Target Kubernetes namespace for user pods & PVCs |
| `WORKSPACE_IDLE_TIMEOUT_MINUTES` | `20` | Inactivity threshold before a workspace is suspended |
| `IDLE_CHECK_CRON` | `*/5 * * * *` | Schedule expression for the idle reaper job |

### Workspace Router (`router-service/.env`)
| Variable | Default | Description |
|---|---|---|
| `PORT` | `8080` | Router ingress listening port |
| `REDIS_URL` | `redis://localhost:6379` | Redis connection string |
| `DEFAULT_WORKSPACE_PORT` | `3000` | Default port to route to if no port prefix is present |

### Image Builder (`image_builder/.env`)
| Variable | Default | Description |
|---|---|---|
| `PORT` | `3000` | Monitoring API port |
| `REDIS_HOST` | `127.0.0.1` | Redis hostname for BullMQ queue |
| `REDIS_PORT` | `6379` | Redis port |
| `QUEUE_NAME` | `image-build-queue` | BullMQ queue name |
| `WORKER_CONCURRENCY` | `1` | Number of parallel Nix image builds |

---

## 📄 License
MIT © Dev Spaces Team
