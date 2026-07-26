import { getDefaultDb } from '../db/db.js';

export class WorkspaceRepository {
  constructor(db = null) {
    this.db = db;
  }

  getDb() {
    return this.db || getDefaultDb();
  }

  createWorkspace({ id, name, language, languageVersion, packages }) {
    const db = this.getDb();
    const now = new Date().toISOString();
    const pkgJson = JSON.stringify(packages || []);

    return new Promise((resolve, reject) => {
      const sql = `
        INSERT INTO workspaces (
          id, name, language, language_version, packages,
          status, stage, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, 'queued', 'queued', ?, ?)
      `;
      db.run(sql, [id, name, language, languageVersion || null, pkgJson, now, now], function(err) {
        if (err) return reject(err);
        db.get('SELECT * FROM workspaces WHERE id = ?', [id], (getErr, row) => {
          if (getErr) return reject(getErr);
          resolve(row);
        });
      });
    });
  }

  getWorkspaceById(id) {
    const db = this.getDb();
    return new Promise((resolve, reject) => {
      db.get('SELECT * FROM workspaces WHERE id = ?', [id], (err, row) => {
        if (err) return reject(err);
        resolve(row || null);
      });
    });
  }

  updateStatus(id, status, extraFields = {}) {
    const db = this.getDb();
    const now = new Date().toISOString();
    const stage = extraFields.stage || status;
    const startedAt = extraFields.startedAt || null;
    const completedAt = extraFields.completedAt || null;

    return new Promise((resolve, reject) => {
      let sql = 'UPDATE workspaces SET status = ?, stage = ?, updated_at = ?';
      const params = [status, stage, now];

      if (startedAt) {
        sql += ', started_at = ?';
        params.push(startedAt);
      }
      if (completedAt) {
        sql += ', completed_at = ?';
        params.push(completedAt);
      }

      sql += ' WHERE id = ?';
      params.push(id);

      db.run(sql, params, function(err) {
        if (err) return reject(err);
        db.get('SELECT * FROM workspaces WHERE id = ?', [id], (getErr, row) => {
          if (getErr) return reject(getErr);
          resolve(row || null);
        });
      });
    });
  }

  updateImageMetadata(id, { imageName, metadata }) {
    const db = this.getDb();
    const now = new Date().toISOString();
    const metaJson = JSON.stringify(metadata || {});

    return new Promise((resolve, reject) => {
      const sql = `
        UPDATE workspaces
        SET status = 'custom_image_built',
            stage = 'custom_image_built',
            image_name = ?,
            image_metadata = ?,
            updated_at = ?
        WHERE id = ?
      `;
      db.run(sql, [imageName, metaJson, now, id], function(err) {
        if (err) return reject(err);
        db.get('SELECT * FROM workspaces WHERE id = ?', [id], (getErr, row) => {
          if (getErr) return reject(getErr);
          resolve(row || null);
        });
      });
    });
  }

  markFailed(id, failureReason) {
    const db = this.getDb();
    const now = new Date().toISOString();

    return new Promise((resolve, reject) => {
      const sql = `
        UPDATE workspaces
        SET status = 'failed',
            stage = 'failed',
            failure_reason = ?,
            updated_at = ?
        WHERE id = ?
      `;
      db.run(sql, [failureReason, now, id], function(err) {
        if (err) return reject(err);
        db.get('SELECT * FROM workspaces WHERE id = ?', [id], (getErr, row) => {
          if (getErr) return reject(getErr);
          resolve(row || null);
        });
      });
    });
  }

  getAllWorkspaces() {
    const db = this.getDb();
    return new Promise((resolve, reject) => {
      db.all('SELECT * FROM workspaces ORDER BY created_at DESC', [], (err, rows) => {
        if (err) return reject(err);
        resolve(rows || []);
      });
    });
  }
}
