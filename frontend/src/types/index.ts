export type WorkspaceStatus =
  | "creating"
  | "queued"
  | "scheduling"
  | "starting"
  | "running"
  | "stopping"
  | "stopped"
  | "failed";

export type PackageCategory =
  | "languages"
  | "runtimes"
  | "build-tools"
  | "devops"
  | "cloud"
  | "databases"
  | "media"
  | "utilities"
  | "editors"
  | "testing"
  | "security"
  | "data-science";

export interface PackageVersion {
  label: string;
  value: string;
  backendPackageId: string;
  default?: boolean;
}

export interface CatalogPackage {
  id: string;
  name: string;
  description: string;
  category: PackageCategory;
  icon?: string;
  versions: PackageVersion[];
  tags: string[];
  recommended?: boolean;
  popular?: boolean;
  compatibility?: {
    architectures?: ("amd64" | "arm64")[];
    operatingSystems?: string[];
    requiresGPU?: boolean;
    requiresPrivilegedMode?: boolean;
    conflictsWith?: string[];
  };
}

export interface WorkspacePackage {
  id: string;
  name: string;
  packageName: string; // The selected backendPackageId
  version: string;     // The selected version label
  category: PackageCategory;
  description: string;
  icon?: string;
}

export interface WorkspacePort {
  port: number;
  name: string;
  protocol: "http" | "https" | "tcp";
  visibility: "private" | "authenticated" | "public";
  url?: string;
  status: "active" | "inactive";
}

export interface EnvironmentVariable {
  key: string;
  value: string;
  isSecret?: boolean;
}

export interface Workspace {
  id: string;
  name: string;
  description?: string;
  tags?: string[];
  status: WorkspaceStatus;
  repository?: {
    url: string;
    branch: string;
    workingDirectory?: string;
    name?: string;
    owner?: string;
    visibility?: "public" | "private";
  };
  environment: {
    base: string;
    packages: WorkspacePackage[];
  };
  resources: {
    cpu: string;
    memory: string;
    gpu?: {
      type: string;
      count: number;
    } | null;
  };
  storage: {
    persistent: boolean;
    size: string;
    storageClass?: string;
  };
  environmentVariables: EnvironmentVariable[];
  ports: WorkspacePort[];
  lifecycle: {
    autoStopAfter?: string;
    workspaceTimeout?: string;
  };
  createdAt: string;
  lastActiveAt: string;
  nodeInfo?: string;
  uptime?: string;
}

export interface WorkspaceTemplate {
  id: string;
  name: string;
  description: string;
  packages: WorkspacePackage[];
  resources: {
    cpu: string;
    memory: string;
  };
  lastUpdated: string;
  icon: string;
  isUserTemplate?: boolean;
}

export interface WorkspaceEvent {
  id: string;
  timestamp: string;
  type: "info" | "success" | "warning" | "error";
  message: string;
  step?: string;
}

export interface WorkspaceLog {
  timestamp: string;
  stream: "stdout" | "stderr";
  message: string;
}

export interface ComputeStoragePlan {
  id: string;
  title: string;
  cpu: string;
  memory: string;
  storage: string;
  tag: string;
  description: string;
  isDefault?: boolean;
}
