import type { Workspace, WorkspaceTemplate, WorkspaceEvent } from '../../types';
import { packageCatalog } from './packagesData';

// Helper to get packages from catalog by ID
const getPkg = (id: string, version?: string) => {
  const p = packageCatalog.find(x => x.id === id);
  if (!p) return null;
  const v = version ? (p.versions.find(x => x.value === version) || p.versions[0]) : p.versions[0];
  return {
    id: p.id,
    name: p.name,
    packageName: v.backendPackageId,
    version: v.label,
    category: p.category,
    description: p.description,
    icon: p.icon
  };
};

export const INITIAL_TEMPLATES: WorkspaceTemplate[] = [
  {
    id: "template-node",
    name: "Node.js Development",
    description: "A pre-configured environment for building Node.js applications, includes npm, pnpm, and common utilities.",
    packages: [
      getPkg("nodejs", "22")!,
      getPkg("npm")!,
      getPkg("pnpm", "9")!,
      getPkg("git")!,
      getPkg("curl")!,
      getPkg("jq")!
    ],
    resources: { cpu: "2", memory: "4" },
    lastUpdated: "2026-07-10T14:30:00Z",
    icon: "Cpu"
  },
  {
    id: "template-python",
    name: "Python Development",
    description: "Equipped with Python 3.12, pipx, and the blazing fast uv package manager.",
    packages: [
      getPkg("python", "3.12")!,
      getPkg("uv")!,
      getPkg("pipx")!,
      getPkg("git")!,
      getPkg("curl")!
    ],
    resources: { cpu: "2", memory: "4" },
    lastUpdated: "2026-07-12T09:15:00Z",
    icon: "Terminal"
  },
  {
    id: "template-fullstack",
    name: "Full-Stack TypeScript",
    description: "Optimized for full-stack React and Node apps. Includes Node, pnpm, PostgreSQL client, and Redis CLI.",
    packages: [
      getPkg("nodejs", "22")!,
      getPkg("pnpm", "9")!,
      getPkg("typescript")!,
      getPkg("postgresql-client")!,
      getPkg("redis-cli")!,
      getPkg("git")!
    ],
    resources: { cpu: "4", memory: "8" },
    lastUpdated: "2026-07-14T18:00:00Z",
    icon: "Layers"
  },
  {
    id: "template-devops",
    name: "DevOps Toolkit",
    description: "Container development and infrastructure toolset. Includes Docker CLI, kubectl, Helm, Terraform, and k9s.",
    packages: [
      getPkg("docker-cli")!,
      getPkg("kubectl", "1.31")!,
      getPkg("helm")!,
      getPkg("terraform", "1.9")!,
      getPkg("ansible")!,
      getPkg("aws-cli")!,
      getPkg("git")!,
      getPkg("jq")!,
      getPkg("yq")!,
      getPkg("k9s")!
    ],
    resources: { cpu: "4", memory: "8" },
    lastUpdated: "2026-07-15T01:20:00Z",
    icon: "Cloud"
  },
  {
    id: "template-media",
    name: "Media Processing",
    description: "Equipped for video/audio encoding and image conversions. Includes FFmpeg and ImageMagick.",
    packages: [
      getPkg("python", "3.12")!,
      getPkg("ffmpeg", "7.1")!,
      getPkg("imagemagick")!,
      getPkg("git")!,
      getPkg("curl")!
    ],
    resources: { cpu: "4", memory: "8" },
    lastUpdated: "2026-07-08T10:00:00Z",
    icon: "Play"
  },
  {
    id: "template-minimal",
    name: "Minimal Linux",
    description: "A barebones Linux environment with Git, curl, and basic editing utilities.",
    packages: [
      getPkg("git")!,
      getPkg("curl")!,
      getPkg("wget")!,
      getPkg("neovim")!,
      getPkg("htop")!
    ],
    resources: { cpu: "1", memory: "2" },
    lastUpdated: "2026-06-20T12:00:00Z",
    icon: "Terminal"
  }
];

export const INITIAL_WORKSPACES: Workspace[] = [
  {
    id: "ws-python-api",
    name: "fastapi-backend",
    description: "Main development workspace for the Python API services.",
    tags: ["python", "api", "backend"],
    status: "running",
    repository: {
      url: "https://github.com/cloud-platform/fastapi-backend.git",
      branch: "main",
      name: "fastapi-backend",
      owner: "cloud-platform",
      visibility: "private"
    },
    environment: {
      base: "python",
      packages: [
        getPkg("python", "3.12")!,
        getPkg("uv")!,
        getPkg("postgresql-client")!,
        getPkg("git")!,
        getPkg("curl")!,
        getPkg("ripgrep")!
      ]
    },
    resources: {
      cpu: "2",
      memory: "4Gi",
      gpu: null
    },
    storage: {
      persistent: true,
      size: "20Gi"
    },
    environmentVariables: [
      { key: "DATABASE_URL", value: "postgresql://db.local:5432/main", isSecret: true },
      { key: "PORT", value: "8000" },
      { key: "DEBUG", value: "true" }
    ],
    ports: [
      { port: 8000, name: "FastAPI", protocol: "http", visibility: "private", url: "https://8000.ws-python-api.workspace.example.com", status: "active" },
      { port: 5432, name: "DB Proxy", protocol: "tcp", visibility: "private", status: "inactive" }
    ],
    lifecycle: {
      autoStopAfter: "30m"
    },
    createdAt: "2026-07-01T10:00:00Z",
    lastActiveAt: "2026-07-15T11:00:00Z",
    nodeInfo: "gke-cluster-pool-1-a7b2",
    uptime: "2h 45m"
  },
  {
    id: "ws-react-dashboard",
    name: "admin-dashboard",
    description: "Sleek frontend dashboard console.",
    tags: ["node", "react", "dashboard"],
    status: "running",
    repository: {
      url: "https://github.com/cloud-platform/admin-dashboard.git",
      branch: "dev",
      name: "admin-dashboard",
      owner: "cloud-platform",
      visibility: "public"
    },
    environment: {
      base: "nodejs",
      packages: [
        getPkg("nodejs", "22")!,
        getPkg("pnpm", "9")!,
        getPkg("typescript")!,
        getPkg("git")!,
        getPkg("curl")!,
        getPkg("jq")!
      ]
    },
    resources: {
      cpu: "2",
      memory: "4Gi",
      gpu: null
    },
    storage: {
      persistent: true,
      size: "15Gi"
    },
    environmentVariables: [
      { key: "VITE_API_URL", value: "https://api.staging.example.com" },
      { key: "NODE_ENV", value: "development" }
    ],
    ports: [
      { port: 5173, name: "Vite Dev Server", protocol: "http", visibility: "authenticated", url: "https://5173.ws-react-dashboard.workspace.example.com", status: "active" }
    ],
    lifecycle: {
      autoStopAfter: "1h"
    },
    createdAt: "2026-07-02T12:00:00Z",
    lastActiveAt: "2026-07-15T10:50:00Z",
    nodeInfo: "gke-cluster-pool-1-f8e9",
    uptime: "1h 12m"
  },
  {
    id: "ws-rust-parser",
    name: "rust-log-parser",
    description: "High performance parser utility written in Rust.",
    tags: ["rust", "parser", "utility"],
    status: "stopped",
    repository: {
      url: "https://github.com/cloud-platform/rust-log-parser.git",
      branch: "main",
      name: "rust-log-parser",
      owner: "cloud-platform",
      visibility: "private"
    },
    environment: {
      base: "rust",
      packages: [
        getPkg("rust", "1.82")!,
        getPkg("gcc")!,
        getPkg("cmake")!,
        getPkg("git")!,
        getPkg("bat")!,
        getPkg("fzf")!
      ]
    },
    resources: {
      cpu: "4",
      memory: "8Gi",
      gpu: null
    },
    storage: {
      persistent: true,
      size: "30Gi"
    },
    environmentVariables: [
      { key: "RUST_BACKTRACE", value: "1" }
    ],
    ports: [],
    lifecycle: {
      autoStopAfter: "15m"
    },
    createdAt: "2026-07-05T08:00:00Z",
    lastActiveAt: "2026-07-14T17:30:00Z"
  },
  {
    id: "ws-failed-gpu",
    name: "cuda-ml-training",
    description: "Workspace to train deep learning models.",
    tags: ["cuda", "ml", "failed"],
    status: "failed",
    repository: {
      url: "https://github.com/cloud-platform/ml-sandbox.git",
      branch: "main",
      name: "ml-sandbox",
      owner: "cloud-platform",
      visibility: "private"
    },
    environment: {
      base: "python",
      packages: [
        getPkg("python", "3.12")!,
        getPkg("cuda-toolkit")!,
        getPkg("jupyterlab")!,
        getPkg("git")!
      ]
    },
    resources: {
      cpu: "4",
      memory: "8Gi",
      gpu: { type: "nvidia-a10g", count: 1 }
    },
    storage: {
      persistent: true,
      size: "50Gi"
    },
    environmentVariables: [
      { key: "CUDA_VISIBLE_DEVICES", value: "0" }
    ],
    ports: [
      { port: 8888, name: "Jupyter", protocol: "http", visibility: "private", status: "inactive" }
    ],
    lifecycle: {
      autoStopAfter: "2h"
    },
    createdAt: "2026-07-15T09:00:00Z",
    lastActiveAt: "2026-07-15T09:05:00Z"
  },
  {
    id: "ws-legacy-java",
    name: "legacy-billing-app",
    description: "Enterprise billing app backend.",
    tags: ["java", "billing"],
    status: "stopped",
    repository: {
      url: "https://github.com/cloud-platform/billing-service.git",
      branch: "master",
      name: "billing-service",
      owner: "cloud-platform",
      visibility: "private"
    },
    environment: {
      base: "java",
      packages: [
        getPkg("java")!,
        getPkg("maven")!,
        getPkg("git")!,
        getPkg("curl")!
      ]
    },
    resources: {
      cpu: "2",
      memory: "4Gi",
      gpu: null
    },
    storage: {
      persistent: true,
      size: "20Gi"
    },
    environmentVariables: [],
    ports: [
      { port: 8080, name: "Spring Boot", protocol: "http", visibility: "private", status: "inactive" }
    ],
    lifecycle: {
      autoStopAfter: "30m"
    },
    createdAt: "2026-07-06T11:00:00Z",
    lastActiveAt: "2026-07-13T16:00:00Z"
  },
  {
    id: "ws-devops-toolkit",
    name: "cluster-management",
    description: "GitOps deployment dashboard control shell.",
    tags: ["devops", "k8s", "terraform"],
    status: "running",
    environment: {
      base: "minimal-linux",
      packages: [
        getPkg("kubectl", "1.31")!,
        getPkg("helm")!,
        getPkg("terraform", "1.9")!,
        getPkg("aws-cli")!,
        getPkg("git")!,
        getPkg("jq")!,
        getPkg("k9s")!
      ]
    },
    resources: {
      cpu: "2",
      memory: "4Gi",
      gpu: null
    },
    storage: {
      persistent: true,
      size: "10Gi"
    },
    environmentVariables: [
      { key: "AWS_DEFAULT_REGION", value: "us-east-1" }
    ],
    ports: [],
    lifecycle: {
      autoStopAfter: "1h"
    },
    createdAt: "2026-07-15T04:00:00Z",
    lastActiveAt: "2026-07-15T11:20:00Z",
    nodeInfo: "gke-cluster-pool-2-b1c4",
    uptime: "7h 23m"
  },
  {
    id: "ws-node-api",
    name: "express-gateway",
    description: "Gateway router node service.",
    tags: ["node", "api"],
    status: "queued",
    repository: {
      url: "https://github.com/cloud-platform/gateway.git",
      branch: "main",
      name: "gateway",
      owner: "cloud-platform",
      visibility: "public"
    },
    environment: {
      base: "nodejs",
      packages: [
        getPkg("nodejs", "22")!,
        getPkg("git")!,
        getPkg("curl")!
      ]
    },
    resources: {
      cpu: "1",
      memory: "2Gi",
      gpu: null
    },
    storage: {
      persistent: false,
      size: "5Gi"
    },
    environmentVariables: [],
    ports: [],
    lifecycle: {
      autoStopAfter: "30m"
    },
    createdAt: "2026-07-15T11:15:00Z",
    lastActiveAt: "2026-07-15T11:15:00Z"
  },
  {
    id: "ws-ffmpeg-transcoder",
    name: "video-slicer",
    description: "Workspace to encode raw camera feed streams.",
    tags: ["ffmpeg", "media"],
    status: "starting",
    repository: {
      url: "https://github.com/cloud-platform/media-transcoder.git",
      branch: "main",
      name: "media-transcoder",
      owner: "cloud-platform",
      visibility: "private"
    },
    environment: {
      base: "minimal-linux",
      packages: [
        getPkg("ffmpeg", "7.1")!,
        getPkg("imagemagick")!,
        getPkg("git")!,
        getPkg("curl")!
      ]
    },
    resources: {
      cpu: "4",
      memory: "8Gi",
      gpu: null
    },
    storage: {
      persistent: true,
      size: "40Gi"
    },
    environmentVariables: [],
    ports: [],
    lifecycle: {
      autoStopAfter: "1h"
    },
    createdAt: "2026-07-15T11:22:00Z",
    lastActiveAt: "2026-07-15T11:22:00Z"
  }
];

export const MOCK_EVENTS: Record<string, WorkspaceEvent[]> = {
  "ws-python-api": [
    { id: "e1", timestamp: "2026-07-15T09:00:00Z", type: "info", message: "Workspace b6e9d1cb-4d5a scheduled" },
    { id: "e2", timestamp: "2026-07-15T09:00:05Z", type: "info", message: "Successfully assigned to node gke-cluster-pool-1-a7b2" },
    { id: "e3", timestamp: "2026-07-15T09:00:10Z", type: "info", message: "Pulling container base image 'minimal-linux-v1.4.0'" },
    { id: "e4", timestamp: "2026-07-15T09:00:30Z", type: "info", message: "Successfully pulled container image" },
    { id: "e5", timestamp: "2026-07-15T09:00:35Z", type: "info", message: "Mounting persistent volume claims (20Gi)" },
    { id: "e6", timestamp: "2026-07-15T09:01:00Z", type: "info", message: "Building Nix environment profiles (python312, uv, postgresql-client, git, curl, ripgrep)" },
    { id: "e7", timestamp: "2026-07-15T09:02:15Z", type: "success", message: "Nix environment constructed successfully" },
    { id: "e8", timestamp: "2026-07-15T09:02:18Z", type: "info", message: "Cloning repository 'https://github.com/cloud-platform/fastapi-backend.git' on branch 'main'" },
    { id: "e9", timestamp: "2026-07-15T09:02:30Z", type: "info", message: "Starting IDE backend service (VS Code Server v1.91.0)" },
    { id: "e10", timestamp: "2026-07-15T09:02:32Z", type: "success", message: "Workspace ports exposed: 8000 -> https://8000.ws-python-api.workspace.example.com" },
    { id: "e11", timestamp: "2026-07-15T09:02:35Z", type: "success", message: "Workspace backend is fully operational (running)" }
  ],
  "ws-failed-gpu": [
    { id: "e20", timestamp: "2026-07-15T09:00:00Z", type: "info", message: "Workspace scheduling started" },
    { id: "e21", timestamp: "2026-07-15T09:00:02Z", type: "warning", message: "Failed to schedule: Insufficient cluster resources" },
    { id: "e22", timestamp: "2026-07-15T09:00:05Z", type: "error", message: "Pod scheduling failed. Reason: Insufficient GPU resources. Requested: 1 nvidia-a10g GPU, Available: 0. Your workspace has been placed in the scheduling queue." }
  ]
};

export const MOCK_LOGS: Record<string, string[]> = {
  "ws-python-api": [
    "[11:00:02] INFO:     Starting uvicorn server running on http://127.0.0.1:8000",
    "[11:00:02] INFO:     Started parent process [412]",
    "[11:00:02] INFO:     Waiting for application startup.",
    "[11:00:03] INFO:     Connecting to database at postgresql://db.local:5432/main",
    "[11:00:03] INFO:     Database connection established. running alembic migrations...",
    "[11:00:04] INFO:     Alembic: running upgrade head -> 7a8f9c1b2c3d (Initial schema)",
    "[11:00:04] INFO:     Alembic: upgrade completed.",
    "[11:00:04] INFO:     Application startup complete.",
    "[11:05:12] INFO:     127.0.0.1:41234 - \"GET /health HTTP/1.1\" 200 OK",
    "[11:05:15] INFO:     127.0.0.1:41234 - \"GET /api/v1/users/me HTTP/1.1\" 200 OK",
    "[11:12:45] INFO:     127.0.0.1:45300 - \"POST /api/v1/workspaces HTTP/1.1\" 201 Created",
    "[11:20:00] INFO:     Syncing project files with git staging...",
    "[11:20:02] INFO:     Files synced. No changes detected."
  ],
  "ws-react-dashboard": [
    "[10:50:00] > admin-dashboard@0.0.0 dev",
    "[10:50:00] > vite --host 0.0.0.0",
    "[10:50:01] ",
    "[10:50:01]   VITE v5.2.11  ready in 420 ms",
    "[10:50:01] ",
    "[10:50:01]   ➜  Local:   http://localhost:5173/",
    "[10:50:01]   ➜  Network: http://10.244.3.45:5173/",
    "[10:50:01]   ➜  press h + enter to show help",
    "[10:50:05] [vite] hot module replacement enabled",
    "[10:51:12] [vite] client connected",
    "[10:52:40] [vite] file change detected: src/pages/Dashboard.tsx",
    "[10:52:41] [vite] hmr update sent to client",
    "[10:52:41] [vite] hmr complete in 12ms"
  ],
  "ws-failed-gpu": [
    "Error: failed to create pod: scheduling failed: host 'gke-gpu-node-1' has insufficient GPU allocatable capacity",
    "Scheduling queue: position 1 in line",
    "Retrying scheduling in 1m...",
    "Retrying scheduling in 2m...",
    "Error: scheduler timeout. Workspace marked as failed. Please configure smaller resources or retry later."
  ]
};
