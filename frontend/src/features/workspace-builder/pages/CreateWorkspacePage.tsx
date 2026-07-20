import React, { useState, useEffect, useRef } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { 
  ChevronRight, ChevronLeft, Cpu, Terminal, 
  Search, Check, Plus, Trash2, RefreshCw,
  Zap, Flame, X, Sparkles, Layers, Filter,
  HardDrive, Package, Clock, GitBranch, Code2, Sliders, ShieldCheck
} from 'lucide-react';

import { useWorkspaceBuilderStore } from '../../../stores/workspaceBuilder';
import { workspaceService } from '../../../services/api';
import type { WorkspacePackage, CatalogPackage, WorkspaceTemplate, ComputeStoragePlan } from '../../../types';
import { Badge } from '../../../components/ui/badge';
import { toast } from '../../../components/ui/toast';
import { cn } from '../../../lib/utils';

export const CreateWorkspacePage: React.FC = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  // Fetch plans from database
  const { data: dbPlans } = useQuery({
    queryKey: ['plans'],
    queryFn: () => workspaceService.getPlans()
  });

  const {
    currentStep, config,
    setStep, updateMetadata, updateSource,
    addPackage, removePackage, updatePackageVersion,
    setPackages, updateResources, updateStorage,
    resetBuilder, loadFromTemplate
  } = useWorkspaceBuilderStore();

  // Software Packages state
  const [activePackageTab, setActivePackageTab] = useState<'catalog' | 'nix-search'>('catalog');
  const [packageSearch, setPackageSearch] = useState('');
  const [packageCategory, setPackageCategory] = useState<string>('all');
  
  // Nix Search states
  const [nixSearchQuery, setNixSearchQuery] = useState('');
  const [debouncedNixQuery, setDebouncedNixQuery] = useState('');
  const [nixSearchResults, setNixSearchResults] = useState<any[]>([]);
  const [isNixSearching, setIsNixSearching] = useState(false);

  // Selected packages version pickers state for unselected packages
  const [selectedVersionsMap, setSelectedVersionsMap] = useState<Record<string, string>>({});

  const [isLaunching, setIsLaunching] = useState(false);

  // Debounce Nix search query
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedNixQuery(nixSearchQuery);
    }, 350);
    return () => clearTimeout(timer);
  }, [nixSearchQuery]);

  // Execute Nix search on debounced query change
  useEffect(() => {
    if (activePackageTab !== 'nix-search') return;
    if (!debouncedNixQuery.trim()) {
      setNixSearchResults([]);
      setIsNixSearching(false);
      return;
    }
    let isMounted = true;
    setIsNixSearching(true);
    workspaceService.searchPackages(debouncedNixQuery.trim())
      .then((results: any[]) => {
        if (!isMounted) return;
        const formatted = (results || []).map((pkg: any) => ({
          name: pkg.name || pkg.packageName,
          desc: pkg.description || '',
          ver: pkg.version || 'Latest',
          packageName: pkg.packageName || pkg.id
        }));
        setNixSearchResults(formatted);
      })
      .catch(() => {
        if (!isMounted) return;
        toast.error("Failed to query Nix packages catalog");
      })
      .finally(() => {
        if (isMounted) setIsNixSearching(false);
      });
    return () => { isMounted = false; };
  }, [debouncedNixQuery, activePackageTab]);

  const handleLaunchWorkspace = async () => {
    if (!config.metadata.name) {
      toast.error("Workspace name is required before launching.");
      return;
    }
    
    setIsLaunching(true);
    try {
      if (isTemplateMode && templateParam) {
        // Submit only templateId + user metadata to the template endpoint
        await workspaceService.createWorkspaceFromTemplate({
          templateId: templateParam,
          name: config.metadata.name,
          description: config.metadata.description,
          tags: config.metadata.tags,
          repository: config.source?.type === 'git' && config.source.repository ? {
            url: config.source.repository,
            branch: config.source.branch || 'main',
            workingDirectory: config.source.workingDirectory
          } : undefined
        });
      } else {
        // Submit full custom JSON configuration to custom workspace endpoint
        const payload = {
          name: config.metadata.name,
          description: config.metadata.description,
          tags: config.metadata.tags,
          repository: config.source?.type === 'git' && config.source.repository ? {
            url: config.source.repository,
            branch: config.source.branch || 'main',
            workingDirectory: config.source.workingDirectory
          } : undefined,
          environment: {
            base: config.environment.base || 'ubuntu-22.04-placeholder',
            packages: config.environment.packages
          },
          resources: {
            cpu: config.resources.cpu,
            memory: config.resources.memory,
            gpu: config.resources.gpu
          },
          storage: {
            persistent: config.storage.persistent !== false,
            size: config.storage.size || '10',
            storageClass: config.storage.storageClass
          },
          environmentVariables: config.environmentVariables || [],
          ports: (config.ports || []).map(p => ({ ...p, status: 'active' as const })),
          lifecycle: {
            autoStopAfter: config.lifecycle?.autoStopAfter || '30m'
          }
        };

        await workspaceService.createWorkspace(payload);
      }

      toast.success("Workspace provisioning request dispatched successfully!");
      navigate('/workspaces');
    } catch (err: any) {
      toast.error(err.message || "Failed to initiate workspace provisioning");
    } finally {
      setIsLaunching(false);
    }
  };

  // Load catalog packages
  const { data: catalog = [] } = useQuery<CatalogPackage[]>({
    queryKey: ['packagesCatalog'],
    queryFn: () => workspaceService.getPackages()
  });

  // Load templates
  const { data: templates = [] } = useQuery<WorkspaceTemplate[]>({
    queryKey: ['templates'],
    queryFn: workspaceService.getTemplates
  });

  const hasInitialized = useRef(false);
  const templateParam = searchParams.get('template');
  const selectedTemplate = templates.find(t => t.id === templateParam);

  // Load template query param if preset
  useEffect(() => {
    if (templateParam) {
      if (templates.length > 0 && !hasInitialized.current) {
        const selected = templates.find(t => t.id === templateParam);
        if (selected) {
          loadFromTemplate(selected);
          hasInitialized.current = true;
          toast.info(`Loaded configurations from template: ${selected.name}`);
        }
      }
    } else {
      if (!hasInitialized.current) {
        resetBuilder();
        hasInitialized.current = true;
      }
    }
  }, [templateParam, templates, loadFromTemplate, resetBuilder]);

  const addNixPackage = (pkg: any) => {
    const newPkg: WorkspacePackage = {
      id: pkg.packageName ? pkg.packageName.replace(/\./g, '-') : pkg.name.replace(/\./g, '-'),
      name: pkg.name,
      packageName: pkg.packageName || pkg.name,
      version: pkg.ver || 'Latest',
      category: 'utilities',
      description: pkg.desc || ''
    };
    addPackage(newPkg);
    toast.success(`Added ${pkg.name} (${pkg.ver || 'Latest'}) to workspace packages`);
  };

  const isTemplateMode = !!templateParam;

  const wizardSteps = isTemplateMode 
    ? [
        { id: 'metadata', num: 1, label: 'Metadata' },
        { id: 'allocation', num: 2, label: 'Compute & Storage' },
        { id: 'review', num: 3, label: 'Workspace Blueprint' }
      ]
    : [
        { id: 'metadata', num: 1, label: 'Metadata' },
        { id: 'source', num: 2, label: 'Repository Source' },
        { id: 'packages', num: 3, label: 'Software Packages' },
        { id: 'allocation', num: 4, label: 'Compute & Storage' },
        { id: 'review', num: 5, label: 'Workspace Blueprint' }
      ];

  const currentIndex = Math.max(0, wizardSteps.findIndex(s => s.num === currentStep));
  const currentStepObj = wizardSteps[currentIndex] || wizardSteps[0];

  const handleNextStep = () => {
    if (currentStepObj.id === 'metadata') {
      if (!config.metadata.name.trim()) {
        toast.error("Workspace name is required");
        return;
      }
      if (!/^[a-z0-9-]+$/.test(config.metadata.name.trim())) {
        toast.error("Name must contain only lowercase letters, numbers, and dashes");
        return;
      }
    }

    if (currentIndex < wizardSteps.length - 1) {
      setStep(wizardSteps[currentIndex + 1].num);
    }
  };

  const handlePrevStep = () => {
    if (currentIndex > 0) {
      setStep(wizardSteps[currentIndex - 1].num);
    }
  };

  // Render Step Content
  const renderStep = () => {
    switch (currentStepObj.id) {
      case 'metadata':
        return (
          <div className="space-y-5 animate-in fade-in duration-200">
            <div>
              <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">Workspace Metadata</h2>
              <p className="text-xs text-muted-foreground mt-1">Provide a human-readable identifier for your development pod.</p>
            </div>
            
            <div className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1.5">Workspace Name *</label>
                <input
                  type="text"
                  placeholder="e.g. web-app-backend"
                  value={config.metadata.name}
                  onChange={(e) => updateMetadata({ name: e.target.value })}
                  className="w-full px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
                />
                <span className="text-[10px] text-muted-foreground mt-1 block">
                  Lowercase letters, numbers, and dashes only. Must be unique within your workspaces list.
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1.5">Description</label>
                <textarea
                  placeholder="Describe the purpose of this cloud developer workspace..."
                  value={config.metadata.description}
                  onChange={(e) => updateMetadata({ description: e.target.value })}
                  rows={3}
                  className="w-full px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1.5">Tags (comma-separated)</label>
                <input
                  type="text"
                  placeholder="e.g. backend, node, rust"
                  value={config.metadata.tags?.join(', ') || ''}
                  onChange={(e) => updateMetadata({ tags: e.target.value.split(',').map(t => t.trim()).filter(Boolean) })}
                  className="w-full px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
                />
              </div>
            </div>
          </div>
        );

      case 'source':
        return (
          <div className="space-y-5 animate-in fade-in duration-200">
            <div>
              <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">Source Repository</h2>
              <p className="text-xs text-muted-foreground mt-1">Clone a repository automatically upon workspace launch.</p>
            </div>

            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => updateSource({ type: 'empty' })}
                  className={cn(
                    "p-4 rounded-lg border text-left transition-colors flex flex-col justify-between h-24 select-none cursor-pointer",
                    config.source?.type === 'empty' 
                      ? "border-primary bg-primary/5 text-foreground" 
                      : "border-border/40 bg-card hover:bg-muted/30 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Plus className="w-5 h-5 text-current mb-2" />
                  <div>
                    <div className="text-xs font-bold">Empty Workspace</div>
                    <div className="text-[10px] opacity-80 mt-0.5">Start fresh without cloning code.</div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => updateSource({ type: 'git' })}
                  className={cn(
                    "p-4 rounded-lg border text-left transition-colors flex flex-col justify-between h-24 select-none cursor-pointer",
                    config.source?.type === 'git' 
                      ? "border-primary bg-primary/5 text-foreground" 
                      : "border-border/40 bg-card hover:bg-muted/30 text-muted-foreground hover:text-foreground"
                  )}
                >
                  <Terminal className="w-5 h-5 text-current mb-2" />
                  <div>
                    <div className="text-xs font-bold">Clone Repository</div>
                    <div className="text-[10px] opacity-80 mt-0.5">Auto-clone from GitHub/GitLab.</div>
                  </div>
                </button>
              </div>

              {config.source?.type === 'git' && (
                <div className="space-y-3 p-4 border border-border/40 rounded-lg bg-card/20 animate-in slide-in-from-top-2 duration-150">
                  <div>
                    <label className="block text-xs font-medium text-foreground mb-1.5">Repository URL</label>
                    <input
                      type="text"
                      placeholder="https://github.com/org/repo.git"
                      value={config.source.repository}
                      onChange={(e) => updateSource({ repository: e.target.value })}
                      className="w-full px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1.5">Branch</label>
                      <input
                        type="text"
                        placeholder="main"
                        value={config.source.branch}
                        onChange={(e) => updateSource({ branch: e.target.value })}
                        className="w-full px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-foreground mb-1.5">Working Directory (Optional)</label>
                      <input
                        type="text"
                        placeholder="sub-folder"
                        value={config.source.workingDirectory}
                        onChange={(e) => updateSource({ workingDirectory: e.target.value })}
                        className="w-full px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          </div>
        );

      case 'packages':
        const filteredCatalog = catalog.filter((pkg: CatalogPackage) => {
          const matchesSearch = 
            pkg.name.toLowerCase().includes(packageSearch.toLowerCase()) ||
            pkg.description.toLowerCase().includes(packageSearch.toLowerCase()) ||
            pkg.tags.some((t: string) => t.toLowerCase().includes(packageSearch.toLowerCase())) ||
            pkg.versions.some((v: any) => v.label.toLowerCase().includes(packageSearch.toLowerCase()));
          
          const matchesCategory = packageCategory === 'all' || pkg.category === packageCategory;
          return matchesSearch && matchesCategory;
        });

        return (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">Software Packages & Tools Marketplace</h2>
              <p className="text-xs text-muted-foreground mt-1">Select developer tools and runtimes compiled into your isolated workspace profile.</p>
            </div>

            {/* Selected Packages Tray */}
            <div className="border border-border/40 rounded-lg bg-card/60 overflow-hidden shadow-sm">
              <div className="px-4 py-2.5 bg-muted/40 border-b border-border/40 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-primary" />
                  <span className="text-xs font-bold text-foreground">Selected Workspace Packages</span>
                  <Badge variant="secondary" className="text-[10px] px-1.5 py-0 font-mono">
                    {config.environment.packages.length}
                  </Badge>
                </div>
                {config.environment.packages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPackages([])}
                    className="text-[10px] text-muted-foreground hover:text-red-400 font-mono flex items-center gap-1 transition-colors select-none cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    Clear all
                  </button>
                )}
              </div>

              <div className="p-3">
                {config.environment.packages.length === 0 ? (
                  <div className="py-4 text-center text-xs text-muted-foreground border border-dashed border-border/40 rounded-md bg-muted/10">
                    No packages selected yet. Choose tools from the catalog or Nix registry below.
                  </div>
                ) : (
                  <div className="flex flex-wrap gap-2 max-h-36 overflow-y-auto pr-1">
                    {config.environment.packages.map((pkg) => {
                      const catalogItem = catalog.find(c => c.id === pkg.id);
                      return (
                        <div 
                          key={pkg.id} 
                          className="flex items-center gap-2 px-2.5 py-1.5 bg-primary/10 border border-primary/30 text-foreground rounded-md text-xs font-mono group hover:border-primary/60 transition-all shadow-sm"
                        >
                          <span className="font-bold text-primary">{pkg.name}</span>
                          
                          {catalogItem && catalogItem.versions.length > 1 ? (
                            <select
                              value={pkg.packageName}
                              onChange={(e) => {
                                const selectedVer = catalogItem.versions.find(v => v.backendPackageId === e.target.value);
                                if (selectedVer) {
                                  updatePackageVersion(pkg.id, selectedVer.label, selectedVer.backendPackageId);
                                  toast.info(`Updated ${pkg.name} to v${selectedVer.label}`);
                                }
                              }}
                              className="bg-card border border-primary/30 rounded px-1.5 py-0.5 text-[10px] font-mono text-foreground outline-none cursor-pointer hover:border-primary"
                            >
                              {catalogItem.versions.map((v) => (
                                <option key={v.backendPackageId} value={v.backendPackageId}>
                                  v{v.label}
                                </option>
                              ))}
                            </select>
                          ) : (
                            <span className="text-[10px] bg-primary/20 text-primary-foreground/90 px-1.5 py-0.5 rounded font-mono font-semibold">
                              v{pkg.version}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => removePackage(pkg.id)}
                            className="text-muted-foreground hover:text-red-400 p-0.5 rounded transition-colors ml-0.5 cursor-pointer"
                            title={`Remove ${pkg.name}`}
                          >
                            <X className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>

            {/* Main Tabs: Curated catalog vs Nix Search */}
            <div className="border border-border/40 rounded-lg overflow-hidden flex flex-col bg-card shadow-sm">
              <div className="flex border-b border-border/40 bg-muted/30 font-mono text-xs select-none">
                <button
                  type="button"
                  onClick={() => setActivePackageTab('catalog')}
                  className={cn(
                    "px-4 py-3 font-semibold border-r border-border/40 flex items-center gap-2 transition-colors cursor-pointer",
                    activePackageTab === 'catalog' 
                      ? "bg-card text-foreground border-b-2 border-b-primary" 
                      : "text-muted-foreground hover:bg-muted/20 hover:text-foreground"
                  )}
                >
                  <Layers className="w-4 h-4 text-primary" />
                  Curated Catalog ({catalog.length})
                </button>
                <button
                  type="button"
                  onClick={() => setActivePackageTab('nix-search')}
                  className={cn(
                    "px-4 py-3 font-semibold border-r border-border/40 flex items-center gap-2 transition-colors cursor-pointer",
                    activePackageTab === 'nix-search' 
                      ? "bg-card text-foreground border-b-2 border-b-primary" 
                      : "text-muted-foreground hover:bg-muted/20 hover:text-foreground"
                  )}
                >
                  <Search className="w-4 h-4 text-primary" />
                  Nixpkgs Search Registry
                </button>
              </div>

              {activePackageTab === 'catalog' && (
                <div className="p-3 border-b border-border/40 bg-muted/10 flex flex-col sm:flex-row gap-3">
                  <div className="relative flex-1">
                    <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                    <input
                      type="text"
                      placeholder="Filter curated catalog packages & versions..."
                      value={packageSearch}
                      onChange={(e) => setPackageSearch(e.target.value)}
                      className="w-full pl-9 pr-4 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground"
                    />
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Filter className="w-3.5 h-3.5 text-muted-foreground" />
                    <select
                      value={packageCategory}
                      onChange={(e) => setPackageCategory(e.target.value)}
                      className="px-3 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary font-mono cursor-pointer"
                    >
                      <option value="all">All Categories</option>
                      <option value="languages">Languages</option>
                      <option value="runtimes">JS Runtimes</option>
                      <option value="build-tools">Build Systems</option>
                      <option value="devops">DevOps & K8s</option>
                      <option value="cloud">Cloud CLIs</option>
                      <option value="databases">Databases</option>
                      <option value="media">Media & Utilities</option>
                      <option value="security">Security Tools</option>
                      <option value="utilities">Core Utilities</option>
                      <option value="editors">CLI Editors</option>
                      <option value="testing">Testing Engines</option>
                      <option value="data-science">Data Science</option>
                    </select>
                  </div>
                </div>
              )}

              <div className="p-4 max-h-[420px] overflow-y-auto">
                {activePackageTab === 'nix-search' ? (
                  <div className="space-y-4">
                    <div className="relative">
                      <Search className="absolute left-3 top-2.5 w-4 h-4 text-muted-foreground" />
                      <input
                        type="text"
                        placeholder="Type package attribute to search 80,000+ Nix packages (e.g. zig, ffmpeg, redis, posture)..."
                        value={nixSearchQuery}
                        onChange={(e) => setNixSearchQuery(e.target.value)}
                        className="w-full pl-9 pr-10 py-2 text-xs border rounded-md bg-card border-border/40 text-foreground outline-none focus:ring-1 focus:ring-primary focus:border-primary placeholder:text-muted-foreground font-mono"
                      />
                      {isNixSearching && (
                        <div className="absolute right-3 top-2.5">
                          <RefreshCw className="w-4 h-4 animate-spin text-primary" />
                        </div>
                      )}
                    </div>

                    {!nixSearchQuery && (
                      <div className="flex items-center gap-1.5 flex-wrap text-[10px] font-mono text-muted-foreground">
                        <span className="font-semibold">Quick search:</span>
                        {['zig', 'ffmpeg', 'redis', 'python312', 'neovim', 'go', 'rust', 'postman'].map((term) => (
                          <button
                            key={term}
                            type="button"
                            onClick={() => setNixSearchQuery(term)}
                            className="px-2 py-0.5 rounded bg-secondary/80 hover:bg-secondary text-foreground hover:text-primary transition-colors border border-border/30 cursor-pointer"
                          >
                            {term}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="space-y-2 mt-2">
                      {isNixSearching ? (
                        <div className="py-12 flex flex-col items-center justify-center text-xs text-muted-foreground gap-2 border border-dashed rounded-lg bg-card/10">
                          <RefreshCw className="w-6 h-6 animate-spin text-primary" />
                          <span>Searching Nixpkgs registry...</span>
                        </div>
                      ) : nixSearchResults.length === 0 ? (
                        <div className="py-10 text-center text-xs text-muted-foreground border border-dashed rounded-lg bg-card/10">
                          {nixSearchQuery 
                            ? `No Nix packages found matching "${nixSearchQuery}".` 
                            : "Search global Nixpkgs channels for compiler toolchains and development packages."}
                        </div>
                      ) : (
                        nixSearchResults.map((nixPkg, idx) => {
                          const isAlreadySelected = config.environment.packages.some(p => p.packageName === nixPkg.name || p.id === nixPkg.name.replace(/\./g, '-'));
                          return (
                            <div 
                              key={idx} 
                              className="flex items-center justify-between p-3 border border-border/40 rounded-lg hover:bg-muted/20 transition-colors bg-card/30 gap-3"
                            >
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2">
                                  <span className="text-xs font-mono font-bold text-primary">{nixPkg.name}</span>
                                  <Badge variant="outline" className="text-[9px] font-mono py-0 bg-secondary/50">
                                    v{nixPkg.ver}
                                  </Badge>
                                </div>
                                {nixPkg.desc && (
                                  <div className="text-[11px] text-muted-foreground mt-1 line-clamp-2 leading-relaxed">
                                    {nixPkg.desc}
                                  </div>
                                )}
                              </div>

                              <div className="shrink-0">
                                {isAlreadySelected ? (
                                  <span className="text-[10px] font-mono text-emerald-500 font-bold flex items-center gap-1 bg-emerald-500/10 px-2 py-1 rounded border border-emerald-500/30">
                                    <Check className="w-3.5 h-3.5" /> Added
                                  </span>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => addNixPackage(nixPkg)}
                                    className="px-3 py-1.5 bg-primary text-white text-[10px] font-bold font-mono rounded hover:bg-primary/90 transition-all shadow-sm active:scale-95 cursor-pointer flex items-center gap-1"
                                  >
                                    <Plus className="w-3 h-3" />
                                    Add package
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {filteredCatalog.map((pkg: CatalogPackage) => {
                      const selectedInstance = config.environment.packages.find(p => p.id === pkg.id);
                      const isSelected = !!selectedInstance;

                      const activeVersionLabel = isSelected
                        ? selectedInstance.version
                        : (selectedVersionsMap[pkg.id] || pkg.versions.find(v => v.default)?.label || pkg.versions[0]?.label);

                      return (
                        <div 
                          key={pkg.id} 
                          className={cn(
                            "p-3.5 rounded-lg border flex flex-col justify-between gap-3 transition-all bg-card/40 hover:border-border",
                            isSelected ? "border-primary/80 bg-primary/5 shadow-sm" : "border-border/40"
                          )}
                        >
                          <div>
                            <div className="flex justify-between items-start gap-2">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-foreground">
                                  {pkg.name}
                                </span>
                                {pkg.recommended && <Badge variant="info" className="text-[8px] py-0 px-1">Rec</Badge>}
                                {pkg.popular && <Badge variant="success" className="text-[8px] py-0 px-1">Popular</Badge>}
                              </div>
                              
                              <input
                                type="checkbox"
                                checked={isSelected}
                                onChange={(e) => {
                                  if (e.target.checked) {
                                    const targetVerLabel = selectedVersionsMap[pkg.id] || pkg.versions.find(v => v.default)?.label || pkg.versions[0].label;
                                    const targetVer = pkg.versions.find(v => v.label === targetVerLabel) || pkg.versions[0];
                                    addPackage({
                                      id: pkg.id,
                                      name: pkg.name,
                                      packageName: targetVer.backendPackageId,
                                      version: targetVer.label,
                                      category: pkg.category,
                                      description: pkg.description
                                    });
                                    toast.success(`Added ${pkg.name} v${targetVer.label}`);
                                  } else {
                                    removePackage(pkg.id);
                                  }
                                }}
                                className="w-4 h-4 rounded text-primary border-border bg-transparent outline-none cursor-pointer shrink-0 mt-0.5"
                              />
                            </div>

                            <p className="text-[11px] text-muted-foreground mt-1.5 leading-relaxed line-clamp-2">
                              {pkg.description}
                            </p>
                          </div>

                          <div className="flex items-center justify-between pt-2 border-t border-border/30 text-[10px] font-mono">
                            <span className="text-muted-foreground/80 capitalize">{pkg.category}</span>
                            
                            <div className="flex items-center gap-1.5">
                              <span className="text-[9px] text-muted-foreground font-semibold">Version:</span>
                              {pkg.versions.length > 1 ? (
                                <select
                                  value={activeVersionLabel}
                                  onChange={(e) => {
                                    const selectedVer = pkg.versions.find(v => v.label === e.target.value);
                                    if (selectedVer) {
                                      setSelectedVersionsMap(prev => ({ ...prev, [pkg.id]: selectedVer.label }));
                                      if (isSelected) {
                                        updatePackageVersion(pkg.id, selectedVer.label, selectedVer.backendPackageId);
                                        toast.info(`Updated ${pkg.name} to v${selectedVer.label}`);
                                      }
                                    }
                                  }}
                                  className="bg-secondary border border-border/50 rounded px-1.5 py-0.5 text-[9px] font-mono text-foreground font-bold outline-none cursor-pointer hover:border-primary"
                                >
                                  {pkg.versions.map((v) => (
                                    <option key={v.backendPackageId} value={v.label}>
                                      v{v.label}
                                    </option>
                                  ))}
                                </select>
                              ) : (
                                <Badge variant="secondary" className="text-[9px] font-mono py-0.5 px-1.5 font-bold">
                                  v{pkg.versions[0].label}
                                </Badge>
                              )}
                            </div>
                          </div>

                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>
        );

      case 'allocation':
        const ALLOCATION_PLANS = (dbPlans && dbPlans.length > 0)
          ? dbPlans.map((p) => ({
              id: p.id,
              title: p.title,
              cpu: p.cpu,
              memory: p.memory,
              storage: p.storage,
              icon: p.id === 'large' ? Flame : (p.id === 'medium' ? Cpu : Zap),
              tag: p.tag,
              desc: p.description
            }))
          : [
              {
                id: 'small',
                title: 'Standard Plan',
                cpu: '1',
                memory: '2',
                storage: '10',
                icon: Zap,
                tag: 'Starter / Lightweight',
                desc: 'Ideal for basic scripting, single-service microservices, and lightweight web apps.'
              },
              {
                id: 'medium',
                title: 'Pro Plan',
                cpu: '2',
                memory: '4',
                storage: '20',
                icon: Cpu,
                tag: 'Recommended (Full Stack)',
                desc: 'Optimal balance for Node.js, Python, React, and multi-container development.'
              },
              {
                id: 'large',
                title: 'Performance Plan',
                cpu: '4',
                memory: '8',
                storage: '50',
                icon: Flame,
                tag: 'Compiled / High-Load',
                desc: 'High performance for compiled systems (Rust, C++, Go), heavy docker containers, and data workloads.'
              }
            ];

        return (
          <div className="space-y-6 animate-in fade-in duration-200">
            <div>
              <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">Compute & Storage Allocation Plans</h2>
              <p className="text-xs text-muted-foreground mt-1">Select the compute resource profile suited for your development workload.</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {ALLOCATION_PLANS.map((plan) => {
                const IconComp = plan.icon;
                const isActive = config.resources.cpu === plan.cpu && config.resources.memory === plan.memory;

                return (
                  <button
                    type="button"
                    key={plan.id}
                    onClick={() => {
                      updateResources({ cpu: plan.cpu, memory: plan.memory });
                      updateStorage({ persistent: true, size: plan.storage });
                      toast.info(`Selected ${plan.title} (${plan.cpu} vCPU, ${plan.memory} GiB RAM)`);
                    }}
                    className={cn(
                      "p-5 rounded-xl border text-left transition-all flex flex-col justify-between relative overflow-hidden select-none cursor-pointer group shadow-sm",
                      isActive
                        ? "border-primary bg-primary/10 ring-1 ring-primary/50 text-foreground"
                        : "border-border/40 bg-card hover:border-border hover:bg-muted/20 text-muted-foreground hover:text-foreground"
                    )}
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className={cn(
                          "w-10 h-10 rounded-lg flex items-center justify-center transition-colors",
                          isActive ? "bg-primary text-white" : "bg-muted text-muted-foreground group-hover:text-foreground"
                        )}>
                          <IconComp className="w-5 h-5" />
                        </div>
                        {isActive ? (
                          <span className="w-5 h-5 rounded-full bg-primary text-white flex items-center justify-center text-[10px]">
                            <Check className="w-3.5 h-3.5" />
                          </span>
                        ) : (
                          <Badge variant="outline" className="text-[9px] font-mono">
                            {plan.tag}
                          </Badge>
                        )}
                      </div>

                      <h3 className="text-sm font-bold text-foreground mb-1">{plan.title}</h3>
                      <p className="text-[11px] text-muted-foreground leading-relaxed mb-4">
                        {plan.desc}
                      </p>
                    </div>

                    <div className="pt-3 border-t border-border/30 grid grid-cols-3 gap-1 text-[10px] font-mono text-center">
                      <div className="p-1.5 rounded bg-muted/40">
                        <span className="block text-[9px] text-muted-foreground">vCPU</span>
                        <span className="font-bold text-foreground">{plan.cpu} Cores</span>
                      </div>
                      <div className="p-1.5 rounded bg-muted/40">
                        <span className="block text-[9px] text-muted-foreground font-sans">RAM</span>
                        <span className="font-bold text-foreground">{plan.memory} GiB</span>
                      </div>
                      <div className="p-1.5 rounded bg-muted/40">
                        <span className="block text-[9px] text-muted-foreground font-sans">Storage</span>
                        <span className="font-bold text-foreground">{plan.storage} GiB</span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        );

      case 'review':
        return (
          <div className="space-y-6 animate-in fade-in duration-200">
            {/* Header / Intro */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border/30 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-sm font-semibold tracking-wider text-muted-foreground uppercase">Workspace Blueprint Overview</h2>
                  <Badge variant="outline" className="text-[10px] font-mono border-emerald-500/40 bg-emerald-500/10 text-emerald-500 font-bold">
                    <ShieldCheck className="w-3 h-3 mr-1" />
                    Validated Spec
                  </Badge>
                </div>
                <p className="text-xs text-muted-foreground mt-1">
                  Review your developer pod environment profile, allocated hardware resources, and installed packages before launching.
                </p>
              </div>

              {isTemplateMode ? (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-secondary/80 border border-border/40 text-xs font-mono text-foreground shrink-0">
                  <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                  <span>Template: <strong className="text-primary">{selectedTemplate?.name || 'Preconfigured'}</strong></span>
                </div>
              ) : (
                <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-secondary/80 border border-border/40 text-xs font-mono text-foreground shrink-0">
                  <Sliders className="w-3.5 h-3.5 text-primary" />
                  <span>Custom Configuration</span>
                </div>
              )}
            </div>

            {/* 4 Summary Mini-Cards */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="p-3.5 rounded-lg border border-border/40 bg-card/60 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-primary/10 border border-primary/20 flex items-center justify-center text-primary shrink-0">
                  <Cpu className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono text-muted-foreground block uppercase">Compute Profile</span>
                  <span className="text-xs font-bold font-mono text-foreground truncate block">{config.resources.cpu} vCPU / {config.resources.memory} GiB</span>
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-border/40 bg-card/60 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-500 shrink-0">
                  <HardDrive className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono text-muted-foreground block uppercase">Storage Mount</span>
                  <span className="text-xs font-bold font-mono text-foreground truncate block">{config.storage.size || '10'} GiB SSD</span>
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-border/40 bg-card/60 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-blue-500/10 border border-blue-500/20 flex items-center justify-center text-blue-500 shrink-0">
                  <Package className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono text-muted-foreground block uppercase">Software Packages</span>
                  <span className="text-xs font-bold font-mono text-foreground truncate block">{config.environment.packages.length} Tools</span>
                </div>
              </div>

              <div className="p-3.5 rounded-lg border border-border/40 bg-card/60 flex items-center gap-3">
                <div className="w-10 h-10 rounded-lg bg-amber-500/10 border border-amber-500/20 flex items-center justify-center text-amber-500 shrink-0">
                  <Clock className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <span className="text-[10px] font-mono text-muted-foreground block uppercase">Auto-Stop Idle</span>
                  <span className="text-xs font-bold font-mono text-foreground truncate block">{config.lifecycle?.autoStopAfter || '30m'}</span>
                </div>
              </div>
            </div>

            {/* Detailed Blueprint Sections: Grid of Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              
              {/* Card 1: Workspace Metadata & Source */}
              <div className="border border-border/40 rounded-lg bg-card p-4 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-border/30 pb-2 mb-3">
                    <span className="text-xs font-mono font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                      <Code2 className="w-4 h-4 text-primary" /> Workspace Identity & Source
                    </span>
                    <button 
                      type="button" 
                      onClick={() => setStep(1)} 
                      className="text-[10px] font-mono text-primary hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="space-y-2.5 font-mono text-xs">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">Workspace Name:</span>
                      <span className="font-bold text-primary text-sm">{config.metadata.name || '(unnamed)'}</span>
                    </div>

                    {config.metadata.description && (
                      <div>
                        <span className="text-[10px] text-muted-foreground block font-sans">Description:</span>
                        <p className="text-foreground text-xs leading-relaxed font-sans mt-0.5">{config.metadata.description}</p>
                      </div>
                    )}

                    {config.metadata.tags && config.metadata.tags.length > 0 && (
                      <div>
                        <span className="text-[10px] text-muted-foreground block mb-1">Tags:</span>
                        <div className="flex flex-wrap gap-1">
                          {config.metadata.tags.map((tag, idx) => (
                            <Badge key={idx} variant="secondary" className="text-[10px] py-0 px-1.5 font-mono">
                              #{tag}
                            </Badge>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-2 border-t border-border/20">
                      <span className="text-[10px] text-muted-foreground block mb-1">Source Repository:</span>
                      {config.source?.type === 'git' && config.source.repository ? (
                        <div className="p-2 rounded bg-muted/30 border border-border/30 space-y-1">
                          <div className="flex items-center gap-1.5 text-foreground truncate font-bold">
                            <GitBranch className="w-3.5 h-3.5 text-primary shrink-0" />
                            <span className="truncate">{config.source.repository}</span>
                          </div>
                          <div className="flex justify-between text-[10px] text-muted-foreground">
                            <span>Branch: <strong className="text-foreground">{config.source.branch || 'main'}</strong></span>
                            {config.source.workingDirectory && <span>Dir: <strong className="text-foreground">{config.source.workingDirectory}</strong></span>}
                          </div>
                        </div>
                      ) : (
                        <div className="p-2 rounded bg-muted/20 border border-border/30 text-muted-foreground text-xs flex items-center gap-2 font-sans">
                          <Plus className="w-4 h-4 text-emerald-500" />
                          <span>Empty Workspace (No Git repository pre-cloned)</span>
                        </div>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: Compute Resources & Environment Specs */}
              <div className="border border-border/40 rounded-lg bg-card p-4 space-y-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between border-b border-border/30 pb-2 mb-3">
                    <span className="text-xs font-mono font-bold text-foreground uppercase tracking-wider flex items-center gap-1.5">
                      <Cpu className="w-4 h-4 text-primary" /> Compute Resources & Storage
                    </span>
                    <button 
                      type="button" 
                      onClick={() => setStep(isTemplateMode ? 2 : 4)} 
                      className="text-[10px] font-mono text-primary hover:underline cursor-pointer"
                    >
                      Edit
                    </button>
                  </div>

                  <div className="space-y-3 font-mono text-xs">
                    <div className="grid grid-cols-2 gap-2">
                      <div className="p-2.5 rounded bg-muted/30 border border-border/30">
                        <span className="text-[9px] text-muted-foreground block uppercase">CPU Cores</span>
                        <span className="text-sm font-bold text-foreground">{config.resources.cpu} vCPU</span>
                      </div>
                      <div className="p-2.5 rounded bg-muted/30 border border-border/30">
                        <span className="text-[9px] text-muted-foreground block uppercase">Memory (RAM)</span>
                        <span className="text-sm font-bold text-foreground">{config.resources.memory} GiB</span>
                      </div>
                    </div>

                    <div className="p-2.5 rounded bg-muted/30 border border-border/30 space-y-1">
                      <div className="flex justify-between text-[11px]">
                        <span className="text-muted-foreground">Persistent Volume:</span>
                        <span className="font-bold text-foreground">{config.storage.size || '10'} GiB SSD</span>
                      </div>
                      <div className="flex justify-between text-[10px] text-muted-foreground">
                        <span>Storage Class:</span>
                        <span>{config.storage.storageClass || 'nfs-client (dynamic)'}</span>
                      </div>
                    </div>

                    <div className="pt-2 border-t border-border/20 space-y-1.5 text-[11px]">
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Base Container Stack:</span>
                        <span className="text-foreground font-semibold">{config.environment.base || 'ubuntu-22.04-placeholder'}</span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-muted-foreground">Auto-Stop Idle Timeout:</span>
                        <span className="text-foreground font-semibold">{config.lifecycle?.autoStopAfter || '30m'}</span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>

            </div>

            {/* Software Packages & Tools Blueprint Card */}
            <div className="border border-border/40 rounded-lg bg-card p-4 space-y-3">
              <div className="flex items-center justify-between border-b border-border/30 pb-2">
                <div className="flex items-center gap-2">
                  <Package className="w-4 h-4 text-primary" />
                  <span className="text-xs font-mono font-bold text-foreground uppercase tracking-wider">
                    Included Software Packages & Toolchains ({config.environment.packages.length})
                  </span>
                </div>
                {!isTemplateMode && (
                  <button 
                    type="button" 
                    onClick={() => setStep(3)} 
                    className="text-[10px] font-mono text-primary hover:underline cursor-pointer"
                  >
                    Manage Packages
                  </button>
                )}
              </div>

              {config.environment.packages.length === 0 ? (
                <div className="py-6 text-center text-xs text-muted-foreground border border-dashed border-border/30 rounded-md">
                  No additional software packages selected. Standard Linux utilities will be available.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2.5 max-h-56 overflow-y-auto pr-1">
                  {config.environment.packages.map((pkg) => (
                    <div 
                      key={pkg.id}
                      className="p-2.5 border border-border/30 rounded-md bg-muted/20 flex flex-col justify-between gap-1.5"
                    >
                      <div className="flex justify-between items-start gap-1">
                        <span className="text-xs font-bold font-mono text-primary truncate">{pkg.name}</span>
                        <Badge variant="secondary" className="text-[9px] font-mono py-0 px-1 shrink-0 font-bold">
                          v{pkg.version}
                        </Badge>
                      </div>
                      {pkg.description && (
                        <p className="text-[10px] text-muted-foreground line-clamp-1 leading-relaxed">
                          {pkg.description}
                        </p>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Bottom Deploy CTA Banner */}
            <div className="p-5 rounded-xl border border-emerald-500/30 bg-emerald-500/5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
              <div className="space-y-1 text-center sm:text-left">
                <div className="text-sm font-bold text-foreground flex items-center gap-2 justify-center sm:justify-start font-mono">
                  <Zap className="w-4 h-4 text-emerald-500" /> Ready for Launch
                </div>
                <p className="text-xs text-muted-foreground">
                  Your workspace specification is fully validated. Click below to provision your developer pod on the cluster.
                </p>
              </div>

              <button
                type="button"
                onClick={handleLaunchWorkspace}
                disabled={isLaunching}
                className="w-full sm:w-auto px-6 py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-mono font-bold text-xs rounded-lg transition-all shadow-md hover:shadow-emerald-500/20 active:scale-[0.98] cursor-pointer disabled:opacity-50 shrink-0 flex items-center justify-center gap-2"
              >
                {isLaunching ? (
                  <>
                    <RefreshCw className="w-4 h-4 animate-spin" />
                    Provisioning Pod...
                  </>
                ) : (
                  <>
                    <Terminal className="w-4 h-4" />
                    Deploy & Provision Workspace
                  </>
                )}
              </button>
            </div>

          </div>
        );

      default:
        return null;
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 animate-in fade-in duration-200">
      
      {/* Left Sidebar Steps Navigator */}
      <div className="lg:col-span-1 bg-card border border-border/40 rounded-lg p-4 h-fit space-y-2">
        <div className="text-[10px] font-mono font-medium tracking-wider text-muted-foreground uppercase mb-4 px-2">Launch Steps</div>
        
        {wizardSteps.map((step, idx) => (
          <button
            key={step.id}
            type="button"
            onClick={() => {
              if (step.num <= currentStep || config.metadata.name) {
                setStep(step.num);
              }
            }}
            className={cn(
              "w-full flex items-center gap-3 px-3 py-2 rounded-md text-left transition-colors text-xs font-mono select-none cursor-pointer",
              currentStep === step.num 
                ? "bg-primary/10 text-primary font-bold border-l-2 border-primary pl-2.5" 
                : step.num < currentStep 
                  ? "text-muted-foreground hover:bg-muted/30" 
                  : "text-muted-foreground/45 cursor-not-allowed"
            )}
            disabled={step.num > currentStep && !config.metadata.name}
          >
            <span className={cn(
              "w-5 h-5 rounded-full flex items-center justify-center text-[10px] border",
              currentStep === step.num 
                ? "border-primary bg-primary text-white" 
                : step.num < currentStep 
                  ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-500" 
                  : "border-border/30 text-muted-foreground/45"
            )}>
              {step.num < currentStep ? <Check className="w-3 h-3" /> : (idx + 1)}
            </span>
            {step.label}
          </button>
        ))}
      </div>

      {/* Main Wizard Form container */}
      <div className="lg:col-span-3 bg-card border border-border/40 rounded-lg p-6 shadow-sm flex flex-col justify-between min-h-[480px]">
        
        {/* Step contents */}
        <div className="flex-1 pb-6">
          {renderStep()}
        </div>

        {/* Form controls footer */}
        <div className="border-t border-border/40 pt-4 flex justify-between items-center mt-6 font-mono">
          <button
            type="button"
            onClick={handlePrevStep}
            disabled={currentIndex === 0}
            className="flex items-center gap-1.5 px-3 py-2 text-xs font-medium border border-border/40 rounded-md hover:bg-secondary transition-colors disabled:opacity-40 select-none cursor-pointer"
          >
            <ChevronLeft className="w-4 h-4" />
            Previous
          </button>

          {currentIndex === wizardSteps.length - 1 ? (
            <button
              type="button"
              onClick={handleLaunchWorkspace}
              disabled={isLaunching}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white rounded-md transition-all shadow-md active:scale-[0.98] select-none cursor-pointer disabled:opacity-50"
            >
              {isLaunching ? "Provisioning..." : "Deploy Workspace"}
              <Terminal className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              onClick={handleNextStep}
              className="flex items-center gap-1.5 px-4 py-2 text-xs font-semibold bg-secondary hover:bg-secondary-foreground hover:text-background text-foreground rounded-md transition-all select-none cursor-pointer"
            >
              Continue
              <ChevronRight className="w-4 h-4" />
            </button>
          )}
        </div>

      </div>

    </div>
  );
};
