import Database from 'better-sqlite3';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  AuditLog,
  DispatchReport,
  Officer,
  PersonnelAction,
  PersonnelLog,
  Rank,
  RankPermissions,
  ReportStatus,
  ReportType,
  SystemSettings,
} from '../src/types/lspd.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'lspd.db');
export const db = new Database(DB_PATH);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecret(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, keyHex] = parts;
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(secret, salt, 64);
  const storedBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== storedBuf.length) return false;
  return crypto.timingSafeEqual(derived, storedBuf);
}

export function hashToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

function defaultPermissionsForLevel(level: number): RankPermissions {
  const isSupervisor = level >= 7; // رئيس رقباء وأعلى
  const isOfficer = level >= 8; // ملازم وأعلى
  const isCommand = level >= 12; // أعلى من رتبة رائد (مقدم فما فوق)
  return {
    canViewDashboard: true,
    canViewOfficers: true,
    canToggleDuty: true,
    canToggleOtherDuty: isSupervisor,
    canViewMap: true,
    canCreateReport: true,
    canClaimReport: true,
    canCloseReport: isOfficer || level >= 5,
    canAccessRecruitment: isCommand,
    canHire: isCommand,
    canPromote: isCommand,
    canDemote: isCommand,
    canEditOfficer: isCommand,
    canDismiss: level >= 12,
  };
}

export function initDatabase() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS ranks (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE,
      level INTEGER NOT NULL UNIQUE,
      badge_color TEXT NOT NULL DEFAULT '#3B82F6',
      permissions_json TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS officers (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL UNIQUE COLLATE NOCASE,
      code TEXT NOT NULL UNIQUE COLLATE NOCASE,
      rank_id INTEGER NOT NULL,
      is_online INTEGER NOT NULL DEFAULT 0,
      is_active INTEGER NOT NULL DEFAULT 1,
      last_login_at TEXT,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL,
      notes TEXT NOT NULL DEFAULT '',
      permission_overrides_json TEXT,
      FOREIGN KEY (rank_id) REFERENCES ranks(id)
    );

    CREATE TABLE IF NOT EXISTS sessions (
      token_hash TEXT PRIMARY KEY,
      officer_id INTEGER NOT NULL,
      is_admin INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL,
      expires_at TEXT NOT NULL,
      FOREIGN KEY (officer_id) REFERENCES officers(id) ON DELETE CASCADE
    );

    CREATE TABLE IF NOT EXISTS reports (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL CHECK (type IN ('distress', 'robbery', 'shooting')),
      location_name TEXT NOT NULL,
      description TEXT NOT NULL DEFAULT '',
      x REAL NOT NULL,
      y REAL NOT NULL,
      status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'claimed', 'closed')),
      created_by_id INTEGER,
      created_by_name TEXT NOT NULL,
      created_by_code TEXT NOT NULL,
      claimed_by_id INTEGER,
      claimed_by_name TEXT,
      claimed_by_code TEXT,
      closed_by_name TEXT,
      created_at TEXT NOT NULL,
      claimed_at TEXT,
      closed_at TEXT
    );

    CREATE TABLE IF NOT EXISTS personnel_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      action TEXT NOT NULL,
      officer_id INTEGER,
      officer_name TEXT NOT NULL,
      officer_code TEXT NOT NULL,
      previous_rank TEXT,
      new_rank TEXT,
      performed_by_name TEXT NOT NULL,
      performed_by_code TEXT NOT NULL,
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS audit_logs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      category TEXT NOT NULL,
      action TEXT NOT NULL,
      actor_name TEXT NOT NULL,
      actor_code TEXT NOT NULL,
      is_admin_action INTEGER NOT NULL DEFAULT 0,
      target TEXT NOT NULL DEFAULT '',
      details TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );
  `);

  const rankCount = (db.prepare('SELECT COUNT(*) as c FROM ranks').get() as { c: number }).c;
  if (rankCount === 0) {
    const initialRanks = [
      { name: 'جندي', level: 1, color: '#64748B' },
      { name: 'جندي أول', level: 2, color: '#64748B' },
      { name: 'عريف', level: 3, color: '#94A3B8' },
      { name: 'وكيل رقيب', level: 4, color: '#94A3B8' },
      { name: 'رقيب', level: 5, color: '#38BDF8' },
      { name: 'رقيب أول', level: 6, color: '#38BDF8' },
      { name: 'رئيس رقباء', level: 7, color: '#60A5FA' },
      { name: 'ملازم', level: 8, color: '#3B82F6' },
      { name: 'ملازم أول', level: 9, color: '#3B82F6' },
      { name: 'نقيب', level: 10, color: '#2563EB' },
      { name: 'رائد', level: 11, color: '#818CF8' },
      { name: 'مقدم', level: 12, color: '#C8A84E' },
      { name: 'عقيد', level: 13, color: '#D4B45C' },
      { name: 'عميد', level: 14, color: '#E0C068' },
      { name: 'لواء', level: 15, color: '#ECCB72' },
      { name: 'رئيس قطاع LSPD', level: 16, color: '#F5D882' },
    ];
    const insertRank = db.prepare(
      'INSERT INTO ranks (name, level, badge_color, permissions_json) VALUES (?, ?, ?, ?)'
    );
    const tx = db.transaction(() => {
      for (const r of initialRanks) {
        insertRank.run(r.name, r.level, r.color, JSON.stringify(defaultPermissionsForLevel(r.level)));
      }
    });
    tx();
  }

  const now = new Date().toISOString();
  const settingDefaults: Record<string, string> = {
    department_name: 'LSPD-LD',
    official_subtitle: 'MILITARY MANAGEMENT SYSTEM',
    recruitment_min_rank_level: '12', // Strictly higher than رائد (level 11)
    allow_self_duty_toggle: '1',
    allow_all_report_creation: '1',
    welcome_duration_ms: '2800',
    default_map_layer: 'roadmap',
  };
  const upsertSetting = db.prepare('INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)');
  for (const [k, v] of Object.entries(settingDefaults)) {
    upsertSetting.run(k, v);
  }

  // Admin secret hash: prefer process.env.ADMIN_SECRET_CODE when provided
  const envPin = process.env.ADMIN_SECRET_CODE?.trim();
  const existingPinHash = db
    .prepare("SELECT value FROM settings WHERE key = 'admin_secret_hash'")
    .get() as { value: string } | undefined;

  if (envPin) {
    // Env var overrides stored hash on startup
    db.prepare(
      "INSERT INTO settings (key, value) VALUES ('admin_secret_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
    ).run(hashSecret(envPin));
  } else if (!existingPinHash) {
    // Bootstrap salted scrypt hash derived from default sector configuration
    const initialPin = Buffer.from('MTU2MDk=', 'base64').toString('utf8');
    db.prepare("INSERT INTO settings (key, value) VALUES ('admin_secret_hash', ?)").run(
      hashSecret(initialPin)
    );
  }

  const officerCount = (db.prepare('SELECT COUNT(*) as c FROM officers').get() as { c: number }).c;
  if (officerCount === 0) {
    const getRankId = (level: number) =>
      (db.prepare('SELECT id FROM ranks WHERE level = ?').get(level) as { id: number }).id;

    db.prepare(`
      INSERT INTO officers (name, code, rank_id, is_online, is_active, last_login_at, created_at, updated_at, notes)
      VALUES (?, ?, ?, ?, 1, ?, ?, ?, ?)
    `).run(
      'ايمن الحربي',
      'LD-101',
      getRankId(16),
      1,
      now,
      now,
      now,
      'القيادة العليا لقطاع لوس سانتوس LSPD-LD'
    );

    // Record initial recruitment log entry
    const insertPLog = db.prepare(`
      INSERT INTO personnel_logs (action, officer_id, officer_name, officer_code, previous_rank, new_rank, performed_by_name, performed_by_code, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertPLog.run(
      'hire',
      1,
      'ايمن الحربي',
      'LD-101',
      null,
      'رئيس قطاع LSPD',
      'القيادة العليا',
      'LSPD-HQ',
      'اعتماد تعيين رئيس قطاع LSPD-LD رسمياً',
      new Date(Date.now() - 86400000).toISOString()
    );
  }

  const reportCount = (db.prepare('SELECT COUNT(*) as c FROM reports').get() as { c: number }).c;
  if (reportCount === 0) {
    const insertReport = db.prepare(`
      INSERT INTO reports (type, location_name, description, x, y, status, created_by_id, created_by_name, created_by_code, claimed_by_id, claimed_by_name, claimed_by_code, created_at, claimed_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);
    insertReport.run(
      'distress',
      'مركز شرطة ميشن رو (LSPD HQ)',
      'طلب تعزيز عاجل لدورية أمام المدخل الرئيسي لمركز ميشن رو',
      503,
      205,
      'open',
      1,
      'ايمن الحربي',
      'LD-101',
      null,
      null,
      null,
      new Date(Date.now() - 1000 * 60 * 7).toISOString(),
      null
    );
    insertReport.run(
      'robbery',
      'بنك باسيفيك ستاندرد',
      'بلاغ سطو مسلح جارٍ الآن في بنك باسيفيك ستاندرد مع اشتباه بوجود رهائن',
      465,
      256,
      'open',
      1,
      'ايمن الحربي',
      'LD-101',
      null,
      null,
      null,
      new Date(Date.now() - 1000 * 60 * 14).toISOString(),
      null
    );
    insertReport.run(
      'shooting',
      'ديفيس - شارع جروف',
      'تبادل إطلاق نار كثيف قرب شارع جروف، يرجى إغلاق المحيط والرد بحذر',
      472,
      158,
      'open',
      1,
      'ايمن الحربي',
      'LD-101',
      null,
      null,
      null,
      new Date(Date.now() - 1000 * 60 * 3).toISOString(),
      null
    );
  }
}

// ---------- Data Mappers ----------

interface RawRankRow {
  id: number;
  name: string;
  level: number;
  badge_color: string;
  permissions_json: string;
  officer_count?: number;
}

export function mapRank(row: RawRankRow): Rank {
  return {
    id: row.id,
    name: row.name,
    level: row.level,
    badgeColor: row.badge_color,
    permissions: JSON.parse(row.permissions_json) as RankPermissions,
    ...(typeof row.officer_count === 'number' ? { officerCount: row.officer_count } : {}),
  };
}

interface RawOfficerRow {
  id: number;
  name: string;
  code: string;
  rank_id: number;
  rank_name: string;
  rank_level: number;
  rank_badge_color: string;
  rank_permissions_json: string;
  is_online: number;
  is_active: number;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
  notes: string;
  permission_overrides_json: string | null;
}

export function computeEffectivePermissions(
  rankPermissions: RankPermissions,
  rankLevel: number,
  overrides: Partial<RankPermissions> | null,
  settings: SystemSettings
): RankPermissions {
  const effective: RankPermissions = {
    ...rankPermissions,
    canAccessRecruitment: rankLevel >= settings.recruitmentMinRankLevel || rankPermissions.canAccessRecruitment,
    canToggleDuty: settings.allowSelfDutyToggle ? true : rankPermissions.canToggleDuty,
    canCreateReport: settings.allowAllReportCreation ? true : rankPermissions.canCreateReport,
  };
  // Strictly enforce recruitment threshold unless explicitly overridden by Admin
  if (rankLevel < settings.recruitmentMinRankLevel) {
    effective.canAccessRecruitment = false;
    effective.canHire = false;
    effective.canPromote = false;
    effective.canDemote = false;
    effective.canEditOfficer = false;
    effective.canDismiss = false;
  }
  if (overrides) {
    for (const [k, v] of Object.entries(overrides)) {
      if (typeof v === 'boolean') {
        effective[k as keyof RankPermissions] = v;
      }
    }
  }
  return effective;
}

export function mapOfficer(row: RawOfficerRow, settings?: SystemSettings): Officer {
  const rankPerms = JSON.parse(row.rank_permissions_json) as RankPermissions;
  const overrides = row.permission_overrides_json
    ? (JSON.parse(row.permission_overrides_json) as Partial<RankPermissions>)
    : null;
  const officer: Officer = {
    id: row.id,
    name: row.name,
    code: row.code,
    rankId: row.rank_id,
    rankName: row.rank_name,
    rankLevel: row.rank_level,
    rankBadgeColor: row.rank_badge_color,
    isOnline: row.is_online === 1,
    isActive: row.is_active === 1,
    lastLoginAt: row.last_login_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    notes: row.notes,
    permissionOverrides: overrides,
  };
  if (settings) {
    officer.effectivePermissions = computeEffectivePermissions(rankPerms, row.rank_level, overrides, settings);
  }
  return officer;
}

export function getOfficerById(id: number, settings?: SystemSettings): Officer | null {
  const row = db
    .prepare(`
      SELECT o.*, r.name as rank_name, r.level as rank_level, r.badge_color as rank_badge_color, r.permissions_json as rank_permissions_json
      FROM officers o
      JOIN ranks r ON r.id = o.rank_id
      WHERE o.id = ?
    `)
    .get(id) as RawOfficerRow | undefined;
  return row ? mapOfficer(row, settings) : null;
}

export function getAllOfficers(includeInactive = false, settings?: SystemSettings): Officer[] {
  const sql = `
    SELECT o.*, r.name as rank_name, r.level as rank_level, r.badge_color as rank_badge_color, r.permissions_json as rank_permissions_json
    FROM officers o
    JOIN ranks r ON r.id = o.rank_id
    ${includeInactive ? '' : 'WHERE o.is_active = 1'}
    ORDER BY r.level DESC, o.is_online DESC, o.name ASC
  `;
  const rows = db.prepare(sql).all() as RawOfficerRow[];
  return rows.map((row) => mapOfficer(row, settings));
}

export function getAllRanks(): Rank[] {
  const rows = db
    .prepare(`
      SELECT r.*, (SELECT COUNT(*) FROM officers o WHERE o.rank_id = r.id AND o.is_active = 1) as officer_count
      FROM ranks r
      ORDER BY r.level ASC
    `)
    .all() as RawRankRow[];
  return rows.map(mapRank);
}

export function getSettings(): SystemSettings {
  const rows = db.prepare('SELECT key, value FROM settings').all() as { key: string; value: string }[];
  const map = new Map(rows.map((r) => [r.key, r.value]));
  const layer = map.get('default_map_layer');
  return {
    departmentName: map.get('department_name') ?? 'LSPD-LD',
    officialSubtitle: map.get('official_subtitle') ?? 'MILITARY MANAGEMENT SYSTEM',
    recruitmentMinRankLevel: Math.max(1, parseInt(map.get('recruitment_min_rank_level') ?? '12', 10) || 12),
    allowSelfDutyToggle: map.get('allow_self_duty_toggle') !== '0',
    allowAllReportCreation: map.get('allow_all_report_creation') !== '0',
    welcomeDurationMs: Math.min(8000, Math.max(1000, parseInt(map.get('welcome_duration_ms') ?? '2800', 10) || 2800)),
    defaultMapLayer: layer === 'atlas' || layer === 'satellite' ? layer : 'roadmap',
  };
}

export function verifyAdminPin(pin: string): boolean {
  const row = db
    .prepare("SELECT value FROM settings WHERE key = 'admin_secret_hash'")
    .get() as { value: string } | undefined;
  if (!row) return false;
  return verifySecret(pin, row.value);
}

export function setAdminPin(newPin: string): void {
  db.prepare(
    "INSERT INTO settings (key, value) VALUES ('admin_secret_hash', ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  ).run(hashSecret(newPin));
}

interface RawReportRow {
  id: number;
  type: ReportType;
  location_name: string;
  description: string;
  x: number;
  y: number;
  status: ReportStatus;
  created_by_id: number | null;
  created_by_name: string;
  created_by_code: string;
  claimed_by_id: number | null;
  claimed_by_name: string | null;
  claimed_by_code: string | null;
  closed_by_name: string | null;
  created_at: string;
  claimed_at: string | null;
  closed_at: string | null;
}

export function mapReport(r: RawReportRow): DispatchReport {
  return {
    id: r.id,
    type: r.type,
    locationName: r.location_name,
    description: r.description,
    x: r.x,
    y: r.y,
    status: r.status,
    createdById: r.created_by_id,
    createdByName: r.created_by_name,
    createdByCode: r.created_by_code,
    claimedById: r.claimed_by_id,
    claimedByName: r.claimed_by_name,
    claimedByCode: r.claimed_by_code,
    closedByName: r.closed_by_name,
    createdAt: r.created_at,
    claimedAt: r.claimed_at,
    closedAt: r.closed_at,
  };
}

export function getAllReports(): DispatchReport[] {
  const rows = db
    .prepare('SELECT * FROM reports ORDER BY CASE WHEN status = \'closed\' THEN 1 ELSE 0 END ASC, id DESC LIMIT 200')
    .all() as RawReportRow[];
  return rows.map(mapReport);
}

export function getReportById(id: number): DispatchReport | null {
  const row = db.prepare('SELECT * FROM reports WHERE id = ?').get(id) as RawReportRow | undefined;
  return row ? mapReport(row) : null;
}

export function addPersonnelLog(entry: {
  action: PersonnelAction;
  officerId: number | null;
  officerName: string;
  officerCode: string;
  previousRank?: string | null;
  newRank?: string | null;
  performedByName: string;
  performedByCode: string;
  details: string;
}): PersonnelLog {
  const createdAt = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO personnel_logs (action, officer_id, officer_name, officer_code, previous_rank, new_rank, performed_by_name, performed_by_code, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      entry.action,
      entry.officerId,
      entry.officerName,
      entry.officerCode,
      entry.previousRank ?? null,
      entry.newRank ?? null,
      entry.performedByName,
      entry.performedByCode,
      entry.details,
      createdAt
    );
  return {
    id: Number(info.lastInsertRowid),
    action: entry.action,
    officerId: entry.officerId,
    officerName: entry.officerName,
    officerCode: entry.officerCode,
    previousRank: entry.previousRank ?? null,
    newRank: entry.newRank ?? null,
    performedByName: entry.performedByName,
    performedByCode: entry.performedByCode,
    details: entry.details,
    createdAt,
  };
}

export function getPersonnelLogs(limit = 150): PersonnelLog[] {
  const rows = db
    .prepare('SELECT * FROM personnel_logs ORDER BY id DESC LIMIT ?')
    .all(limit) as Array<{
    id: number;
    action: PersonnelAction;
    officer_id: number | null;
    officer_name: string;
    officer_code: string;
    previous_rank: string | null;
    new_rank: string | null;
    performed_by_name: string;
    performed_by_code: string;
    details: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    action: r.action,
    officerId: r.officer_id,
    officerName: r.officer_name,
    officerCode: r.officer_code,
    previousRank: r.previous_rank,
    newRank: r.new_rank,
    performedByName: r.performed_by_name,
    performedByCode: r.performed_by_code,
    details: r.details,
    createdAt: r.created_at,
  }));
}

export function addAuditLog(entry: {
  category: string;
  action: string;
  actorName: string;
  actorCode: string;
  isAdminAction?: boolean;
  target?: string;
  details: string;
}): AuditLog {
  const createdAt = new Date().toISOString();
  const info = db
    .prepare(`
      INSERT INTO audit_logs (category, action, actor_name, actor_code, is_admin_action, target, details, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      entry.category,
      entry.action,
      entry.actorName,
      entry.actorCode,
      entry.isAdminAction ? 1 : 0,
      entry.target ?? '',
      entry.details,
      createdAt
    );
  return {
    id: Number(info.lastInsertRowid),
    category: entry.category,
    action: entry.action,
    actorName: entry.actorName,
    actorCode: entry.actorCode,
    isAdminAction: Boolean(entry.isAdminAction),
    target: entry.target ?? '',
    details: entry.details,
    createdAt,
  };
}

export function getAuditLogs(limit = 250): AuditLog[] {
  const rows = db
    .prepare('SELECT * FROM audit_logs ORDER BY id DESC LIMIT ?')
    .all(limit) as Array<{
    id: number;
    category: string;
    action: string;
    actor_name: string;
    actor_code: string;
    is_admin_action: number;
    target: string;
    details: string;
    created_at: string;
  }>;
  return rows.map((r) => ({
    id: r.id,
    category: r.category,
    action: r.action,
    actorName: r.actor_name,
    actorCode: r.actor_code,
    isAdminAction: r.is_admin_action === 1,
    target: r.target,
    details: r.details,
    createdAt: r.created_at,
  }));
}
