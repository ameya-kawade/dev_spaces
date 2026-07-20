import express from 'express';
import { queryPackages, queryPackagesGet } from '../config/database.js';
import logger from '../utils/logger.js';

const router = express.Router();

// Helper to map DB category to frontend category
function mapCategory(dbCategory) {
  switch (dbCategory) {
    case 'cli_tool':
      return 'utilities';
    case 'container':
      return 'devops';
    case 'data_science':
      return 'data-science';
    case 'language_server':
      return 'editors';
    default:
      return 'utilities';
  }
}

// Fetch all packages with search, filtering, and pagination
router.get('/', async (req, res) => {
  const search = req.query.search ? String(req.query.search).trim() : '';
  const category = req.query.category ? String(req.query.category).trim() : '';
  const popular = req.query.popular === 'true' || req.query.popular === '1';
  const limit = Math.min(parseInt(req.query.limit) || 50, 100);
  const offset = Math.max(parseInt(req.query.offset) || 0, 0);

  try {
    let query = 'SELECT * FROM packages WHERE 1=1';
    const params = [];

    if (search) {
      query += ' AND (pname LIKE ? OR attr_name LIKE ? OR description LIKE ?)';
      const likeSearch = `%${search}%`;
      params.push(likeSearch, likeSearch, likeSearch);
    }

    if (category) {
      // Map frontend category back to database category if needed
      let dbCategory = category;
      if (category === 'utilities') dbCategory = 'cli_tool';
      else if (category === 'devops') dbCategory = 'container';
      else if (category === 'data-science') dbCategory = 'data_science';
      else if (category === 'editors') dbCategory = 'language_server';
      
      query += ' AND category = ?';
      params.push(dbCategory);
    }

    if (popular) {
      query += ' AND is_popular = 1';
    }

    // Add ordering
    query += ' ORDER BY is_popular DESC, pname ASC LIMIT ? OFFSET ?';
    params.push(limit, offset);

    const rows = await queryPackages(query, params);

    // Format for frontend consumption
    const formattedPackages = rows.map((row) => ({
      id: row.id,
      name: row.pname,
      description: row.description || '',
      category: mapCategory(row.category),
      versions: [
        { label: row.version, value: row.version, backendPackageId: row.attr_name, default: true }
      ],
      tags: row.nixpkgs_ref ? [row.nixpkgs_ref] : [],
      popular: row.is_popular === 1,
      recommended: row.is_popular === 1
    }));

    return res.json(formattedPackages);
  } catch (err) {
    logger.error('Error fetching Nix packages', { error: err.message });
    return res.status(500).json({ success: false, message: 'Failed to retrieve Nix packages catalog' });
  }
});

// Search packages (endpoint dedicated to advanced searching)
router.get('/search', async (req, res) => {
  const queryText = req.query.q ? String(req.query.q).trim() : '';
  if (!queryText) {
    return res.json([]);
  }

  try {
    const rows = await queryPackages(
      `SELECT * FROM packages 
       WHERE pname LIKE ? OR attr_name LIKE ? OR description LIKE ? 
       ORDER BY is_popular DESC, pname ASC LIMIT 20`,
      [`%${queryText}%`, `%${queryText}%`, `%${queryText}%`]
    );

    const formatted = rows.map((row) => ({
      id: row.id,
      name: row.pname,
      packageName: row.attr_name,
      version: row.version,
      description: row.description || '',
      category: mapCategory(row.category)
    }));

    return res.json(formatted);
  } catch (err) {
    logger.error('Error searching Nix registry', { error: err.message, query: queryText });
    return res.status(500).json({ success: false, message: 'Search query execution failed' });
  }
});

export default router;
