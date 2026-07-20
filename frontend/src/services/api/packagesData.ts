import type { CatalogPackage } from '../../types';

export const packageCatalog: CatalogPackage[] = [
  // ==================== LANGUAGES & RUNTIMES ====================
  {
    id: "python",
    name: "Python",
    description: "General-purpose programming language and runtime environment.",
    category: "languages",
    icon: "Terminal",
    versions: [
      { label: "3.13", value: "3.13", backendPackageId: "python313" },
      { label: "3.12", value: "3.12", backendPackageId: "python312", default: true },
      { label: "3.11", value: "3.11", backendPackageId: "python311" },
      { label: "3.10", value: "3.10", backendPackageId: "python310" }
    ],
    tags: ["Popular", "Runtime", "Data Science"],
    recommended: true,
    popular: true
  },
  {
    id: "nodejs",
    name: "Node.js",
    description: "JavaScript runtime built on Chrome's V8 engine.",
    category: "languages",
    icon: "Cpu",
    versions: [
      { label: "22 LTS", value: "22", backendPackageId: "nodejs_22", default: true },
      { label: "20 LTS", value: "20", backendPackageId: "nodejs_20" },
      { label: "18 LTS", value: "18", backendPackageId: "nodejs_18" },
      { label: "Latest", value: "latest", backendPackageId: "nodejs_latest" }
    ],
    tags: ["Popular", "JS", "Frontend", "Backend"],
    recommended: true,
    popular: true
  },
  {
    id: "deno",
    name: "Deno",
    description: "A modern, secure runtime for JavaScript and TypeScript.",
    category: "languages",
    icon: "Cpu",
    versions: [
      { label: "2.1", value: "2.1", backendPackageId: "deno21", default: true },
      { label: "1.46", value: "1.46", backendPackageId: "deno146" }
    ],
    tags: ["TS", "JS", "Runtime"],
    recommended: false
  },
  {
    id: "bun",
    name: "Bun",
    description: "Fast all-in-one JavaScript runtime, packager, and test runner.",
    category: "languages",
    icon: "Flame",
    versions: [
      { label: "1.1", value: "1.1", backendPackageId: "bun11", default: true },
      { label: "Latest", value: "latest", backendPackageId: "bun_latest" }
    ],
    tags: ["JS", "TS", "Fast", "Runtime"],
    recommended: true,
    popular: true
  },
  {
    id: "go",
    name: "Go (Golang)",
    description: "Google's open-source programming language for scale.",
    category: "languages",
    icon: "Code2",
    versions: [
      { label: "1.23", value: "1.23", backendPackageId: "go_1_23", default: true },
      { label: "1.22", value: "1.22", backendPackageId: "go_1_22" }
    ],
    tags: ["Backend", "Cloud Native", "Compiled"],
    recommended: true,
    popular: true
  },
  {
    id: "rust",
    name: "Rust",
    description: "Systems programming language focused on safety, speed, and concurrency.",
    category: "languages",
    icon: "ShieldAlert",
    versions: [
      { label: "1.82", value: "1.82", backendPackageId: "rust_1_82", default: true },
      { label: "1.80", value: "1.80", backendPackageId: "rust_1_80" },
      { label: "Nightly", value: "nightly", backendPackageId: "rust_nightly" }
    ],
    tags: ["Systems", "Memory Safe", "Fast"],
    recommended: true,
    popular: true
  },
  {
    id: "java",
    name: "Java (OpenJDK)",
    description: "OpenJDK Platform Binary, Java development kit.",
    category: "languages",
    icon: "Coffee",
    versions: [
      { label: "OpenJDK 21", value: "21", backendPackageId: "openjdk21", default: true },
      { label: "OpenJDK 17", value: "17", backendPackageId: "openjdk17" },
      { label: "OpenJDK 11", value: "11", backendPackageId: "openjdk11" }
    ],
    tags: ["Enterprise", "JVM"],
    recommended: false
  },
  {
    id: "kotlin",
    name: "Kotlin",
    description: "Modern programming language that makes developers happier, targeting JVM.",
    category: "languages",
    icon: "Code2",
    versions: [
      { label: "2.0", value: "2.0", backendPackageId: "kotlin20", default: true }
    ],
    tags: ["JVM", "Android"],
    recommended: false
  },
  {
    id: "scala",
    name: "Scala",
    description: "Scala combines object-oriented and functional programming in one concise high-level language.",
    category: "languages",
    icon: "Coffee",
    versions: [
      { label: "3.5", value: "3.5", backendPackageId: "scala35", default: true }
    ],
    tags: ["JVM", "Functional"],
    recommended: false
  },
  {
    id: "ruby",
    name: "Ruby",
    description: "A dynamic, open-source programming language with a focus on simplicity and productivity.",
    category: "languages",
    icon: "Gem",
    versions: [
      { label: "3.3", value: "3.3", backendPackageId: "ruby33", default: true },
      { label: "3.2", value: "3.2", backendPackageId: "ruby32" }
    ],
    tags: ["Scripting", "Web"],
    recommended: false
  },
  {
    id: "php",
    name: "PHP",
    description: "General-purpose scripting language especially suited for web development.",
    category: "languages",
    icon: "Code2",
    versions: [
      { label: "8.3", value: "8.3", backendPackageId: "php83", default: true },
      { label: "8.2", value: "8.2", backendPackageId: "php82" }
    ],
    tags: ["Web", "Server Side"],
    recommended: false
  },
  {
    id: "dotnet",
    name: ".NET SDK",
    description: "Free. Cross-platform. Open source. A developer platform for building apps.",
    category: "languages",
    icon: "Binary",
    versions: [
      { label: "8.0 (LTS)", value: "8.0", backendPackageId: "dotnet_sdk_8", default: true },
      { label: "9.0", value: "9.0", backendPackageId: "dotnet_sdk_9" }
    ],
    tags: ["Microsoft", "C#", "Cross-Platform"],
    recommended: false
  },
  {
    id: "swift",
    name: "Swift",
    description: "General-purpose compiled programming language developed by Apple.",
    category: "languages",
    icon: "Terminal",
    versions: [
      { label: "6.0", value: "6.0", backendPackageId: "swift60", default: true }
    ],
    tags: ["Apple", "Systems"],
    recommended: false
  },
  {
    id: "lua",
    name: "Lua",
    description: "A powerful, efficient, lightweight, embeddable scripting language.",
    category: "languages",
    icon: "Terminal",
    versions: [
      { label: "5.4", value: "5.4", backendPackageId: "lua54", default: true }
    ],
    tags: ["Scripting", "Embeddable"],
    recommended: false
  },
  {
    id: "perl",
    name: "Perl",
    description: "Highly capable, feature-rich programming language with over 36 years of development.",
    category: "languages",
    icon: "Terminal",
    versions: [
      { label: "5.38", value: "5.38", backendPackageId: "perl538", default: true }
    ],
    tags: ["Scripting", "Text Processing"],
    recommended: false
  },
  {
    id: "elixir",
    name: "Elixir",
    description: "Dynamic, functional language for building scalable and maintainable applications.",
    category: "languages",
    icon: "Terminal",
    versions: [
      { label: "1.17", value: "1.17", backendPackageId: "elixir117", default: true }
    ],
    tags: ["Erlang", "Concurrency", "Functional"],
    recommended: false
  },
  {
    id: "erlang",
    name: "Erlang",
    description: "Programming language used to build massively scalable soft real-time systems.",
    category: "languages",
    icon: "Binary",
    versions: [
      { label: "27", value: "27", backendPackageId: "erlang27", default: true }
    ],
    tags: ["Telecom", "Actor Model"],
    recommended: false
  },

  // ==================== FRONTEND TOOLING ====================
  {
    id: "npm",
    name: "npm",
    description: "Package manager for JavaScript/Node.js, automatically bundled with Node.js.",
    category: "runtimes",
    icon: "Package",
    versions: [{ label: "Default", value: "default", backendPackageId: "npm" }],
    tags: ["JS", "Node", "Package Manager"],
    recommended: true
  },
  {
    id: "pnpm",
    name: "pnpm",
    description: "Fast, disk space efficient package manager for JavaScript.",
    category: "runtimes",
    icon: "Zap",
    versions: [
      { label: "9.x", value: "9", backendPackageId: "pnpm_9", default: true },
      { label: "Latest", value: "latest", backendPackageId: "pnpm_latest" }
    ],
    tags: ["JS", "Fast", "Package Manager"],
    recommended: true,
    popular: true
  },
  {
    id: "yarn",
    name: "Yarn",
    description: "Safe, stable, reproducible package manager for JavaScript.",
    category: "runtimes",
    icon: "PackageOpen",
    versions: [
      { label: "v1 (Classic)", value: "1", backendPackageId: "yarn_classic", default: true },
      { label: "v4 (Modern)", value: "4", backendPackageId: "yarn_modern" }
    ],
    tags: ["JS", "Package Manager"],
    recommended: false
  },
  {
    id: "typescript",
    name: "TypeScript CLI",
    description: "TypeScript compiler (tsc) and CLI tool for compiling TS to JS.",
    category: "runtimes",
    icon: "FileCode",
    versions: [
      { label: "5.6", value: "5.6", backendPackageId: "typescript_5_6", default: true },
      { label: "Latest", value: "latest", backendPackageId: "typescript_latest" }
    ],
    tags: ["JS", "TS", "Compiler"],
    recommended: true
  },
  {
    id: "vite",
    name: "Vite CLI",
    description: "Next generation frontend tooling. Super fast dev server and bundler.",
    category: "runtimes",
    icon: "Zap",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "vite_cli", default: true }],
    tags: ["JS", "Dev Server", "Bundler"],
    recommended: false
  },
  {
    id: "angular-cli",
    name: "Angular CLI",
    description: "CLI tool for creating, managing, and building Angular applications.",
    category: "runtimes",
    icon: "Layout",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "angular_cli", default: true }],
    tags: ["Angular", "Frontend"],
    recommended: false
  },

  // ==================== PYTHON TOOLS ====================
  {
    id: "pipx",
    name: "pipx",
    description: "Install and run Python applications in isolated environments.",
    category: "languages",
    icon: "Terminal",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "pipx", default: true }],
    tags: ["Python", "CLI Tool"],
    recommended: true
  },
  {
    id: "poetry",
    name: "Poetry",
    description: "Python packaging and dependency management made easy.",
    category: "languages",
    icon: "Pocket",
    versions: [{ label: "1.8", value: "1.8", backendPackageId: "poetry_1_8", default: true }],
    tags: ["Python", "Dependency Manager"],
    recommended: true,
    popular: true
  },
  {
    id: "uv",
    name: "uv",
    description: "An extremely fast Python package installer and resolver, written in Rust.",
    category: "languages",
    icon: "Flame",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "uv", default: true }],
    tags: ["Python", "Fast", "Rust", "Installer"],
    recommended: true,
    popular: true
  },
  {
    id: "virtualenv",
    name: "virtualenv",
    description: "A tool for creating isolated virtual python environments.",
    category: "languages",
    icon: "Terminal",
    versions: [{ label: "Default", value: "default", backendPackageId: "virtualenv", default: true }],
    tags: ["Python", "Environments"],
    recommended: false
  },
  {
    id: "micromamba",
    name: "Micromamba / Conda",
    description: "A fast, robust, and lightweight conda package manager implementation.",
    category: "data-science",
    icon: "Activity",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "micromamba", default: true }],
    tags: ["Conda", "Python", "Data Science"],
    recommended: false
  },

  // ==================== BUILD SYSTEMS & COMPILERS ====================
  {
    id: "gcc",
    name: "GCC",
    description: "GNU Project C and C++ compiler, preprocessors, and headers.",
    category: "build-tools",
    icon: "Binary",
    versions: [
      { label: "13", value: "13", backendPackageId: "gcc13", default: true },
      { label: "12", value: "12", backendPackageId: "gcc12" }
    ],
    tags: ["C", "C++", "Compiler"],
    recommended: true
  },
  {
    id: "clang",
    name: "Clang / LLVM",
    description: "C, C++, Objective-C compiler front-end and utilities.",
    category: "build-tools",
    icon: "Binary",
    versions: [{ label: "18", value: "18", backendPackageId: "llvm_18", default: true }],
    tags: ["C", "C++", "Compiler", "LLVM"],
    recommended: false
  },
  {
    id: "cmake",
    name: "CMake",
    description: "Cross-platform family of tools designed to build, test and package software.",
    category: "build-tools",
    icon: "Wrench",
    versions: [{ label: "3.28", value: "3.28", backendPackageId: "cmake", default: true }],
    tags: ["Build System", "C++"],
    recommended: true
  },
  {
    id: "make",
    name: "Make (GNU)",
    description: "GNU Make utility to control the generation of executables from source code.",
    category: "build-tools",
    icon: "Wrench",
    versions: [{ label: "Default", value: "default", backendPackageId: "gnumake", default: true }],
    tags: ["Build Tool", "CLI"],
    recommended: true
  },
  {
    id: "ninja",
    name: "Ninja",
    description: "A small build system with a focus on speed.",
    category: "build-tools",
    icon: "Zap",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "ninja", default: true }],
    tags: ["Build System", "Fast"],
    recommended: false
  },
  {
    id: "maven",
    name: "Maven",
    description: "A software project management and comprehension tool primarily for Java projects.",
    category: "build-tools",
    icon: "Coffee",
    versions: [{ label: "3.9", value: "3.9", backendPackageId: "maven", default: true }],
    tags: ["Java", "Build Tool"],
    recommended: false
  },
  {
    id: "gradle",
    name: "Gradle",
    description: "A flexible and powerful build automation system designed for Java/JVM.",
    category: "build-tools",
    icon: "Coffee",
    versions: [{ label: "8.7", value: "8.7", backendPackageId: "gradle", default: true }],
    tags: ["Java", "Build Tool", "JVM"],
    recommended: false
  },
  {
    id: "pkg-config",
    name: "pkg-config",
    description: "Helper tool used when compiling applications and libraries.",
    category: "build-tools",
    icon: "Binary",
    versions: [{ label: "Default", value: "default", backendPackageId: "pkg_config", default: true }],
    tags: ["Library Finder"],
    recommended: false
  },

  // ==================== VERSION CONTROL ====================
  {
    id: "git",
    name: "Git",
    description: "Fast, scalable, distributed revision control system.",
    category: "utilities",
    icon: "GitBranch",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "git", default: true }],
    tags: ["VCS", "Core"],
    recommended: true,
    popular: true
  },
  {
    id: "git-lfs",
    name: "Git LFS",
    description: "Git extension for versioning large files.",
    category: "utilities",
    icon: "FileUp",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "git_lfs", default: true }],
    tags: ["VCS", "Large Files"],
    recommended: false
  },
  {
    id: "gh",
    name: "GitHub CLI (gh)",
    description: "GitHub's official command line tool.",
    category: "utilities",
    icon: "Github",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "gh", default: true }],
    tags: ["GitHub", "CLI"],
    recommended: true,
    popular: true
  },
  {
    id: "glab",
    name: "GitLab CLI (glab)",
    description: "GitLab's official command line tool.",
    category: "utilities",
    icon: "Terminal",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "glab", default: true }],
    tags: ["GitLab", "CLI"],
    recommended: false
  },

  // ==================== CONTAINERS & KUBERNETES ====================
  {
    id: "docker-cli",
    name: "Docker CLI",
    description: "Command line interface for interacting with Docker daemon (Socket mounting needed for functionality).",
    category: "devops",
    icon: "Server",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "docker_client", default: true }],
    tags: ["Containers", "Docker", "CLI"],
    recommended: true,
    popular: true,
    compatibility: {
      requiresPrivilegedMode: true
    }
  },
  {
    id: "docker-compose",
    name: "Docker Compose",
    description: "Define and run multi-container applications with Docker.",
    category: "devops",
    icon: "Layers",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "docker_compose", default: true }],
    tags: ["Containers", "Docker"],
    recommended: true,
    compatibility: {
      requiresPrivilegedMode: true
    }
  },
  {
    id: "podman",
    name: "Podman",
    description: "Daemonless engine for running OCI containers.",
    category: "devops",
    icon: "Server",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "podman", default: true }],
    tags: ["Containers", "Rootless"],
    recommended: false
  },
  {
    id: "kubectl",
    name: "kubectl",
    description: "Kubernetes cluster CLI control tool.",
    category: "devops",
    icon: "Grid",
    versions: [
      { label: "1.31", value: "1.31", backendPackageId: "kubectl_1_31", default: true },
      { label: "1.30", value: "1.30", backendPackageId: "kubectl_1_30" }
    ],
    tags: ["Kubernetes", "DevOps"],
    recommended: true,
    popular: true
  },
  {
    id: "helm",
    name: "Helm",
    description: "The Kubernetes Package Manager.",
    category: "devops",
    icon: "Anchor",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "kubernetes_helm", default: true }],
    tags: ["Kubernetes", "Packaging"],
    recommended: true
  },
  {
    id: "k9s",
    name: "k9s",
    description: "Kubernetes CLI Terminal UI dashboard.",
    category: "devops",
    icon: "Terminal",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "k9s", default: true }],
    tags: ["Kubernetes", "TUI", "Dashboard"],
    recommended: true,
    popular: true
  },
  {
    id: "kind",
    name: "kind",
    description: "Kubernetes-in-Docker local cluster orchestrator tool.",
    category: "devops",
    icon: "Layers",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "kind", default: true }],
    tags: ["Kubernetes", "Docker"],
    recommended: false,
    compatibility: {
      requiresPrivilegedMode: true
    }
  },

  // ==================== IAAC & CLOUD CLIS ====================
  {
    id: "terraform",
    name: "Terraform",
    description: "HashiCorp infrastructure provisioning software.",
    category: "cloud",
    icon: "Globe",
    versions: [
      { label: "1.9", value: "1.9", backendPackageId: "terraform_1_9", default: true },
      { label: "1.8", value: "1.8", backendPackageId: "terraform_1_8" }
    ],
    tags: ["Infrastructure", "IaC", "HashiCorp"],
    recommended: true,
    popular: true
  },
  {
    id: "opentofu",
    name: "OpenTofu",
    description: "Open-source Terraform fork under the Linux Foundation.",
    category: "cloud",
    icon: "Globe",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "opentofu", default: true }],
    tags: ["IaC", "Open Source"],
    recommended: false
  },
  {
    id: "ansible",
    name: "Ansible",
    description: "IT automation and application deployment software.",
    category: "cloud",
    icon: "Terminal",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "ansible", default: true }],
    tags: ["Automation", "Config Management"],
    recommended: false
  },
  {
    id: "aws-cli",
    name: "AWS CLI",
    description: "Unified tool to manage your Amazon Web Services.",
    category: "cloud",
    icon: "Cloud",
    versions: [{ label: "2.x", value: "2", backendPackageId: "awscli2", default: true }],
    tags: ["AWS", "Cloud"],
    recommended: true,
    popular: true
  },
  {
    id: "gcloud-cli",
    name: "Google Cloud SDK",
    description: "Command-line tools for Google Cloud Platform services.",
    category: "cloud",
    icon: "Cloud",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "google_cloud_sdk", default: true }],
    tags: ["GCP", "Cloud"],
    recommended: false
  },
  {
    id: "wrangler",
    name: "Cloudflare Wrangler",
    description: "Wrangler CLI for Cloudflare Workers.",
    category: "cloud",
    icon: "Flame",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "cloudflare_wrangler", default: true }],
    tags: ["Cloudflare", "Edge", "Serverless"],
    recommended: false
  },

  // ==================== DATABASES ====================
  {
    id: "postgresql-client",
    name: "PostgreSQL Client",
    description: "Interactive terminal client (psql) for PostgreSQL backend database.",
    category: "databases",
    icon: "Database",
    versions: [{ label: "16", value: "16", backendPackageId: "postgresql_16", default: true }],
    tags: ["Postgres", "Client", "SQL"],
    recommended: true,
    popular: true
  },
  {
    id: "mysql-client",
    name: "MySQL Client",
    description: "MySQL shell and administration utilities.",
    category: "databases",
    icon: "Database",
    versions: [{ label: "8.0", value: "8.0", backendPackageId: "mysql_client", default: true }],
    tags: ["MySQL", "Client", "SQL"],
    recommended: false
  },
  {
    id: "redis-cli",
    name: "Redis CLI",
    description: "Command line tool to ping, monitor, and configure Redis memory stores.",
    category: "databases",
    icon: "Database",
    versions: [{ label: "7.2", value: "7.2", backendPackageId: "redis_7", default: true }],
    tags: ["Redis", "Caching", "Key-Value"],
    recommended: true,
    popular: true
  },
  {
    id: "sqlite",
    name: "SQLite CLI",
    description: "Command-line interface database access utility for SQLite files.",
    category: "databases",
    icon: "Database",
    versions: [{ label: "3.x", value: "3", backendPackageId: "sqlite", default: true }],
    tags: ["Embedded", "SQL"],
    recommended: true
  },

  // ==================== NETWORKING & UTILITIES ====================
  {
    id: "curl",
    name: "curl",
    description: "Command line tool for transferring data with URLs.",
    category: "utilities",
    icon: "Terminal",
    versions: [{ label: "Default", value: "default", backendPackageId: "curl", default: true }],
    tags: ["HTTP", "Networking"],
    recommended: true,
    popular: true
  },
  {
    id: "wget",
    name: "wget",
    description: "GNU Wget is a free utility for non-interactive download of files from the Web.",
    category: "utilities",
    icon: "Terminal",
    versions: [{ label: "Default", value: "default", backendPackageId: "wget", default: true }],
    tags: ["HTTP", "Downloads"],
    recommended: false
  },
  {
    id: "jq",
    name: "jq",
    description: "Lightweight and flexible command-line JSON processor.",
    category: "utilities",
    icon: "Binary",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "jq", default: true }],
    tags: ["JSON", "Text Processing"],
    recommended: true,
    popular: true
  },
  {
    id: "yq",
    name: "yq",
    description: "Portable command-line YAML processor.",
    category: "utilities",
    icon: "Binary",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "yq_portable", default: true }],
    tags: ["YAML", "Text Processing"],
    recommended: false
  },
  {
    id: "htop",
    name: "htop",
    description: "Interactive process viewer and system monitor.",
    category: "utilities",
    icon: "Activity",
    versions: [{ label: "Default", value: "default", backendPackageId: "htop", default: true }],
    tags: ["System Monitor", "TUI"],
    recommended: true
  },
  {
    id: "btop",
    name: "btop",
    description: "Modern colorful terminal resource monitor.",
    category: "utilities",
    icon: "Activity",
    versions: [{ label: "Default", value: "default", backendPackageId: "btop", default: true }],
    tags: ["System Monitor", "TUI", "Cool"],
    recommended: true
  },
  {
    id: "ripgrep",
    name: "ripgrep (rg)",
    description: "Extremely fast line-oriented search tool.",
    category: "utilities",
    icon: "Search",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "ripgrep", default: true }],
    tags: ["Search", "Fast"],
    recommended: true
  },
  {
    id: "fzf",
    name: "fzf",
    description: "General-purpose command-line fuzzy finder.",
    category: "utilities",
    icon: "Search",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "fzf", default: true }],
    tags: ["Fuzzy Search", "TUI"],
    recommended: true
  },
  {
    id: "bat",
    name: "bat",
    description: "A cat clone with syntax highlighting and Git integration.",
    category: "utilities",
    icon: "FileText",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "bat", default: true }],
    tags: ["Viewer", "Highlighter"],
    recommended: true
  },

  // ==================== EDITORS & SHELLS ====================
  {
    id: "neovim",
    name: "Neovim",
    description: "Vim-fork focused on extensibility and usability.",
    category: "editors",
    icon: "Terminal",
    versions: [{ label: "0.10", value: "0.10", backendPackageId: "neovim", default: true }],
    tags: ["Vim", "Editor", "TUI"],
    recommended: true,
    popular: true
  },
  {
    id: "tmux",
    name: "tmux",
    description: "Terminal multiplexer workspace.",
    category: "editors",
    icon: "Terminal",
    versions: [{ label: "Default", value: "default", backendPackageId: "tmux", default: true }],
    tags: ["Multiplexer", "CLI"],
    recommended: true
  },
  {
    id: "zsh",
    name: "Zsh",
    description: "Advanced shell programmable command interpreter.",
    category: "editors",
    icon: "Terminal",
    versions: [{ label: "Default", value: "default", backendPackageId: "zsh", default: true }],
    tags: ["Shell", "Bash Alternative"],
    recommended: true
  },
  {
    id: "starship",
    name: "Starship Prompt",
    description: "The minimal, blazing-fast, and infinitely customizable prompt for any shell.",
    category: "editors",
    icon: "Terminal",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "starship", default: true }],
    tags: ["Shell Prompt", "Customize"],
    recommended: false
  },

  // ==================== MEDIA PROCESSING ====================
  {
    id: "ffmpeg",
    name: "FFmpeg",
    description: "Cross-platform audio and video processing toolkit.",
    category: "media",
    icon: "Play",
    versions: [
      { label: "7.1", value: "7.1", backendPackageId: "ffmpeg_7", default: true },
      { label: "6.0", value: "6.0", backendPackageId: "ffmpeg_6" }
    ],
    tags: ["Video", "Audio", "Transcoding"],
    recommended: true,
    popular: true
  },
  {
    id: "imagemagick",
    name: "ImageMagick",
    description: "Software suite to create, edit, compose, or convert bitmap images.",
    category: "media",
    icon: "FileImage",
    versions: [{ label: "7.x", value: "7", backendPackageId: "imagemagick", default: true }],
    tags: ["Images", "Conversions"],
    recommended: false
  },

  // ==================== BROWSER TESTING ====================
  {
    id: "chromium",
    name: "Chromium Browser",
    description: "Open-source web browser project for automation testing (increases workspace size).",
    category: "testing",
    icon: "Globe",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "chromium", default: true }],
    tags: ["Testing", "Playwright", "Automation"],
    recommended: false
  },

  // ==================== SECURITY & QUALITY ====================
  {
    id: "trivy",
    name: "Trivy",
    description: "Comprehensive security scanner for container images, filesystems, and Git repositories.",
    category: "security",
    icon: "Shield",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "trivy", default: true }],
    tags: ["Scanner", "Vulnerabilities"],
    recommended: true
  },
  {
    id: "gitleaks",
    name: "Gitleaks",
    description: "Scan commits, developer environment history, and directories for secret leaks.",
    category: "security",
    icon: "ShieldAlert",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "gitleaks", default: true }],
    tags: ["Scanner", "Secrets"],
    recommended: true
  },

  // ==================== DATA SCIENCE ====================
  {
    id: "jupyterlab",
    name: "JupyterLab",
    description: "Web-based interactive development environment for notebooks, code, and data.",
    category: "data-science",
    icon: "Layout",
    versions: [{ label: "Latest", value: "latest", backendPackageId: "jupyterlab", default: true }],
    tags: ["Notebooks", "Data Science", "Python"],
    recommended: true,
    popular: true
  },
  {
    id: "cuda-toolkit",
    name: "CUDA Toolkit",
    description: "NVIDIA compiler, libraries and developer tooling for GPU computing (Requires GPU-enabled cluster node).",
    category: "data-science",
    icon: "Cpu",
    versions: [{ label: "12.5", value: "12.5", backendPackageId: "cuda_12_5", default: true }],
    tags: ["GPU", "NVIDIA", "Machine Learning"],
    recommended: false,
    compatibility: {
      requiresGPU: true,
      architectures: ["amd64"]
    }
  }
];
