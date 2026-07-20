import type { Workspace, CatalogPackage, WorkspaceTemplate, WorkspaceEvent, WorkspacePort, ComputeStoragePlan } from '../../types';

const API_BASE = import.meta.env.VITE_API_URL || 'http://localhost:4000/api';

// Helper to make authenticated requests
async function request(path: string, options: RequestInit = {}) {
  const token = localStorage.getItem('dev_spaces_token');
  const headers = new Headers(options.headers || {});
  
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  
  if (!(options.body instanceof FormData)) {
    headers.set('Content-Type', 'application/json');
  }
  
  const response = await fetch(`${API_BASE}${path}`, {
    ...options,
    headers
  });
  
  let data;
  try {
    data = await response.json();
  } catch {
    data = {};
  }
  
  if (!response.ok) {
    throw new Error(data.message || data.error || `HTTP error! status: ${response.status}`);
  }
  
  return data;
}

export const authService = {
  async register(username: string, password: string, email?: string) {
    return request('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ username, password, email })
    });
  },
  
  async login(username: string, password: string) {
    const data = await request('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ username, password })
    });
    if (data.success && data.token) {
      localStorage.setItem('dev_spaces_token', data.token);
      localStorage.setItem('dev_spaces_user', JSON.stringify(data.user));
    }
    return data;
  },
  
  async getMe() {
    return request('/auth/me');
  }
};

export const yamlService = {
  async generateYaml(config: any): Promise<string> {
    const data = await request('/yaml/generate', {
      method: 'POST',
      body: JSON.stringify({ config })
    });
    return data.yaml;
  },

  async generateJson(config: any): Promise<string> {
    const data = await request('/yaml/generate-json', {
      method: 'POST',
      body: JSON.stringify({ config })
    });
    return data.json;
  },
  
  async parseYaml(yamlStr: string): Promise<any> {
    const data = await request('/yaml/parse', {
      method: 'POST',
      body: JSON.stringify({ yaml: yamlStr })
    });
    return data.config;
  },

  async parseJson(jsonStr: string): Promise<any> {
    const data = await request('/yaml/parse', {
      method: 'POST',
      body: JSON.stringify({ json: jsonStr })
    });
    return data.config;
  }
};

export const workspaceService = {
  async getWorkspaces(): Promise<Workspace[]> {
    return request('/workspaces');
  },

  async getWorkspaceById(id: string): Promise<Workspace | null> {
    try {
      return await request(`/workspaces/${id}`);
    } catch {
      return null;
    }
  },

  async createWorkspace(config: Omit<Workspace, 'id' | 'status' | 'createdAt' | 'lastActiveAt'>): Promise<Workspace> {
    return request('/workspaces', {
      method: 'POST',
      body: JSON.stringify(config)
    });
  },

  async createWorkspaceFromTemplate(data: { templateId: string; name: string; description?: string; tags?: string[]; repository?: any }): Promise<Workspace> {
    return request('/workspaces/from-template', {
      method: 'POST',
      body: JSON.stringify(data)
    });
  },

  async startWorkspace(id: string): Promise<Workspace> {
    return request(`/workspaces/${id}/start`, {
      method: 'POST'
    });
  },

  async stopWorkspace(id: string): Promise<Workspace> {
    return request(`/workspaces/${id}/stop`, {
      method: 'POST'
    });
  },

  async restartWorkspace(id: string): Promise<Workspace> {
    await this.stopWorkspace(id);
    await new Promise(resolve => setTimeout(resolve, 1500));
    return this.startWorkspace(id);
  },

  async deleteWorkspace(id: string): Promise<boolean> {
    const data = await request(`/workspaces/${id}`, {
      method: 'DELETE'
    });
    return data.success;
  },

  async getPackages(search?: string, category?: string, popular?: boolean): Promise<CatalogPackage[]> {
    let query = '';
    const params = new URLSearchParams();
    if (search) params.append('search', search);
    if (category) params.append('category', category);
    if (popular) params.append('popular', 'true');
    
    const queryString = params.toString();
    if (queryString) query = `?${queryString}`;
    
    return request(`/packages${query}`);
  },

  async searchPackages(query: string): Promise<any[]> {
    return request(`/packages/search?q=${encodeURIComponent(query)}`);
  },

  async getTemplates(): Promise<WorkspaceTemplate[]> {
    return request('/templates');
  },

  async createTemplate(template: Omit<WorkspaceTemplate, 'id' | 'lastUpdated'>): Promise<WorkspaceTemplate> {
    const data = await request('/templates', {
      method: 'POST',
      body: JSON.stringify(template)
    });
    return data.template;
  },

  async getLogs(id: string): Promise<string[]> {
    return request(`/workspaces/${id}/logs`);
  },

  async getEvents(id: string): Promise<WorkspaceEvent[]> {
    return request(`/workspaces/${id}/events`);
  },

  async updatePortVisibility(workspaceId: string, portNumber: number, visibility: "private" | "authenticated" | "public"): Promise<WorkspacePort[]> {
    return request(`/workspaces/${workspaceId}/ports/${portNumber}/visibility`, {
      method: 'PATCH',
      body: JSON.stringify({ visibility })
    });
  },

  async exposePort(workspaceId: string, newPort: Omit<WorkspacePort, 'url' | 'status'>): Promise<WorkspacePort[]> {
    return request(`/workspaces/${workspaceId}/ports`, {
      method: 'POST',
      body: JSON.stringify(newPort)
    });
  },

  async unexposePort(workspaceId: string, portNumber: number): Promise<WorkspacePort[]> {
    return request(`/workspaces/${workspaceId}/ports/${portNumber}`, {
      method: 'DELETE'
    });
  },

  async getPlans(): Promise<ComputeStoragePlan[]> {
    return request('/plans');
  }
};
