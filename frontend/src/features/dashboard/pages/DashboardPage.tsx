import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Plus, Terminal, Cpu, Database, Layers, Search, Sparkles, BookOpen } from 'lucide-react';
import { workspaceService } from '../../../services/api';
import type { WorkspaceTemplate } from '../../../types';
import { Badge } from '../../../components/ui/badge';

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const [search, setSearch] = useState('');

  // Fetch templates
  const { data: templates = [], isLoading } = useQuery<WorkspaceTemplate[]>({
    queryKey: ['templates'],
    queryFn: workspaceService.getTemplates
  });

  const filteredTemplates = templates.filter(t => 
    t.name.toLowerCase().includes(search.toLowerCase()) || 
    t.description.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <div className="space-y-8 animate-in fade-in duration-200">
      
      {/* Welcome & Intro Hero Section */}
      <div className="relative overflow-hidden rounded-xl border border-border/40 bg-gradient-to-r from-primary/5 via-secondary/30 to-background p-6 md:p-8">
        <div className="relative z-10 max-w-2xl space-y-3">
          <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-primary/10 border border-primary/20 text-[10px] font-semibold text-primary uppercase tracking-wider font-mono">
            <Sparkles className="w-3 h-3" />
            Infrastructure Designer
          </div>
          <h1 className="text-2xl md:text-3xl font-extrabold tracking-tight text-foreground">
            Design Cloud Development Workspaces
          </h1>
          <p className="text-xs md:text-sm text-muted-foreground leading-relaxed">
            Configure declarative development pods with your favorite languages, tools, compute specifications, and port rules. Generate, download, and launch production-grade Kubernetes YAML specs instantly.
          </p>
          <div className="pt-2">
            <Link 
              to="/workspaces/new" 
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary hover:bg-primary/95 text-primary-foreground shadow-lg shadow-primary/20 rounded-md transition-all outline-none active:scale-[0.98]"
            >
              <Plus className="w-4 h-4" />
              Design Custom Workspace
            </Link>
          </div>
        </div>
        {/* Subtle background glow */}
        <div className="absolute right-0 bottom-0 top-0 w-80 bg-gradient-to-l from-primary/10 to-transparent blur-3xl pointer-events-none" />
      </div>

      {/* Templates Catalog header & search */}
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
          <div>
            <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-primary" />
              Start from a Curated Environment Template
            </h2>
            <p className="text-xs text-muted-foreground mt-0.5">Choose a pre-configured stack template to customize and generate your YAML specification.</p>
          </div>

          <div className="relative w-full sm:w-72">
            <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Search templates..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-9 pr-4 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
            />
          </div>
        </div>

        {/* Templates Grid */}
        {isLoading ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="h-48 bg-muted rounded-xl animate-pulse" />
            ))}
          </div>
        ) : filteredTemplates.length === 0 ? (
          <div className="flex flex-col items-center justify-center p-12 border border-dashed rounded-lg bg-card/20 text-center max-w-xl mx-auto">
            <BookOpen className="w-10 h-10 text-muted-foreground/60 mb-3" />
            <h3 className="text-sm font-semibold text-foreground">No templates match search</h3>
            <p className="text-xs text-muted-foreground mt-1">Try matching another keyword or create a custom specification from scratch.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
            {filteredTemplates.map(tpl => (
              <div 
                key={tpl.id}
                className="bg-card border border-border/40 hover:border-border rounded-xl p-5 flex flex-col justify-between shadow-sm hover:shadow-md transition-all relative overflow-hidden group"
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2.5">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Terminal className="w-4 h-4" />
                      </div>
                      <h3 className="font-semibold text-sm text-foreground truncate">{tpl.name}</h3>
                    </div>
                    {tpl.isUserTemplate && <Badge variant="outline" className="text-[8px]">Custom</Badge>}
                  </div>

                  <p className="text-xs text-muted-foreground mt-3 leading-relaxed line-clamp-3 min-h-[50px]">
                    {tpl.description}
                  </p>

                  {/* CPU/Memory */}
                  <div className="mt-4 flex gap-4 text-[10px] font-mono text-muted-foreground">
                    <span className="flex items-center gap-1"><Cpu className="w-3.5 h-3.5" />{tpl.resources.cpu} vCPU</span>
                    <span className="flex items-center gap-1"><Database className="w-3.5 h-3.5" />{tpl.resources.memory} GiB RAM</span>
                  </div>

                  {/* Package badges */}
                  <div className="mt-4 flex flex-wrap gap-1">
                    {tpl.packages.slice(0, 4).map(p => (
                      <span key={p.id} className="text-[8px] bg-secondary border border-border/20 rounded px-1.5 py-0.5 font-mono text-foreground/80">
                        {p.name}
                      </span>
                    ))}
                    {tpl.packages.length > 4 && (
                      <span className="text-[8px] text-muted-foreground font-mono">+ {tpl.packages.length - 4} more</span>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-3 border-t border-border/30 flex justify-between items-center text-[10px] text-muted-foreground font-mono">
                  <span>Updated {new Date(tpl.lastUpdated).toLocaleDateString()}</span>
                  <button
                    onClick={() => navigate(`/workspaces/new?template=${tpl.id}`)}
                    className="px-3 py-1 bg-secondary hover:bg-secondary-foreground hover:text-background text-foreground font-bold rounded transition-colors text-[10px] cursor-pointer"
                  >
                    Use Template
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

    </div>
  );
};
