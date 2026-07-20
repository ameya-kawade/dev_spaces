import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

import { DashboardLayout } from './app/layouts/DashboardLayout';
import { DashboardPage } from './features/dashboard/pages/DashboardPage';
import { WorkspacesPage } from './features/workspaces/pages/WorkspacesPage';
import { WorkspaceDetailsPage } from './features/workspaces/pages/WorkspaceDetailsPage';
import { WorkspaceIdePage } from './features/workspaces/pages/WorkspaceIdePage';
import { CreateWorkspacePage } from './features/workspace-builder/pages/CreateWorkspacePage';
import { TemplatesPage } from './features/templates/pages/TemplatesPage';
import { ActivityPage } from './features/activity/pages/ActivityPage';
import { LoginPage } from './features/auth/pages/LoginPage';
import { RegisterPage } from './features/auth/pages/RegisterPage';
import { useAuthStore } from './stores/auth';

// Initialize TanStack Query Client
const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: false,
      retry: 1
    }
  }
});

// Route protector checking store authentication
function AuthGuard({ children }: { children: React.ReactNode }) {
  const isAuthenticated = useAuthStore((state) => state.isAuthenticated);
  
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  
  return <>{children}</>;
}

function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Routes>
          {/* Public Auth routes */}
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />

          {/* Protected Console routes wrapped in Dashboard Layout shell */}
          <Route path="/" element={<AuthGuard><DashboardLayout /></AuthGuard>}>
            <Route index element={<Navigate to="/dashboard" replace />} />
            <Route path="dashboard" element={<DashboardPage />} />
            
            {/* Workspaces routes */}
            <Route path="workspaces" element={<WorkspacesPage />} />
            <Route path="workspaces/new" element={<CreateWorkspacePage />} />
            <Route path="workspaces/:workspaceId" element={<WorkspaceDetailsPage />} />
            <Route path="workspaces/:workspaceId/ide" element={<WorkspaceIdePage />} />

            {/* Templates and activity */}
            <Route path="templates" element={<TemplatesPage />} />
            <Route path="activity" element={<ActivityPage />} />
            
            {/* Fallback */}
            <Route path="*" element={<Navigate to="/dashboard" replace />} />
          </Route>
        </Routes>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

export default App;
