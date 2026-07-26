import { Router } from 'express';
import { verifyImageBuilderMiddleware } from '../middleware/authMiddleware.js';

export function createWorkspaceRouter(workspaceService) {
  const router = Router();

  /**
   * POST /workspaces
   * Create workspace record and push job to Redis BullMQ queue
   */
  router.post('/workspaces', async (req, res) => {
    try {
      const result = await workspaceService.createWorkspace(req.body);
      res.status(201).json(result);
    } catch (err) {
      if (err.message.startsWith('Validation error')) {
        return res.status(400).json({ error: err.message });
      }
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * GET /workspaces/:id/status
   * Monitor workspace creation status
   */
  router.get('/workspaces/:id/status', async (req, res) => {
    try {
      const status = await workspaceService.getWorkspaceStatus(req.params.id);
      if (!status) {
        return res.status(404).json({ error: `Workspace '${req.params.id}' not found` });
      }
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * GET /workspaces/:id
   * Fetch full workspace details
   */
  router.get('/workspaces/:id', async (req, res) => {
    try {
      const status = await workspaceService.getWorkspaceStatus(req.params.id);
      if (!status) {
        return res.status(404).json({ error: `Workspace '${req.params.id}' not found` });
      }
      res.json(status);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * GET /workspaces
   * List all workspaces
   */
  router.get('/workspaces', async (req, res) => {
    try {
      const workspaces = await workspaceService.repo.getAllWorkspaces();
      res.json(workspaces);
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });

  /**
   * POST /webhooks/image-built
   * Webhook callback endpoint invoked by Image Builder Worker upon image build completion
   * Protected by verifyImageBuilderMiddleware (requires valid IMAGE_BUILDER_JWT_SECRET token)
   */
  router.post('/webhooks/image-built', verifyImageBuilderMiddleware, async (req, res) => {
    try {
      const result = await workspaceService.handleImageBuiltWebhook(req.body);
      res.json(result);
    } catch (err) {
      if (err.message.startsWith('Webhook error')) {
        return res.status(400).json({ error: err.message });
      }
      res.status(500).json({ error: err.message });
    }
  });

  return router;
}
