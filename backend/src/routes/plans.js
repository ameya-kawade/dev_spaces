import express from 'express';
import { all, get } from '../config/database.js';
import logger from '../utils/logger.js';

const router = express.Router();

// Fetch all compute & storage plans
router.get('/', async (req, res) => {
  try {
    const rows = await all('SELECT * FROM plans ORDER BY id ASC');
    const plans = rows.map((row) => ({
      id: row.id,
      title: row.name,
      cpu: row.cpu,
      memory: row.memory,
      storage: row.storage,
      tag: row.tag || '',
      description: row.description || '',
      isDefault: row.is_default === 1
    }));

    return res.json(plans);
  } catch (err) {
    logger.error('Error fetching plans', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve compute & storage plans' });
  }
});

// Fetch single plan by ID
router.get('/:id', async (req, res) => {
  try {
    const row = await get('SELECT * FROM plans WHERE id = ?', [req.params.id]);
    if (!row) {
      return res.status(404).json({ success: false, message: 'Plan not found' });
    }

    return res.json({
      id: row.id,
      title: row.name,
      cpu: row.cpu,
      memory: row.memory,
      storage: row.storage,
      tag: row.tag || '',
      description: row.description || '',
      isDefault: row.is_default === 1
    });
  } catch (err) {
    logger.error('Error fetching plan', { error: err.message, id: req.params.id });
    return res.status(500).json({ success: false, message: 'Failed to retrieve compute & storage plan details' });
  }
});

export default router;
