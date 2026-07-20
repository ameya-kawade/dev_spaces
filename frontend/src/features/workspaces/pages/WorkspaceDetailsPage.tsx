import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import Editor from '@monaco-editor/react';
import { 
  Server, Cpu, Database, Play, StopCircle, RefreshCw, Trash2, 
  ExternalLink, Copy, Download, Search, 
  Check, ArrowLeft, AlertTriangle, AlertCircle, Plus, Info
} from 'lucide-react';

import { workspaceService } from '../../../services/api';
import { useThemeStore } from '../../../stores/theme';
import { generateWorkspaceYaml, generateWorkspaceJson } from '../../../lib/yaml';
import type { Workspace, WorkspaceStatus, WorkspacePort } from '../../../types';
import { Badge } from '../../../components/ui/badge';
import { ConfirmDialog } from '../../../components/ui/dialog';
import { toast } from '../../../components/ui/toast';
import { formatDate } from '../../../lib/utils';
import { cn } from '../../../lib/utils';

export const WorkspaceDetailsPage: React.FC = () => {
  const { workspaceId } = useParams<{ workspaceId: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { theme } = useThemeStore();

  const [activeTab, setActiveTab] = useState<'overview' | 'ports' | 'json' | 'yaml' | 'logs' | 'activity'>('overview');
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  // New Port local states
  const [newPortNum, setNewPortNum] = useState<number | ''>('');
  const [newPortName, setNewPortName] = useState('');
  const [newPortVisibility, setNewPortVisibility] = useState<'private' | 'authenticated' | 'public'>('private');

  // Logs search filter and auto-scroll
  const [logFilter, setLogFilter] = useState('');
  const [autoScroll, setAutoScroll] = useState(true);
  const terminalEndRef = useRef<HTMLDivElement>(null);

  // Fetch single workspace details
  const { data: workspace, isLoading, isError } = useQuery<Workspace | null>({
    queryKey: ['workspace', workspaceId],
    queryFn: () => workspaceService.getWorkspaceById(workspaceId || ''),
    refetchInterval: 3000, // Poll every 3 seconds to capture state changes
    enabled: !!workspaceId
  });

  // Fetch events
  const { data: events = [] } = useQuery({
    queryKey: ['workspace-events', workspaceId],
    queryFn: () => workspaceService.getEvents(workspaceId || ''),
    refetchInterval: 3000,
    enabled: !!workspaceId
  });

  // Fetch logs
  const { data: logs = [] } = useQuery({
    queryKey: ['workspace-logs', workspaceId],
    queryFn: () => workspaceService.getLogs(workspaceId || ''),
    refetchInterval: 3000,
    enabled: !!workspaceId
  });

  // Auto-scroll logs
  useEffect(() => {
    if (autoScroll && terminalEndRef.current) {
      terminalEndRef.current.scrollIntoView({ behavior: 'smooth' });
    }
  }, [logs, autoScroll, activeTab]);

  // Lifecycle Mutations
  const startMutation = useMutation({
    mutationFn: () => workspaceService.startWorkspace(workspaceId || ''),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toast.success(`Starting workspace '${data.name}'...`);
    },
    onError: (err: any) => toast.error(err.message || "Failed to start workspace")
  });

  const stopMutation = useMutation({
    mutationFn: () => workspaceService.stopWorkspace(workspaceId || ''),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toast.warning(`Stopping workspace '${data.name}'...`);
    },
    onError: (err: any) => toast.error(err.message || "Failed to stop workspace")
  });

  const restartMutation = useMutation({
    mutationFn: () => workspaceService.restartWorkspace(workspaceId || ''),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toast.info(`Restarting workspace '${data.name}'...`);
    },
    onError: (err: any) => toast.error(err.message || "Failed to restart workspace")
  });

  const deleteMutation = useMutation({
    mutationFn: () => workspaceService.deleteWorkspace(workspaceId || ''),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toast.success("Workspace deleted successfully");
      navigate('/dashboard');
    },
    onError: (err: any) => toast.error(err.message || "Failed to delete workspace"),
    onSettled: () => setIsDeleting(false)
  });

  // Ports Mutations
  const updatePortVisibilityMutation = useMutation({
    mutationFn: ({ portNum, visibility }: { portNum: number, visibility: "private" | "authenticated" | "public" }) => 
      workspaceService.updatePortVisibility(workspaceId || '', portNum, visibility),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      toast.success("Port access rules updated");
    },
    onError: (err: any) => toast.error(err.message)
  });

  const exposePortMutation = useMutation({
    mutationFn: (newPort: Omit<WorkspacePort, 'url' | 'status'>) => 
      workspaceService.exposePort(workspaceId || '', newPort),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      toast.success("Port forwarded successfully");
      setNewPortNum('');
      setNewPortName('');
    },
    onError: (err: any) => toast.error(err.message)
  });

  const unexposePortMutation = useMutation({
    mutationFn: (portNum: number) => workspaceService.unexposePort(workspaceId || '', portNum),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspace', workspaceId] });
      toast.warning("Port routing rules removed");
    },
    onError: (err: any) => toast.error(err.message)
  });

  const handleDeleteConfirm = () => {
    setIsDeleting(true);
    deleteMutation.mutate();
  };

  const handleExposePort = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPortNum) return;
    exposePortMutation.mutate({
      port: Number(newPortNum),
      name: newPortName || `port-${newPortNum}`,
      protocol: 'http',
      visibility: newPortVisibility
    });
  };

  // Status Styling Utility
  const getStatusBadge = (status: WorkspaceStatus) => {
    switch (status) {
      case 'running':
        return <Badge variant="success" className="gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />Running</Badge>;
      case 'stopped':
        return <Badge variant="secondary" className="gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-neutral-400" />Stopped</Badge>;
      case 'failed':
        return <Badge variant="danger" className="gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-red-500" />Failed</Badge>;
      case 'creating':
      case 'queued':
      case 'scheduling':
      case 'starting':
        return <Badge variant="info" className="gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-blue-500 animate-ping" />{status}</Badge>;
      case 'stopping':
        return <Badge variant="warning" className="gap-1.5"><span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />Stopping</Badge>;
      default:
        return <Badge variant="outline">{status}</Badge>;
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-6 w-32 bg-muted rounded animate-pulse" />
        <div className="h-12 bg-muted rounded animate-pulse" />
        <div className="h-64 bg-muted rounded animate-pulse" />
      </div>
    );
  }

  if (isError || !workspace) {
    return (
      <div className="flex flex-col items-center justify-center p-12 border border-dashed rounded-lg bg-card/50">
        <AlertCircle className="w-12 h-12 text-red-500 mb-4" />
        <h3 className="text-lg font-medium text-foreground">Workspace not found</h3>
        <p className="text-sm text-muted-foreground mt-2">The workspace may have been deleted or the URL is invalid.</p>
        <Link to="/dashboard" className="px-4 py-2 mt-4 bg-primary text-white text-sm font-medium rounded-md hover:bg-primary/90">
          Back to Dashboard
        </Link>
      </div>
    );
  }

  const workspaceConfigObj = {
    metadata: {
      name: workspace.name,
      description: workspace.description,
      tags: workspace.tags
    },
    source: workspace.repository ? {
      type: 'git' as const,
      repository: workspace.repository.url,
      branch: workspace.repository.branch,
      workingDirectory: workspace.repository.workingDirectory
    } : { type: 'empty' as const },
    environment: workspace.environment,
    resources: {
      cpu: workspace.resources.cpu,
      memory: workspace.resources.memory.replace('Gi', ''),
      gpu: workspace.resources.gpu
    },
    storage: {
      persistent: workspace.storage.persistent,
      size: workspace.storage.size.replace('Gi', ''),
      storageClass: workspace.storage.storageClass
    },
    environmentVariables: workspace.environmentVariables,
    ports: workspace.ports.map(p => ({
      port: p.port,
      name: p.name,
      protocol: p.protocol,
      visibility: p.visibility
    })),
    lifecycle: workspace.lifecycle
  };

  const jsonString = generateWorkspaceJson(workspaceConfigObj);
  const yamlString = generateWorkspaceYaml(workspaceConfigObj);

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Top Back Link */}
      <Link to="/dashboard" className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground transition-colors w-fit font-medium">
        <ArrowLeft className="w-4 h-4" />
        Back to Dashboard
      </Link>

      {/* Header controls block */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center p-6 border border-border/40 rounded-lg bg-card shadow-sm gap-4">
        
        {/* Title details */}
        <div className="min-w-0">
          <div className="flex items-center gap-3">
            <h1 className="text-lg font-bold text-foreground font-mono">{workspace.name}</h1>
            {getStatusBadge(workspace.status)}
          </div>
          {workspace.repository ? (
            <div className="text-[11px] text-muted-foreground mt-1 truncate">
              {workspace.repository.url} on <span className="font-mono bg-secondary px-1 rounded">{workspace.repository.branch}</span>
            </div>
          ) : (
            <div className="text-[11px] text-muted-foreground mt-1">Empty Workspace</div>
          )}
        </div>

        {/* Action button triggers */}
        <div className="flex gap-2">
          {workspace.status === 'running' ? (
            <>
              <Link
                to={`/workspaces/${workspace.id}/ide`}
                className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-primary hover:bg-primary/95 text-white rounded-md transition-all shadow-md"
              >
                Open IDE
                <ExternalLink className="w-4 h-4" />
              </Link>
              
              <button
                onClick={() => stopMutation.mutate()}
                disabled={stopMutation.isPending}
                className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-border/40 rounded-md hover:bg-secondary transition-colors disabled:opacity-50"
              >
                <StopCircle className="w-4 h-4" />
                Stop
              </button>
            </>
          ) : (workspace.status === 'stopped' || workspace.status === 'failed') ? (
            <button
              onClick={() => startMutation.mutate()}
              disabled={startMutation.isPending}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-primary hover:bg-primary/95 text-white rounded-md transition-all shadow-md"
            >
              <Play className="w-4 h-4" />
              Start Workspace
            </button>
          ) : (
            // Transition spins
            <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground font-mono">
              <RefreshCw className="w-4 h-4 animate-spin text-primary" />
              Synchronizing cluster...
            </div>
          )}

          <button
            onClick={() => restartMutation.mutate()}
            disabled={restartMutation.isPending || workspace.status !== 'running'}
            className="p-2 rounded-md border border-border/40 hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors disabled:opacity-40"
            title="Restart Instance"
          >
            <RefreshCw className={cn("w-4 h-4", restartMutation.isPending && "animate-spin")} />
          </button>

          <button
            onClick={() => setDeleteDialogOpen(true)}
            disabled={workspace.status === 'creating' || workspace.status === 'starting'}
            className="p-2 rounded-md border border-red-500/20 hover:bg-red-500/10 text-muted-foreground hover:text-red-500 transition-colors disabled:opacity-40"
            title="Delete Workspace"
          >
            <Trash2 className="w-4 h-4" />
          </button>
        </div>

      </div>

      {/* Navigation Tabs */}
      <div className="border-b border-border/40 flex font-mono text-xs select-none overflow-x-auto">
        {[
          { id: 'overview', label: 'Overview' },
          { id: 'ports', label: 'Exposed Ports' },
          { id: 'json', label: 'JSON spec' },
          { id: 'yaml', label: 'YAML spec' },
          { id: 'logs', label: 'Terminal logs' },
          { id: 'activity', label: 'Kubernetes Events' }
        ].map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id as any)}
            className={cn(
              "px-4 py-2.5 font-semibold border-b-2 -mb-[2px] transition-colors whitespace-nowrap",
              activeTab === tab.id 
                ? "border-primary text-primary bg-primary/5" 
                : "border-transparent text-muted-foreground hover:text-foreground"
            )}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {/* Tab Contents */}
      <div className="min-h-[300px]">
        {activeTab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 animate-in fade-in duration-100">
            
            {/* Left Block: Resource usage overview */}
            <div className="md:col-span-2 space-y-6">
              <div className="grid grid-cols-3 gap-4">
                <div className="p-4 border border-border/40 bg-card rounded-lg flex gap-3 items-center">
                  <div className="w-9 h-9 rounded bg-secondary flex items-center justify-center">
                    <Cpu className="w-4.5 h-4.5 text-muted-foreground" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-muted-foreground uppercase">CPU Core Limit</div>
                    <div className="text-sm font-bold font-mono text-foreground mt-0.5">{workspace.resources.cpu} Cores</div>
                  </div>
                </div>

                <div className="p-4 border border-border/40 bg-card rounded-lg flex gap-3 items-center">
                  <div className="w-9 h-9 rounded bg-secondary flex items-center justify-center">
                    <Database className="w-4.5 h-4.5 text-muted-foreground" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-muted-foreground uppercase">Memory Limit</div>
                    <div className="text-sm font-bold font-mono text-foreground mt-0.5">{workspace.resources.memory}</div>
                  </div>
                </div>

                <div className="p-4 border border-border/40 bg-card rounded-lg flex gap-3 items-center">
                  <div className="w-9 h-9 rounded bg-secondary flex items-center justify-center">
                    <Server className="w-4.5 h-4.5 text-muted-foreground" />
                  </div>
                  <div>
                    <div className="text-[10px] font-mono text-muted-foreground uppercase">Storage Mount</div>
                    <div className="text-sm font-bold font-mono text-foreground mt-0.5">{workspace.storage.size} SSD</div>
                  </div>
                </div>
              </div>

              {/* Installed Packages List */}
              <div className="border border-border/40 rounded-lg p-5 bg-card">
                <h3 className="text-xs font-semibold text-muted-foreground font-mono uppercase tracking-wider mb-4">Environment profile packages</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {workspace.environment.packages.map(pkg => (
                    <div key={pkg.id} className="p-3 border border-border/30 rounded bg-muted/20 flex justify-between items-center font-mono text-xs">
                      <div>
                        <div className="font-semibold text-foreground">{pkg.name}</div>
                        <div className="text-[10px] text-muted-foreground mt-0.5 truncate max-w-[200px]">{pkg.description}</div>
                      </div>
                      <span className="bg-secondary px-2 py-0.5 rounded text-[10px] text-muted-foreground shrink-0">{pkg.version}</span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* Right Block: Sidebar Metadata */}
            <div className="md:col-span-1 space-y-6">
              <div className="border border-border/40 bg-card rounded-lg p-5 space-y-4 font-mono text-xs">
                <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2">Workspace Specs</h3>
                
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Workspace ID:</span>
                  <span className="text-foreground font-bold">{workspace.id}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Created:</span>
                  <span className="text-foreground">{formatDate(workspace.createdAt)}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Node Instance:</span>
                  <span className="text-foreground">{workspace.nodeInfo || 'None (Suspended)'}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Auto-stop:</span>
                  <span className="text-foreground">{workspace.lifecycle.autoStopAfter || '30m'}</span>
                </div>

                <div className="flex justify-between">
                  <span className="text-muted-foreground">Base OS Stack:</span>
                  <span className="text-foreground capitalize">{workspace.environment.base}</span>
                </div>

                {workspace.resources.gpu && (
                  <div className="flex justify-between">
                    <span className="text-muted-foreground">GPU:</span>
                    <span className="text-primary font-bold">{workspace.resources.gpu.count}x {workspace.resources.gpu.type}</span>
                  </div>
                )}
              </div>

              {workspace.environmentVariables.length > 0 && (
                <div className="border border-border/40 bg-card rounded-lg p-5 font-mono text-xs">
                  <h3 className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider border-b border-border/40 pb-2 mb-3">Environment variables</h3>
                  <div className="space-y-2 max-h-48 overflow-y-auto">
                    {workspace.environmentVariables.map((ev, idx) => (
                      <div key={idx} className="flex justify-between hover:bg-muted/15 p-1 rounded">
                        <span className="text-muted-foreground truncate mr-2">{ev.key}</span>
                        <span className="text-foreground font-bold text-right truncate max-w-[150px]">
                          {ev.isSecret ? '••••••••' : ev.value}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

          </div>
        )}

        {activeTab === 'ports' && (
          <div className="space-y-6 animate-in fade-in duration-100">
            
            {/* Expose Port form */}
            <form onSubmit={handleExposePort} className="flex flex-col sm:flex-row gap-3 p-4 border border-border/40 rounded-lg bg-card/20 items-end sm:items-center">
              <div className="text-xs font-mono font-bold text-muted-foreground uppercase shrink-0 mr-4">Forward port:</div>
              <input
                type="number"
                placeholder="Port (e.g. 8080)"
                value={newPortNum}
                onChange={(e) => setNewPortNum(e.target.value ? Number(e.target.value) : '')}
                required
                className="w-full sm:w-28 px-3 py-1.5 text-xs border rounded bg-card border-border/40 text-foreground"
              />
              <input
                type="text"
                placeholder="Label (e.g. Web API)"
                value={newPortName}
                onChange={(e) => setNewPortName(e.target.value)}
                className="w-full sm:flex-1 px-3 py-1.5 text-xs border rounded bg-card border-border/40 text-foreground"
              />
              <select
                value={newPortVisibility}
                onChange={(e: any) => setNewPortVisibility(e.target.value)}
                className="w-full sm:w-32 px-3 py-1.5 text-xs border rounded bg-card border-border/40 text-foreground"
              >
                <option value="private">Private (Only you)</option>
                <option value="authenticated">Auth Users</option>
                <option value="public">Public (Open)</option>
              </select>
              <button
                type="submit"
                disabled={exposePortMutation.isPending}
                className="w-full sm:w-auto px-4 py-2 bg-primary hover:bg-primary/95 text-white text-xs font-semibold rounded-md flex items-center justify-center gap-1.5"
              >
                <Plus className="w-4 h-4" /> Expose Port
              </button>
            </form>

            {/* Ports forwarded list */}
            {workspace.ports.length === 0 ? (
              <div className="py-12 border border-dashed rounded-lg bg-card/10 text-center font-mono text-xs text-muted-foreground">
                No active ports exposed.
              </div>
            ) : (
              <div className="border border-border/40 rounded-lg overflow-hidden bg-card">
                <table className="w-full text-left border-collapse font-mono text-xs">
                  <thead>
                    <tr className="border-b border-border/40 bg-muted/40 text-[10px] text-muted-foreground uppercase">
                      <th className="p-3">Port</th>
                      <th className="p-3">Label</th>
                      <th className="p-3">Protocol</th>
                      <th className="p-3">Status</th>
                      <th className="p-3">Visibility access</th>
                      <th className="p-3">Local Forward Address</th>
                      <th className="p-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/25">
                    {workspace.ports.map(p => (
                      <tr key={p.port} className="hover:bg-muted/10">
                        
                        {/* Port number */}
                        <td className="p-3 font-bold text-primary">{p.port}</td>
                        
                        {/* Label */}
                        <td className="p-3 text-foreground">{p.name}</td>
                        
                        {/* Protocol */}
                        <td className="p-3 uppercase text-muted-foreground">{p.protocol}</td>
                        
                        {/* Status */}
                        <td className="p-3">
                          <span className={cn(
                            "inline-flex items-center px-1.5 py-0.5 rounded text-[10px] font-bold border",
                            p.status === 'active' 
                              ? "bg-emerald-500/10 text-emerald-500 border-emerald-500/20" 
                              : "bg-neutral-500/10 text-neutral-400 border-neutral-500/10"
                          )}>
                            {p.status}
                          </span>
                        </td>

                        {/* Visibility dropdown */}
                        <td className="p-3">
                          <select
                            value={p.visibility}
                            onChange={(e: any) => updatePortVisibilityMutation.mutate({ portNum: p.port, visibility: e.target.value })}
                            className="bg-transparent border border-border/40 rounded px-1.5 py-0.5 text-[10px]"
                          >
                            <option value="private">Private</option>
                            <option value="authenticated">Auth Only</option>
                            <option value="public">Public</option>
                          </select>
                        </td>

                        {/* Forward Link */}
                        <td className="p-3 truncate max-w-[250px]">
                          {p.status === 'active' && p.url ? (
                            <a 
                              href={p.url} 
                              target="_blank" 
                              rel="noreferrer"
                              className="text-primary hover:underline flex items-center gap-1"
                            >
                              {p.url}
                              <ExternalLink className="w-3 h-3 shrink-0" />
                            </a>
                          ) : (
                            <span className="text-muted-foreground/60 italic">Proxy inactive</span>
                          )}
                        </td>

                        {/* Delete action */}
                        <td className="p-3 text-right">
                          <button
                            onClick={() => unexposePortMutation.mutate(p.port)}
                            className="text-muted-foreground hover:text-red-500 p-1"
                            title="Unexpose"
                          >
                            <Trash2 className="w-4.5 h-4.5" />
                          </button>
                        </td>

                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {activeTab === 'json' && (
          <div className="space-y-4 animate-in fade-in duration-100">
            <div className="flex justify-between items-center font-mono text-xs">
              <span className="text-muted-foreground">Read-only JSON manifest generated by active spec.</span>
              <button 
                onClick={() => {
                  navigator.clipboard.writeText(jsonString);
                  toast.success("JSON configuration copied to clipboard");
                }}
                className="flex items-center gap-1 text-primary hover:underline"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Code
              </button>
            </div>
            
            <div className="border border-border/40 rounded-lg overflow-hidden h-[400px]">
              <Editor
                height="100%"
                language="json"
                theme={theme === 'dark' ? 'vs-dark' : 'light'}
                value={jsonString}
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  fontSize: 12,
                  fontFamily: 'JetBrains Mono, Courier New, monospace',
                  automaticLayout: true
                }}
              />
            </div>
          </div>
        )}

        {activeTab === 'yaml' && (
          <div className="space-y-4 animate-in fade-in duration-100">
            <div className="flex justify-between items-center font-mono text-xs">
              <span className="text-muted-foreground">Read-only YAML manifest generated by active spec.</span>
              <button 
                onClick={() => {
                  navigator.clipboard.writeText(yamlString);
                  toast.success("YAML configuration copied to clipboard");
                }}
                className="flex items-center gap-1 text-primary hover:underline"
              >
                <Copy className="w-3.5 h-3.5" /> Copy Code
              </button>
            </div>
            
            <div className="border border-border/40 rounded-lg overflow-hidden h-[400px]">
              <Editor
                height="100%"
                language="yaml"
                theme={theme === 'dark' ? 'vs-dark' : 'light'}
                value={yamlString}
                options={{
                  readOnly: true,
                  minimap: { enabled: false },
                  fontSize: 12,
                  fontFamily: 'JetBrains Mono, Courier New, monospace',
                  automaticLayout: true
                }}
              />
            </div>
          </div>
        )}

        {activeTab === 'logs' && (
          <div className="space-y-4 animate-in fade-in duration-100">
            {/* Logs controls toolbar */}
            <div className="flex flex-col sm:flex-row gap-3 justify-between items-start sm:items-center">
              
              {/* Filter */}
              <div className="relative w-full sm:w-72">
                <Search className="absolute left-2.5 top-2 w-3.5 h-3.5 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Filter console output..."
                  value={logFilter}
                  onChange={(e) => setLogFilter(e.target.value)}
                  className="w-full pl-8 pr-3 py-1 text-xs border rounded bg-card border-border/40 text-foreground outline-none font-mono"
                />
              </div>

              {/* Actions */}
              <div className="flex gap-3 items-center text-xs font-mono shrink-0 select-none">
                <label className="flex items-center gap-1.5 text-muted-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={autoScroll}
                    onChange={(e) => setAutoScroll(e.target.checked)}
                    className="w-3.5 h-3.5"
                  />
                  Auto-scroll
                </label>
                
                <button
                  onClick={() => {
                    const text = logs.join('\n');
                    const blob = new Blob([text], { type: 'text/plain' });
                    const url = URL.createObjectURL(blob);
                    const link = document.createElement('a');
                    link.href = url;
                    link.download = `${workspace.name}-console.log`;
                    link.click();
                    URL.revokeObjectURL(url);
                  }}
                  className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
                >
                  <Download className="w-3.5 h-3.5" /> Download
                </button>
              </div>

            </div>

            {/* Terminal Emulator View */}
            <div className="border border-border/40 bg-zinc-950 text-zinc-200 rounded-lg p-4 font-mono text-xs h-96 overflow-y-auto flex flex-col gap-1 shadow-inner selection:bg-zinc-800">
              {logs
                .filter(l => l.toLowerCase().includes(logFilter.toLowerCase()))
                .map((log, idx) => {
                  let isErr = log.toLowerCase().includes('error') || log.toLowerCase().includes('failed');
                  return (
                    <div 
                      key={idx} 
                      className={cn(
                        "whitespace-pre-wrap leading-relaxed",
                        isErr ? "text-red-400" : log.includes('INFO') ? "text-emerald-400/80" : "text-zinc-300"
                      )}
                    >
                      {log}
                    </div>
                  );
                })}
              <div ref={terminalEndRef} />
            </div>
            
            <div className="text-[10px] text-muted-foreground flex items-center gap-1">
              <Info className="w-3.5 h-3.5" />
              <span>Real-time container output. Logs are cleared and re-initialized when environment is suspended.</span>
            </div>
          </div>
        )}

        {activeTab === 'activity' && (
          <div className="space-y-4 animate-in fade-in duration-100">
            <h3 className="text-xs font-semibold text-muted-foreground font-mono uppercase tracking-wider">Kubernetes Scheduler Events Timeline</h3>
            
            {events.length === 0 ? (
              <div className="py-12 border border-dashed rounded-lg bg-card/10 text-center font-mono text-xs text-muted-foreground">
                No scheduler events found.
              </div>
            ) : (
              <div className="relative border-l-2 border-border/40 pl-6 ml-3 space-y-6 py-2">
                {events.map((evt) => {
                  let colorClass = "bg-primary text-primary-foreground";
                  let Icon = Info;

                  if (evt.type === 'success') {
                    colorClass = "bg-emerald-500 text-white";
                    Icon = Check;
                  } else if (evt.type === 'warning') {
                    colorClass = "bg-amber-500 text-white";
                    Icon = AlertTriangle;
                  } else if (evt.type === 'error') {
                    colorClass = "bg-red-500 text-white";
                    Icon = AlertCircle;
                  }

                  return (
                    <div key={evt.id} className="relative font-mono text-xs">
                      {/* Timeline dot */}
                      <span className={cn(
                        "absolute -left-[35px] top-0.5 w-6 h-6 rounded-full border border-card flex items-center justify-center shadow-sm shrink-0",
                        colorClass
                      )}>
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      
                      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-1.5">
                        <span className="font-semibold text-foreground">{evt.message}</span>
                        <span className="text-[10px] text-muted-foreground font-mono">{formatDate(evt.timestamp)}</span>
                      </div>
                      {evt.step && (
                        <div className="text-[10px] text-muted-foreground/80 mt-1 capitalize">
                          Scheduling phase: <span className="bg-secondary px-1 py-0.5 rounded text-foreground">{evt.step}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Confirmation delete modal */}
      <ConfirmDialog
        isOpen={deleteDialogOpen}
        title="Delete cloud workspace?"
        description={`Are you absolutely sure you want to delete '${workspace.name}'? This action will permanently reclaim container volumes and delete all unsaved repository state. This cannot be undone.`}
        confirmText="Permanently Delete"
        cancelText="Keep Workspace"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteDialogOpen(false)}
      />

    </div>
  );
};
