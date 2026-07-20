import k8s from '@kubernetes/client-node';
import fs from 'fs';
import logger from '../utils/logger.js';

const kc = new k8s.KubeConfig();

// Detect if running inside a Kubernetes cluster
const inCluster = process.env.KUBERNETES_SERVICE_HOST || fs.existsSync('/var/run/secrets/kubernetes.io/serviceaccount');

if (inCluster) {
  logger.info('Loading Kubernetes configuration from cluster.');
  kc.loadFromCluster();
} else {
  logger.info('Loading Kubernetes configuration from default local kubeconfig.');
  kc.loadFromDefault();
}

const k8sApi = kc.makeApiClient(k8s.CoreV1Api);

export { kc, k8sApi };
