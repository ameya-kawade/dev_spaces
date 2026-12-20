import sqlite3 from 'sqlite3';
import path from 'path';
import dotenv from 'dotenv';
import logger from '../utils/logger.js';

dotenv.config();

const dbPath = process.env.DB_PATH || './dev_spaces.db';
const packagesDbPath = process.env.PACKAGES_DB_PATH || '../package_populate_job/packages.db';

// Main App Database
const db = new sqlite3.Database(dbPath, (err) => {
  if (err) {
    logger.error('Error opening main SQLite database', { error: err.message, path: dbPath });
  } else {
    logger.info(`Connected to the main SQLite database at: ${dbPath}`);
  }
});

// Packages Read-only Database
let packagesDb;
try {
  packagesDb = new sqlite3.Database(packagesDbPath, sqlite3.OPEN_READONLY, (err) => {
    if (err) {
      logger.error('Error opening Nix packages SQLite database in read-only mode', { error: err.message, path: packagesDbPath });
    } else {
      logger.info(`Connected to the Nix packages SQLite database at: ${packagesDbPath}`);
    }
  });
} catch (err) {
  logger.error('Failed to initialize Nix packages database connection', { error: err.message });
}

// Helpers for main database
export function run(sql, params = []) {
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

export function get(sql, params = []) {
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

export function all(sql, params = []) {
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

// Helpers for packages database
export function queryPackages(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (!packagesDb) {
      return reject(new Error('Nix packages database is not available'));
    }
    packagesDb.all(sql, params, (err, rows) => {
      if (err) {
        reject(err);
      } else {
        resolve(rows);
      }
    });
  });
}

export function queryPackagesGet(sql, params = []) {
  return new Promise((resolve, reject) => {
    if (!packagesDb) {
      return reject(new Error('Nix packages database is not available'));
    }
    packagesDb.get(sql, params, (err, row) => {
      if (err) {
        reject(err);
      } else {
        resolve(row);
      }
    });
  });
}

// Initialize tables
function initializeSchema() {
  db.serialize(() => {
    // 1. Users Table
    db.run(`
      CREATE TABLE IF NOT EXISTS users (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        username TEXT NOT NULL UNIQUE,
        password_hash TEXT NOT NULL,
        email TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `, (err) => {
      if (err) logger.error('Error creating users table', { error: err.message });
    });

    // 2. Workspaces Table
    db.run(`
      CREATE TABLE IF NOT EXISTS workspaces (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        description TEXT,
        tags TEXT, -- JSON string array
        username TEXT NOT NULL,
        status TEXT NOT NULL, -- running, stopped, stopped, creating, queued, scheduling, starting, stopping, failed
        base_env TEXT NOT NULL,
        packages TEXT, -- JSON string representing selected packages
        cpu TEXT NOT NULL,
        memory TEXT NOT NULL,
        gpu TEXT, -- JSON string representing { type, count }
        persistent INTEGER NOT NULL DEFAULT 1,
        storage_size TEXT,
        storage_class TEXT,
        env_variables TEXT, -- JSON string representing env variables
        ports TEXT, -- JSON string representing exposed ports
        auto_stop_after TEXT,
        created_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        last_active_at DATETIME DEFAULT CURRENT_TIMESTAMP,
        node_info TEXT,
        uptime TEXT,
        repository TEXT,
        image TEXT
      )
    `, (err) => {
      if (err) logger.error('Error creating workspaces table', { error: err.message });
      else {
        // Ensure repository and image columns exist for existing SQLite databases
        db.run('ALTER TABLE workspaces ADD COLUMN repository TEXT', () => {});
        db.run('ALTER TABLE workspaces ADD COLUMN image TEXT', () => {});
      }
    });

    // 3. Templates Table
    db.run(`
      CREATE TABLE IF NOT EXISTS templates (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        description TEXT NOT NULL,
        packages TEXT NOT NULL, -- JSON array
        cpu TEXT NOT NULL,
        memory TEXT NOT NULL,
        icon TEXT NOT NULL,
        image TEXT,
        is_user_template INTEGER DEFAULT 0,
        username TEXT,
        last_updated DATETIME DEFAULT CURRENT_TIMESTAMP
      )
    `, (err) => {
      if (err) logger.error('Error creating templates table', { error: err.message });
      else {
        db.run('ALTER TABLE templates ADD COLUMN image TEXT', () => {});
      }
    });

    // 4. Workspace Events Table
    db.run(`
      CREATE TABLE IF NOT EXISTS workspace_events (
        id TEXT PRIMARY KEY,
        workspace_id TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        type TEXT NOT NULL, -- info, success, warning, error
        message TEXT NOT NULL,
        step TEXT
      )
    `, (err) => {
      if (err) logger.error('Error creating workspace_events table', { error: err.message });
    });

    // 5. Workspace Logs Table
    db.run(`
      CREATE TABLE IF NOT EXISTS workspace_logs (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        workspace_id TEXT NOT NULL,
        timestamp DATETIME DEFAULT CURRENT_TIMESTAMP,
        line TEXT NOT NULL
      )
    `, (err) => {
      if (err) logger.error('Error creating workspace_logs table', { error: err.message });
    });

    // Seed Initial Templates
    db.get('SELECT COUNT(*) as count FROM templates', (err, row) => {
      if (!err && row && row.count === 0) {
        logger.info('Seeding initial templates into database...');
        
        const initialTemplates = [
          {
            id: "template-node",
            name: "Node.js Development",
            description: "A pre-configured environment for building Node.js applications, includes npm, pnpm, and common utilities.",
            packages: JSON.stringify([
              { id: "bae6dd8e-36dc-4f4d-b043-6cac55e7954e", name: "Node.js", packageName: "nodejs_22", version: "22.x", category: "runtimes", description: "Node.js JavaScript runtime" },
              { id: "npm", name: "npm", packageName: "nodePackages.npm", version: "Latest", category: "build-tools", description: "The package manager for JavaScript" },
              { id: "a0121112-9f6d-471f-8b17-36ecd803037a", name: "pnpm", packageName: "nodePackages.pnpm", version: "9.x", category: "build-tools", description: "Fast, disk space efficient package manager" },
              { id: "7d4b3e07-01fb-4641-87d0-fb629a407a63", name: "Git", packageName: "git", version: "Latest", category: "utilities", description: "Fast, scalable, distributed revision control system" },
              { id: "03d41485-4b22-47ce-8728-b4aff5c218ce", name: "curl", packageName: "curl", version: "Latest", category: "utilities", description: "Command line tool for transferring files" }
            ]),
            cpu: "2",
            memory: "4",
            icon: "Cpu",
            image: "localhost:5000/openvscode-python-dev:latest"
          },
          {
            id: "template-python",
            name: "Python Development",
            description: "Equipped with Python 3.12, pipx, and the blazing fast uv package manager.",
            packages: JSON.stringify([
              { id: "375cd932-3a1a-4251-8a53-998593908877", name: "Python", packageName: "python312", version: "3.12", category: "languages", description: "Python programming language" },
              { id: "56dd01fd-2289-4087-aaa1-e30ffe42fff8", name: "uv", packageName: "uv", version: "Latest", category: "build-tools", description: "An extremely fast Python package installer and resolver" },
              { id: "f9cd293f-a155-4c11-a171-ce28c4c40ac8", name: "pipx", packageName: "pipx", version: "Latest", category: "build-tools", description: "Install and run Python applications in isolated environments" },
              { id: "7d4b3e07-01fb-4641-87d0-fb629a407a63", name: "Git", packageName: "git", version: "Latest", category: "utilities", description: "Fast, scalable, distributed revision control system" },
              { id: "03d41485-4b22-47ce-8728-b4aff5c218ce", name: "curl", packageName: "curl", version: "Latest", category: "utilities", description: "Command line tool for transferring files" }
            ]),
            cpu: "2",
            memory: "4",
            icon: "Terminal",
            image: "localhost:5000/openvscode-python-dev:latest"
          },
          {
            id: "template-fullstack",
            name: "Full-Stack TypeScript",
            description: "Optimized for full-stack React and Node apps. Includes Node, pnpm, PostgreSQL client, and Redis CLI.",
            packages: JSON.stringify([
              { id: "bae6dd8e-36dc-4f4d-b043-6cac55e7954e", name: "Node.js", packageName: "nodejs_22", version: "22.x", category: "runtimes", description: "Node.js JavaScript runtime" },
              { id: "a0121112-9f6d-471f-8b17-36ecd803037a", name: "pnpm", packageName: "nodePackages.pnpm", version: "9.x", category: "build-tools", description: "Fast, disk space efficient package manager" },
              { id: "01085999-5046-4167-b065-a08e8f802a12", name: "TypeScript", packageName: "nodePackages.typescript", version: "Latest", category: "languages", description: "A typed superset of JavaScript" },
              { id: "acbb8c41-f267-4a9f-821a-e82431983309", name: "PostgreSQL Client", packageName: "postgresql", version: "Latest", category: "databases", description: "PostgreSQL database client utilities" },
              { id: "2203f6a7-e424-42e0-ab8a-5f9bbc8cc668", name: "Redis CLI", packageName: "redis", version: "Latest", category: "databases", description: "Redis command line tool" },
              { id: "7d4b3e07-01fb-4641-87d0-fb629a407a63", name: "Git", packageName: "git", version: "Latest", category: "utilities", description: "Fast, scalable, distributed revision control system" }
            ]),
            cpu: "4",
            memory: "8",
            icon: "Layers",
            image: "localhost:5000/openvscode-python-dev:latest"
          },
          {
            id: "template-minimal",
            name: "Minimal Linux",
            description: "A barebones Linux environment with Git, curl, and basic editing utilities.",
            packages: JSON.stringify([
              { id: "7d4b3e07-01fb-4641-87d0-fb629a407a63", name: "Git", packageName: "git", version: "Latest", category: "utilities", description: "Fast, scalable, distributed revision control system" },
              { id: "03d41485-4b22-47ce-8728-b4aff5c218ce", name: "curl", packageName: "curl", version: "Latest", category: "utilities", description: "Command line tool for transferring files" },
              { id: "bd3e098f-b0e9-415e-8bdc-895ee4d387ba", name: "wget", packageName: "wget", version: "Latest", category: "utilities", description: "Tool for retrieving files using HTTP, HTTPS, and FTP" },
              { id: "bf46574e-1d98-4ae7-839a-c2ea41f59531", name: "Neovim", packageName: "neovim", version: "Latest", category: "editors", description: "Vim-fork focused on extensibility and usability" },
              { id: "e6953991-33e3-4df2-947d-4caa7604a04d", name: "htop", packageName: "htop", version: "Latest", category: "utilities", description: "Interactive process viewer" }
            ]),
            cpu: "1",
            memory: "2",
            icon: "Terminal",
            image: "localhost:5000/openvscode-python-dev:latest"
          }
        ];

        initialTemplates.forEach((t) => {
          db.run(
            `INSERT INTO templates (id, name, description, packages, cpu, memory, icon, is_user_template, image)
             VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
            [t.id, t.name, t.description, t.packages, t.cpu, t.memory, t.icon, t.image]
          );
        });
      }
    });

    // 6. Compute & Storage Plans Table
    db.run(`
      CREATE TABLE IF NOT EXISTS plans (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL,
        cpu TEXT NOT NULL,
        memory TEXT NOT NULL,
        storage TEXT NOT NULL,
        tag TEXT,
        description TEXT,
        is_default INTEGER DEFAULT 0
      )
    `, (err) => {
      if (err) logger.error('Error creating plans table', { error: err.message });
    });

    // Seed Initial Plans
    db.get('SELECT COUNT(*) as count FROM plans', (err, row) => {
      if (!err && row && row.count === 0) {
        logger.info('Seeding initial compute & storage plans into database...');
        
        const initialPlans = [
          {
            id: 'small',
            name: 'Standard Plan',
            cpu: '1',
            memory: '2',
            storage: '10',
            tag: 'Starter / Lightweight',
            description: 'Ideal for basic scripting, single-service microservices, and lightweight web apps.'
          },
          {
            id: 'medium',
            name: 'Pro Plan',
            cpu: '2',
            memory: '4',
            storage: '20',
            tag: 'Recommended (Full Stack)',
            description: 'Optimal balance for Node.js, Python, React, and multi-container development.'
          },
          {
            id: 'large',
            name: 'Performance Plan',
            cpu: '4',
            memory: '8',
            storage: '50',
            tag: 'Compiled / High-Load',
            description: 'High performance for compiled systems (Rust, C++, Go), heavy docker containers, and data workloads.'
          }
        ];

        initialPlans.forEach((p) => {
          db.run(
            `INSERT INTO plans (id, name, cpu, memory, storage, tag, description)
             VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [p.id, p.name, p.cpu, p.memory, p.storage, p.tag, p.description]
          );
        });
      }
    });
  });
}

initializeSchema();

export { db, packagesDb };
