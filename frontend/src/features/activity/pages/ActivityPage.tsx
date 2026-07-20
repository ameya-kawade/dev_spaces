import React, { useState, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Activity, Search, AlertCircle, AlertTriangle, Check, Info, Clock } from 'lucide-react';
import { workspaceService } from '../../../services/api';
import type { Workspace, WorkspaceEvent } from '../../../types';
import { formatDate } from '../../../lib/utils';
import { cn } from '../../../lib/utils';

interface CombinedEvent extends WorkspaceEvent {
  workspaceId: string;
  workspaceName: string;
}

export const ActivityPage: React.FC = () => {
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [combinedEvents, setCombinedEvents] = useState<CombinedEvent[]>([]);

  // Fetch workspaces list
  const { data: workspaces = [], isLoading } = useQuery<Workspace[]>({
    queryKey: ['workspaces'],
    queryFn: workspaceService.getWorkspaces
  });

  // Combine events from all workspaces on fetch
  useEffect(() => {
    if (workspaces.length === 0) return;

    const fetchAllEvents = async () => {
      const allEventsPromises = workspaces.map(async ws => {
        try {
          const evts = await workspaceService.getEvents(ws.id);
          return evts.map(evt => ({
            ...evt,
            workspaceId: ws.id,
            workspaceName: ws.name
          }));
        } catch {
          return [];
        }
      });

      const resolved = await Promise.all(allEventsPromises);
      const flattened = resolved.flat().sort((a, b) => 
        new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
      );
      setCombinedEvents(flattened);
    };

    fetchAllEvents();
  }, [workspaces]);

  // Filter logs logic
  const filteredEvents = combinedEvents.filter(evt => {
    const matchesSearch = 
      evt.message.toLowerCase().includes(search.toLowerCase()) || 
      evt.workspaceName.toLowerCase().includes(search.toLowerCase()) ||
      (evt.step && evt.step.toLowerCase().includes(search.toLowerCase()));

    const matchesType = typeFilter === 'all' || evt.type === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header */}
      <div>
        <h1 className="text-xl font-bold tracking-tight text-foreground">Global Activity Log</h1>
        <p className="text-xs text-muted-foreground mt-1">Audit Kubernetes orchestrations, workspace lifecycles, and network routings.</p>
      </div>

      {/* Filter toolbar */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center bg-card/40 border border-border/40 p-4 rounded-lg">
        
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search event logs or workspace name..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border rounded-md bg-card/60 border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
          />
        </div>

        {/* Severity filter tabs */}
        <div className="flex gap-1 items-center font-mono">
          {[
            { id: 'all', label: 'All Events' },
            { id: 'info', label: 'Info' },
            { id: 'success', label: 'Success' },
            { id: 'warning', label: 'Warning' },
            { id: 'error', label: 'Error' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setTypeFilter(tab.id)}
              className={cn(
                "px-2.5 py-1 rounded text-xs transition-colors",
                typeFilter === tab.id 
                  ? "bg-secondary text-foreground font-medium" 
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

      </div>

      {/* Audit timeline list */}
      {isLoading ? (
        <div className="space-y-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-16 bg-muted rounded animate-pulse" />
          ))}
        </div>
      ) : filteredEvents.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 border border-dashed rounded-lg bg-card/10 text-center font-mono text-xs text-muted-foreground">
          <Activity className="w-10 h-10 text-muted-foreground/60 mb-3" />
          <h3 className="text-sm font-semibold text-foreground">No logs captured</h3>
          <p className="text-xs text-muted-foreground mt-1">Audit log is clean.</p>
        </div>
      ) : (
        <div className="border border-border/40 rounded-lg overflow-hidden bg-card divide-y divide-border/30">
          {filteredEvents.map((evt, idx) => {
            let colorClass = "bg-primary/10 text-primary border-primary/20";
            let Icon = Info;

            if (evt.type === 'success') {
              colorClass = "bg-emerald-500/10 text-emerald-500 border-emerald-500/20";
              Icon = Check;
            } else if (evt.type === 'warning') {
              colorClass = "bg-amber-500/10 text-amber-500 border-amber-500/20";
              Icon = AlertTriangle;
            } else if (evt.type === 'error') {
              colorClass = "bg-red-500/10 text-red-500 border-red-500/20";
              Icon = AlertCircle;
            }

            return (
              <div 
                key={evt.id || idx}
                className="p-4 hover:bg-muted/10 transition-colors flex gap-4 items-start font-mono text-xs"
              >
                {/* Event Severity Icon */}
                <div className={cn(
                  "w-8 h-8 rounded-full border flex items-center justify-center shrink-0",
                  colorClass
                )}>
                  <Icon className="w-4 h-4" />
                </div>

                <div className="flex-1 min-w-0">
                  <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-1">
                    <span className="font-semibold text-foreground leading-normal">{evt.message}</span>
                    <span className="text-[10px] text-muted-foreground shrink-0 flex items-center gap-1">
                      <Clock className="w-3 h-3" />
                      {formatDate(evt.timestamp)}
                    </span>
                  </div>
                  
                  <div className="mt-2 flex flex-wrap gap-2 text-[10px]">
                    <span className="text-muted-foreground">Target Workspace:</span>
                    <span className="bg-secondary px-1.5 py-0.5 rounded text-foreground font-semibold">{evt.workspaceName}</span>
                    {evt.step && (
                      <>
                        <span className="text-muted-foreground/60">|</span>
                        <span className="text-muted-foreground">Orchestration Phase:</span>
                        <span className="bg-secondary px-1.5 py-0.5 rounded text-foreground capitalize">{evt.step}</span>
                      </>
                    )}
                  </div>
                </div>

              </div>
            );
          })}
        </div>
      )}

    </div>
  );
};
