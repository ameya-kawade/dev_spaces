import { create } from 'zustand';
import { generateWorkspaceYaml, generateWorkspaceJson } from '../lib/yaml';
import type { WorkspaceConfiguration } from '../lib/yaml';
import type { WorkspacePackage } from '../types';

interface BuilderState {
  currentStep: number;
  config: WorkspaceConfiguration;
  isManualYamlEdit: boolean;
  manualYaml: string;
  manualJson: string;
  
  // Actions
  setStep: (step: number) => void;
  nextStep: () => void;
  prevStep: () => void;
  updateMetadata: (meta: Partial<WorkspaceConfiguration['metadata']>) => void;
  updateSource: (source: Partial<NonNullable<WorkspaceConfiguration['source']>>) => void;
  setBaseEnvironment: (base: string) => void;
  addPackage: (pkg: WorkspacePackage) => void;
  removePackage: (pkgId: string) => void;
  updatePackageVersion: (pkgId: string, versionLabel: string, backendPackageId: string) => void;
  setPackages: (packages: WorkspacePackage[]) => void;
  updateResources: (res: Partial<WorkspaceConfiguration['resources']>) => void;
  updateStorage: (store: Partial<WorkspaceConfiguration['storage']>) => void;
  setEnvironmentVariables: (vars: WorkspaceConfiguration['environmentVariables']) => void;
  addEnvironmentVariable: (key: string, value: string, isSecret?: boolean) => void;
  removeEnvironmentVariable: (index: number) => void;
  setPorts: (ports: WorkspaceConfiguration['ports']) => void;
  addPort: (port: number, name: string, protocol: "http" | "https" | "tcp", visibility: "private" | "authenticated" | "public") => void;
  removePort: (index: number) => void;
  updateLifecycle: (life: Partial<WorkspaceConfiguration['lifecycle']>) => void;
  setManualYaml: (yaml: string) => void;
  setManualYamlEdit: (enabled: boolean) => void;
  setManualJson: (json: string) => void;
  resetBuilder: () => void;
  loadFromTemplate: (template: any) => void;
}

const DEFAULT_CONFIG: WorkspaceConfiguration = {
  metadata: {
    name: '',
    description: '',
    tags: []
  },
  source: {
    type: 'empty',
    repository: '',
    branch: 'main',
    workingDirectory: ''
  },
  environment: {
    base: 'ubuntu-22.04-placeholder',
    packages: [
      { id: 'git', name: 'Git', packageName: 'git', version: 'Latest', category: 'utilities', description: 'Fast, scalable, distributed revision control system.' },
      { id: 'curl', name: 'curl', packageName: 'curl', version: 'Default', category: 'utilities', description: 'Command line tool for transferring data with URLs.' }
    ]
  },
  resources: {
    cpu: '2',
    memory: '4',
    gpu: null
  },
  storage: {
    persistent: true,
    size: '10',
    storageClass: ''
  },
  environmentVariables: [],
  ports: [],
  lifecycle: {
    autoStopAfter: '30m',
    workspaceTimeout: ''
  }
};

export const useWorkspaceBuilderStore = create<BuilderState>((set) => ({
  currentStep: 1,
  config: { ...DEFAULT_CONFIG },
  isManualYamlEdit: false,
  manualYaml: generateWorkspaceYaml(DEFAULT_CONFIG),
  manualJson: generateWorkspaceJson(DEFAULT_CONFIG),

  setStep: (step) => set({ currentStep: step }),
  
  nextStep: () => set((state) => ({ currentStep: Math.min(state.currentStep + 1, 8) })),
  
  prevStep: () => set((state) => ({ currentStep: Math.max(state.currentStep - 1, 1) })),

  updateMetadata: (meta) => set((state) => {
    const updated = {
      ...state.config,
      metadata: { ...state.config.metadata, ...meta }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  updateSource: (source) => set((state) => {
    const updated = {
      ...state.config,
      source: state.config.source 
        ? { ...state.config.source, ...source }
        : { type: 'empty' as const, repository: '', branch: 'main', workingDirectory: '', ...source }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  setBaseEnvironment: (base) => set((state) => {
    const updated = {
      ...state.config,
      environment: { ...state.config.environment, base }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  addPackage: (pkg) => set((state) => {
    // Prevent duplicate package IDs
    const exists = state.config.environment.packages.some(p => p.id === pkg.id);
    if (exists) return {};

    const updated = {
      ...state.config,
      environment: {
        ...state.config.environment,
        packages: [...state.config.environment.packages, pkg]
      }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  removePackage: (pkgId) => set((state) => {
    const updated = {
      ...state.config,
      environment: {
        ...state.config.environment,
        packages: state.config.environment.packages.filter(p => p.id !== pkgId)
      }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  updatePackageVersion: (pkgId, versionLabel, backendPackageId) => set((state) => {
    const updated = {
      ...state.config,
      environment: {
        ...state.config.environment,
        packages: state.config.environment.packages.map(p => 
          p.id === pkgId 
            ? { ...p, version: versionLabel, packageName: backendPackageId }
            : p
        )
      }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  setPackages: (packages) => set((state) => {
    const updated = {
      ...state.config,
      environment: {
        ...state.config.environment,
        packages
      }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  updateResources: (res) => set((state) => {
    const updated = {
      ...state.config,
      resources: { ...state.config.resources, ...res }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  updateStorage: (store) => set((state) => {
    const updated = {
      ...state.config,
      storage: { ...state.config.storage, ...store }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  setEnvironmentVariables: (vars) => set((state) => {
    const updated = {
      ...state.config,
      environmentVariables: vars
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  addEnvironmentVariable: (key, value, isSecret) => set((state) => {
    const updated = {
      ...state.config,
      environmentVariables: [...state.config.environmentVariables, { key, value, isSecret }]
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  removeEnvironmentVariable: (index) => set((state) => {
    const updated = {
      ...state.config,
      environmentVariables: state.config.environmentVariables.filter((_, i) => i !== index)
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  setPorts: (ports) => set((state) => {
    const updated = {
      ...state.config,
      ports
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  addPort: (port, name, protocol, visibility) => set((state) => {
    const updated = {
      ...state.config,
      ports: [...state.config.ports, { port, name, protocol, visibility }]
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  removePort: (index) => set((state) => {
    const updated = {
      ...state.config,
      ports: state.config.ports.filter((_, i) => i !== index)
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  updateLifecycle: (life) => set((state) => {
    const updated = {
      ...state.config,
      lifecycle: { ...state.config.lifecycle, ...life }
    };
    return {
      config: updated,
      manualYaml: state.isManualYamlEdit ? state.manualYaml : generateWorkspaceYaml(updated)
    };
  }),

  setManualYaml: (yaml) => set({ manualYaml: yaml }),
  setManualJson: (json) => set({ manualJson: json }),

  setManualYamlEdit: (enabled) => set((state) => {
    if (!enabled) {
      // Re-generate YAML from current config object when exiting manual mode
      return {
        isManualYamlEdit: false,
        manualYaml: generateWorkspaceYaml(state.config),
        manualJson: generateWorkspaceJson(state.config)
      };
    }
    return { isManualYamlEdit: true };
  }),

  resetBuilder: () => set({
    currentStep: 1,
    config: JSON.parse(JSON.stringify(DEFAULT_CONFIG)),
    isManualYamlEdit: false,
    manualYaml: generateWorkspaceYaml(DEFAULT_CONFIG),
    manualJson: generateWorkspaceJson(DEFAULT_CONFIG)
  }),

  loadFromTemplate: (template) => set(() => {
    const updated: WorkspaceConfiguration = {
      metadata: {
        name: `${template.name.toLowerCase().replace(/[^a-z0-9]/g, '-')}-ws`,
        description: `Created from template: ${template.name}`,
        tags: [template.id.replace('template-', '')]
      },
      source: {
        type: 'empty' as const,
        repository: '',
        branch: 'main',
        workingDirectory: ''
      },
      environment: {
        base: 'ubuntu-22.04-placeholder',
        packages: template.packages
      },
      resources: {
        cpu: template.resources.cpu,
        memory: template.resources.memory,
        gpu: null
      },
      storage: {
        persistent: true,
        size: '15',
        storageClass: ''
      },
      environmentVariables: [],
      ports: [],
      lifecycle: {
        autoStopAfter: '30m',
        workspaceTimeout: ''
      }
    };
    return {
      config: updated,
      manualYaml: generateWorkspaceYaml(updated),
      currentStep: 1
    };
  })
}));
