import React, { useState, useEffect, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { Search, Plus, FileText, Activity, Terminal, Moon, Sun } from 'lucide-react';
import { workspaceService } from '../../services/api';
import type { Workspace, WorkspaceTemplate } from '../../types';
import { useThemeStore } from '../../stores/theme';
import { cn } from '../../lib/utils';

export const CommandPalette: React.FC = () => {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [templates, setTemplates] = useState<WorkspaceTemplate[]>([]);
  const [selectedIndex, setSelectedIndex] = useState(0);
  
  const navigate = useNavigate();
  const { theme, toggleTheme } = useThemeStore();
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  // Toggle command palette on Cmd+K / Ctrl+K
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key === 'k') {
        e.preventDefault();
        setIsOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Fetch workspaces & templates when palette is opened
  useEffect(() => {
    if (!isOpen) return;
    
    let active = true;
    const fetchData = async () => {
      try {
        const [wsList, tplList] = await Promise.all([
          workspaceService.getWorkspaces(),
          workspaceService.getTemplates()
        ]);
        if (active) {
          setWorkspaces(wsList);
          setTemplates(tplList);
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchData();
    setSearch('');
    setSelectedIndex(0);

    // Auto-focus input
    setTimeout(() => {
      inputRef.current?.focus();
    }, 50);

    return () => {
      active = false;
    };
  }, [isOpen]);

  // Click outside to close
  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  // Handle keyboard navigation inside results
  const items = [
    // Static actions
    { id: 'action-create', name: 'Create new workspace', category: 'Actions', icon: Plus, action: () => navigate('/workspaces/new') },
    { id: 'action-theme', name: `Switch to ${theme === 'dark' ? 'Light' : 'Dark'} theme`, category: 'Actions', icon: theme === 'dark' ? Sun : Moon, action: () => toggleTheme() },
    { id: 'action-activity', name: 'View environment activity log', category: 'Actions', icon: Activity, action: () => navigate('/activity') },
    
    // Dynamic workspaces
    ...workspaces
      .filter(ws => ws.name.toLowerCase().includes(search.toLowerCase()))
      .map(ws => ({
        id: `ws-${ws.id}`,
        name: ws.name,
        subtitle: ws.repository?.url || 'Empty Workspace',
        category: 'Workspaces',
        icon: Terminal,
        action: () => navigate(`/workspaces/${ws.id}`)
      })),

    // Dynamic templates
    ...templates
      .filter(t => t.name.toLowerCase().includes(search.toLowerCase()))
      .map(t => ({
        id: `tpl-${t.id}`,
        name: t.name,
        subtitle: t.description,
        category: 'Templates',
        icon: FileText,
        action: () => {
          // Preset loaded automatically when routing to new
          navigate(`/workspaces/new?template=${t.id}`);
        }
      }))
  ];

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev + 1) % items.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (prev - 1 + items.length) % items.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (items[selectedIndex]) {
        items[selectedIndex].action();
        setIsOpen(false);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[15vh] p-4">
      {/* Scrim */}
      <div className="fixed inset-0 bg-background/80 backdrop-blur-sm" onClick={() => setIsOpen(false)} />

      {/* Palette Container */}
      <div
        ref={containerRef}
        className="relative w-full max-w-lg rounded-xl border border-border bg-card shadow-2xl overflow-hidden glass animate-in fade-in zoom-in-95 duration-100 flex flex-col max-h-[50vh]"
        onKeyDown={handleKeyDown}
      >
        {/* Search Input */}
        <div className="flex items-center gap-3 px-4 border-b border-border/40 h-12">
          <Search className="w-4 h-4 text-muted-foreground shrink-0" />
          <input
            ref={inputRef}
            type="text"
            placeholder="Type a command or search workspaces..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setSelectedIndex(0);
            }}
            className="flex-1 bg-transparent text-sm text-foreground outline-none placeholder:text-muted-foreground"
          />
          <kbd className="hidden sm:inline-flex h-5 select-none items-center gap-0.5 rounded border border-border bg-muted px-1.5 font-mono text-[10px] font-medium text-muted-foreground shrink-0">
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div className="flex-1 overflow-y-auto p-2">
          {items.length === 0 ? (
            <div className="py-6 text-center text-sm text-muted-foreground">
              No results found for "{search}"
            </div>
          ) : (
            <div>
              {/* Group items by category */}
              {['Actions', 'Workspaces', 'Templates'].map(category => {
                const categoryItems = items.filter(item => item.category === category);
                if (categoryItems.length === 0) return null;

                return (
                  <div key={category} className="mb-2 last:mb-0">
                    <div className="px-3 py-1.5 text-[10px] font-medium tracking-wider text-muted-foreground uppercase">
                      {category}
                    </div>
                    <div className="space-y-0.5 mt-1">
                      {categoryItems.map(item => {
                        // Find global index in items array
                        const globalIndex = items.findIndex(x => x.id === item.id);
                        const isSelected = globalIndex === selectedIndex;

                        const Icon = item.icon;

                        return (
                          <button
                            key={item.id}
                            onClick={() => {
                              item.action();
                              setIsOpen(false);
                            }}
                            className={cn(
                              "w-full flex items-center gap-3 px-3 py-2 rounded-md text-left transition-colors text-sm",
                              isSelected 
                                ? "bg-primary/10 text-primary border-l-2 border-primary pl-2.5" 
                                : "text-foreground hover:bg-muted/50 hover:text-foreground"
                            )}
                          >
                            <Icon className={cn("w-4 h-4 shrink-0", isSelected ? "text-primary" : "text-muted-foreground")} />
                            <div className="flex-1 min-w-0">
                              <div className="font-medium truncate">{item.name}</div>
                              {'subtitle' in item && item.subtitle && (
                                <div className="text-[11px] text-muted-foreground truncate mt-0.5">{item.subtitle}</div>
                              )}
                            </div>
                            {isSelected && (
                              <kbd className="text-[10px] font-mono text-muted-foreground bg-muted border rounded px-1 shrink-0">
                                ↵ Enter
                              </kbd>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
        
        {/* Footer info */}
        <div className="flex items-center justify-between px-4 py-2 border-t border-border/40 bg-muted/30 text-[10px] text-muted-foreground shrink-0 font-mono">
          <div className="flex gap-4">
            <span>↑↓ Navigation</span>
            <span>↵ Select</span>
          </div>
          <span>Cloud Workspaces Console</span>
        </div>
      </div>
    </div>
  );
};
