import sqlite3 from 'sqlite3';
import dotenv from 'dotenv';
import logger from '../utils/logger.js';

dotenv.config();

const dbPath = process.env.SQLITE_DB_PATH || './workspace-manager.db';
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    logger.error('Error opening SQLite database', { error: err.message });
  } else {
    logger.info(`Connected to the SQLite database at: ${dbPath}`);
  }
});

// Helper to run query (INSERT, UPDATE, DELETE)
function run(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.run(sql, params, function (err) {
      if (err) {
        reject(err);
      } else {
        resolve({ lastID: this.lastID, changes: this.changes });
      }
    });
  });
}

// Helper to get a single row
function get(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

// Helper to get all rows
function all(sql, params = []) {
  return new Promise((resolve, reject) => {
    db.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

// Function to create the table
function createTable() {
  db.run(`
    CREATE TABLE IF NOT EXISTS owned_workspaces (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL,
        workspace_name TEXT NOT NULL UNIQUE,
        pod_name TEXT NOT NULL,
        service_name TEXT NOT NULL,
        pv_name TEXT NOT NULL,
        pvc_name TEXT NOT NULL,
        namespace TEXT NOT NULL,
        status TEXT NOT NULL,
        image TEXT,
        cpu TEXT,
        memory TEXT,
        gpu TEXT,
        ports TEXT,
        env_variables TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
    )
  `, (err) => {
    if (err) {
      logger.error('Error creating owned_workspaces table', { error: err.message });
    } else {
      logger.info('Database initialized successfully (owned_workspaces table is ready)');
    }
  });
}

// Initialize tables with dynamic schema check/migration
db.serialize(() => {
  db.get("SELECT sql FROM sqlite_master WHERE type='table' AND name='owned_workspaces'", (err, row) => {
    if (err) {
      logger.error('Error querying sqlite_master', { error: err.message });
      createTable();
    } else if (row) {
      if (row.sql.includes('username TEXT NOT NULL UNIQUE') || !row.sql.includes('workspace_name TEXT NOT NULL UNIQUE') || !row.sql.includes('image TEXT')) {
        logger.info('Database schema migration/update detected. Recreating owned_workspaces table...');
        db.run("DROP TABLE owned_workspaces", (dropErr) => {
          if (dropErr) {
            logger.error('Error dropping old table', { error: dropErr.message });
          } else {
            createTable();
          }
        });
      } else {
        logger.info('Database schema verified (owned_workspaces table is ready)');
      }
    } else {
      createTable();
    }
  });
});

export async function createWorkspaceRecord(workspace) {
  const {
    username, workspaceName, podName, serviceName, pvName, pvcName, namespace, status,
    image, cpu, memory, gpu, ports, envVariables
  } = workspace;

  const portsJson = typeof ports === 'string' ? ports : JSON.stringify(ports || []);
  const envVariablesJson = typeof envVariables === 'string' ? envVariables : JSON.stringify(envVariables || []);
  const gpuStr = gpu ? (typeof gpu === 'string' ? gpu : JSON.stringify(gpu)) : null;

  return run(
    `INSERT INTO owned_workspaces (
      username, workspace_name, pod_name, service_name, pv_name, pvc_name, namespace, status,
      image, cpu, memory, gpu, ports, env_variables
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      username, workspaceName, podName, serviceName, pvName, pvcName, namespace, status,
      image || null, cpu || null, memory || null, gpuStr, portsJson, envVariablesJson
    ]
  );
}

export async function getWorkspaceByName(workspaceName) {
  return get(`SELECT * FROM owned_workspaces WHERE workspace_name = ?`, [workspaceName]);
}

export async function updateWorkspaceStatusByName(workspaceName, status) {
  return run(`UPDATE owned_workspaces SET status = ? WHERE workspace_name = ?`, [status, workspaceName]);
}

export async function deleteWorkspaceRecordByName(workspaceName) {
  return run(`DELETE FROM owned_workspaces WHERE workspace_name = ?`, [workspaceName]);
}

export async function getAllWorkspaces() {
  return all(`SELECT * FROM owned_workspaces`);
}

export { db };
