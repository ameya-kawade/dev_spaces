# Task: Build a Simple Kubernetes Workspace Manager Service

Build a **Workspace Manager Service** for a GitHub Codespaces-like project. The service will run inside a Kubernetes cluster and will be responsible for creating, suspending, permanently deleting, and monitoring user workspaces.

The implementation should be intentionally simple and focused only on the initial MVP requirements described below. Do not add unnecessary abstractions, enterprise patterns, complex architecture, message queues, event-driven systems, Kubernetes Operators, CRDs, or other features that are not explicitly requested.

The project already has Redis provisioned and available at:

```text
redis://redis:6379
```

The attached Kubernetes YAML manifests must be used as the authoritative templates for creating workspace resources:

- `pod.yaml`
- `workspace-svc.yml`
- `pv.yaml`
- `pvc.yml`

Preserve the fundamental architecture, container structure, networking, storage model, image names, volume mounts, ports, selectors, and NFS configuration defined in these files. Dynamically replace only workspace-specific values such as usernames, resource names, labels, namespaces, and storage resource references.

---

# 1. Technology Stack

Use the following technologies:

- Node.js
- Express.js
- JavaScript only, not TypeScript
- ES Modules syntax using `import` and `export`
- Official Kubernetes JavaScript client: `@kubernetes/client-node`
- Redis
- SQLite for simulating the application's main database
- `node-cron` or another lightweight cron library for idle workspace checks

Keep dependencies minimal.

---

# 2. Core Responsibilities

The Workspace Manager Service currently has four primary responsibilities:

1. Create a workspace through an HTTP endpoint.
2. Periodically detect idle workspaces.
3. Suspend idle workspaces by deleting only their ephemeral compute resources.
4. Permanently delete a workspace and all of its Kubernetes resources through a reusable deletion function.

The distinction between **suspending** and **permanently deleting** a workspace is critical.

## Suspending a workspace

When a workspace becomes idle:

- Delete the Pod.
- Delete the Service.
- Do NOT delete the PersistentVolumeClaim.
- Do NOT delete the PersistentVolume.
- Do NOT delete the workspace record from the database.
- Update the workspace status in the database to `suspended`.
- Remove the workspace's routing entry from Redis.

The workspace storage and database metadata must remain available so that workspace resumption can be implemented later.

## Permanently deleting a workspace

When a workspace is permanently deleted:

- Delete the Pod if it exists.
- Delete the Service if it exists.
- Delete the PersistentVolumeClaim.
- Delete the PersistentVolume.
- Delete the Redis routing entry.
- Delete the workspace record from the database.

Keep these two lifecycle operations clearly separated in the code.

---

# 3. Workspace Creation Endpoint

Create the following endpoint:

```text
POST /workspaces
```

The endpoint should receive metadata such as:

```json
{
  "username": "alice",
  "workspaceName": "my-workspace"
}
```

You may add only the minimum additional fields genuinely required for creating the workspace.

When this endpoint is called, perform the following operations:

1. Validate the request body.
2. Generate unique and valid Kubernetes resource names.
3. Determine the namespace allocated to the workspace.
4. Create a PersistentVolume based on the attached `pv.yaml` template.
5. Create a PersistentVolumeClaim based on the attached `pvc.yml` template.
6. Create a Pod based on the attached `pod.yaml` template.
7. Create a Service based on the attached `workspace-svc.yml` template.
8. Wait until the Pod reaches the `Running` state.
9. Insert the complete workspace details into the `owned_workspaces` SQLite table with status `running`.
10. Add the workspace routing entry to Redis using the exact format defined in the Redis Integration section.
11. Return the created workspace information to the client.

Use the attached Kubernetes manifests as templates instead of inventing a completely different workspace architecture.

---

# 4. Kubernetes Resource Templates

Use the following architecture from the attached YAML files.

## PersistentVolume template

The attached `pv.yaml` uses the following fundamental configuration:

```yaml
apiVersion: v1
kind: PersistentVolume
metadata:
  name: nfs-pv
spec:
  capacity:
    storage: 5Gi
  accessModes:
    - ReadWriteMany
  nfs:
    server: nfs
    path: /
  persistentVolumeReclaimPolicy: Retain
```

Use this as the base template.

Generate a unique PV name for each workspace, for example:

```text
workspace-alice-pv
```

Preserve:

- NFS server: `nfs`
- NFS path: `/`
- `ReadWriteMany` access mode
- `Retain` reclaim policy
- 5Gi capacity unless made configurable

Important: PersistentVolumes are cluster-scoped Kubernetes resources. Do not add or depend on a namespace for a PV.

---

## PersistentVolumeClaim template

The attached `pvc.yml` uses this architecture:

```yaml
apiVersion: v1
kind: PersistentVolumeClaim
metadata:
  name: workspace-pvc
  namespace: workspaces
spec:
  storageClassName: ""
  accessModes:
    - ReadWriteMany
  resources:
    requests:
      storage: 1Gi
```

Generate a unique PVC name for each workspace, for example:

```text
workspace-alice-pvc
```

The PVC must be created in the same namespace as the workspace Pod.

The Pod's volume configuration must dynamically reference this generated PVC name.

If required to guarantee that each dynamically created PVC binds to its corresponding dynamically created PV, explicitly associate them using the appropriate Kubernetes PV/PVC binding mechanism rather than allowing unrelated workspaces to accidentally bind to each other's volumes.

Keep this implementation straightforward.

---

## Pod template

The attached `pod.yaml` defines a Pod with two containers:

1. `workspace`
2. `proxy`

Preserve this architecture.

The base structure is:

```yaml
apiVersion: v1
kind: Pod
metadata:
  name: alice-workspacepod
  namespace: workspaces
  labels:
    type: workspace-alice

spec:
  containers:

    - name: workspace
      image: localhost:5000/openvscode-python-dev:latest
      imagePullPolicy: IfNotPresent
      ports:
        - containerPort: 3000
      volumeMounts:
        - name: workspace-volume
          mountPath: /workspace
          readOnly: false

    - name: proxy
      image: localhost:5000/workspace-proxy:latest
      imagePullPolicy: IfNotPresent
      ports:
        - containerPort: 8080

  volumes:
    - name: workspace-volume
      persistentVolumeClaim:
        claimName: workspace-pvc
```

Generate workspace-specific values dynamically.

For example:

```text
Pod name: alice-workspacepod
Label: type=workspace-alice
PVC name: workspace-alice-pvc
Namespace: workspaces
```

Preserve the following container configuration.

### Workspace container

```text
Name: workspace
Image: localhost:5000/openvscode-python-dev:latest
Container port: 3000
Volume mount path: /workspace
```

### Proxy sidecar container

```text
Name: proxy
Image: localhost:5000/workspace-proxy:latest
Container port: 8080
```

The generated Pod must mount the workspace-specific PVC at:

```text
/workspace
```

The proxy sidecar exposes the workspace and provides the `/lastactivity` endpoint used by the idle-workspace checker.

---

## Service template

The attached `workspace-svc.yml` follows this architecture:

```yaml
apiVersion: v1
kind: Service
metadata:
  name: workspace-alice
  namespace: workspaces

spec:
  selector:
    type: workspace-alice
  ports:
    - port: 3000
      targetPort: 8080
```

Generate the Service dynamically for each workspace.

The Service selector must exactly match the corresponding workspace Pod label.

For example:

```text
Pod label:
type=workspace-alice

Service selector:
type=workspace-alice
```

Preserve:

```text
Service port: 3000
Target port: 8080
```

Use the default `ClusterIP` Service type.

Do not create:

- Ingress
- Gateway
- LoadBalancer Service
- NodePort Service

A separate routing service will handle external workspace routing.

---

# 5. Redis Integration

Redis is already provisioned.

Do not create or deploy another Redis instance.

Connect directly using:

```text
redis://redis:6379
```

The Redis routing key must use this exact format:

```text
workspace:<username>
```

For example, for the user `alice`:

```text
workspace:alice
```

The Redis value must use this exact JSON structure:

```json
{
  "service": "workspace-alice",
  "namespace": "workspaces"
}
```

The equivalent Redis command is:

```text
SET workspace:alice '{"service": "workspace-alice", "namespace": "workspaces"}'
```

This format is important because a separate router service will read these Redis entries to determine which Kubernetes Service should receive incoming workspace traffic.

Do not use alternative property names such as:

```text
serviceName
workspaceService
service_name
```

Use exactly:

```text
service
namespace
```

For example, when creating a workspace for `alice`, the application should perform logic equivalent to:

```js
await redisClient.set(
  "workspace:alice",
  JSON.stringify({
    service: "workspace-alice",
    namespace: "workspaces"
  })
);
```

For now, assume each user can have only one active workspace because the Redis key format is:

```text
workspace:<username>
```

Do not add Redis deployment YAML or Redis provisioning logic.

The application may allow overriding the Redis URL through an environment variable, but its default value must be:

```text
redis://redis:6379
```

---

# 6. SQLite Database

Use SQLite as a temporary simulation of the actual application database.

Create an `owned_workspaces` table containing all Kubernetes resource metadata required to manage the workspace throughout its lifecycle.

Use a schema similar to:

```sql
CREATE TABLE IF NOT EXISTS owned_workspaces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    username TEXT NOT NULL UNIQUE,
    workspace_name TEXT NOT NULL,
    pod_name TEXT NOT NULL,
    service_name TEXT NOT NULL,
    pv_name TEXT NOT NULL,
    pvc_name TEXT NOT NULL,
    namespace TEXT NOT NULL,
    status TEXT NOT NULL,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
);
```

The following Kubernetes resource metadata must be stored:

- Pod name
- Service name
- PV name
- PVC name
- Namespace
- Workspace status

The database is the source of truth for the workspace's Kubernetes resource names and lifecycle status.

The workspace status should initially be:

```text
running
```

When an idle workspace is suspended, update it to:

```text
suspended
```

Create a small database module exposing simple functions such as:

```js
createWorkspaceRecord(workspace)

getWorkspaceByUsername(username)

updateWorkspaceStatus(username, status)

deleteWorkspaceRecord(username)
```

Do not introduce an ORM.

Use a simple SQLite library directly.

---

# 7. Workspace Creation Consistency

Do not insert the Redis mapping or final database record before the required Kubernetes resources have been successfully created.

The expected creation sequence is:

```text
PV
 ↓
PVC
 ↓
Pod
 ↓
Service
 ↓
Wait for Pod Running
 ↓
Database record with status "running"
 ↓
Redis routing entry
```

The final Redis entry should be equivalent to:

```text
SET workspace:alice '{"service": "workspace-alice", "namespace": "workspaces"}'
```

If workspace creation partially fails, perform simple cleanup where practical.

For example:

- If PV creation succeeds but PVC creation fails, delete the newly created PV.
- If PVC creation succeeds but Pod creation fails, delete the newly created PVC and PV.
- If Pod creation succeeds but Service creation fails, delete the Pod, PVC, and PV.

If the database record is successfully created but adding the Redis mapping fails, handle the error clearly and avoid silently reporting complete success.

This cleanup behavior applies only when a brand-new workspace creation operation fails.

Do not confuse failed-creation cleanup with idle-workspace suspension.

Do not implement complex distributed transactions, finalizers, reconciliation loops, or retry queues.

---

# 8. Idle Workspace Monitoring Cron Job

Implement an internal cron job inside the Workspace Manager Service.

The cron job should periodically identify idle workspaces and **suspend them**.

The default idle timeout is:

```text
20 minutes
```

Use an environment variable:

```text
WORKSPACE_IDLE_TIMEOUT_MINUTES=20
```

Make the cron schedule configurable:

```text
IDLE_CHECK_CRON=*/5 * * * *
```

On every cron execution:

1. Fetch all Redis keys matching:

```text
workspace:*
```

2. For each Redis key:
   - Read the Redis value.
   - Parse the stored workspace metadata.
   - Extract:
     - `service`
     - `namespace`

3. Extract the username from the Redis key.

For example:

```text
Redis key:
workspace:alice

Username:
alice
```

4. Construct the internal Kubernetes Service URL:

```text
http://<service>.<namespace>.svc.cluster.local:3000/lastactivity
```

For example:

```text
http://workspace-alice.workspaces.svc.cluster.local:3000/lastactivity
```

5. Make an HTTP GET request to:

```text
/lastactivity
```

6. Assume the proxy sidecar returns:

```json
{
  "lastActivityTimestamp": 1720000000000
}
```

The timestamp represents the timestamp of the latest WebSocket activity/event.

7. Calculate:

```text
currentTime - lastActivityTimestamp
```

8. If the difference is greater than the configured idle timeout, call:

```js
await suspendWorkspace(username);
```

The cron job must not directly contain Kubernetes deletion logic.

Process each workspace independently so that a failure while checking one workspace does not stop processing the others.

Use a reasonable HTTP timeout.

If `/lastactivity` fails or times out:

- Log the error.
- Skip that workspace.
- Do not automatically suspend or permanently delete it.

Prefer Redis `SCAN` over the blocking `KEYS` command if it can be implemented simply.

---

# 9. Workspace Suspension Function

Create a dedicated reusable function:

```js
async function suspendWorkspace(username) {
  // suspension logic
}
```

This function represents temporary workspace suspension caused by idleness.

Perform these steps:

1. Query `owned_workspaces` by username.

2. If no workspace exists:
   - Return a clear result.
   - Do not attempt Kubernetes deletion.

3. Retrieve:
   - Pod name
   - Service name
   - Namespace

4. Delete the Kubernetes Service.

5. Delete the Kubernetes Pod.

6. Do NOT delete the PersistentVolumeClaim.

7. Do NOT delete the PersistentVolume.

8. Do NOT delete the SQLite database record.

9. Update the workspace status in SQLite to:

```text
suspended
```

10. Remove the Redis routing key:

```text
workspace:<username>
```

For example:

```text
DEL workspace:alice
```

This is necessary because the workspace's Pod and Service no longer exist and the router service must not route traffic to a suspended workspace.

The most important rule is:

```text
SUSPEND =
    delete Pod
    + delete Service
    + update DB status to "suspended"
    + remove Redis routing entry
```

Do not delete:

```text
PV
PVC
Database record
```

The desired state after successfully suspending `alice` should be:

```text
Pod:
Deleted

Service:
Deleted

PV:
Preserved

PVC:
Preserved

Database record:
Preserved

Database status:
suspended

Redis key workspace:alice:
Deleted
```

Treat Kubernetes `404 Not Found` responses as successful/idempotent behavior.

The function should be safely callable multiple times without causing unexpected failures.

Only mark the database status as `suspended` and remove the Redis entry after the Pod and Service deletion operations have succeeded or returned `404 Not Found`.

If deletion fails because of another Kubernetes API error, log the error and do not falsely mark the workspace as successfully suspended.

---

# 10. Permanent Workspace Deletion Function

Create a separate reusable function:

```js
async function deleteWorkspace(username) {
  // permanent deletion logic
}
```

This function represents permanent deletion of the workspace.

Perform the following steps:

1. Query the `owned_workspaces` SQLite table using the username.

2. Check whether the user owns an existing workspace.

3. If no workspace exists:
   - Return a clear result indicating that no workspace was found.
   - Do not attempt Kubernetes deletion.

4. If the workspace exists, retrieve:

```text
podName
serviceName
pvName
pvcName
namespace
```

5. Delete the Kubernetes Service if it exists.

6. Delete the Kubernetes Pod if it exists.

7. Delete the Kubernetes PVC.

8. Delete the Kubernetes PV.

9. Delete the Redis routing key:

```text
workspace:<username>
```

For example:

```text
DEL workspace:alice
```

10. Delete the corresponding SQLite database record.

11. Return a clear success result.

The most important rule is:

```text
PERMANENT DELETE =
    Pod
    + Service
    + PVC
    + PV
    + Redis routing entry
    + DB record
```

Treat Kubernetes `404 Not Found` responses during deletion as successful/idempotent behavior.

This function must also work for an already suspended workspace.

For a suspended workspace:

- The Pod may already be absent.
- The Service may already be absent.
- The Redis routing key may already be absent.
- The PV should still exist.
- The PVC should still exist.
- The database record should still exist.

Therefore, treat missing Pod, Service, or Redis entries as acceptable and continue with permanent deletion of the remaining resources.

If Kubernetes resource deletion fails for a reason other than `404`, do not prematurely delete the database record because it contains the metadata required to retry cleanup.

Keep the implementation simple.

Do not implement:

- Distributed transactions
- Finalizers
- Reconciliation loops
- Retry queues
- Kubernetes Operators

---

# 11. Kubernetes Authentication

The Workspace Manager must support both local development and in-cluster deployment.

## Local development

When running locally, use the developer's kubeconfig:

```js
kc.loadFromDefault();
```

This usually loads:

```text
~/.kube/config
```

## Running inside Kubernetes

When deployed inside the Kubernetes cluster, use the mounted ServiceAccount credentials:

```js
kc.loadFromCluster();
```

Automatically determine which configuration to use based on the environment.

A simple approach is:

```text
If running inside Kubernetes:
    use loadFromCluster()
Otherwise:
    use loadFromDefault()
```

Do not hardcode:

- ServiceAccount tokens
- Kubernetes API server URLs
- Certificates
- Credentials

---

# 12. Kubernetes ServiceAccount and RBAC

Provide Kubernetes manifests for deploying the Workspace Manager Service.

Include:

- ServiceAccount
- Role or ClusterRole as appropriate
- RoleBinding or ClusterRoleBinding as appropriate
- Deployment
- Service for exposing the Workspace Manager API inside the cluster

The ServiceAccount requires permissions to manage the following resources.

## Pods

```text
create
get
list
watch
delete
```

## Services

```text
create
get
delete
```

## PersistentVolumeClaims

```text
create
get
delete
```

## PersistentVolumes

```text
create
get
delete
```

Important: PersistentVolumes are cluster-scoped resources. Therefore, if the Workspace Manager dynamically creates and deletes PVs, account for the fact that namespaced `Role` permissions alone cannot grant access to PVs.

Use the minimum necessary RBAC permissions.

Do not use:

```text
cluster-admin
```

---

# 13. Suggested Project Structure

Use a simple structure similar to:

```text
workspace-manager/
├── src/
│   ├── app.js
│   ├── config/
│   │   ├── kubernetes.js
│   │   └── redis.js
│   ├── db/
│   │   └── database.js
│   ├── routes/
│   │   └── workspace.routes.js
│   ├── services/
│   │   ├── workspace.service.js
│   │   └── kubernetes.service.js
│   └── jobs/
│       └── idle-workspace.job.js
├── templates/
│   ├── pod.yaml
│   ├── workspace-svc.yml
│   ├── pv.yaml
│   └── pvc.yml
├── k8s/
│   └── workspace-manager.yaml
├── .env.example
├── package.json
└── README.md
```

Do not add more architectural layers unless genuinely necessary.

---

# 14. Error Handling and Logging

Use straightforward `try/catch` error handling.

Requirements:

- Return appropriate HTTP status codes.
- Return JSON error responses.
- Log important lifecycle events.
- Log workspace creation.
- Log workspace suspension.
- Log permanent workspace deletion.
- Log idle-workspace detection.
- Log Kubernetes API errors with useful context.
- Log Redis errors.
- Log `/lastactivity` HTTP failures.

`console.log`, `console.warn`, and `console.error` are acceptable.

Do not add a complex logging framework.

Never expose sensitive Kubernetes credentials or ServiceAccount tokens in logs or HTTP responses.

---

# 15. Configuration

Provide a `.env.example` containing:

```env
PORT=3000

REDIS_URL=redis://redis:6379

WORKSPACE_NAMESPACE=workspaces

WORKSPACE_IDLE_TIMEOUT_MINUTES=20
IDLE_CHECK_CRON=*/5 * * * *

SQLITE_DB_PATH=./workspace-manager.db
```

The following values should come from the attached workspace templates unless there is a strong reason to make them configurable:

```text
Workspace image:
localhost:5000/openvscode-python-dev:latest

Proxy image:
localhost:5000/workspace-proxy:latest

Workspace container port:
3000

Proxy container port:
8080

Service port:
3000

NFS server:
nfs

NFS path:
/

PV capacity:
5Gi

PVC requested storage:
1Gi
```

Do not create a new Redis deployment.

---

# 16. Lifecycle State Summary

Implement the following lifecycle behavior exactly.

| Operation | Pod | Service | PVC | PV | DB Record | DB Status | Redis Entry |
|---|---|---|---|---|---|---|---|
| Create workspace | Create | Create | Create | Create | Create | `running` | Create |
| Suspend idle workspace | Delete | Delete | Keep | Keep | Keep | `suspended` | Delete |
| Permanently delete workspace | Delete | Delete | Delete | Delete | Delete | N/A | Delete |

For a running workspace belonging to `alice`, Redis should contain:

```text
SET workspace:alice '{"service": "workspace-alice", "namespace": "workspaces"}'
```

After `alice`'s workspace becomes idle and is successfully suspended:

```text
Pod: deleted
Service: deleted
PVC: preserved
PV: preserved
DB record: preserved
DB status: suspended
Redis key workspace:alice: deleted
```

---

# 17. Implementation Constraints

Follow these constraints strictly:

- Use JavaScript, not TypeScript.
- Use ES Modules.
- Use Express.js.
- Use `@kubernetes/client-node`.
- Use the already provisioned Redis instance at `redis://redis:6379`.
- Use exactly `service` and `namespace` as the property names in Redis values.
- Use SQLite only as a temporary simulated database.
- Use the attached Kubernetes YAML manifests as templates.
- Preserve the two-container Pod architecture.
- Preserve the workspace PVC mount at `/workspace`.
- Preserve the proxy sidecar architecture.
- Keep suspension and permanent deletion as separate operations.
- Suspending must never delete the PV or PVC.
- Suspending must update the database status to `suspended`.
- Suspending must remove the Redis routing entry.
- Permanent deletion must delete the PV and PVC.
- Store PV and PVC names in the database.
- Keep the implementation simple and readable.
- Prefer functions over unnecessary classes.
- Do not use an ORM.
- Do not use a message queue.
- Do not use Kafka.
- Do not use RabbitMQ.
- Do not use Kubernetes Operators or CRDs.
- Do not use Helm.
- Do not use Istio.
- Do not add authentication yet.
- Do not add a frontend.
- Do not add unnecessary abstractions.
- Do not overengineer for hypothetical future scale.
- Add concise comments only where they improve understanding.

---

# 18. Expected Output

Generate the complete runnable project, including:

1. `package.json`
2. Express application setup
3. Workspace creation endpoint
4. Kubernetes client configuration
5. Kubernetes PV creation logic based on the attached `pv.yaml`
6. Kubernetes PVC creation logic based on the attached `pvc.yml`
7. Kubernetes Pod creation logic based on the attached `pod.yaml`
8. Kubernetes Service creation logic based on the attached `workspace-svc.yml`
9. Logic for waiting until the workspace Pod is running
10. Redis client setup
11. Redis workspace routing operations using the exact required format
12. SQLite initialization and CRUD functions
13. Reusable `suspendWorkspace()` function
14. Reusable `deleteWorkspace()` function
15. Idle workspace monitoring cron job
16. `.env.example`
17. Kubernetes ServiceAccount and RBAC YAML
18. Kubernetes Deployment manifest
19. README containing:
    - Local setup instructions
    - Redis connection details
    - Exact Redis key/value routing format
    - How local kubeconfig authentication works
    - How in-cluster ServiceAccount authentication works
    - How to run the service locally
    - How to deploy it to Kubernetes
    - Example `curl` request for creating a workspace
    - Explanation of workspace suspension versus permanent deletion

Generate every required file with complete code.

Do not provide pseudocode or incomplete placeholders for core functionality.

Before generating the implementation:

1. Inspect all four attached Kubernetes YAML templates.
2. Briefly state any important assumptions.
3. Then generate the complete project file by file.

The primary goal is a clean, functional MVP that can later be extended with workspace resumption, authentication, multiple workspaces per user, improved lifecycle management, and production-grade persistence.