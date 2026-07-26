import { config } from '../config.js';
import { logger } from '../logger.js';
import { signImageBuilderToken } from '../security/jwtService.js';
import { WorkspaceRepository } from '../repositories/workspaceRepository.js';
import { buildQueue } from '../queue.js';

export class WorkspaceService {
  constructor({ repo = new WorkspaceRepository(), queue = buildQueue } = {}) {
    this.repo = repo;
    this.queue = queue;
  }

  /**
   * Create workspace record and enqueue build job for Image Builder
   * @param {Object} payload 
   */
  async createWorkspace(payload) {
    const { name, language, languageVersion, packages } = payload || {};

    if (!name || typeof name !== 'string' || name.trim() === '') {
      throw new Error('Validation error: "name" field is required');
    }
    if (!language || typeof language !== 'string' || language.trim() === '') {
      throw new Error('Validation error: "language" field is required');
    }
    if (packages !== undefined && !Array.isArray(packages)) {
      throw new Error('Validation error: "packages" field must be an array');
    }

    const workspaceId = `ws-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`;
    const imageName = `workspace-${workspaceId}`;

    logger.info('WorkspaceService', `Creating workspace record ${workspaceId}`);
    const workspace = await this.repo.createWorkspace({
      id: workspaceId,
      name,
      language,
      languageVersion: languageVersion ? String(languageVersion) : undefined,
      packages: packages || []
    });

    const webhookToken = signImageBuilderToken({
      workspaceId,
      role: 'image-builder'
    });

    const webhookUrl = `${config.webhookBaseUrl}/api/webhooks/image-built`;

    const jobData = {
      jobId: workspaceId,
      workspaceId,
      imageName,
      language,
      languageVersion: languageVersion ? String(languageVersion) : undefined,
      packages: packages || [],
      webhookUrl,
      webhookToken
    };

    logger.info('WorkspaceService', `Pushing build job for ${workspaceId} to queue "${config.queueName}"`);
    await this.queue.add('build-image', jobData, {
      jobId: workspaceId
    });

    return {
      workspaceId: workspace.id,
      name: workspace.name,
      status: workspace.status,
      stage: workspace.stage,
      createdAt: workspace.created_at
    };
  }

  /**
   * Process webhook callback from Image Builder Worker upon image build completion
   * @param {Object} webhookData 
   */
  async handleImageBuiltWebhook(webhookData) {
    const { workspaceId, status, imageName, metadata, error } = webhookData || {};

    if (!workspaceId) {
      throw new Error('Webhook error: workspaceId is required');
    }

    const existing = await this.repo.getWorkspaceById(workspaceId);
    if (!existing) {
      throw new Error(`Webhook error: workspace ${workspaceId} not found`);
    }

    if (status === 'failed') {
      logger.warn('WorkspaceService', `Image builder reported failure for ${workspaceId}: ${error}`);
      return await this.repo.markFailed(workspaceId, error || 'Image building failed');
    }

    logger.info('WorkspaceService', `Image built successfully for ${workspaceId}. Updating status to custom_image_built.`);

    // Ensure metadata does NOT contain outputPath
    const cleanMetadata = { ...metadata };
    delete cleanMetadata.outputPath;

    // 1. Set status to custom_image_built
    await this.repo.updateImageMetadata(workspaceId, {
      imageName: imageName || existing.image_name || `workspace-${workspaceId}`,
      metadata: cleanMetadata
    });

    // 2. Call Workspace Manager -> Set status to allocating_resources
    logger.info('WorkspaceService', `Allocating workspace resources for ${workspaceId}`);
    await this.repo.updateStatus(workspaceId, 'allocating_resources');

    // 3. Complete workspace setup -> Set status to running
    logger.info('WorkspaceService', `Workspace ${workspaceId} allocation complete. Status -> running.`);
    const finalRecord = await this.repo.updateStatus(workspaceId, 'running', {
      completedAt: new Date().toISOString()
    });

    return finalRecord;
  }

  /**
   * Retrieve current workspace status and metadata
   * @param {string} workspaceId 
   */
  async getWorkspaceStatus(workspaceId) {
    const workspace = await this.repo.getWorkspaceById(workspaceId);
    if (!workspace) {
      return null;
    }

    let parsedPackages = [];
    let parsedMetadata = null;
    try {
      if (workspace.packages) parsedPackages = JSON.parse(workspace.packages);
      if (workspace.image_metadata) parsedMetadata = JSON.parse(workspace.image_metadata);
    } catch (_) {}

    return {
      workspaceId: workspace.id,
      name: workspace.name,
      status: workspace.status,
      stage: workspace.stage,
      imageName: workspace.image_name || null,
      packages: parsedPackages,
      metadata: parsedMetadata,
      failureReason: workspace.failure_reason || null,
      timestamps: {
        createdAt: workspace.created_at,
        updatedAt: workspace.updated_at,
        startedAt: workspace.started_at || null,
        completedAt: workspace.completed_at || null
      }
    };
  }
}
