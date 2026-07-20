import React, { useState, useEffect, useRef } from 'react';
import { useParams, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Editor from '@monaco-editor/react';
import { 
  Folder, File, Terminal as TermIcon, RefreshCw, 
  ArrowLeft, Cpu, Database, Save
} from 'lucide-react';

import { workspaceService } from '../../../services/api';
import type { Workspace } from '../../../types';
import { toast } from '../../../components/ui/toast';
import { cn } from '../../../lib/utils';

// Static files based on base environment
const MOCK_FILESYSTEMS: Record<string, Record<string, string>> = {
  python: {
    "main.py": `from fastapi import FastAPI\nimport uvicorn\n\napp = FastAPI()\n\n@app.get("/")\ndef read_root():\n    return {"message": "Hello from FastAPI in DevSpace"}\n\nif __name__ == "__main__":\n    uvicorn.run("main:app", host="0.0.0.0", port=8000, reload=True)\n`,
    "requirements.txt": `fastapi>=0.110.0\nuvicorn>=0.22.0\npydantic>=2.0\n`,
    "utils.py": `def format_response(data):\n    return {"status": "success", "data": data}\n`,
    "README.md": `# Python FastAPI Backend\n\nThis is your active Python development container.\n\n### Running the app\nTo run the server, type the following command in the terminal below:\n\`\`\`bash\npython main.py\n\`\`\`\n`
  },
  nodejs: {
    "package.json": `{\n  "name": "express-server",\n  "version": "1.0.0",\n  "scripts": {\n    "dev": "node index.js"\n  },\n  "dependencies": {\n    "express": "^4.19.2"\n  }\n}`,
    "index.js": `const express = require('express');\nconst app = express();\nconst port = 3000;\n\napp.get('/', (req, res) => {\n  res.json({ message: 'Hello from Express in DevSpace' });\n});\n\napp.listen(port, () => {\n  console.log(\`Server listening on port \${port}\`);\n});`,
    "README.md": `# NodeJS Express Server\n\nThis is your active NodeJS development container.\n\n### Start Dev Server\nTo start the express server, type the following command in the terminal below:\n\`\`\`bash\nnpm run dev\n\`\`\`\n`
  },
  rust: {
    "Cargo.toml": `[package]\nname = "rust-app"\nversion = "0.1.0"\nedition = "2021"\n\n[dependencies]\ntokio = { version = "1.0", features = ["full"] }\n`,
    "src/main.rs": `#[tokio::main]\nasync fn main() {\n    println!("Hello from Rust compiler in DevSpace!");\n}\n`,
    "README.md": `# Rust Development Stack\n\nThis is your active Rust compiler workspace.\n\nTo build and compile your project, type:\n\`\`\`bash\ncargo run\n\`\`\`\n`
  },
  default: {
    "main.sh": `echo "Welcome to your minimal dev environment shell!"\necho "Current date: $(date)"\n`,
    "README.md": `# Minimal Linux Workspace\n\nThis is a lightweight workspace for scripting and CLI operations.\n`
  }
};

export const WorkspaceIdePage: React.FC = () => {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const queryClient = useQueryClient();

  const [files, setFiles] = useState<Record<string, string>>({});
  const [selectedFile, setSelectedFile] = useState<string>('');
  const [fileContent, setFileContent] = useState<string>('');
  const [isSaved, setIsSaved] = useState(true);

  // Terminal REPL states
  const [terminalHistory, setTerminalHistory] = useState<string[]>([
    "Welcome to DevSpace Terminal v1.2",
    "Type 'help' to view available container commands.",
    ""
  ]);
  const [terminalInput, setTerminalInput] = useState('');
  const terminalRef = useRef<HTMLDivElement>(null);

  // Fetch workspace details
  const { data: workspace, isLoading } = useQuery<Workspace | null>({
    queryKey: ['workspace', workspaceId],
    queryFn: () => workspaceService.getWorkspaceById(workspaceId || ''),
    enabled: !!workspaceId
  });

  // Load filesystem based on base environment
  useEffect(() => {
    if (!workspace) return;
    const baseEnv = workspace.environment.base;
    const fs = MOCK_FILESYSTEMS[baseEnv] || MOCK_FILESYSTEMS.default;
    setFiles(fs);
    
    // Select README.md by default if exists
    const defaultFile = Object.keys(fs).includes('README.md') ? 'README.md' : Object.keys(fs)[0];
    setSelectedFile(defaultFile);
    setFileContent(fs[defaultFile] || '');
  }, [workspace]);

  // Scroll terminal to bottom
  useEffect(() => {
    if (terminalRef.current) {
      terminalRef.current.scrollTop = terminalRef.current.scrollHeight;
    }
  }, [terminalHistory]);

  const selectFile = (filename: string) => {
    if (!isSaved) {
      const confirmLeave = window.confirm("You have unsaved changes. Leave anyway?");
      if (!confirmLeave) return;
    }
    setSelectedFile(filename);
    setFileContent(files[filename] || '');
    setIsSaved(true);
  };

  const handleSave = () => {
    setFiles(prev => ({
      ...prev,
      [selectedFile]: fileContent
    }));
    setIsSaved(true);
    toast.success(`Saved file ${selectedFile}`);
  };

  // Expose port on terminal run command
  const exposePortMutation = useMutation({
    mutationFn: (portNum: number) => 
      workspaceService.exposePort(workspaceId || '', {
        port: portNum,
        name: `${workspace?.name || 'app'}-${portNum}`,
        protocol: 'http',
        visibility: 'private'
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      toast.success(`Port auto-exposed! Forwarded to proxy gateway.`);
    }
  });

  // Terminal CLI REPL
  const handleTerminalSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cmd = terminalInput.trim();
    if (!cmd) return;

    const newHistory = [...terminalHistory, `ameya@devspace:~$ ${cmd}`];
    let output: string[] = [];

    const parts = cmd.split(' ');
    const baseCommand = parts[0].toLowerCase();
    const args = parts.slice(1);

    switch (baseCommand) {
      case 'help':
        output = [
          "Available container shell commands:",
          "  help           Display this guide",
          "  ls             List project directory files",
          "  cat <file>     Display contents of file",
          "  clear          Clear console screen",
          "  env            Print container environment parameters",
          "  run            Launch workspace development server"
        ];
        break;
      
      case 'ls':
        output = [Object.keys(files).join('   ')];
        break;
      
      case 'cat':
        if (args.length === 0) {
          output = ["Usage: cat <filename>"];
        } else {
          const fname = args[0];
          if (files[fname] !== undefined) {
            output = files[fname].split('\n');
          } else {
            output = [`cat: ${fname}: No such file or directory`];
          }
        }
        break;

      case 'clear':
        setTerminalHistory([]);
        setTerminalInput('');
        return;

      case 'env':
        output = [
          `PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin`,
          `HOME=/home/ameya`,
          `WORKSPACE_ID=${workspaceId}`,
          `ENV_BASE=${workspace?.environment.base}`,
          ...(workspace?.environmentVariables.map(ev => `${ev.key}=${ev.isSecret ? '******' : ev.value}`) || [])
        ];
        break;

      case 'run':
      case 'python':
      case 'npm':
      case 'cargo':
        // Detect runs
        if (workspace?.environment.base === 'python' && (cmd === 'run' || cmd.includes('main.py'))) {
          output = [
            "Loading virtualenv dependencies...",
            "INFO:     Started server process [20124]",
            "INFO:     Waiting for application startup.",
            "INFO:     Application startup complete.",
            "INFO:     Uvicorn running on http://0.0.0.0:8000 (Press CTRL+C to quit)"
          ];
          // Auto expose port 8000
          setTimeout(() => {
            exposePortMutation.mutate(8000);
          }, 1000);
        } else if (workspace?.environment.base === 'nodejs' && (cmd === 'run' || cmd.includes('npm run dev'))) {
          output = [
            "> express-server@1.0.0 dev",
            "> node index.js",
            "Server listening on port 3000"
          ];
          // Auto expose port 3000
          setTimeout(() => {
            exposePortMutation.mutate(3000);
          }, 1000);
        } else if (workspace?.environment.base === 'rust' && (cmd === 'run' || cmd.includes('cargo run'))) {
          output = [
            "   Compiling rust-app v0.1.0 (/workspace)",
            "    Finished dev [unoptimized + debuginfo] target(s) in 0.84s",
            "     Running `target/debug/rust-app`",
            "Hello from Rust compiler in DevSpace!"
          ];
        } else {
          output = [
            "Initializing workspace main script launcher...",
            "Welcome to standard container bash runtime."
          ];
        }
        break;

      default:
        output = [`bash: command not found: ${baseCommand}`];
    }

    setTerminalHistory([...newHistory, ...output, ""]);
    setTerminalInput('');
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center min-h-[500px]">
        <RefreshCw className="w-8 h-8 animate-spin text-primary" />
      </div>
    );
  }

  if (!workspace || workspace.status !== 'running') {
    return (
      <div className="flex flex-col items-center justify-center p-12 border border-dashed rounded-lg bg-card text-center min-h-[400px]">
        <Cpu className="w-10 h-10 text-muted-foreground mb-3 animate-pulse" />
        <h3 className="text-sm font-semibold text-foreground">Workspace is offline</h3>
        <p className="text-xs text-muted-foreground mt-1 max-w-sm">
          IDE backend requires an operational (running) Kubernetes container pod. Start the workspace to begin coding.
        </p>
        <div className="flex gap-3 mt-6">
          <Link to={`/workspaces/${workspaceId}`} className="px-4 py-2 bg-secondary text-foreground text-xs font-semibold rounded hover:bg-secondary-foreground hover:text-background transition-all">
            Open Details Dashboard
          </Link>
        </div>
      </div>
    );
  }

  // Detect editor language type from file extension
  const getEditorLanguage = (filename: string) => {
    if (filename.endsWith('.py')) return 'python';
    if (filename.endsWith('.json')) return 'json';
    if (filename.endsWith('.js')) return 'javascript';
    if (filename.endsWith('.ts') || filename.endsWith('.tsx')) return 'typescript';
    if (filename.endsWith('.rs')) return 'rust';
    if (filename.endsWith('.md')) return 'markdown';
    return 'plaintext';
  };

  return (
    <div className="fixed inset-0 top-14 bg-zinc-950 text-zinc-300 flex flex-col font-sans z-30 select-none animate-in fade-in duration-200">
      
      {/* IDE Top Sub-Header */}
      <div className="h-10 border-b border-zinc-800 bg-zinc-900 px-4 flex items-center justify-between text-xs shrink-0 select-none">
        <div className="flex items-center gap-3">
          <Link 
            to={`/workspaces/${workspaceId}`} 
            className="flex items-center gap-1 text-zinc-400 hover:text-zinc-200 transition-colors"
          >
            <ArrowLeft className="w-4.5 h-4.5" />
            Exit IDE
          </Link>
          <span className="text-zinc-600">|</span>
          <span className="font-mono text-zinc-100 flex items-center gap-1.5 font-bold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            {workspace.name} (Online)
          </span>
        </div>

        {/* Action tags */}
        <div className="flex items-center gap-4 text-zinc-400 font-mono text-[10px]">
          <span className="flex items-center gap-1"><Cpu className="w-3.5 h-3.5 text-zinc-500" />{workspace.resources.cpu} Cores</span>
          <span className="flex items-center gap-1"><Database className="w-3.5 h-3.5 text-zinc-500" />{workspace.resources.memory} RAM</span>
          <button
            onClick={handleSave}
            disabled={isSaved}
            className={cn(
              "flex items-center gap-1 px-2.5 py-1 rounded transition-colors text-[10px] font-bold",
              isSaved 
                ? "bg-zinc-800 text-zinc-500 cursor-default" 
                : "bg-primary hover:bg-primary/95 text-white active:scale-95"
            )}
          >
            <Save className="w-3.5 h-3.5" />
            Save File
          </button>
        </div>
      </div>

      {/* Main workspace splits */}
      <div className="flex-1 flex min-h-0 overflow-hidden">
        
        {/* Explorer Left panel */}
        <div className="w-48 bg-zinc-900 border-r border-zinc-800 p-2 flex flex-col gap-2 shrink-0 select-none">
          <div className="text-[10px] font-mono font-bold uppercase tracking-wider text-zinc-500 px-2 flex items-center gap-1">
            <Folder className="w-3.5 h-3.5 text-zinc-500" /> Workspace
          </div>
          
          <div className="space-y-0.5 mt-2">
            {Object.keys(files).map((filename) => {
              const isSelected = selectedFile === filename;
              return (
                <button
                  key={filename}
                  onClick={() => selectFile(filename)}
                  className={cn(
                    "w-full flex items-center gap-2 px-2 py-1 text-xs text-left rounded transition-colors font-mono",
                    isSelected 
                      ? "bg-zinc-800 text-zinc-100 font-semibold" 
                      : "text-zinc-400 hover:bg-zinc-800/40 hover:text-zinc-200"
                  )}
                >
                  <File className="w-3.5 h-3.5 text-zinc-500" />
                  {filename}
                </button>
              );
            })}
          </div>
        </div>

        {/* Editor and Terminal Center-Right splits */}
        <div className="flex-1 flex flex-col min-w-0">
          
          {/* Editor block */}
          <div className="flex-1 min-h-0 relative">
            <Editor
              height="100%"
              language={getEditorLanguage(selectedFile)}
              theme="vs-dark"
              value={fileContent}
              onChange={(val) => {
                setFileContent(val || '');
                setIsSaved(false);
              }}
              options={{
                minimap: { enabled: false },
                fontSize: 13,
                fontFamily: 'JetBrains Mono, Courier New, monospace',
                lineNumbers: 'on',
                scrollBeyondLastLine: false,
                automaticLayout: true
              }}
            />
          </div>

          {/* Terminal Bottom block */}
          <div className="h-44 border-t border-zinc-800 bg-zinc-950 flex flex-col shrink-0">
            <div className="h-7 border-b border-zinc-900 bg-zinc-900/60 px-4 flex items-center justify-between text-[10px] font-mono text-zinc-500">
              <span className="flex items-center gap-1.5 font-bold uppercase"><TermIcon className="w-3.5 h-3.5 text-zinc-500" /> interactive terminal</span>
              <span>bash (standard user)</span>
            </div>

            {/* Terminal screen */}
            <div 
              ref={terminalRef}
              className="flex-1 p-3 overflow-y-auto font-mono text-xs text-zinc-300 flex flex-col gap-1 select-text scrollbar-thin"
            >
              {terminalHistory.map((line, idx) => (
                <div key={idx} className="whitespace-pre-wrap leading-normal">
                  {line}
                </div>
              ))}
              
              {/* Terminal Input Line */}
              <form onSubmit={handleTerminalSubmit} className="flex items-center">
                <span className="text-emerald-500 mr-1.5 font-semibold">ameya@devspace:~$</span>
                <input
                  type="text"
                  value={terminalInput}
                  onChange={(e) => setTerminalInput(e.target.value)}
                  className="flex-1 bg-transparent text-zinc-100 outline-none border-none p-0 font-mono text-xs"
                  autoFocus
                />
              </form>
            </div>
          </div>

        </div>

      </div>

    </div>
  );
};
