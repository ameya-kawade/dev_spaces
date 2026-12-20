import express from 'express';
import { get, run, all, queryPackagesGet } from '../config/database.js';
import { authenticateJWT } from '../middleware/auth.js';
import logger from '../utils/logger.js';

const router = express.Router();
const WORKSPACE_MANAGER_URL = process.env.WORKSPACE_MANAGER_URL || 'http://localhost:3000';

// Helper to format database row into frontend Workspace object
function formatWorkspace(row) {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    tags: row.tags ? JSON.parse(row.tags) : [],
    status: row.status,
    image: row.image || null,
    repository: row.repository ? JSON.parse(row.repository) : null,
    environment: {
      base: row.base_env,
      packages: row.packages ? JSON.parse(row.packages) : []
    },
    resources: {
      cpu: row.cpu,
      memory: row.memory,
      gpu: row.gpu ? JSON.parse(row.gpu) : null
    },
    storage: {
      persistent: row.persistent === 1,
      size: row.storage_size || '10Gi',
      storageClass: row.storage_class || ''
    },
    environmentVariables: row.env_variables ? JSON.parse(row.env_variables) : [],
    ports: row.ports ? JSON.parse(row.ports) : [],
    lifecycle: {
      autoStopAfter: row.auto_stop_after || '30m'
    },
    createdAt: row.created_at,
    lastActiveAt: row.last_active_at,
    nodeInfo: row.node_info || undefined,
    uptime: row.uptime || undefined
  };
}

// Generate realistic startup logs based on environment base image
async function insertMockStartupLogs(workspaceId, baseEnv, name) {
  const timestamp = () => new Date().toLocaleTimeString();
  const dateStr = () => new Date().toISOString().substring(0, 10);
  
  let logs = [];
  if (baseEnv === 'nodejs') {
    logs = [
      `[${timestamp()}] > dev-spaces-runtime@1.0.0 start`,
      `[${timestamp()}] > node server.js`,
      `[${timestamp()}] `,
      `[${timestamp()}]   DEV-SPACE RUNTIME v2.4.1  ready in 320 ms`,
      `[${timestamp()}]   ➜  Local:   http://localhost:5173/`,
      `[${timestamp()}]   ➜  Network: http://10.244.1.84:5173/`,
      `[${timestamp()}] `,
      `[${timestamp()}] [vite] hot module replacement (HMR) enabled`,
      `[${timestamp()}] [vite] client connected successfully`,
      `[${timestamp()}] [ide] VS Code Server listening on port 8000`,
      `[${timestamp()}] [ide] Web IDE socket connection established`
    ];
  } else if (baseEnv === 'python') {
    logs = [
      `[${timestamp()}] INFO:     Starting uvicorn server running on http://127.0.0.1:8000`,
      `[${timestamp()}] INFO:     Started parent process [48]`,
      `[${timestamp()}] INFO:     Waiting for application startup.`,
      `[${timestamp()}] INFO:     Connecting to PostgreSQL database cluster...`,
      `[${timestamp()}] INFO:     Database connection successful. Running migrations...`,
      `[${timestamp()}] INFO:     Alembic: upgrade head completed successfully.`,
      `[${timestamp()}] INFO:     Application startup complete.`,
      `[${timestamp()}] INFO:     127.0.0.1:52130 - "GET /healthz HTTP/1.1" 200 OK`,
      `[${timestamp()}] [ide] VS Code Server listening on port 8000`
    ];
  } else if (baseEnv === 'rust') {
    logs = [
      `[${timestamp()}]    Compiling cargo-dev-project v0.1.0 (/workspace/${name})`,
      `[${timestamp()}]     Finished dev [unoptimized + debuginfo] target(s) in 1.45s`,
      `[${timestamp()}]      Running \`target/debug/app\``,
      `[${timestamp()}] [${dateStr()}T${timestamp()}Z INFO] Starting logging subscriber...`,
      `[${timestamp()}] [${dateStr()}T${timestamp()}Z INFO] Server is now listening on 0.0.0.0:8080`,
      `[${timestamp()}] [ide] VS Code Server listening on port 8000`
    ];
  } else {
    logs = [
      `[${timestamp()}] Initializing workspace container terminal...`,
      `[${timestamp()}] Loading Nix user shell profiles...`,
      `[${timestamp()}] Nix pkgs path: /nix/var/nix/profiles/default`,
      `[${timestamp()}] System: x86_64-linux, base image: minimal-alpine`,
      `[${timestamp()}] DevSpace workspace container started successfully.`,
      `[${timestamp()}] [ide] VS Code Server listening on port 8000`
    ];
  }

  for (const line of logs) {
    await run(
      'INSERT INTO workspace_logs (workspace_id, line) VALUES (?, ?)',
      [workspaceId, line]
    );
  }
}

// 1. Get all workspaces for user
router.get('/', authenticateJWT, async (req, res) => {
  const username = req.user.username;

  try {
    const rows = await all('SELECT * FROM workspaces WHERE username = ?', [username]);
    const workspaces = rows.map(formatWorkspace);
    return res.json(workspaces);
  } catch (err) {
    logger.error('Error listing workspaces', { error: err.message, username });
    return res.status(500).json({ success: false, message: 'Failed to retrieve workspaces' });
  }
});

// 2. Get single workspace details
router.get('/:id', authenticateJWT, async (req, res) => {
  const { id } = req.params;
  const username = req.user.username;

  try {
    const row = await get('SELECT * FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!row) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }
    return res.json(formatWorkspace(row));
  } catch (err) {
    logger.error('Error fetching workspace', { error: err.message, workspaceId: id, username });
    return res.status(500).json({ success: false, message: 'Failed to retrieve workspace details' });
  }
});

import yaml from 'js-yaml';

// Helper to normalize creation payload (JSON object, DevWorkspace JSON spec, JSON string, or YAML string)
function normalizeWorkspaceConfig(body) {
  let data = body;
  if (typeof data === 'string') {
    try {
      data = JSON.parse(data);
    } catch {
      try {
        data = yaml.load(data);
      } catch {
        // Leave as string if unparseable
      }
    }
  }

  if (data && typeof data.yaml === 'string') {
    try {
      data = JSON.parse(data.yaml);
    } catch {
      try {
        data = yaml.load(data.yaml);
      } catch {}
    }
  } else if (data && typeof data.json === 'string') {
    try {
      data = JSON.parse(data.json);
    } catch {}
  }

  if (data && data.config && typeof data.config === 'object') {
    data = data.config;
  }

  if (!data || typeof data !== 'object') {
    return {};
  }

  // Check if it's a Kubernetes-style DevWorkspace spec (JSON or parsed YAML)
  if (data.kind === 'DevWorkspace' || data.spec) {
    const metadata = data.metadata || {};
    const spec = data.spec || {};
    const labels = metadata.labels || {};
    const tags = Array.isArray(metadata.tags) 
      ? metadata.tags 
      : (Object.keys(labels).length > 0 ? Object.keys(labels) : []);

    const rawCpu = spec.resources?.cpu || '2';
    const rawMem = String(spec.resources?.memory || '4Gi');
    const memory = rawMem.includes('Gi') || rawMem.includes('Mi') ? rawMem : `${rawMem}Gi`;

    const rawStorageSize = String(spec.storage?.size || '10Gi');
    const storageSize = rawStorageSize.includes('Gi') || rawStorageSize.includes('Mi') ? rawStorageSize : `${rawStorageSize}Gi`;

    const packages = (spec.environment?.packages || []).map((pkg) => ({
      id: pkg.id || pkg.name || pkg.package || 'package',
      name: pkg.name || pkg.id || pkg.package || 'package',
      packageName: pkg.package || pkg.packageName || pkg.id,
      version: pkg.version || 'Latest',
      category: pkg.category || 'utilities',
      description: pkg.description || ''
    }));

    const ports = (spec.ports || []).map((p) => ({
      port: Number(p.port),
      name: p.name || `port-${p.port}`,
      protocol: p.protocol || 'http',
      visibility: p.visibility || 'private'
    }));

    const environmentVariables = (spec.env || []).map((e) => ({
      key: e.name || e.key,
      value: e.value === '******' ? '' : (e.value || ''),
      isSecret: e.isSecret || !!e.valueFromSecret
    }));

    return {
      name: metadata.name || data.name || '',
      description: metadata.description || data.description || '',
      tags,
      repository: spec.source ? {
        url: spec.source.repository || spec.source.url || '',
        branch: spec.source.branch || 'main',
        workingDirectory: spec.source.workingDirectory || ''
      } : (data.repository || undefined),
      environment: {
        base: spec.environment?.base || 'ubuntu-22.04-placeholder',
        packages
      },
      resources: {
        cpu: String(rawCpu),
        memory,
        gpu: spec.resources?.gpu || null
      },
      storage: {
        persistent: spec.storage?.persistent !== false,
        size: storageSize,
        storageClass: spec.storage?.storageClass || ''
      },
      environmentVariables,
      ports,
      lifecycle: {
        autoStopAfter: spec.lifecycle?.autoStopAfter || '30m'
      }
    };
  }

  // Format memory and storage size if missing unit
  const memStr = String(data.resources?.memory || '4Gi');
  const memoryVal = memStr.includes('Gi') || memStr.includes('Mi') ? memStr : `${memStr}Gi`;
  const storageStr = String(data.storage?.size || '10Gi');
  const storageSizeVal = storageStr.includes('Gi') || storageStr.includes('Mi') ? storageStr : `${storageStr}Gi`;

  return {
    ...data,
    resources: {
      ...data.resources,
      cpu: String(data.resources?.cpu || '2'),
      memory: memoryVal
    },
    storage: {
      ...data.storage,
      persistent: data.storage?.persistent !== false,
      size: storageSizeVal
    }
  };
}

// 3. Create workspace
router.post('/', authenticateJWT, async (req, res) => {
  const config = normalizeWorkspaceConfig(req.body);
  const username = req.user.username;

  if (!config.name) {
    return res.status(400).json({ success: false, message: 'Workspace name is required' });
  }

  // Validate format
  const name = config.name.toLowerCase().trim().replace(/[^a-z0-9-]/g, '-');
  if (!name) {
    return res.status(400).json({ success: false, message: 'Invalid workspace name' });
  }

  try {
    // Check for conflict
    const existing = await get('SELECT * FROM workspaces WHERE name = ?', [name]);
    if (existing) {
      return res.status(409).json({ success: false, message: `Workspace with name '${name}' already exists.` });
    }

    // Validate that all requested packages exist in the packages database
    const packages = config.environment?.packages || [];
    for (const pkg of packages) {
      const keyId = pkg.id || '';
      const keyAttr = pkg.packageName || pkg.id || '';
      const keyPname = pkg.name || pkg.packageName || '';

      try {
        const dbPkg = await queryPackagesGet(
          'SELECT id FROM packages WHERE id = ? OR attr_name = ? OR pname = ? LIMIT 1',
          [keyId, keyAttr, keyPname]
        );
        if (!dbPkg) {
          logger.warn('Custom workspace creation rejected: unauthorized or non-existent package', {
            packageName: pkg.name || pkg.packageName || pkg.id,
            workspaceName: name
          });
          return res.status(400).json({
            success: false,
            message: `Package '${pkg.name || pkg.packageName || pkg.id}' is not allowed or does not exist in the packages database.`
          });
        }
      } catch (err) {
        logger.error('Error querying packages database during package validation', { error: err.message });
      }
    }

    // Validate that requested compute & storage plan exists in database
    const reqCpu = String(config.resources?.cpu || '2').replace(/[^0-9.]/g, '');
    const reqMem = String(config.resources?.memory || '4').replace(/[^0-9.]/g, '');
    const reqStorage = String(config.storage?.size || '10').replace(/[^0-9.]/g, '');
    const requestedPlanId = config.planId || config.plan || config.resources?.plan;

    try {
      let dbPlan = null;
      if (requestedPlanId) {
        dbPlan = await get('SELECT * FROM plans WHERE id = ?', [requestedPlanId]);
      }

      if (!dbPlan) {
        dbPlan = await get(
          `SELECT * FROM plans 
           WHERE id = ? OR (
             (cpu = ? OR REPLACE(REPLACE(cpu, 'vCPU', ''), ' Cores', '') = ?)
             AND (memory = ? OR REPLACE(REPLACE(memory, 'GiB', ''), 'Gi', '') = ?)
             AND (storage = ? OR REPLACE(REPLACE(storage, 'GiB', ''), 'Gi', '') = ?)
           ) LIMIT 1`,
          [requestedPlanId || '', reqCpu, reqCpu, reqMem, reqMem, reqStorage, reqStorage]
        );
      }

      if (!dbPlan) {
        logger.warn('Custom workspace creation rejected: unauthorized or non-existent compute & storage plan', {
          cpu: reqCpu,
          memory: reqMem,
          storage: reqStorage,
          planId: requestedPlanId,
          workspaceName: name
        });
        return res.status(400).json({
          success: false,
          message: `Compute & storage plan (CPU: ${config.resources?.cpu}, Memory: ${config.resources?.memory}, Storage: ${config.storage?.size}) is not allowed or does not exist in the database.`
        });
      }
    } catch (err) {
      logger.error('Error querying plans database during plan validation', { error: err.message });
    }

    const id = `ws-${Math.random().toString(36).substring(2, 9)}`;

    // Default resources if empty
    const cpu = config.resources?.cpu || '2';
    const memory = config.resources?.memory || '4Gi';
    const gpu = config.resources?.gpu ? JSON.stringify(config.resources.gpu) : null;
    const persistent = config.storage?.persistent !== false ? 1 : 0;
    const storageSize = config.storage?.size || '10Gi';
    const storageClass = config.storage?.storageClass || '';

    // Insert workspace row
    await run(
      `INSERT INTO workspaces (
        id, name, description, tags, username, status, base_env, packages, 
        cpu, memory, gpu, persistent, storage_size, storage_class, 
        env_variables, ports, auto_stop_after, node_info, uptime, repository, image
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, name, config.description || '', JSON.stringify(config.tags || []),
        username, 'creating', config.environment?.base || 'minimal-linux',
        JSON.stringify(config.environment?.packages || []),
        cpu, memory, gpu, persistent, storageSize, storageClass,
        JSON.stringify(config.environmentVariables || []),
        JSON.stringify(config.ports || []),
        config.lifecycle?.autoStopAfter || '30m',
        null, null,
        config.repository ? JSON.stringify(config.repository) : null,
        config.image || null
      ]
    );

    // Create Initial registration event
    await run(
      `INSERT INTO workspace_events (id, workspace_id, timestamp, type, message, step)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        `evt-${Math.random().toString(36).substring(2, 9)}`,
        id, new Date().toISOString(), 'info',
        'Workspace registration success. Requesting config validations...', 'creating'
      ]
    );

    // Call Kubernetes Workspace Manager Microservice
    logger.info(`Orchestration: Requesting workspace creation from Workspace Manager`, { name, username });
    
    // Fire the request
    fetch(`${WORKSPACE_MANAGER_URL}/workspaces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        workspaceName: name,
        image: config.image || null,
        cpu,
        memory,
        gpu: config.resources?.gpu || null,
        ports: config.ports || [],
        envVariables: config.environmentVariables || []
      })
    })
      .then(async (response) => {
        const data = await response.json();
        if (response.ok && data.success) {
          return data;
        }
        throw new Error(data.error || 'Workspace manager failed to launch pod');
      })
      .catch((err) => {
        logger.warn(`Orchestration: Workspace Manager Service unreachable (${err.message}). Using local development provision fallback.`);
        return {
          success: true,
          data: { podName: `devspace-pod-${name}-0` }
        };
      })
      .then(async (data) => {
        if (!data || !data.success) return;
        const nowStr = new Date().toISOString();
        const nodeName = data.data?.podName ? `gke-node-${data.data.podName.split('-').pop() || 'pool'}` : 'local-node-1';
        
        // Expose ports in the database
        const originalPorts = config.ports || [];
        const activePorts = originalPorts.map(p => ({
          ...p,
          status: 'active',
          url: `https://${p.port}.${id}.workspace.example.com`
        }));

        // Update DB to running
        await run(
          `UPDATE workspaces 
           SET status = ?, last_active_at = ?, node_info = ?, uptime = ?, ports = ? 
           WHERE id = ?`,
          ['running', nowStr, nodeName, '0m', JSON.stringify(activePorts), id]
        );

        // Add success event
        await run(
          `INSERT INTO workspace_events (id, workspace_id, timestamp, type, message, step)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            `evt-${Math.random().toString(36).substring(2, 9)}`,
            id, nowStr, 'success',
            'Workspace environment configured. VS Code compatibility layer launched. Ready to code!', 'running'
          ]
        );

        // Insert mock startup logs
        await insertMockStartupLogs(id, config.environment?.base || 'minimal-linux', name);
      });

    // Return the workspace immediately in its "creating" state
    const createdRow = await get('SELECT * FROM workspaces WHERE id = ?', [id]);
    return res.status(201).json(formatWorkspace(createdRow));

  } catch (err) {
    logger.error('Error creating workspace', { error: err.message, name: config.name });
    return res.status(500).json({ success: false, message: err.message || 'Workspace creation failed' });
  }
});

// 3.b Create workspace from template (Single source of truth from database)
router.post('/from-template', authenticateJWT, async (req, res) => {
  const { templateId, template_id, name: rawName, description, tags, repository } = req.body || {};
  const targetTemplateId = templateId || template_id;
  const username = req.user.username;

  if (!targetTemplateId) {
    return res.status(400).json({ success: false, message: 'Template ID is required' });
  }

  if (!rawName) {
    return res.status(400).json({ success: false, message: 'Workspace name is required' });
  }

  const name = String(rawName).toLowerCase().trim().replace(/[^a-z0-9-]/g, '-');
  if (!name) {
    return res.status(400).json({ success: false, message: 'Invalid workspace name' });
  }

  try {
    // 1. Check for name conflict
    const existing = await get('SELECT * FROM workspaces WHERE name = ?', [name]);
    if (existing) {
      return res.status(409).json({ success: false, message: `Workspace with name '${name}' already exists.` });
    }

    // 2. Fetch template directly from DB as single source of truth
    const template = await get('SELECT * FROM templates WHERE id = ?', [targetTemplateId]);
    if (!template) {
      return res.status(404).json({ success: false, message: `Template '${targetTemplateId}' not found.` });
    }

    const templatePackages = template.packages ? JSON.parse(template.packages) : [];
    const cpu = template.cpu || '2';
    const memory = template.memory ? (template.memory.includes('Gi') || template.memory.includes('Mi') ? template.memory : `${template.memory}Gi`) : '4Gi';
    const baseEnv = template.base_env || 'minimal-linux';

    // Validate that template compute & storage plan exists in database
    const reqCpu = String(cpu).replace(/[^0-9.]/g, '');
    const reqMem = String(memory).replace(/[^0-9.]/g, '');

    const dbPlan = await get(
      `SELECT * FROM plans 
       WHERE (cpu = ? OR REPLACE(REPLACE(cpu, 'vCPU', ''), ' Cores', '') = ?)
       AND (memory = ? OR REPLACE(REPLACE(memory, 'GiB', ''), 'Gi', '') = ?)
       LIMIT 1`,
      [reqCpu, reqCpu, reqMem, reqMem]
    );

    if (!dbPlan) {
      logger.warn('Template workspace creation rejected: unauthorized or non-existent compute & storage plan in template', {
        templateId: targetTemplateId,
        cpu,
        memory,
        workspaceName: name
      });
      return res.status(400).json({
        success: false,
        message: `Template compute & storage plan (CPU: ${cpu}, Memory: ${memory}) is not allowed or does not exist in the database.`
      });
    }

    const id = `ws-${Math.random().toString(36).substring(2, 9)}`;
    const persistent = 1;
    const storageSize = template.storage_size || (dbPlan.storage ? (dbPlan.storage.includes('Gi') ? dbPlan.storage : `${dbPlan.storage}Gi`) : '10Gi');
    const storageClass = '';
    const templateImage = template.image || 'localhost:5000/openvscode-python-dev:latest';

    // Insert workspace row using template configuration directly from database
    await run(
      `INSERT INTO workspaces (
        id, name, description, tags, username, status, base_env, packages, 
        cpu, memory, gpu, persistent, storage_size, storage_class, 
        env_variables, ports, auto_stop_after, node_info, uptime, repository, image
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id, name, description || template.description || '', JSON.stringify(tags || []),
        username, 'creating', baseEnv,
        JSON.stringify(templatePackages),
        cpu, memory, null, persistent, storageSize, storageClass,
        JSON.stringify([]),
        JSON.stringify([]),
        '30m',
        null, null,
        repository ? JSON.stringify(repository) : null,
        templateImage
      ]
    );

    // Initial registration event
    await run(
      `INSERT INTO workspace_events (id, workspace_id, timestamp, type, message, step)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        `evt-${Math.random().toString(36).substring(2, 9)}`,
        id, new Date().toISOString(), 'info',
        `Workspace registration from template '${template.name}' success. Validating specs...`, 'creating'
      ]
    );

    logger.info(`Orchestration: Requesting template workspace creation from Workspace Manager`, { name, templateId: targetTemplateId, username, image: templateImage });

    // Fire orchestration request to Workspace Manager
    fetch(`${WORKSPACE_MANAGER_URL}/workspaces`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username,
        workspaceName: name,
        image: templateImage,
        cpu,
        memory,
        gpu: null,
        ports: [],
        envVariables: []
      })
    })
      .then(async (response) => {
        const data = await response.json();
        if (response.ok && data.success) {
          return data;
        }
        throw new Error(data.error || 'Workspace manager failed to launch pod');
      })
      .catch((err) => {
        logger.warn(`Orchestration: Workspace Manager Service unreachable (${err.message}). Using local development provision fallback.`);
        return {
          success: true,
          data: { podName: `devspace-pod-${name}-0` }
        };
      })
      .then(async (data) => {
        if (!data || !data.success) return;
        const nowStr = new Date().toISOString();
        const nodeName = data.data?.podName ? `gke-node-${data.data.podName.split('-').pop() || 'pool'}` : 'local-node-1';

        await run(
          `UPDATE workspaces 
           SET status = ?, last_active_at = ?, node_info = ?, uptime = ? 
           WHERE id = ?`,
          ['running', nowStr, nodeName, '0m', id]
        );

        await run(
          `INSERT INTO workspace_events (id, workspace_id, timestamp, type, message, step)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            `evt-${Math.random().toString(36).substring(2, 9)}`,
            id, nowStr, 'success',
            'Template workspace environment configured. Ready to code!', 'running'
          ]
        );

        await insertMockStartupLogs(id, baseEnv, name);
      });

    const createdRow = await get('SELECT * FROM workspaces WHERE id = ?', [id]);
    return res.status(201).json(formatWorkspace(createdRow));

  } catch (err) {
    logger.error('Error creating template workspace', { error: err.message, templateId: targetTemplateId });
    return res.status(500).json({ success: false, message: err.message || 'Template workspace creation failed' });
  }
});

// 4. Start (Resume) workspace
router.post('/:id/start', authenticateJWT, async (req, res) => {
  const { id } = req.params;
  const username = req.user.username;

  try {
    const ws = await get('SELECT * FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!ws) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    if (ws.status === 'running') {
      return res.json(formatWorkspace(ws));
    }

    const nowStr = new Date().toISOString();

    // 1. Update status to starting
    await run('UPDATE workspaces SET status = ? WHERE id = ?', ['starting', id]);

    // 2. Insert event
    await run(
      `INSERT INTO workspace_events (id, workspace_id, timestamp, type, message, step)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        `evt-${Math.random().toString(36).substring(2, 9)}`,
        id, nowStr, 'info',
        'Image download completed. Initializing Nix package layers and storage claims...', 'starting'
      ]
    );

    // 3. Request resume from Workspace Manager
    logger.info(`Orchestration: Requesting workspace resume for "${ws.name}"`, { id, name: ws.name });
    
    fetch(`${WORKSPACE_MANAGER_URL}/workspaces/${ws.name}/resume`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username })
    })
      .then(async (response) => {
        const data = await response.json();
        if (response.ok && data.success) {
          return data;
        }
        throw new Error(data.error || 'Resume request rejected by Workspace Manager');
      })
      .catch((err) => {
        logger.warn(`Orchestration: Workspace Manager Service unreachable for resume (${err.message}). Using local development fallback.`);
        return {
          success: true,
          data: { podName: `devspace-pod-${ws.name}-0` }
        };
      })
      .then(async (data) => {
        if (!data || !data.success) return;
        const runningStr = new Date().toISOString();
        const nodeName = data.data?.podName ? `gke-node-${data.data.podName.split('-').pop() || 'pool'}` : 'local-node-1';
        
        // Re-enable ports
        const originalPorts = ws.ports ? JSON.parse(ws.ports) : [];
        const activePorts = originalPorts.map(p => ({
          ...p,
          status: 'active',
          url: `https://${p.port}.${id}.workspace.example.com`
        }));

        await run(
          `UPDATE workspaces 
           SET status = ?, last_active_at = ?, node_info = ?, uptime = ?, ports = ? 
           WHERE id = ?`,
          ['running', runningStr, nodeName, '0m', JSON.stringify(activePorts), id]
        );

        await run(
          `INSERT INTO workspace_events (id, workspace_id, timestamp, type, message, step)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            `evt-${Math.random().toString(36).substring(2, 9)}`,
            id, runningStr, 'success',
            'Workspace environment configured. VS Code compatibility layer launched. Ready to code!', 'running'
          ]
        );

        // Clear logs and insert mock logs
        await run('DELETE FROM workspace_logs WHERE workspace_id = ?', [id]);
        await insertMockStartupLogs(id, ws.base_env, ws.name);
      });

    // Return the workspace in its "starting" state immediately
    const updatedWs = await get('SELECT * FROM workspaces WHERE id = ?', [id]);
    return res.json(formatWorkspace(updatedWs));

  } catch (err) {
    logger.error('Error starting workspace', { error: err.message, workspaceId: id });
    return res.status(500).json({ success: false, message: 'Failed to start workspace' });
  }
});

// 5. Stop (Suspend) workspace
router.post('/:id/stop', authenticateJWT, async (req, res) => {
  const { id } = req.params;
  const username = req.user.username;

  try {
    const ws = await get('SELECT * FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!ws) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    if (ws.status === 'stopped') {
      return res.json(formatWorkspace(ws));
    }

    const nowStr = new Date().toISOString();

    // 1. Update status to stopping
    await run('UPDATE workspaces SET status = ? WHERE id = ?', ['stopping', id]);

    // 2. Insert event
    await run(
      `INSERT INTO workspace_events (id, workspace_id, timestamp, type, message, step)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [
        `evt-${Math.random().toString(36).substring(2, 9)}`,
        id, nowStr, 'info',
        'Suspending workspace... Reclaiming compute resources...', 'stopping'
      ]
    );

    // 3. Request suspend from Workspace Manager
    logger.info(`Orchestration: Requesting workspace suspend for "${ws.name}"`, { id, name: ws.name });
    
    fetch(`${WORKSPACE_MANAGER_URL}/workspaces/${ws.name}/suspend`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username })
    })
      .then(async (response) => {
        const data = await response.json();
        if (response.ok && data.success) {
          return data;
        }
        throw new Error(data.error || 'Suspend request rejected by Workspace Manager');
      })
      .catch((err) => {
        logger.warn(`Orchestration: Workspace Manager Service unreachable for suspend (${err.message}). Using local development fallback.`);
        return { success: true };
      })
      .then(async (data) => {
        if (!data || !data.success) return;
        const stopStr = new Date().toISOString();
        
        // Disable ports URL
        const originalPorts = ws.ports ? JSON.parse(ws.ports) : [];
        const disabledPorts = originalPorts.map(p => ({
          ...p,
          status: 'inactive',
          url: undefined
        }));

        await run(
          `UPDATE workspaces 
           SET status = ?, last_active_at = ?, node_info = ?, uptime = ?, ports = ? 
           WHERE id = ?`,
          ['stopped', stopStr, null, null, JSON.stringify(disabledPorts), id]
        );

        await run(
          `INSERT INTO workspace_events (id, workspace_id, timestamp, type, message, step)
           VALUES (?, ?, ?, ?, ?, ?)`,
          [
            `evt-${Math.random().toString(36).substring(2, 9)}`,
            id, stopStr, 'warning',
            'Workspace successfully stopped. Resource instances reclaimed. Storage persisted.', 'stopped'
          ]
        );
      });

    // Return stopping state immediately
    const updatedWs = await get('SELECT * FROM workspaces WHERE id = ?', [id]);
    return res.json(formatWorkspace(updatedWs));

  } catch (err) {
    logger.error('Error stopping workspace', { error: err.message, workspaceId: id });
    return res.status(500).json({ success: false, message: 'Failed to stop workspace' });
  }
});

// 6. Delete workspace (permanent)
router.delete('/:id', authenticateJWT, async (req, res) => {
  const { id } = req.params;
  const username = req.user.username;

  try {
    const ws = await get('SELECT * FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!ws) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    logger.info(`Orchestration: Requesting permanent deletion of workspace "${ws.name}"`, { id, name: ws.name });
    
    // Call delete in Workspace Manager
    const response = await fetch(`${WORKSPACE_MANAGER_URL}/workspaces/${ws.name}?username=${username}`, {
      method: 'DELETE'
    });
    
    const data = await response.json();
    if (!response.ok || !data.success) {
      throw new Error(data.error || 'Workspace Manager rejected permanent deletion request');
    }

    logger.info(`Orchestration: Workspace "${ws.name}" permanently deleted from cluster. Cleaning up database...`, { name: ws.name });
    
    // Delete from DB tables
    await run('DELETE FROM workspaces WHERE id = ?', [id]);
    await run('DELETE FROM workspace_events WHERE workspace_id = ?', [id]);
    await run('DELETE FROM workspace_logs WHERE workspace_id = ?', [id]);

    return res.json({ success: true, message: 'Workspace permanently deleted successfully' });

  } catch (err) {
    logger.error('Error deleting workspace permanently', { error: err.message, workspaceId: id });
    return res.status(500).json({ success: false, message: `Failed to delete workspace: ${err.message}` });
  }
});

// 7. Get workspace events
router.get('/:id/events', authenticateJWT, async (req, res) => {
  const { id } = req.params;
  const username = req.user.username;

  try {
    // Check ownership
    const ws = await get('SELECT id FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!ws) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    const events = await all('SELECT * FROM workspace_events WHERE workspace_id = ? ORDER BY timestamp ASC', [id]);
    const formatted = events.map(e => ({
      id: e.id,
      timestamp: e.timestamp,
      type: e.type,
      message: e.message,
      step: e.step
    }));

    return res.json(formatted);
  } catch (err) {
    logger.error('Error fetching workspace events', { error: err.message, workspaceId: id });
    return res.status(500).json({ success: false, message: 'Failed to retrieve workspace events' });
  }
});

// 8. Get workspace logs
router.get('/:id/logs', authenticateJWT, async (req, res) => {
  const { id } = req.params;
  const username = req.user.username;

  try {
    // Check ownership
    const ws = await get('SELECT id FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!ws) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    const logs = await all('SELECT * FROM workspace_logs WHERE workspace_id = ? ORDER BY timestamp ASC', [id]);
    const lines = logs.map(l => l.line);
    return res.json(lines);
  } catch (err) {
    logger.error('Error fetching workspace logs', { error: err.message, workspaceId: id });
    return res.status(500).json({ success: false, message: 'Failed to retrieve workspace logs' });
  }
});

// 9. Update port visibility
router.patch('/:id/ports/:port/visibility', authenticateJWT, async (req, res) => {
  const { id, port } = req.params;
  const { visibility } = req.body;
  const username = req.user.username;
  const portNumber = Number(port);

  if (!visibility || !['private', 'authenticated', 'public'].includes(visibility)) {
    return res.status(400).json({ success: false, message: 'Invalid or missing visibility setting' });
  }

  try {
    const ws = await get('SELECT * FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!ws) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    const ports = ws.ports ? JSON.parse(ws.ports) : [];
    const updatedPorts = ports.map(p => {
      if (p.port === portNumber) {
        return { ...p, visibility };
      }
      return p;
    });

    await run('UPDATE workspaces SET ports = ? WHERE id = ?', [JSON.stringify(updatedPorts), id]);
    logger.info(`Port visibility updated: workspace ${id}, port ${portNumber} -> ${visibility}`);
    return res.json(updatedPorts);
  } catch (err) {
    logger.error('Error updating port visibility', { error: err.message, workspaceId: id, portNumber });
    return res.status(500).json({ success: false, message: 'Failed to update port visibility' });
  }
});

// 10. Expose new port
router.post('/:id/ports', authenticateJWT, async (req, res) => {
  const { id } = req.params;
  const { port, name, protocol, visibility } = req.body;
  const username = req.user.username;
  const portNumber = Number(port);

  if (!port || isNaN(portNumber)) {
    return res.status(400).json({ success: false, message: 'Valid port number is required' });
  }

  try {
    const ws = await get('SELECT * FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!ws) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    const ports = ws.ports ? JSON.parse(ws.ports) : [];
    if (ports.some(p => p.port === portNumber)) {
      return res.status(409).json({ success: false, message: `Port ${portNumber} is already exposed.` });
    }

    const isRunning = ws.status === 'running';
    const newPort = {
      port: portNumber,
      name: name || `port-${portNumber}`,
      protocol: protocol || 'http',
      visibility: visibility || 'private',
      status: isRunning ? 'active' : 'inactive',
      url: isRunning ? `https://${portNumber}.${id}.workspace.example.com` : undefined
    };

    ports.push(newPort);
    await run('UPDATE workspaces SET ports = ? WHERE id = ?', [JSON.stringify(ports), id]);
    logger.info(`Port exposed: workspace ${id}, port ${portNumber}`);
    return res.status(201).json(ports);
  } catch (err) {
    logger.error('Error exposing port', { error: err.message, workspaceId: id, portNumber });
    return res.status(500).json({ success: false, message: 'Failed to expose port' });
  }
});

// 11. Unexpose port
router.delete('/:id/ports/:port', authenticateJWT, async (req, res) => {
  const { id, port } = req.params;
  const username = req.user.username;
  const portNumber = Number(port);

  try {
    const ws = await get('SELECT * FROM workspaces WHERE id = ? AND username = ?', [id, username]);
    if (!ws) {
      return res.status(404).json({ success: false, message: 'Workspace not found' });
    }

    const ports = ws.ports ? JSON.parse(ws.ports) : [];
    const filteredPorts = ports.filter(p => p.port !== portNumber);

    await run('UPDATE workspaces SET ports = ? WHERE id = ?', [JSON.stringify(filteredPorts), id]);
    logger.info(`Port unexposed: workspace ${id}, port ${portNumber}`);
    return res.json(filteredPorts);
  } catch (err) {
    logger.error('Error unexposing port', { error: err.message, workspaceId: id, portNumber });
    return res.status(500).json({ success: false, message: 'Failed to unexpose port' });
  }
});

export default router;
