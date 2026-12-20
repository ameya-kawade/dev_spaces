import { redisClient } from '../config/redis.js';
import logger from '../utils/logger.js';
import {
  createWorkspaceRecord,
  getWorkspaceByName,
  updateWorkspaceStatusByName,
  deleteWorkspaceRecordByName
} from '../db/database.js';
import {
  createPVC,
  createPod,
  createService,
  waitForPodRunning,
  deletePod,
  deleteService,
  deletePVC
} from './kubernetes.service.js';

// Kubernetes/DNS safe name validator (RFC 1123 Label format)
const K8S_NAME_REGEX = /^[a-z0-9]([-a-z0-9]*[a-z0-9])?$/;

/**
 * Creates a workspace for a user
 */
export async function createWorkspace(username, workspaceName, config = {}) {
  // Validate request parameters
  if (!username || !K8S_NAME_REGEX.test(username)) {
    const err = new Error('Invalid username. Usernames must contain only lowercase alphanumeric characters or "-", and start/end with alphanumeric.');
    err.statusCode = 400;
    throw err;
  }
  if (!workspaceName || !K8S_NAME_REGEX.test(workspaceName)) {
    const err = new Error('Invalid workspace name. Workspace names must contain only lowercase alphanumeric characters or "-", and start/end with alphanumeric.');
    err.statusCode = 400;
    throw err;
  }

  // Check if workspace record already exists in database (workspaceName must be globally unique)
  const existing = await getWorkspaceByName(workspaceName);
  if (existing) {
    const err = new Error(`Workspace with name "${workspaceName}" already exists (belongs to user: "${existing.username}", status: "${existing.status}")`);
    err.statusCode = 409;
    throw err;
  }

  const namespace = process.env.WORKSPACE_NAMESPACE || 'workspaces';
  const pvcName = `workspace-${workspaceName}-pvc`;
  const podName = `workspace-${workspaceName}-pod`;
  const serviceName = `workspace-${workspaceName}`;
  const labelType = `workspace-${workspaceName}`;

  let pvcCreated = false;
  let podCreated = false;
  let serviceCreated = false;

  logger.info(`Workspace Creation: Initiating for workspace "${workspaceName}" (user: "${username}")`, { workspaceName, username });

  try {
    // 1. Create PersistentVolumeClaim (PVC)
    await createPVC(pvcName, namespace);
    pvcCreated = true;

    // 2. Create Pod
    try {
      await createPod(podName, pvcName, labelType, namespace, config);
      podCreated = true;
    } catch (err) {
      logger.error(`Workspace Creation: Pod creation failed for workspace "${workspaceName}", cleaning up PVC.`, { workspaceName, username, error: err.message });
      throw err;
    }

    // 3. Create Service
    try {
      await createService(serviceName, labelType, namespace);
      serviceCreated = true;
    } catch (err) {
      logger.error(`Workspace Creation: Service creation failed for workspace "${workspaceName}", cleaning up Pod & PVC.`, { workspaceName, username, error: err.message });
      throw err;
    }

    // 4. Wait for Pod to become Running
    await waitForPodRunning(podName, namespace);

    // 5. Save workspace record to DB with status "running"
    const workspaceInfo = {
      username,
      workspaceName,
      podName,
      serviceName,
      pvName: 'dynamic', // PV is dynamically provisioned by NFS StorageClass
      pvcName,
      namespace,
      status: 'running',
      image: config.image || null,
      cpu: config.cpu || null,
      memory: config.memory || null,
      gpu: config.gpu || null,
      ports: config.ports || [],
      envVariables: config.envVariables || []
    };
    await createWorkspaceRecord(workspaceInfo);

    // 6. Add Redis routing entry (using workspace name in key)
    try {
      await redisClient.set(
        `workspace:${workspaceName}`,
        JSON.stringify({
          service: serviceName,
          namespace: namespace
        })
      );
    } catch (redisErr) {
      logger.error(`Workspace Creation: Redis routing mapping insert failed for workspace "${workspaceName}"`, { workspaceName, username, error: redisErr.message });
      throw new Error(`Kubernetes resources and database record created, but Redis routing update failed: ${redisErr.message}`);
    }

    logger.info(`Workspace "${workspaceName}" for user "${username}" successfully created and routed`, { workspaceName, username, podName, serviceName, pvcName, namespace });
    return workspaceInfo;

  } catch (err) {
    logger.error(`Workspace Creation: Failed for workspace "${workspaceName}" (user: "${username}"). Executing cleanup...`, { workspaceName, username, error: err.message });
    
    // Clean up created resources in reverse order
    if (serviceCreated) {
      try {
        await deleteService(serviceName, namespace);
      } catch (cleanupErr) {
        logger.error(`Cleanup: Failed to delete Service "${serviceName}"`, { serviceName, workspaceName, username, error: cleanupErr.message });
      }
    }
    
    if (podCreated) {
      try {
        await deletePod(podName, namespace);
      } catch (cleanupErr) {
        logger.error(`Cleanup: Failed to delete Pod "${podName}"`, { podName, workspaceName, username, error: cleanupErr.message });
      }
    }
    
    if (pvcCreated) {
      try {
        await deletePVC(pvcName, namespace);
      } catch (cleanupErr) {
        logger.error(`Cleanup: Failed to delete PVC "${pvcName}"`, { pvcName, workspaceName, username, error: cleanupErr.message });
      }
    }

    throw err;
  }
}

/**
 * Resumes a suspended workspace
 */
export async function resumeWorkspace(workspaceName, username) {
  // Validate request parameters
  if (!username || !K8S_NAME_REGEX.test(username)) {
    const err = new Error('Invalid username. Usernames must contain only lowercase alphanumeric characters or "-", and start/end with alphanumeric.');
    err.statusCode = 400;
    throw err;
  }
  if (!workspaceName || !K8S_NAME_REGEX.test(workspaceName)) {
    const err = new Error('Invalid workspace name. Workspace names must contain only lowercase alphanumeric characters or "-", and start/end with alphanumeric.');
    err.statusCode = 400;
    throw err;
  }

  // Fetch workspace record from database
  const existing = await getWorkspaceByName(workspaceName);
  if (!existing) {
    const err = new Error(`Workspace "${workspaceName}" not found`);
    err.statusCode = 404;
    throw err;
  }

  // Check ownership
  if (existing.username !== username) {
    const err = new Error(`Permission denied: Workspace "${workspaceName}" does not belong to user "${username}"`);
    err.statusCode = 403;
    throw err;
  }

  // Check if already running
  if (existing.status === 'running') {
    logger.info(`Workspace Resumption: Workspace "${workspaceName}" is already running`, { workspaceName, username });
    return {
      alreadyRunning: true,
      data: {
        username: existing.username,
        workspaceName: existing.workspace_name,
        podName: existing.pod_name,
        serviceName: existing.service_name,
        pvName: existing.pv_name,
        pvcName: existing.pvc_name,
        namespace: existing.namespace,
        status: 'running'
      }
    };
  }

  const namespace = existing.namespace;
  const pvcName = existing.pvc_name;
  const podName = existing.pod_name;
  const serviceName = existing.service_name;
  const labelType = `workspace-${workspaceName}`;

  let podCreated = false;
  let serviceCreated = false;

  logger.info(`Workspace Resumption: Initiating resume for workspace "${workspaceName}" (user: "${username}")`, { workspaceName, username, pvcName });

  try {
    // 1. Recreate Pod using existing PVC and stored workspace config
    const storedConfig = {
      image: existing.image || null,
      cpu: existing.cpu || null,
      memory: existing.memory || null,
      gpu: existing.gpu || null,
      ports: existing.ports ? JSON.parse(existing.ports) : [],
      envVariables: existing.env_variables ? JSON.parse(existing.env_variables) : []
    };
    await createPod(podName, pvcName, labelType, namespace, storedConfig);
    podCreated = true;

    // 2. Recreate Service
    await createService(serviceName, labelType, namespace);
    serviceCreated = true;

    // 3. Wait for Pod to become Running
    await waitForPodRunning(podName, namespace);

    // 4. Update workspace status to 'running' in SQLite
    await updateWorkspaceStatusByName(workspaceName, 'running');

    // 5. Register routing mapping in Redis
    try {
      await redisClient.set(
        `workspace:${workspaceName}`,
        JSON.stringify({
          service: serviceName,
          namespace: namespace
        })
      );
    } catch (redisErr) {
      logger.error(`Workspace Resumption: Redis routing mapping insert failed for workspace "${workspaceName}"`, { workspaceName, username, error: redisErr.message });
      throw new Error(`Kubernetes resources created and database updated, but Redis routing update failed: ${redisErr.message}`);
    }

    const workspaceInfo = {
      username,
      workspaceName,
      podName,
      serviceName,
      pvName: existing.pv_name,
      pvcName,
      namespace,
      status: 'running'
    };

    logger.info(`Workspace Resumption: Workspace "${workspaceName}" successfully resumed and routed`, { workspaceName, username, podName, serviceName, pvcName, namespace });

    return {
      alreadyRunning: false,
      data: workspaceInfo
    };
  } catch (err) {
    logger.error(`Workspace Resumption: Failed for workspace "${workspaceName}" (user: "${username}"). Executing cleanup...`, { workspaceName, username, error: err.message });
    
    // Clean up resumed compute resources in reverse order (do not delete PVC)
    if (serviceCreated) {
      try {
        await deleteService(serviceName, namespace);
      } catch (cleanupErr) {
        logger.error(`Cleanup: Failed to delete Service "${serviceName}" during resume failure`, { serviceName, workspaceName, username, error: cleanupErr.message });
      }
    }
    
    if (podCreated) {
      try {
        await deletePod(podName, namespace);
      } catch (cleanupErr) {
        logger.error(`Cleanup: Failed to delete Pod "${podName}" during resume failure`, { podName, workspaceName, username, error: cleanupErr.message });
      }
    }

    throw err;
  }
}

/**
 * Suspend an idle workspace
 */
export async function suspendWorkspace(workspaceName, requestingUser = null) {
  logger.info(`Workspace Suspension: Starting for workspace "${workspaceName}"`, { workspaceName, requestingUser });
  
  const ws = await getWorkspaceByName(workspaceName);
  if (!ws) {
    logger.warn(`Workspace Suspension: No database record found for workspace "${workspaceName}"`, { workspaceName, requestingUser });
    return { success: false, reason: 'not_found' };
  }

  // If a requesting user is provided, verify that they own the workspace
  if (requestingUser && ws.username !== requestingUser) {
    logger.warn(`Workspace Suspension: Permission denied. User "${requestingUser}" does not own workspace "${workspaceName}"`, { workspaceName, requestingUser, owner: ws.username });
    const err = new Error(`Permission denied: Workspace "${workspaceName}" does not belong to user "${requestingUser}"`);
    err.statusCode = 403;
    throw err;
  }

  const { pod_name, service_name, namespace, username } = ws;

  try {
    // Delete Service and Pod
    await deleteService(service_name, namespace);
    await deletePod(pod_name, namespace);
  } catch (err) {
    logger.error(`Workspace Suspension: Kubernetes deletion failed for workspace "${workspaceName}"`, { workspaceName, username, error: err.message });
    throw err;
  }

  // Update status in database to suspended
  await updateWorkspaceStatusByName(workspaceName, 'suspended');

  // Remove routing from Redis
  await redisClient.del(`workspace:${workspaceName}`);

  logger.info(`Workspace Suspension: Workspace "${workspaceName}" (user: "${username}") is now suspended`, { workspaceName, username });
  return { success: true };
}

/**
 * Permanently delete a workspace
 */
export async function deleteWorkspace(workspaceName, requestingUser = null) {
  logger.info(`Workspace Deletion: Starting permanent deletion for workspace "${workspaceName}"`, { workspaceName, requestingUser });
  
  const ws = await getWorkspaceByName(workspaceName);
  if (!ws) {
    logger.warn(`Workspace Deletion: No database record found for workspace "${workspaceName}"`, { workspaceName, requestingUser });
    return { success: false, reason: 'not_found' };
  }

  // If a requesting user is provided, verify that they own the workspace
  if (requestingUser && ws.username !== requestingUser) {
    logger.warn(`Workspace Deletion: Permission denied. User "${requestingUser}" does not own workspace "${workspaceName}"`, { workspaceName, requestingUser, owner: ws.username });
    const err = new Error(`Permission denied: Workspace "${workspaceName}" does not belong to user "${requestingUser}"`);
    err.statusCode = 403;
    throw err;
  }

  const { pod_name, service_name, pvc_name, namespace, username } = ws;

  try {
    // Delete all Kubernetes resources
    await deleteService(service_name, namespace);
    await deletePod(pod_name, namespace);
    await deletePVC(pvc_name, namespace);
  } catch (err) {
    logger.error(`Workspace Deletion: Kubernetes deletion failed for workspace "${workspaceName}"`, { workspaceName, username, error: err.message });
    throw err;
  }

  // Remove routing entry from Redis
  await redisClient.del(`workspace:${workspaceName}`);

  // Delete SQLite database record
  await deleteWorkspaceRecordByName(workspaceName);

  logger.info(`Workspace Deletion: Workspace "${workspaceName}" (user: "${username}") permanently deleted`, { workspaceName, username });
  return { success: true };
}
