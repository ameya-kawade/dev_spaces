import express from 'express';
import yaml from 'js-yaml';
import logger from '../utils/logger.js';

const router = express.Router();

// Generate workspace configuration specification (JSON & YAML)
function buildSpecObject(config) {
  return {
    apiVersion: 'platform.example.io/v1alpha1',
    kind: 'DevWorkspace',
    metadata: {
      name: config.metadata.name,
      description: config.metadata.description || undefined,
      labels: config.metadata.tags && config.metadata.tags.length > 0 
        ? config.metadata.tags.reduce((acc, tag) => ({ ...acc, [tag]: 'true' }), {})
        : undefined,
    },
    spec: {
      source: config.source?.type === 'git' ? {
        repository: config.source.repository,
        branch: config.source.branch || 'main',
        workingDirectory: config.source.workingDirectory || undefined,
      } : undefined,
      environment: {
        base: config.environment.base,
        packages: (config.environment.packages || []).map(pkg => ({
          id: pkg.id,
          version: pkg.version,
          package: pkg.packageName || pkg.name,
        })),
      },
      resources: {
        cpu: config.resources.cpu,
        memory: String(config.resources.memory).includes('Gi') || String(config.resources.memory).includes('Mi')
          ? config.resources.memory 
          : `${config.resources.memory}Gi`,
        gpu: config.resources.gpu?.count ? {
          type: config.resources.gpu.type,
          count: config.resources.gpu.count,
        } : undefined,
      },
      storage: {
        persistent: config.storage.persistent !== false,
        size: config.storage.size ? (String(config.storage.size).includes('Gi') ? config.storage.size : `${config.storage.size}Gi`) : '10Gi',
        storageClass: config.storage.storageClass || undefined,
      },
      env: (config.environmentVariables || []).map(ev => ({
        name: ev.key,
        value: ev.isSecret ? '******' : ev.value,
        valueFromSecret: ev.isSecret ? {
          name: `${config.metadata.name}-secrets`,
          key: ev.key,
        } : undefined,
      })),
      ports: (config.ports || []).map(p => ({
        port: p.port,
        name: p.name,
        protocol: p.protocol,
        visibility: p.visibility,
      })),
      lifecycle: {
        autoStopAfter: config.lifecycle?.autoStopAfter || '30m',
        workspaceTimeout: config.lifecycle?.workspaceTimeout || undefined,
      },
    },
  };
}

// Generate YAML/JSON from workspace configuration structure
router.post('/generate', (req, res) => {
  const { config, format } = req.body;

  if (!config || !config.metadata || !config.metadata.name) {
    return res.status(400).json({ success: false, message: 'Invalid workspace configuration object' });
  }

  try {
    const specObj = buildSpecObject(config);

    if (format === 'json') {
      return res.json({ success: true, json: JSON.stringify(specObj, null, 2), spec: specObj });
    }

    const yamlStr = yaml.dump(specObj, { indent: 2, noRefs: true });
    return res.json({ success: true, yaml: yamlStr, json: JSON.stringify(specObj, null, 2), spec: specObj });
  } catch (err) {
    logger.error('Error generating workspace specification', { error: err.message, name: config.metadata.name });
    return res.status(500).json({ success: false, message: 'Failed to generate specification content' });
  }
});

// Explicit endpoint to generate JSON spec
router.post('/generate-json', (req, res) => {
  const { config } = req.body;

  if (!config || !config.metadata || !config.metadata.name) {
    return res.status(400).json({ success: false, message: 'Invalid workspace configuration object' });
  }

  try {
    const specObj = buildSpecObject(config);
    return res.json({ success: true, json: JSON.stringify(specObj, null, 2), spec: specObj });
  } catch (err) {
    logger.error('Error generating workspace JSON spec', { error: err.message, name: config.metadata.name });
    return res.status(500).json({ success: false, message: 'Failed to generate JSON specification' });
  }
});

// Parse YAML or JSON string/object back to workspace configuration structure
router.post('/parse', (req, res) => {
  const { yaml: yamlStr, json: jsonPayload, spec: specPayload } = req.body;
  const input = yamlStr || jsonPayload || specPayload;

  if (!input) {
    return res.status(400).json({ success: false, message: 'Specification string or object is required for parsing' });
  }

  try {
    let raw = input;
    if (typeof raw === 'string') {
      try {
        raw = JSON.parse(raw);
      } catch {
        raw = yaml.load(raw);
      }
    }

    if (!raw || (raw.kind !== 'DevWorkspace' && !raw.spec)) {
      throw new Error('Invalid workspace specification type (kind must be DevWorkspace)');
    }

    const spec = raw.spec || {};
    const metadata = raw.metadata || {};
    const tags = metadata.labels ? Object.keys(metadata.labels) : [];

    const packages = (spec.environment?.packages || []).map((pkg) => ({
      id: pkg.id || pkg.name || String(pkg.package || '').split('.').pop(),
      name: pkg.name || pkg.id || String(pkg.package || '').split('.').pop() || 'package',
      packageName: pkg.package || pkg.packageName || pkg.id,
      version: pkg.version || 'Latest',
      category: 'utilities',
      description: ''
    }));

    const ports = (spec.ports || []).map((p) => ({
      port: Number(p.port),
      name: p.name || `port-${p.port}`,
      protocol: p.protocol || 'http',
      visibility: p.visibility || 'private',
    }));

    const environmentVariables = (spec.env || []).map((e) => ({
      key: e.name,
      value: e.value === '******' ? '' : (e.value || ''),
      isSecret: !!e.valueFromSecret || e.value === '******',
    }));

    let cpu = '2';
    let memory = '4';
    if (spec.resources) {
      cpu = String(spec.resources.cpu || '2').replace(/[^0-9.]/g, '');
      memory = String(spec.resources.memory || '4').replace(/[^0-9.]/g, '');
    }

    const config = {
      metadata: {
        name: metadata.name || '',
        description: metadata.description || '',
        tags,
      },
      source: spec.source ? {
        type: 'git',
        repository: spec.source.repository || '',
        branch: spec.source.branch || 'main',
        workingDirectory: spec.source.workingDirectory || '',
      } : {
        type: 'empty',
      },
      environment: {
        base: spec.environment?.base || 'minimal-linux',
        packages,
      },
      resources: {
        cpu,
        memory,
        gpu: spec.resources?.gpu ? {
          type: spec.resources.gpu.type || 'nvidia-t4',
          count: Number(spec.resources.gpu.count || 1),
        } : null,
      },
      storage: {
        persistent: spec.storage?.persistent !== false,
        size: spec.storage?.size ? String(spec.storage.size).replace(/[^0-9.]/g, '') : '10',
        storageClass: spec.storage?.storageClass || '',
      },
      environmentVariables,
      ports,
      lifecycle: {
        autoStopAfter: spec.lifecycle?.autoStopAfter || '30m',
        workspaceTimeout: spec.lifecycle?.workspaceTimeout || '',
      },
    };

    return res.json({ success: true, config });
  } catch (err) {
    logger.warn('Failed to parse workspace spec', { error: err.message });
    return res.status(400).json({ success: false, message: `Specification validation failed: ${err.message}` });
  }
});

export default router;
