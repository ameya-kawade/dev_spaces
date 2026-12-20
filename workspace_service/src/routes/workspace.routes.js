import express from 'express';
import { createWorkspace, resumeWorkspace, suspendWorkspace, deleteWorkspace } from '../services/workspace.service.js';

const router = express.Router();

/**
 * Helper to extract and validate requesting username for ownership checks
 */
function getRequestingUser(req) {
  const username = req.body.username || req.query.username || req.headers['x-username'];
  if (!username || typeof username !== 'string' || username.trim() === '') {
    const err = new Error('Missing requesting user. Please provide "username" in the request body, query parameters, or "x-username" header to verify ownership.');
    err.statusCode = 400;
    throw err;
  }
  return username.trim();
}

/**
 * POST /workspaces
 * Create a new workspace
 */
router.post('/workspaces', async (req, res, next) => {
  const { username, workspaceName } = req.body;
  
  if (!username || !workspaceName) {
    return res.status(400).json({
      success: false,
      error: 'Missing required fields: username and workspaceName are required.'
    });
  }

  try {
    const data = await createWorkspace(username, workspaceName, req.body);
    return res.status(201).json({
      success: true,
      message: 'Workspace created successfully',
      data
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /workspaces/:workspaceName/resume
 * Resume a suspended workspace by name (checks ownership)
 */
router.post('/workspaces/:workspaceName/resume', async (req, res, next) => {
  const { workspaceName } = req.params;
  try {
    const username = getRequestingUser(req);
    const result = await resumeWorkspace(workspaceName, username);
    if (result.alreadyRunning) {
      return res.status(200).json({
        success: true,
        message: `Workspace "${workspaceName}" is already running`,
        data: result.data
      });
    }
    return res.status(200).json({
      success: true,
      message: `Workspace "${workspaceName}" resumed successfully`,
      data: result.data
    });
  } catch (err) {
    next(err);
  }
});

/**
 * POST /workspaces/:workspaceName/suspend
 * Suspend a workspace by name (checks ownership)
 */
router.post('/workspaces/:workspaceName/suspend', async (req, res, next) => {
  const { workspaceName } = req.params;
  try {
    const username = getRequestingUser(req);
    const result = await suspendWorkspace(workspaceName, username);
    if (!result.success) {
      return res.status(404).json({
        success: false,
        error: `Workspace "${workspaceName}" not found`
      });
    }
    return res.status(200).json({
      success: true,
      message: `Workspace "${workspaceName}" suspended successfully`
    });
  } catch (err) {
    next(err);
  }
});

/**
 * DELETE /workspaces/:workspaceName
 * Permanently delete a workspace by name (checks ownership)
 */
router.delete('/workspaces/:workspaceName', async (req, res, next) => {
  const { workspaceName } = req.params;
  try {
    const username = getRequestingUser(req);
    const result = await deleteWorkspace(workspaceName, username);
    if (!result.success) {
      return res.status(404).json({
        success: false,
        error: `Workspace "${workspaceName}" not found`
      });
    }
    return res.status(200).json({
      success: true,
      message: `Workspace "${workspaceName}" permanently deleted successfully`
    });
  } catch (err) {
    next(err);
  }
});

export default router;
