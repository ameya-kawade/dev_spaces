# Workspace Manager Service

A lightweight, production-ready Node.js microservice responsible for orchestrating Kubernetes user workspaces (Pods, Services, PersistentVolumeClaims, and PersistentVolumes), managing their lifecycle, updating Redis routing mappings, and automatically suspending inactive workspaces via a periodic cron job.

---

## Architecture: Suspension vs. Permanent Deletion

This service maintains a strict distinction between **suspension** and **permanent deletion** of workspaces to preserve user storage when compute resources are inactive.

| Lifecycle State | Pod | Service | PVC | PV (Dynamic) | Database Record | Database Status | Redis Routing Entry |
| :--- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |
| **Create Workspace** | Created | Created | Created | Auto-Provisioned | Created | `running` | Created |
| **Suspend Workspace** | Deleted | Deleted | Preserved | Preserved | Preserved | `suspended` | Deleted |
| **Permanent Delete** | Deleted | Deleted | Deleted | Auto-Deleted | Deleted | N/A | Deleted |

- **Suspension**: Ephemeral compute resources (`Pod` and `Service`) are deleted to free up cluster resources. Storage (`PVC` and its dynamically provisioned `PV`) is preserved. The database status changes to `suspended` and the Redis routing mapping is removed. This allows users' data to persist so the workspace can be resumed later.
- **Permanent Deletion**: The compute resources (`Pod`, `Service`) and the storage claim (`PVC`) are deleted. The dynamically provisioned `PV` is automatically deleted by the Kubernetes NFS client provisioner. The SQLite database record and the Redis routing mapping are permanently deleted.

---

## Technology Stack

- **Node.js** (v26+) using **ES Modules** (`import` / `export`)
- **Express.js** for HTTP API Endpoints
- **Redis** for routing table mappings
- **SQLite3** for service-level metadata persistence
- **@kubernetes/client-node** for direct Kubernetes API interaction
- **Node-Cron** for running scheduled background idle checks

---

## Redis Routing Integration

The Workspace Manager connects to Redis to store active routing entries that a separate proxy/router service reads to direct external traffic.

- **Connection URL**: Defaults to `redis://redis:6379` (can be overridden via the `REDIS_URL` environment variable).
- **Key Format**: `workspace:<workspaceName>` (e.g. `workspace:my-vscode-workspace`).
- **Value Format**: A JSON string with properties `service` and `namespace`:
  ```json
  {
    "service": "workspace-my-vscode-workspace",
    "namespace": "workspaces"
  }
  ```
- **Redis CLI equivalent command**:
  ```bash
  SET workspace:my-vscode-workspace '{"service": "workspace-my-vscode-workspace", "namespace": "workspaces"}'
  ```

---

## Kubernetes Authentication

The application dynamically detects its running environment and selects the appropriate authentication method:

1. **Local Development (Kubeconfig)**:
   - When run outside of a cluster, the `@kubernetes/client-node` library loads the developer's default configuration via `kc.loadFromDefault()`.
   - This reads the user's `~/kube/config` and utilizes the active cluster context.
2. **In-Cluster Execution (ServiceAccount)**:
   - When deployed inside Kubernetes, the application detects standard in-cluster environment variables and loads the cluster credentials automatically via `kc.loadFromCluster()`.
   - This uses the token and CA certificate mounted at `/var/run/secrets/kubernetes.io/serviceaccount/` associated with the configured `ServiceAccount`.

---

## Local Setup & Development

### 1. Prerequisites
- **Node.js** (v18 or higher, Node v26 recommended)
- **Local Kubernetes Cluster** (e.g., Minikube, Kind, or Docker Desktop Kubernetes)
- **Local Redis** instance running on `127.0.0.1:6379` (or configured via `.env`)

### 2. Install Dependencies
```bash
npm install
```

### 3. Environment Configuration
Copy `.env.example` to `.env` and adjust the variables if necessary:
```bash
cp .env.example .env
```

### 4. Run the Service Locally
To run the server in development mode with automatic reload:
```bash
npm run dev
```

To run in production mode:
```bash
npm start
```

---

## Kubernetes Deployment

To deploy the Workspace Manager Service inside your Kubernetes cluster:

### 1. Ensure the namespace exists
```bash
kubectl create namespace workspaces-system
kubectl create namespace workspaces
```

### 2. Apply the templates
Place the core pod, service, and PVC templates in `/home/ameya/projects/dev_spaces/workspace_service/templates`.

### 3. Deploy the Workspace Manager Service
Apply the deployment and RBAC manifests:
```bash
kubectl apply -f k8s/workspace-manager.yaml
```

This manifest provisions:
- `ServiceAccount`: `workspace-manager-sa`
- `ClusterRole`: `workspace-manager-role` (with minimum permissions to manage pods, services, pvcs, and pvs)
- `ClusterRoleBinding`: `workspace-manager-rolebinding`
- `Deployment`: `workspace-manager` running the application container
- `Service`: `workspace-manager` exposing the HTTP API on port `3000`

---

## API Endpoints & Usage Examples

### 1. Create a Workspace
- **Endpoint**: `POST /workspaces`
- **Headers**: `Content-Type: application/json`
- **Request Body**:
  ```json
  {
    "username": "alice",
    "workspaceName": "my-vscode-workspace"
  }
  ```
- **Example `curl` Request**:
  ```bash
  curl -X POST http://localhost:3000/workspaces \
    -H "Content-Type: application/json" \
    -d '{"username": "alice", "workspaceName": "my-vscode-workspace"}'
  ```
- **Example Response (201 Created)**:
  ```json
  {
    "success": true,
    "message": "Workspace created successfully",
    "data": {
      "username": "alice",
      "workspaceName": "my-vscode-workspace",
      "podName": "workspace-my-vscode-workspace-pod",
      "serviceName": "workspace-my-vscode-workspace",
      "pvName": "workspace-my-vscode-workspace-pv",
      "pvcName": "workspace-my-vscode-workspace-pvc",
      "namespace": "workspaces",
      "status": "running"
    }
  }
  ```

### 2. Suspend a Workspace (Manual Override)
- **Endpoint**: `POST /workspaces/:workspaceName/suspend`
- **Requester Verification**: The request must pass `username` in the request body, as a query parameter (`?username=alice`), or via the `x-username` header to verify they own the workspace.
- **Example `curl` Request**:
  ```bash
  curl -X POST http://localhost:3000/workspaces/my-vscode-workspace/suspend \
    -H "Content-Type: application/json" \
    -d '{"username": "alice"}'
  ```
- **Example Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Workspace \"my-vscode-workspace\" suspended successfully"
  }
  ```

### 3. Permanently Delete a Workspace
- **Endpoint**: `DELETE /workspaces/:workspaceName`
- **Requester Verification**: The request must pass `username` in the request body, as a query parameter (`?username=alice`), or via the `x-username` header to verify they own the workspace.
- **Example `curl` Request**:
  ```bash
  curl -X DELETE http://localhost:3000/workspaces/my-vscode-workspace \
    -H "Content-Type: application/json" \
    -d '{"username": "alice"}'
  ```
- **Example Response (200 OK)**:
  ```json
  {
    "success": true,
    "message": "Workspace \"my-vscode-workspace\" permanently deleted successfully"
  }
  ```
