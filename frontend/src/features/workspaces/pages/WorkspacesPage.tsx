import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Search, Plus, Terminal, RefreshCw, StopCircle, Play, Trash2, ExternalLink, Filter, ArrowUpDown } from 'lucide-react';
import { workspaceService } from '../../../services/api';
import type { Workspace, WorkspaceStatus } from '../../../types';
import { Badge } from '../../../components/ui/badge';
import { ConfirmDialog } from '../../../components/ui/dialog';
import { toast } from '../../../components/ui/toast';
import { formatDate, timeAgo, cn } from '../../../lib/utils';

type SortField = 'name' | 'createdAt' | 'lastActiveAt';
type SortOrder = 'asc' | 'desc';

export const WorkspacesPage: React.FC = () => {
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [sortField, setSortField] = useState<SortField>('lastActiveAt');
  const [sortOrder, setSortOrder] = useState<SortOrder>('desc');

  const [deleteTarget, setDeleteTarget] = useState<Workspace | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Fetch workspaces with polling
  const { data: workspaces = [], isLoading } = useQuery<Workspace[]>({
    queryKey: ['workspaces'],
    queryFn: workspaceService.getWorkspaces,
    refetchInterval: 3000
  });

  // Lifecycle mutations
  const startMutation = useMutation({
    mutationFn: (id: string) => workspaceService.startWorkspace(id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toast.success(`Starting workspace '${data.name}'...`);
    },
    onError: (err: any) => toast.error(err.message || "Failed to start workspace")
  });

  const stopMutation = useMutation({
    mutationFn: (id: string) => workspaceService.stopWorkspace(id),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toast.warning(`Stopping workspace '${data.name}'...`);
    },
    onError: (err: any) => toast.error(err.message || "Failed to stop workspace")
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => workspaceService.deleteWorkspace(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['workspaces'] });
      toast.success("Workspace deleted successfully");
      setDeleteTarget(null);
    },
    onError: (err: any) => toast.error(err.message || "Failed to delete workspace"),
    onSettled: () => setIsDeleting(false)
  });

  const handleDeleteConfirm = () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    deleteMutation.mutate(deleteTarget.id);
  };

  const toggleSort = (field: SortField) => {
    if (sortField === field) {
      setSortOrder(sortOrder === 'asc' ? 'desc' : 'asc');
    } else {
      setSortField(field);
      setSortOrder('desc');
    }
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

  // Filter & Sort Logic
  const filteredWorkspaces = workspaces
    .filter(ws => {
      const matchesSearch = 
        ws.name.toLowerCase().includes(search.toLowerCase()) ||
        (ws.repository?.url && ws.repository.url.toLowerCase().includes(search.toLowerCase())) ||
        ws.environment.base.toLowerCase().includes(search.toLowerCase());

      const isPending = ['creating', 'queued', 'scheduling', 'starting', 'stopping'].includes(ws.status);
      const matchesStatus = 
        statusFilter === 'all' ||
        (statusFilter === 'running' && ws.status === 'running') ||
        (statusFilter === 'stopped' && ws.status === 'stopped') ||
        (statusFilter === 'pending' && isPending) ||
        (statusFilter === 'failed' && ws.status === 'failed');

      return matchesSearch && matchesStatus;
    })
    .sort((a, b) => {
      let comparison = 0;
      if (sortField === 'name') {
        comparison = a.name.localeCompare(b.name);
      } else {
        const dateA = new Date(a[sortField]).getTime();
        const dateB = new Date(b[sortField]).getTime();
        comparison = dateA - dateB;
      }
      return sortOrder === 'asc' ? comparison : -comparison;
    });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Workspaces</h1>
          <p className="text-xs text-muted-foreground mt-1">Configure, start, and audit your active development environments.</p>
        </div>
        <Link 
          to="/workspaces/new" 
          className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary hover:bg-primary/95 text-primary-foreground shadow-lg shadow-primary/20 rounded-md transition-all outline-none"
        >
          <Plus className="w-4.5 h-4.5" />
          Create workspace
        </Link>
      </div>

      {/* Filters & Search Toolbar */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center bg-card/40 border border-border/40 p-4 rounded-lg">
        
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search name, repository, environment..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border rounded-md bg-card/60 border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary transition-all placeholder:text-muted-foreground"
          />
        </div>

        {/* Status Filters */}
        <div className="flex flex-wrap gap-1 items-center">
          <span className="text-[10px] font-medium text-muted-foreground uppercase mr-2 flex items-center gap-1">
            <Filter className="w-3 h-3" /> Filter:
          </span>
          {[
            { id: 'all', label: 'All' },
            { id: 'running', label: 'Running' },
            { id: 'stopped', label: 'Stopped' },
            { id: 'pending', label: 'Pending' },
            { id: 'failed', label: 'Failed' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setStatusFilter(tab.id)}
              className={cn(
                "px-2.5 py-1 rounded text-xs transition-colors",
                statusFilter === tab.id 
                  ? "bg-secondary text-foreground font-medium" 
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

      </div>

      {/* Workspaces List/Table */}
      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-14 bg-muted rounded animate-pulse" />
          ))}
        </div>
      ) : filteredWorkspaces.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 border border-dashed rounded-lg bg-card/10 text-center">
          <Terminal className="w-10 h-10 text-muted-foreground/60 mb-3" />
          <h3 className="text-sm font-semibold text-foreground">No workspaces found</h3>
          <p className="text-xs text-muted-foreground mt-1 max-w-sm">
            Try adjusting your search filters or create a new workspace.
          </p>
        </div>
      ) : (
        /* Responsive Desktop Table & Mobile Cards */
        <div className="overflow-x-auto border border-border/40 rounded-lg bg-card">
          <table className="w-full text-left border-collapse min-w-[800px]">
            <thead>
              <tr className="border-b border-border/40 bg-muted/30 text-[10px] font-mono text-muted-foreground uppercase tracking-wider select-none">
                <th className="p-4">
                  <button onClick={() => toggleSort('name')} className="flex items-center gap-1.5 hover:text-foreground">
                    Workspace
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="p-4">Repository</th>
                <th className="p-4">Environment</th>
                <th className="p-4">Status</th>
                <th className="p-4">Resources</th>
                <th className="p-4">
                  <button onClick={() => toggleSort('createdAt')} className="flex items-center gap-1.5 hover:text-foreground">
                    Created
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="p-4">
                  <button onClick={() => toggleSort('lastActiveAt')} className="flex items-center gap-1.5 hover:text-foreground">
                    Last Active
                    <ArrowUpDown className="w-3 h-3" />
                  </button>
                </th>
                <th className="p-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border/30 text-xs font-mono">
              {filteredWorkspaces.map(ws => (
                <tr 
                  key={ws.id}
                  className="hover:bg-muted/10 transition-colors group"
                >
                  {/* Name */}
                  <td className="p-4 font-semibold text-foreground">
                    <Link to={`/workspaces/${ws.id}`} className="hover:text-primary transition-colors flex items-center gap-2">
                      <Terminal className="w-4 h-4 text-muted-foreground shrink-0" />
                      {ws.name}
                    </Link>
                  </td>

                  {/* Repository */}
                  <td className="p-4 text-muted-foreground max-w-[200px] truncate">
                    {ws.repository ? (
                      <a href={ws.repository.url} target="_blank" rel="noreferrer" className="hover:underline flex items-center gap-1">
                        {ws.repository.name}
                        <span className="text-[9px] bg-secondary px-1.5 py-0.5 rounded shrink-0">{ws.repository.branch}</span>
                      </a>
                    ) : (
                      <span className="italic text-[10px]">None</span>
                    )}
                  </td>

                  {/* Environment */}
                  <td className="p-4 capitalize text-foreground">
                    <div className="flex items-center gap-2">
                      <span className="text-[10px] bg-secondary px-1.5 py-0.5 rounded border border-border/20 text-foreground/80">{ws.environment.base}</span>
                      <span className="text-[10px] text-muted-foreground">({ws.environment.packages.length} packages)</span>
                    </div>
                  </td>

                  {/* Status */}
                  <td className="p-4">{getStatusBadge(ws.status)}</td>

                  {/* Resources */}
                  <td className="p-4 text-muted-foreground">
                    <div className="flex flex-col gap-0.5">
                      <span>{ws.resources.cpu} vCPU / {ws.resources.memory} RAM</span>
                      <span className="text-[9px]">SSD: {ws.storage.size}</span>
                    </div>
                  </td>

                  {/* Created */}
                  <td className="p-4 text-muted-foreground">{formatDate(ws.createdAt)}</td>

                  {/* Last active */}
                  <td className="p-4 text-muted-foreground">
                    {ws.status === 'running' && ws.uptime ? (
                      <span className="text-emerald-500 font-medium">Uptime: {ws.uptime}</span>
                    ) : (
                      timeAgo(ws.lastActiveAt)
                    )}
                  </td>

                  {/* Actions */}
                  <td className="p-4 text-right">
                    <div className="flex gap-1.5 justify-end items-center">
                      {ws.status === 'running' ? (
                        <>
                          <Link
                            to={`/workspaces/${ws.id}/ide`}
                            className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold bg-primary hover:bg-primary/90 text-white rounded transition-colors"
                          >
                            Open IDE
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                          <button
                            onClick={() => stopMutation.mutate(ws.id)}
                            disabled={stopMutation.isPending}
                            className="p-1 rounded hover:bg-secondary text-muted-foreground hover:text-foreground transition-colors"
                            title="Stop"
                          >
                            <StopCircle className="w-4 h-4" />
                          </button>
                        </>
                      ) : ws.status === 'stopped' || ws.status === 'failed' ? (
                        <>
                          <button
                            onClick={() => startMutation.mutate(ws.id)}
                            disabled={startMutation.isPending}
                            className="flex items-center gap-1 px-2 py-1 text-[10px] font-semibold bg-secondary hover:bg-secondary-foreground hover:text-background text-foreground rounded transition-colors"
                          >
                            Start
                            <Play className="w-3 h-3" />
                          </button>
                          <button
                            onClick={() => setDeleteTarget(ws)}
                            className="p-1 rounded hover:bg-red-500/10 text-muted-foreground hover:text-red-500 transition-colors"
                            title="Delete"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </>
                      ) : (
                        <div className="flex items-center gap-1 text-muted-foreground text-[10px]">
                          <RefreshCw className="w-3 h-3 animate-spin" />
                          Pending
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Confirmation delete modal */}
      <ConfirmDialog
        isOpen={!!deleteTarget}
        title="Delete cloud workspace?"
        description={`Are you absolutely sure you want to delete '${deleteTarget?.name}'? This action will permanently reclaim container volumes and delete all unsaved repository state. This cannot be undone.`}
        confirmText="Permanently Delete"
        cancelText="Keep Workspace"
        variant="danger"
        isLoading={isDeleting}
        onConfirm={handleDeleteConfirm}
        onCancel={() => setDeleteTarget(null)}
      />

    </div>
  );
};
