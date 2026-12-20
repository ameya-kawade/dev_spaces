import fs from 'fs';
import path from 'path';
import yaml from 'js-yaml';
import { fileURLToPath } from 'url';
import { k8sApi } from '../config/kubernetes.js';
import logger from '../utils/logger.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Helper to load templates dynamically
function loadTemplate(templateName) {
  const filePath = path.join(__dirname, '../../templates', templateName);
  const content = fs.readFileSync(filePath, 'utf8');
  return yaml.load(content);
}

// Check if error is 404 Not Found
function isNotFoundError(err) {
  if (!err) return false;
  if (err.statusCode === 404) return true;
  if (err.response && err.response.statusCode === 404) return true;
  if (err.body && err.body.code === 404) return true;
  return false;
}

/**
 * Create a PersistentVolumeClaim (PVC)
 */
export async function createPVC(pvcName, namespace) {
  const pvc = loadTemplate('pvc.yml');
  pvc.metadata.name = pvcName;
  pvc.metadata.namespace = namespace;

  logger.info(`Kubernetes: Creating PVC "${pvcName}" in namespace "${namespace}"`, { pvcName, namespace });
  return k8sApi.createNamespacedPersistentVolumeClaim(namespace, pvc);
}

/**
 * Create a workspace Pod
 */
export async function createPod(podName, pvcName, labelType, namespace, config = {}) {
  const pod = loadTemplate('pod.yaml');
  pod.metadata.name = podName;
  pod.metadata.namespace = namespace;
  pod.metadata.labels = { type: labelType };

  // Update claimName in volumes
  if (pod.spec && Array.isArray(pod.spec.volumes)) {
    const volume = pod.spec.volumes.find((v) => v.name === 'workspace-volume');
    if (volume && volume.persistentVolumeClaim) {
      volume.persistentVolumeClaim.claimName = pvcName;
    }
  }

  // Customize container specs if workspace container exists
  if (pod.spec && Array.isArray(pod.spec.containers)) {
    const container = pod.spec.containers.find((c) => c.name === 'workspace');
    if (container) {
      if (config.image) {
        container.image = config.image;
      }

      // Compute & Storage resources
      if (config.cpu || config.memory) {
        container.resources = container.resources || {};
        container.resources.requests = container.resources.requests || {};
        container.resources.limits = container.resources.limits || {};

        if (config.cpu) {
          const reqCpu = String(config.cpu).replace(/[^0-9.]/g, '') || config.cpu;
          container.resources.requests.cpu = reqCpu;
          container.resources.limits.cpu = reqCpu;
        }

        if (config.memory) {
          let mem = String(config.memory);
          if (!mem.endsWith('Gi') && !mem.endsWith('Mi') && !mem.endsWith('G') && !mem.endsWith('M')) {
            mem = `${mem}Gi`;
          }
          container.resources.requests.memory = mem;
          container.resources.limits.memory = mem;
        }
      }

      // GPU setup
      if (config.gpu) {
        try {
          const gpuInfo = typeof config.gpu === 'string' ? JSON.parse(config.gpu) : config.gpu;
          if (gpuInfo && gpuInfo.count) {
            container.resources = container.resources || {};
            container.resources.limits = container.resources.limits || {};
            container.resources.limits['nvidia.com/gpu'] = String(gpuInfo.count);
          }
        } catch (e) {
          logger.warn(`Error parsing GPU config for pod "${podName}": ${e.message}`);
        }
      }

      // Environment Variables
      if (config.envVariables) {
        try {
          const envList = typeof config.envVariables === 'string' ? JSON.parse(config.envVariables) : config.envVariables;
          if (Array.isArray(envList) && envList.length > 0) {
            container.env = container.env || [];
            envList.forEach((e) => {
              const name = e.name || e.key;
              const value = e.value || '';
              if (name) {
                container.env.push({ name, value: String(value) });
              }
            });
          }
        } catch (e) {
          logger.warn(`Error parsing envVariables for pod "${podName}": ${e.message}`);
        }
      }

      // Exposed Ports
      if (config.ports) {
        try {
          const portList = typeof config.ports === 'string' ? JSON.parse(config.ports) : config.ports;
          if (Array.isArray(portList) && portList.length > 0) {
            container.ports = container.ports || [];
            portList.forEach((p) => {
              const portNum = typeof p === 'object' ? parseInt(p.port || p.containerPort, 10) : parseInt(p, 10);
              if (!isNaN(portNum) && !container.ports.some((cp) => cp.containerPort === portNum)) {
                container.ports.push({ containerPort: portNum });
              }
            });
          }
        } catch (e) {
          logger.warn(`Error parsing ports for pod "${podName}": ${e.message}`);
        }
      }
    }
  }

  logger.info(`Kubernetes: Creating Pod "${podName}" in namespace "${namespace}" using PVC "${pvcName}" (image: ${config.image || 'default'})`, { podName, pvcName, labelType, namespace });
  return k8sApi.createNamespacedPod(namespace, pod);
}

/**
 * Create a workspace Service
 */
export async function createService(serviceName, labelType, namespace) {
  const svc = loadTemplate('workspace-svc.yml');
  svc.metadata.name = serviceName;
  svc.metadata.namespace = namespace;
  svc.spec.selector = { type: labelType };

  logger.info(`Kubernetes: Creating Service "${serviceName}" in namespace "${namespace}" with selector type "${labelType}"`, { serviceName, labelType, namespace });
  return k8sApi.createNamespacedService(namespace, svc);
}

/**
 * Wait until Pod status phase is 'Running'
 */
export async function waitForPodRunning(podName, namespace, timeoutMs = 120000, intervalMs = 1500) {
  const startTime = Date.now();
  logger.info(`Kubernetes: Waiting for Pod "${podName}" in namespace "${namespace}" to reach "Running" state...`, { podName, namespace });
  
  while (Date.now() - startTime < timeoutMs) {
    try {
      const res = await k8sApi.readNamespacedPod(podName, namespace);
      const pod = res.body;
      const phase = pod.status ? pod.status.phase : '';
      
      logger.info(`Kubernetes: Pod "${podName}" state is "${phase}"`, { podName, namespace, phase });
      
      if (phase === 'Running') {
        return pod;
      }
      
      if (phase === 'Failed' || phase === 'Unknown') {
        throw new Error(`Pod "${podName}" entered a terminal failed state: "${phase}"`);
      }
    } catch (err) {
      if (isNotFoundError(err)) {
        logger.warn(`Kubernetes: Pod "${podName}" not found yet...`, { podName, namespace });
      } else {
        logger.warn(`Kubernetes: Error checking Pod "${podName}" status: ${err.message}`, { podName, namespace, error: err.message });
      }
    }
    
    await new Promise((resolve) => setTimeout(resolve, intervalMs));
  }
  
  throw new Error(`Timeout waiting for Pod "${podName}" to reach "Running" state after ${timeoutMs / 1000}s`);
}

/**
 * Delete a Pod if it exists (idempotent)
 */
export async function deletePod(podName, namespace) {
  try {
    logger.info(`Kubernetes: Deleting Pod "${podName}" in namespace "${namespace}"`, { podName, namespace });
    await k8sApi.deleteNamespacedPod(podName, namespace);
  } catch (err) {
    if (isNotFoundError(err)) {
      logger.info(`Kubernetes: Pod "${podName}" already deleted or does not exist (404)`, { podName, namespace });
    } else {
      throw err;
    }
  }
}

/**
 * Delete a Service if it exists (idempotent)
 */
export async function deleteService(serviceName, namespace) {
  try {
    logger.info(`Kubernetes: Deleting Service "${serviceName}" in namespace "${namespace}"`, { serviceName, namespace });
    await k8sApi.deleteNamespacedService(serviceName, namespace);
  } catch (err) {
    if (isNotFoundError(err)) {
      logger.info(`Kubernetes: Service "${serviceName}" already deleted or does not exist (404)`, { serviceName, namespace });
    } else {
      throw err;
    }
  }
}

/**
 * Delete a PVC if it exists (idempotent)
 */
export async function deletePVC(pvcName, namespace) {
  try {
    logger.info(`Kubernetes: Deleting PVC "${pvcName}" in namespace "${namespace}"`, { pvcName, namespace });
    await k8sApi.deleteNamespacedPersistentVolumeClaim(pvcName, namespace);
  } catch (err) {
    if (isNotFoundError(err)) {
      logger.info(`Kubernetes: PVC "${pvcName}" already deleted or does not exist (404)`, { pvcName, namespace });
    } else {
      throw err;
    }
  }
}

