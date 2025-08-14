import sqlite3 from "sqlite3";
import crypto from "node:crypto";
import { promisify } from "node:util";

let db;
let dbRun, dbGet, dbAll;
let isInitialized = false;

function initDatabase() {
  return new Promise((resolve, reject) => {
    db = new sqlite3.Database("salespagestudio.db", (err) => {
      if (err) {
        reject(err);
        return;
      }

      // Promisify the database methods
      dbRun = promisify(db.run.bind(db));
      dbGet = promisify(db.get.bind(db));
      dbAll = promisify(db.all.bind(db));

      // Create tables
      db.serialize(() => {
        db.run(`
          CREATE TABLE IF NOT EXISTS pages (
            id TEXT PRIMARY KEY,
            createdAt TEXT NOT NULL
          )
        `);

        db.run(`
          CREATE TABLE IF NOT EXISTS versions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pageId TEXT NOT NULL,
            version INTEGER NOT NULL,
            framework TEXT NOT NULL,
            content TEXT NOT NULL,
            createdAt TEXT NOT NULL,
            FOREIGN KEY(pageId) REFERENCES pages(id)
          )
        `);

        db.run(
          `
          CREATE TABLE IF NOT EXISTS analytics (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            pageId TEXT,
            event TEXT,
            metadata TEXT,
            createdAt TEXT NOT NULL
          )
        `,
          (err) => {
            if (err) {
              reject(err);
            } else {
              isInitialized = true;
              console.log("Database initialized successfully");
              resolve();
            }
          },
        );
      });
    });
  });
}

// Initialize database
initDatabase().catch(console.error);

export function newPageId() {
  return crypto.randomUUID();
}

export async function saveVersion({ pageId, version, framework, content }) {
  if (!isInitialized) {
    await initDatabase();
  }

  const createdAt = new Date().toISOString();
  await dbRun(
    `INSERT INTO versions (pageId, version, framework, content, createdAt) VALUES (?, ?, ?, ?, ?)`,
    [pageId, version, framework, JSON.stringify(content), createdAt],
  );

  // Upsert page
  const exists = await dbGet(`SELECT id FROM pages WHERE id = ?`, [pageId]);
  if (!exists) {
    await dbRun(`INSERT INTO pages (id, createdAt) VALUES (?, ?)`, [
      pageId,
      createdAt,
    ]);
  }
  return { pageId, version, createdAt };
}

export async function getLatestVersion(pageId) {
  if (!isInitialized) {
    await initDatabase();
  }

  const row = await dbGet(
    `SELECT content, version, framework, createdAt FROM versions WHERE pageId = ? ORDER BY version DESC LIMIT 1`,
    [pageId],
  );
  if (!row) return null;
  return {
    ...row,
    content: JSON.parse(row.content),
  };
}

export async function listVersions(pageId) {
  if (!isInitialized) {
    await initDatabase();
  }

  const rows = await dbAll(
    `SELECT version, framework, createdAt FROM versions WHERE pageId = ? ORDER BY version DESC`,
    [pageId],
  );
  return rows;
}

export async function logEvent({ pageId, event, metadata = {} }) {
  if (!isInitialized) {
    await initDatabase();
  }

  const createdAt = new Date().toISOString();
  await dbRun(
    `INSERT INTO analytics (pageId, event, metadata, createdAt) VALUES (?, ?, ?, ?)`,
    [pageId || null, event, JSON.stringify(metadata), createdAt],
  );
}

export function diff(oldObj, newObj) {
  const changes = [];
  for (const key of Object.keys(newObj.sections || {})) {
    const beforeVal = oldObj.sections?.[key];
    const afterVal = newObj.sections?.[key];
    if (JSON.stringify(beforeVal) !== JSON.stringify(afterVal)) {
      changes.push({ key, before: beforeVal, after: afterVal });
    }
  }
  return changes;
}
