const { DatabaseSync } = require('node:sqlite');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { loadEnv } = require('./crypto');

loadEnv();

const ROOT_DIR = process.env.VERCEL ? os.tmpdir() : path.join(__dirname, '..');
const DB_PATH = path.resolve(ROOT_DIR, process.env.DB_PATH || './data/jeweljothi_crm_v3.sqlite');
const BACKUP_DIR = path.resolve(ROOT_DIR, process.env.BACKUP_DIR || './data/backups');
const UPLOAD_DIR = path.resolve(ROOT_DIR, process.env.UPLOAD_DIR || './uploads');

for (const dir of [path.dirname(DB_PATH), BACKUP_DIR, UPLOAD_DIR]) {
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
}

const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA foreign_keys = ON;');

function runMigrations() {
  const schemaPath = path.join(__dirname, 'schema.sql');
  const sql = fs.readFileSync(schemaPath, 'utf8');
  db.exec(sql);

  const existing = db.prepare('SELECT version FROM schema_migrations WHERE version = 1').get();
  if (!existing) {
    db.prepare('INSERT INTO schema_migrations (version, name, applied_at) VALUES (?, ?, ?)').run(
      1,
      '001_jeweljothi_v3_otp_eisenhower_realtime_schema',
      new Date().toISOString()
    );
  }

  // Ensure password columns exist on users table
  const userColumns = db.prepare('PRAGMA table_info(users)').all();
  const colNames = userColumns.map(c => c.name);
  if (!colNames.includes('password_hash')) {
    db.exec("ALTER TABLE users ADD COLUMN password_hash TEXT DEFAULT '';");
  }
  if (!colNames.includes('must_change_password')) {
    db.exec("ALTER TABLE users ADD COLUMN must_change_password INTEGER DEFAULT 0;");
  }
}

runMigrations();

function all(sql, params = []) {
  return db.prepare(sql).all(...params);
}

function get(sql, params = []) {
  return db.prepare(sql).get(...params);
}

function run(sql, params = []) {
  return db.prepare(sql).run(...params);
}

function getTodayDateStr() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMonthKey() {
  return getTodayDateStr().slice(0, 7);
}

function daysBetween(dateStr1, dateStr2) {
  if (!dateStr1 || !dateStr2) return 0;
  const d1 = new Date(dateStr1 + 'T00:00:00');
  const d2 = new Date(dateStr2 + 'T00:00:00');
  return Math.round((d2 - d1) / (1000 * 60 * 60 * 24));
}

function logActivity({ userId = 1, userName = 'System', userRole = 'Admin', action, entityType, entityId = 0, companyName = '', details = '' }) {
  run(
    `INSERT INTO activity_log (user_id, user_name, user_role, action, entity_type, entity_id, company_name, details, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [userId, userName, userRole, action, entityType, entityId, companyName, details, new Date().toISOString()]
  );
}

function createNotification({ userId, type = 'assigned', title, message, entityType = 'task', entityId = 0 }) {
  if (!userId) return;
  run(
    `INSERT INTO notifications (user_id, type, title, message, entity_type, entity_id, is_read, created_at)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    [userId, type, title, message, entityType, entityId, new Date().toISOString()]
  );
}

function createBackup() {
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backupFile = path.join(BACKUP_DIR, `jeweljothi_crm_backup_${stamp}.sqlite`);
  fs.copyFileSync(DB_PATH, backupFile);
  return {
    fileName: path.basename(backupFile),
    fullPath: backupFile,
    sizeBytes: fs.statSync(backupFile).size,
    createdAt: new Date().toISOString()
  };
}

module.exports = {
  db,
  DB_PATH,
  BACKUP_DIR,
  UPLOAD_DIR,
  all,
  get,
  run,
  getTodayDateStr,
  getCurrentMonthKey,
  daysBetween,
  logActivity,
  createNotification,
  createBackup
};
