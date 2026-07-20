import express from 'express';
import { all, get, run } from '../config/database.js';
import { authenticateJWT } from '../middleware/auth.js';
import logger from '../utils/logger.js';

const router = express.Router();

// Get all templates (system templates + user-owned templates)
router.get('/', authenticateJWT, async (req, res) => {
  const username = req.user.username;

  try {
    const templates = await all(
      `SELECT * FROM templates 
       WHERE is_user_template = 0 OR username = ? 
       ORDER BY is_user_template ASC, name ASC`,
      [username]
    );

    // Format packages JSON back to array
    const formatted = templates.map((t) => ({
      id: t.id,
      name: t.name,
      description: t.description,
      packages: JSON.parse(t.packages),
      resources: { cpu: t.cpu, memory: t.memory },
      icon: t.icon,
      isUserTemplate: t.is_user_template === 1,
      lastUpdated: t.last_updated
    }));

    return res.json(formatted);
  } catch (err) {
    logger.error('Error fetching templates', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve workspace templates' });
  }
});

// Create a custom template
router.post('/', authenticateJWT, async (req, res) => {
  const { name, description, packages, cpu, memory, icon } = req.body;
  const username = req.user.username;

  if (!name || !description || !packages || !cpu || !memory) {
    return res.status(400).json({ success: false, message: 'Missing required template fields' });
  }

  const id = `template-custom-${Math.random().toString(36).substring(2, 9)}`;

  try {
    const packagesStr = typeof packages === 'string' ? packages : JSON.stringify(packages);
    
    await run(
      `INSERT INTO templates (id, name, description, packages, cpu, memory, icon, is_user_template, username)
       VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)`,
      [id, name, description, packagesStr, cpu, memory, icon || 'Database', username]
    );

    logger.info(`Custom template created by ${username}: ${name} (${id})`);
    return res.status(201).json({
      success: true,
      message: 'Template created successfully',
      template: {
        id,
        name,
        description,
        packages: JSON.parse(packagesStr),
        resources: { cpu, memory },
        icon: icon || 'Database',
        isUserTemplate: true,
        lastUpdated: new Date().toISOString()
      }
    });
  } catch (err) {
    logger.error('Error creating custom template', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to save template' });
  }
});

// Delete custom template
router.delete('/:id', authenticateJWT, async (req, res) => {
  const { id } = req.params;
  const username = req.user.username;

  try {
    const template = await get('SELECT * FROM templates WHERE id = ?', [id]);
    if (!template) {
      return res.status(404).json({ success: false, message: 'Template not found' });
    }

    if (template.is_user_template !== 1 || template.username !== username) {
      return res.status(403).json({ success: false, message: 'You are not authorized to delete this template' });
    }

    await run('DELETE FROM templates WHERE id = ?', [id]);
    logger.info(`Custom template deleted: ${id}`);
    return res.json({ success: true, message: 'Template deleted successfully' });
  } catch (err) {
    logger.error('Error deleting template', { error: err.message, templateId: id });
    return res.status(500).json({ success: false, message: 'Failed to delete template' });
  }
});

export default router;
