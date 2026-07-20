import React, { useState } from 'react';
import { Outlet, Link, useLocation, useNavigate } from 'react-router-dom';
import { Terminal, LayoutDashboard, Database, Bell, Search, Sun, Moon, Menu, X, ChevronDown, User, LogOut, Settings } from 'lucide-react';
import { useThemeStore } from '../../stores/theme';
import { useAuthStore } from '../../stores/auth';
import { CommandPalette } from '../../components/shared/CommandPalette';
import { ToastContainer } from '../../components/ui/toast';
import { cn } from '../../lib/utils';

export const DashboardLayout: React.FC = () => {
  const { theme, toggleTheme } = useThemeStore();
  const { user, logout } = useAuthStore();
  const navigate = useNavigate();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const [notifDropdownOpen, setNotifDropdownOpen] = useState(false);
  
  const location = useLocation();

  const navLinks = [
    { name: 'Designer', path: '/dashboard', icon: LayoutDashboard },
    { name: 'Workspaces', path: '/workspaces', icon: Terminal },
    { name: 'Templates', path: '/templates', icon: Database }
  ];

  const mockNotifications = [
    { id: 1, title: 'Template published', msg: 'FastAPI stack preset is now active.', time: '2m ago', type: 'success' },
    { id: 2, title: 'Validation Warning', msg: 'Kubernetes schema sync warnings found.', time: '1h ago', type: 'warning' },
    { id: 3, title: 'Catalog update', msg: 'CUDA Toolkit packages are now live.', time: '1d ago', type: 'success' }
  ];

  return (
    <div className="min-h-screen flex flex-col bg-background text-foreground transition-colors duration-200">
      <ToastContainer />
      <CommandPalette />

      {/* Top Header */}
      <header className="sticky top-0 z-40 w-full border-b border-border/40 bg-background/80 backdrop-blur-md glass">
        <div className="container max-w-7xl mx-auto flex h-14 items-center justify-between px-4">
          
          {/* Logo & Brand */}
          <div className="flex items-center gap-6">
            <Link to="/dashboard" className="flex items-center gap-2.5 font-bold tracking-tight hover:opacity-90">
              <div className="w-8 h-8 rounded-lg bg-primary flex items-center justify-center text-primary-foreground shadow-md shadow-primary/20">
                <Terminal className="w-4.5 h-4.5" />
              </div>
              <span className="font-mono text-base tracking-wider text-foreground">DEV<span className="text-primary font-bold">SPACE</span></span>
            </Link>
            
            {/* Desktop Navigation Links */}
            <nav className="hidden md:flex items-center gap-1.5">
              {navLinks.map((link) => {
                const isActive = location.pathname.startsWith(link.path);
                const Icon = link.icon;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={cn(
                      "flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-medium transition-colors",
                      isActive 
                        ? "bg-secondary text-foreground" 
                        : "text-muted-foreground hover:text-foreground hover:bg-secondary/40"
                    )}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    {link.name}
                  </Link>
                );
              })}
            </nav>
          </div>

          {/* Right Header Panel */}
          <div className="flex items-center gap-3">
            
            {/* Global Search Pill (Cmd+K) */}
            <button 
              onClick={() => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true }))}
              className="hidden sm:flex items-center gap-2.5 px-3 py-1.5 rounded-md border border-border/40 bg-muted/20 hover:bg-muted/40 text-xs text-muted-foreground transition-all w-48 text-left outline-none"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span className="flex-1">Search...</span>
              <kbd className="inline-flex h-4.5 select-none items-center gap-0.5 rounded border border-border/40 bg-muted px-1.5 font-mono text-[9px] font-medium text-muted-foreground shrink-0 leading-none">
                ⌘K
              </kbd>
            </button>

            {/* Notification Bell */}
            <div className="relative">
              <button
                onClick={() => {
                  setNotifDropdownOpen(!notifDropdownOpen);
                  setUserDropdownOpen(false);
                }}
                className={cn(
                  "p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground",
                  notifDropdownOpen && "bg-secondary text-foreground"
                )}
                aria-label="Open notifications"
              >
                <Bell className="w-4 h-4" />
                <span className="absolute top-1 right-1 w-2 h-2 rounded-full bg-primary ring-2 ring-background" />
              </button>

              {/* Notification Dropdown */}
              {notifDropdownOpen && (
                <div className="absolute right-0 mt-2 w-72 rounded-lg border border-border/60 bg-card p-2 shadow-xl glass animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3 py-2 border-b border-border/40 flex items-center justify-between">
                    <span className="text-xs font-semibold text-foreground">Notifications</span>
                    <button className="text-[10px] text-primary hover:underline">Mark all read</button>
                  </div>
                  <div className="mt-1 divide-y divide-border/40 max-h-60 overflow-y-auto">
                    {mockNotifications.map((n) => (
                      <div key={n.id} className="p-3 hover:bg-muted/30 transition-colors flex gap-2.5 items-start">
                        <span className={cn(
                          "w-1.5 h-1.5 rounded-full shrink-0 mt-1.5",
                          n.type === 'success' && "bg-emerald-500",
                          n.type === 'warning' && "bg-amber-500",
                          n.type === 'error' && "bg-red-500"
                        )} />
                        <div className="flex-1 min-w-0">
                          <div className="text-xs font-medium text-foreground truncate">{n.title}</div>
                          <div className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">{n.msg}</div>
                        </div>
                        <span className="text-[9px] text-muted-foreground shrink-0 font-mono">{n.time}</span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            {/* Theme switcher */}
            <button
              onClick={() => toggleTheme()}
              className="p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {/* User Dropdown */}
            <div className="relative">
              <button
                onClick={() => {
                  setUserDropdownOpen(!userDropdownOpen);
                  setNotifDropdownOpen(false);
                }}
                className={cn(
                  "flex items-center gap-1.5 p-1 rounded-full hover:bg-secondary transition-colors outline-none",
                  userDropdownOpen && "bg-secondary"
                )}
                aria-label="User account"
              >
                <div className="w-6.5 h-6.5 rounded-full bg-indigo-500/20 text-indigo-500 flex items-center justify-center font-bold text-xs font-mono border border-indigo-500/30">
                  {user?.username ? user.username.substring(0, 1).toUpperCase() : 'U'}
                </div>
                <ChevronDown className="w-3.5 h-3.5 text-muted-foreground" />
              </button>

              {/* User Dropdown Panel */}
              {userDropdownOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-lg border border-border/60 bg-card p-1.5 shadow-xl glass animate-in fade-in slide-in-from-top-2 duration-150">
                  <div className="px-3 py-2 border-b border-border/40 mb-1">
                    <div className="text-xs font-semibold text-foreground">{user?.username || 'Guest'}</div>
                    <div className="text-[10px] text-muted-foreground truncate">{user?.email || 'guest@devspaces.local'}</div>
                  </div>
                  <button className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs hover:bg-muted/60 text-foreground transition-colors text-left">
                    <User className="w-3.5 h-3.5 text-muted-foreground" />
                    Profile Settings
                  </button>
                  <button className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs hover:bg-muted/60 text-foreground transition-colors text-left">
                    <Settings className="w-3.5 h-3.5 text-muted-foreground" />
                    Platform Settings
                  </button>
                  <div className="border-t border-border/40 my-1" />
                  <button
                    onClick={() => {
                      logout();
                      navigate('/login');
                    }}
                    className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-md text-xs hover:bg-red-500/10 text-red-500 transition-colors text-left cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    Sign Out
                  </button>
                </div>
              )}
            </div>

            {/* Mobile Menu Toggle */}
            <button
              onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
              className="md:hidden p-1.5 rounded-md hover:bg-secondary transition-colors text-muted-foreground hover:text-foreground"
              aria-label="Toggle mobile menu"
            >
              {mobileMenuOpen ? <X className="w-4 h-4" /> : <Menu className="w-4 h-4" />}
            </button>

          </div>

        </div>
      </header>

      {/* Mobile menu panel */}
      {mobileMenuOpen && (
        <div className="md:hidden fixed inset-0 top-14 z-30 bg-background/95 backdrop-blur-md glass flex flex-col p-4 animate-in fade-in duration-200">
          <nav className="flex flex-col gap-2 mt-4">
            {navLinks.map((link) => {
              const isActive = location.pathname.startsWith(link.path);
              const Icon = link.icon;
              return (
                <Link
                  key={link.path}
                  to={link.path}
                  onClick={() => setMobileMenuOpen(false)}
                  className={cn(
                    "flex items-center gap-3 px-4 py-3 rounded-lg text-sm font-semibold transition-colors",
                    isActive 
                      ? "bg-secondary text-foreground" 
                      : "text-muted-foreground hover:bg-secondary/40 hover:text-foreground"
                  )}
                >
                  <Icon className="w-4.5 h-4.5" />
                  {link.name}
                </Link>
              );
            })}
          </nav>
        </div>
      )}

      {/* Main Content Area */}
      <main className="flex-1 container max-w-7xl mx-auto px-4 py-6 md:py-8">
        <Outlet />
      </main>

      {/* Footer */}
      <footer className="border-t border-border/30 bg-muted/10 py-6 text-center text-xs text-muted-foreground font-mono">
        <div className="container max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between px-4 gap-2">
          <span>© 2026 DevSpace. Kubernetes-orchestrated Dev Environments.</span>
          <div className="flex gap-4">
            <a href="#docs" className="hover:underline">Docs</a>
            <a href="#api" className="hover:underline">API Reference</a>
            <a href="#status" className="hover:underline">Cluster Status</a>
          </div>
        </div>
      </footer>
    </div>
  );
};
