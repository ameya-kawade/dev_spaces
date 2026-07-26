import sqlite3 from 'sqlite3';
import { promisify } from 'util';
import fs from 'fs/promises';
import path from 'path';
import { config } from '../config.js';
import { logger } from '../logger.js';

let defaultDbInstance = null;

/**
 * Initializes SQLite database connection and runs schema migrations.
 * @param {string} [dbPath] 
 * @returns {Promise<sqlite3.Database>}
 */
export async function initDb(dbPath = config.dbPath) {
  if (dbPath !== ':memory:') {
    const dir = path.dirname(dbPath);
    await fs.mkdir(dir, { recursive: true });
  }

  return new Promise((resolve, reject) => {
    const db = new sqlite3.Database(dbPath, async (err) => {
      if (err) {
        logger.error('DB', `Failed to open SQLite database at ${dbPath}:`, err);
        return reject(err);
      }

      // Enable WAL mode if file based for safe concurrent reads/writes
      if (dbPath !== ':memory:') {
        db.run('PRAGMA journal_mode = WAL;');
      }

      try {
        await createTables(db);
        if (dbPath === config.dbPath) {
          defaultDbInstance = db;
        }
        resolve(db);
      } catch (tableErr) {
        reject(tableErr);
      }
    });
  });
}

function createTables(db) {
  return new Promise((resolve, reject) => {
    const schema = `
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        language TEXT NOT NULL,
        language_version TEXT,
        packages TEXT NOT NULL DEFAULT '[]',
        status TEXT NOT NULL DEFAULT 'queued',
        stage TEXT NOT NULL DEFAULT 'queued',
        image_name TEXT,
        image_metadata TEXT,
        failure_reason TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL,
        started_at TEXT,
        completed_at TEXT
      );
    `;
    db.exec(schema, (err) => {
      if (err) {
        logger.error('DB', 'Failed to create database schema:', err);
        return reject(err);
      }
      resolve();
    });
  });
}

export function getDefaultDb() {
  if (!defaultDbInstance) {
    throw new Error('Database has not been initialized. Call initDb() first.');
  }
  return defaultDbInstance;
}

export function closeDb(db = defaultDbInstance) {
  return new Promise((resolve, reject) => {
    if (!db) return resolve();
    db.close((err) => {
      if (err) return reject(err);
      if (db === defaultDbInstance) defaultDbInstance = null;
      resolve();
    });
  });
}
