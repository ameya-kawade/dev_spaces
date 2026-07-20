import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Database, Plus, Search, Check, Cpu, Layers } from 'lucide-react';
import { workspaceService } from '../../../services/api';
import type { WorkspaceTemplate, WorkspacePackage, CatalogPackage } from '../../../types';
import { Badge } from '../../../components/ui/badge';
import { toast } from '../../../components/ui/toast';
import { cn } from '../../../lib/utils';

export const TemplatesPage: React.FC = () => {
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [search, setSearch] = useState('');
  const [activeCategory, setActiveCategory] = useState<'all' | 'curated' | 'custom'>('all');
  
  // Custom template modal states
  const [createModalOpen, setCreateModalOpen] = useState(false);
  const [newTemplateName, setNewTemplateName] = useState('');
  const [newTemplateDesc, setNewTemplateDesc] = useState('');
  const [newTemplateCpu, setNewTemplateCpu] = useState('2');
  const [newTemplateMem, setNewTemplateMem] = useState('4');
  const [selectedPkgs, setSelectedPkgs] = useState<string[]>([]);

  // Fetch templates
  const { data: templates = [], isLoading } = useQuery<WorkspaceTemplate[]>({
    queryKey: ['templates'],
    queryFn: workspaceService.getTemplates
  });

  // Fetch catalog packages
  const { data: packages = [] } = useQuery<CatalogPackage[]>({
    queryKey: ['packagesCatalog'],
    queryFn: () => workspaceService.getPackages()
  });

  // Mutation to create custom template
  const createTemplateMutation = useMutation({
    mutationFn: (newTpl: Omit<WorkspaceTemplate, 'id' | 'lastUpdated'>) => workspaceService.createTemplate(newTpl),
    onSuccess: (data) => {
      queryClient.invalidateQueries({ queryKey: ['templates'] });
      toast.success(`Template '${data.name}' created successfully!`);
      setCreateModalOpen(false);
      resetCreateForm();
    },
    onError: (err: any) => toast.error(err.message || "Failed to create template")
  });

  const resetCreateForm = () => {
    setNewTemplateName('');
    setNewTemplateDesc('');
    setNewTemplateCpu('2');
    setNewTemplateMem('4');
    setSelectedPkgs([]);
  };

  const handleCreateTemplate = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTemplateName.trim()) return;

    // Resolve package details from selected keys
    const resolvedPkgs: WorkspacePackage[] = selectedPkgs.map(id => {
      const p = packages.find(x => x.id === id);
      if (!p) return null;
      return {
        id: p.id,
        name: p.name,
        packageName: p.versions[0].backendPackageId,
        version: p.versions[0].label,
        category: p.category,
        description: p.description
      };
    }).filter(Boolean) as WorkspacePackage[];

    createTemplateMutation.mutate({
      name: newTemplateName.trim(),
      description: newTemplateDesc.trim(),
      packages: resolvedPkgs,
      resources: {
        cpu: newTemplateCpu,
        memory: newTemplateMem
      },
      icon: 'Layers'
    });
  };

  // Filter templates list
  const filteredTemplates = templates.filter(t => {
    const matchesSearch = 
      t.name.toLowerCase().includes(search.toLowerCase()) || 
      t.description.toLowerCase().includes(search.toLowerCase());

    const matchesCategory = 
      activeCategory === 'all' || 
      (activeCategory === 'curated' && !t.isUserTemplate) || 
      (activeCategory === 'custom' && t.isUserTemplate);

    return matchesSearch && matchesCategory;
  });

  const togglePackageSelection = (pkgId: string) => {
    setSelectedPkgs(prev => 
      prev.includes(pkgId) ? prev.filter(id => id !== pkgId) : [...prev, pkgId]
    );
  };

  return (
    <div className="space-y-6 animate-in fade-in duration-200">
      
      {/* Header */}
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight text-foreground">Templates</h1>
          <p className="text-xs text-muted-foreground mt-1">Spin up reusable environments or build custom preset definitions.</p>
        </div>
        
        <button 
          onClick={() => setCreateModalOpen(true)}
          className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-primary hover:bg-primary/95 text-white rounded-md transition-all shadow-lg shadow-primary/20"
        >
          <Plus className="w-4.5 h-4.5" />
          Create custom template
        </button>
      </div>

      {/* Toolbar Filter */}
      <div className="flex flex-col md:flex-row gap-4 justify-between items-start md:items-center bg-card/40 border border-border/40 p-4 rounded-lg">
        
        {/* Search */}
        <div className="relative w-full md:w-80">
          <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search templates name or description..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full pl-9 pr-4 py-2 text-xs border rounded-md bg-card/60 border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
          />
        </div>

        {/* Filter categories */}
        <div className="flex gap-1 items-center font-mono">
          {[
            { id: 'all', label: 'All Templates' },
            { id: 'curated', label: 'Curated Stack' },
            { id: 'custom', label: 'Custom User Presets' }
          ].map(tab => (
            <button
              key={tab.id}
              onClick={() => setActiveCategory(tab.id as any)}
              className={cn(
                "px-2.5 py-1 rounded text-xs transition-colors",
                activeCategory === tab.id 
                  ? "bg-secondary text-foreground font-medium" 
                  : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
              )}
            >
              {tab.label}
            </button>
          ))}
        </div>

      </div>

      {/* Templates Grid list */}
      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="h-44 bg-muted rounded animate-pulse" />
          ))}
        </div>
      ) : filteredTemplates.length === 0 ? (
        <div className="flex flex-col items-center justify-center p-12 border border-dashed rounded-lg bg-card/10 text-center">
          <Database className="w-10 h-10 text-muted-foreground/60 mb-3" />
          <h3 className="text-sm font-semibold text-foreground">No templates found</h3>
          <p className="text-xs text-muted-foreground mt-1">Try adapting search strings or build a new custom template preset.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
          {filteredTemplates.map(tpl => {
            return (
              <div 
                key={tpl.id}
                className="bg-card border border-border/40 hover:border-border rounded-lg p-5 flex flex-col justify-between shadow-sm transition-all relative overflow-hidden group"
              >
                <div>
                  <div className="flex justify-between items-start gap-2">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded bg-primary/10 text-primary flex items-center justify-center shrink-0">
                        <Layers className="w-4.5 h-4.5" />
                      </div>
                      <h3 className="font-semibold text-sm text-foreground truncate">{tpl.name}</h3>
                    </div>
                    {tpl.isUserTemplate && <Badge variant="outline" className="text-[8px]">Custom</Badge>}
                  </div>

                  <p className="text-xs text-muted-foreground mt-3 leading-relaxed line-clamp-3 min-h-[50px]">
                    {tpl.description}
                  </p>

                  {/* Render spec variables */}
                  <div className="mt-4 flex gap-4 text-[10px] font-mono text-muted-foreground">
                    <span className="flex items-center gap-1"><Cpu className="w-3.5 h-3.5" />{tpl.resources.cpu} vCPU</span>
                    <span className="flex items-center gap-1"><Database className="w-3.5 h-3.5" />{tpl.resources.memory} GiB RAM</span>
                  </div>

                  {/* packages list */}
                  <div className="mt-4 flex flex-wrap gap-1">
                    {tpl.packages.slice(0, 5).map(p => (
                      <span key={p.id} className="text-[8px] bg-secondary border border-border/20 rounded px-1.5 py-0.5 font-mono text-foreground/90 flex items-center gap-1">
                        <span className="font-semibold">{p.name}</span>
                        {p.version && <span className="text-muted-foreground">v{p.version}</span>}
                      </span>
                    ))}
                    {tpl.packages.length > 5 && (
                      <span className="text-[8px] text-muted-foreground font-mono self-center">+ {tpl.packages.length - 5} more</span>
                    )}
                  </div>
                </div>

                <div className="mt-6 pt-3 border-t border-border/30 flex justify-between items-center text-[10px] text-muted-foreground font-mono">
                  <span>Modified {new Date(tpl.lastUpdated).toLocaleDateString()}</span>
                  <button
                    onClick={() => navigate(`/workspaces/new?template=${tpl.id}`)}
                    className="px-3 py-1 bg-secondary hover:bg-secondary-foreground hover:text-background text-foreground font-bold rounded transition-colors text-[10px]"
                  >
                    Use template
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create Custom Template Modal Dialog */}
      {createModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4">
          <div className="fixed inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setCreateModalOpen(false)} />
          
          <div className="relative w-full max-w-lg rounded-lg border border-border bg-card p-6 shadow-xl glass animate-in zoom-in-95 duration-150 max-h-[85vh] overflow-y-auto">
            <h2 className="text-base font-semibold text-foreground mb-4">Create custom workspace template preset</h2>
            
            <form onSubmit={handleCreateTemplate} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1.5">Template Name *</label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Django Core Starter"
                  value={newTemplateName}
                  onChange={(e) => setNewTemplateName(e.target.value)}
                  className="w-full px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1.5">Description</label>
                <textarea
                  placeholder="Describe what libraries or compilers are packaged inside this custom preset config..."
                  value={newTemplateDesc}
                  onChange={(e) => setNewTemplateDesc(e.target.value)}
                  rows={2}
                  className="w-full px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary resize-none"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 font-mono">
                <div>
                  <label className="block text-[10px] font-mono text-muted-foreground mb-1">vCPU Cores</label>
                  <select
                    value={newTemplateCpu}
                    onChange={(e) => setNewTemplateCpu(e.target.value)}
                    className="w-full px-2 py-1 text-xs border rounded bg-card border-border/40 text-foreground"
                  >
                    <option value="1">1 Core</option>
                    <option value="2">2 Cores (Default)</option>
                    <option value="4">4 Cores</option>
                    <option value="8">8 Cores</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-mono text-muted-foreground mb-1">RAM Capacity (GiB)</label>
                  <select
                    value={newTemplateMem}
                    onChange={(e) => setNewTemplateMem(e.target.value)}
                    className="w-full px-2 py-1 text-xs border rounded bg-card border-border/40 text-foreground"
                  >
                    <option value="2">2 GiB</option>
                    <option value="4">4 GiB (Default)</option>
                    <option value="8">8 GiB</option>
                    <option value="16">16 GiB</option>
                  </select>
                </div>
              </div>

              {/* Select packages selection list */}
              <div>
                <label className="block text-xs font-medium text-foreground mb-1.5">Select packaged dependencies ({selectedPkgs.length})</label>
                <div className="border border-border/40 rounded bg-muted/10 p-3 h-32 overflow-y-auto grid grid-cols-2 gap-2 text-[10px] font-mono">
                  {packages.map(pkg => {
                    const isSelected = selectedPkgs.includes(pkg.id);
                    return (
                      <button
                        key={pkg.id}
                        type="button"
                        onClick={() => togglePackageSelection(pkg.id)}
                        className={cn(
                          "flex items-center justify-between p-1.5 border rounded text-left transition-colors",
                          isSelected 
                            ? "border-primary bg-primary/10 text-primary" 
                            : "border-border/30 text-muted-foreground hover:border-border"
                        )}
                      >
                        <span className="truncate mr-1">{pkg.name}</span>
                        {isSelected && <Check className="w-3 h-3 shrink-0" />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-3 mt-6">
                <button
                  type="button"
                  onClick={() => setCreateModalOpen(false)}
                  className="px-4 py-2 border rounded text-xs font-medium hover:bg-secondary transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={createTemplateMutation.isPending}
                  className="px-4 py-2 bg-primary hover:bg-primary/90 text-white text-xs font-semibold rounded"
                >
                  Create template preset
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

    </div>
  );
};
