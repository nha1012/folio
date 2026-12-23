import Database from "better-sqlite3";
import { drizzle } from "drizzle-orm/better-sqlite3";
import fs from "node:fs";
import path from "node:path";
import * as schema from "./schema";

const DB_PATH = process.env.DATABASE_PATH || path.join(process.cwd(), "data", "folio.db");

declare global {
  var __folioSqlite: Database.Database | undefined;
  var __folioDbInitialized: boolean | undefined;
}

function getSqliteInstance(): Database.Database {
  if (globalThis.__folioSqlite) {
    return globalThis.__folioSqlite;
  }

  const dir = path.dirname(DB_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }

  const sqlite = new Database(DB_PATH);
  sqlite.pragma("journal_mode = WAL");
  sqlite.pragma("foreign_keys = ON");
  sqlite.pragma("busy_timeout = 5000");

  globalThis.__folioSqlite = sqlite;
  return sqlite;
}

function initializeDatabase(sqlite: Database.Database) {
  if (globalThis.__folioDbInitialized) return;

  sqlite.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      password_hash TEXT NOT NULL,
      created_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS sessions (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      token_hash TEXT NOT NULL UNIQUE,
      expires_at INTEGER NOT NULL,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS sessions_user_idx ON sessions(user_id);

    CREATE TABLE IF NOT EXISTS api_keys (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      key_prefix TEXT NOT NULL,
      key_hash TEXT NOT NULL UNIQUE,
      last_used_at INTEGER,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS api_keys_user_idx ON api_keys(user_id);

    CREATE TABLE IF NOT EXISTS workspaces (
      id TEXT PRIMARY KEY,
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      icon TEXT NOT NULL DEFAULT 'F',
      default_allow_external_network INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS workspaces_user_idx ON workspaces(user_id);

    CREATE TABLE IF NOT EXISTS folders (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      parent_id TEXT,
      name TEXT NOT NULL,
      sort_order INTEGER NOT NULL DEFAULT 0,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS folders_workspace_idx ON folders(workspace_id);
    CREATE INDEX IF NOT EXISTS folders_parent_idx ON folders(parent_id);

    CREATE TABLE IF NOT EXISTS documents (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      folder_id TEXT REFERENCES folders(id) ON DELETE SET NULL,
      title TEXT NOT NULL,
      html_content TEXT NOT NULL,
      plain_text TEXT NOT NULL DEFAULT '',
      is_favorite INTEGER NOT NULL DEFAULT 0,
      is_archived INTEGER NOT NULL DEFAULT 0,
      is_read INTEGER NOT NULL DEFAULT 0,
      allow_external_network INTEGER NOT NULL DEFAULT 0,
      byte_size INTEGER NOT NULL DEFAULT 0,
      deleted_at INTEGER,
      last_viewed_at INTEGER,
      created_at INTEGER NOT NULL,
      updated_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS documents_workspace_idx ON documents(workspace_id);
    CREATE INDEX IF NOT EXISTS documents_folder_idx ON documents(folder_id);
    CREATE INDEX IF NOT EXISTS documents_updated_idx ON documents(updated_at);

    CREATE TABLE IF NOT EXISTS tags (
      id TEXT PRIMARY KEY,
      workspace_id TEXT NOT NULL REFERENCES workspaces(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      color TEXT NOT NULL DEFAULT '#6366f1',
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS tags_workspace_idx ON tags(workspace_id);

    CREATE TABLE IF NOT EXISTS document_tags (
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      tag_id TEXT NOT NULL REFERENCES tags(id) ON DELETE CASCADE,
      PRIMARY KEY (document_id, tag_id)
    );

    CREATE TABLE IF NOT EXISTS document_versions (
      id TEXT PRIMARY KEY,
      document_id TEXT NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
      title TEXT NOT NULL,
      html_content TEXT NOT NULL,
      byte_size INTEGER NOT NULL DEFAULT 0,
      note TEXT,
      created_at INTEGER NOT NULL
    );
    CREATE INDEX IF NOT EXISTS doc_versions_doc_idx ON document_versions(document_id);
    CREATE INDEX IF NOT EXISTS doc_versions_created_idx ON document_versions(created_at);

    CREATE TABLE IF NOT EXISTS ai_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      gemini_api_key TEXT,
      gemini_model TEXT NOT NULL DEFAULT 'gemini-3.5-flash-lite',
      updated_at INTEGER NOT NULL
    );

    CREATE TABLE IF NOT EXISTS karakeep_settings (
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      base_url TEXT NOT NULL DEFAULT 'https://karakeep.129.80.143.125.sslip.io',
      api_key TEXT,
      updated_at INTEGER NOT NULL
    );

    CREATE VIRTUAL TABLE IF NOT EXISTS documents_fts USING fts5(
      document_id UNINDEXED,
      workspace_id UNINDEXED,
      title,
      plain_text,
      tokenize = 'unicode61 remove_diacritics 2'
    );

    CREATE TRIGGER IF NOT EXISTS documents_ai AFTER INSERT ON documents BEGIN
      INSERT INTO documents_fts(document_id, workspace_id, title, plain_text)
      VALUES (new.id, new.workspace_id, new.title, new.plain_text);
    END;

    CREATE TRIGGER IF NOT EXISTS documents_ad AFTER DELETE ON documents BEGIN
      DELETE FROM documents_fts WHERE document_id = old.id;
    END;

    CREATE TRIGGER IF NOT EXISTS documents_au AFTER UPDATE OF title, plain_text, workspace_id ON documents BEGIN
      DELETE FROM documents_fts WHERE document_id = old.id;
      INSERT INTO documents_fts(document_id, workspace_id, title, plain_text)
      VALUES (new.id, new.workspace_id, new.title, new.plain_text);
    END;
  `);

  // Safe idempotent migration for existing databases
  const docColumns = sqlite
    .prepare("PRAGMA table_info(documents)")
    .all() as { name: string }[];
  if (!docColumns.some((col) => col.name === "is_read")) {
    sqlite.exec(
      "ALTER TABLE documents ADD COLUMN is_read INTEGER NOT NULL DEFAULT 0;"
    );
  }

  globalThis.__folioDbInitialized = true;
}

export const sqlite = getSqliteInstance();
initializeDatabase(sqlite);

export const db = drizzle(sqlite, { schema });
export { DB_PATH };
