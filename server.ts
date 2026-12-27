import 'dotenv/config';
import express, { type Request, type Response, type NextFunction } from 'express';
import http from 'node:http';
import crypto from 'node:crypto';
import path from 'node:path';
import { WebSocketServer, WebSocket } from 'ws';
import { z } from 'zod';
import {
  addAuditLog,
  addPersonnelLog,
  db,
  getAllOfficers,
  getAllRanks,
  getAllReports,
  getAuditLogs,
  getOfficerById,
  getPersonnelLogs,
  getReportById,
  getSettings,
  hashToken,
  initDatabase,
  setAdminPin,
  verifyAdminPin,
} from './server/db.ts';
import type { Officer, RankPermissions, WsMessage } from './src/types/lspd.ts';

initDatabase();

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '512kb' }));

// Security headers suitable for iframe embedding in AI Studio
app.use((_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

interface ClientMeta {
  ws: WebSocket;
  tokenHash: string | null;
  officerId: number | null;
  isAdmin: boolean;
}

const clients = new Set<ClientMeta>();

function broadcast(message: WsMessage, adminOnly = false) {
  const payload = JSON.stringify(message);
  for (const client of clients) {
    if (!client.officerId || client.ws.readyState !== WebSocket.OPEN) continue;
    if (adminOnly && !client.isAdmin) continue;
    client.ws.send(payload);
  }
}

function revokeOfficerSockets(officerId: number, reason: string) {
  const payload = JSON.stringify({ type: 'session:revoked', reason } satisfies WsMessage);
  for (const client of clients) {
    if (client.officerId === officerId && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(payload);
      client.officerId = null;
      client.tokenHash = null;
      client.isAdmin = false;
    }
  }
}

function updateSocketAdminFlag(tokenHash: string, isAdmin: boolean) {
  for (const client of clients) {
    if (client.tokenHash === tokenHash) {
      client.isAdmin = isAdmin;
    }
  }
}

wss.on('connection', (ws) => {
  const meta: ClientMeta = { ws, tokenHash: null, officerId: null, isAdmin: false };
  clients.add(meta);

  const authTimer = setTimeout(() => {
    if (!meta.officerId && ws.readyState === WebSocket.OPEN) {
      ws.close(4001, 'Auth timeout');
    }
  }, 15000);

  ws.on('message', (raw) => {
    try {
      const parsed = JSON.parse(String(raw)) as { type?: string; token?: string };
      if (parsed.type === 'auth' && typeof parsed.token === 'string') {
        const tokenHash = hashToken(parsed.token);
        const session = db
          .prepare(
            'SELECT officer_id, is_admin, expires_at FROM sessions WHERE token_hash = ?'
          )
          .get(tokenHash) as { officer_id: number; is_admin: number; expires_at: string } | undefined;

        if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
          ws.send(JSON.stringify({ type: 'auth:error', message: 'جلسة غير صالحة' } satisfies WsMessage));
          return;
        }
        const officer = getOfficerById(session.officer_id);
        if (!officer || !officer.isActive) {
          ws.send(JSON.stringify({ type: 'auth:error', message: 'الحساب غير مفعل' } satisfies WsMessage));
          return;
        }
        meta.tokenHash = tokenHash;
        meta.officerId = officer.id;
        meta.isAdmin = session.is_admin === 1;
        clearTimeout(authTimer);
        ws.send(JSON.stringify({ type: 'auth:ok', officerId: officer.id } satisfies WsMessage));
      } else if (parsed.type === 'ping') {
        ws.send(JSON.stringify({ type: 'pong' }));
      }
    } catch {
      // Ignore malformed client frames
    }
  });

  ws.on('close', () => {
    clearTimeout(authTimer);
    clients.delete(meta);
  });
});

// ---------- Rate Limiting ----------

const failedAttempts = new Map<string, { count: number; resetAt: number }>();

function checkRateLimit(key: string, maxAttempts: number, windowMs: number): boolean {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(key, { count: 0, resetAt: now + windowMs });
    return true;
  }
  return entry.count < maxAttempts;
}

function recordFailedAttempt(key: string, windowMs: number) {
  const now = Date.now();
  const entry = failedAttempts.get(key);
  if (!entry || now > entry.resetAt) {
    failedAttempts.set(key, { count: 1, resetAt: now + windowMs });
  } else {
    entry.count += 1;
  }
}

function clearRateLimit(key: string) {
  failedAttempts.delete(key);
}

// ---------- Auth & RBAC Middleware ----------

interface AuthedRequest extends Request {
  tokenHash?: string;
  officer?: Officer;
  isAdmin?: boolean;
  permissions?: RankPermissions;
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يجب تسجيل الدخول للوصول إلى هذا المورد.' });
    return;
  }
  const token = authHeader.slice(7).trim();
  if (!token) {
    res.status(401).json({ error: 'رمز الجلسة مفقود.' });
    return;
  }
  const tokenHash = hashToken(token);
  const session = db
    .prepare('SELECT officer_id, is_admin, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash) as { officer_id: number; is_admin: number; expires_at: string } | undefined;

  if (!session || new Date(session.expires_at).getTime() <= Date.now()) {
    if (session) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    }
    res.status(401).json({ error: 'انتهت صلاحية الجلسة، يرجى إعادة تسجيل الدخول.' });
    return;
  }

  const settings = getSettings();
  const officer = getOfficerById(session.officer_id, settings);
  if (!officer || !officer.isActive || !officer.effectivePermissions) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    res.status(403).json({ error: 'تم فصل هذا الحساب أو إيقافه من القطاع.' });
    return;
  }

  req.tokenHash = tokenHash;
  req.officer = officer;
  req.isAdmin = session.is_admin === 1;
  req.permissions = officer.effectivePermissions;
  next();
}

function hasPermission(req: AuthedRequest, perm: keyof RankPermissions): boolean {
  if (req.isAdmin) return true;
  return Boolean(req.permissions?.[perm]);
}

function requirePermission(perm: keyof RankPermissions, message: string) {
  return (req: AuthedRequest, res: Response, next: NextFunction) => {
    if (!hasPermission(req, perm)) {
      res.status(403).json({ error: message });
      return;
    }
    next();
  };
}

function requireRecruitmentAccess(req: AuthedRequest, res: Response, next: NextFunction) {
  const settings = getSettings();
  const officer = req.officer!;
  const allowedByRank = officer.rankLevel >= settings.recruitmentMinRankLevel;
  const allowedByOverride = officer.permissionOverrides?.canAccessRecruitment === true;
  if (req.isAdmin || (allowedByRank && req.permissions?.canAccessRecruitment) || allowedByOverride) {
    next();
    return;
  }
  res.status(403).json({
    error: 'غير مصرح لك بالدخول إلى قسم التوظيف والفصل. هذا القسم مخصص للرتب الأعلى من رتبة رائد فقط.',
  });
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction) {
  if (!req.isAdmin) {
    res.status(403).json({ error: 'صلاحية مسؤول البرنامج مطلوبة لإتمام هذا الإجراء.' });
    return;
  }
  next();
}

// ---------- Validation Schemas ----------

const loginSchema = z.object({
  name: z.string().trim().min(2, 'يرجى إدخال الاسم العسكري').max(80),
  code: z.string().trim().min(2, 'يرجى إدخال الكود العسكري').max(40),
});

const createReportSchema = z.object({
  type: z.enum(['distress', 'robbery', 'shooting']),
  locationName: z.string().trim().min(2, 'يرجى تحديد موقع البلاغ').max(120),
  description: z.string().trim().max(500).optional().default(''),
  x: z.number().finite().min(0).max(1000),
  y: z.number().finite().min(0).max(1000),
});

const hireSchema = z.object({
  name: z.string().trim().min(2, 'الاسم العسكري مطلوب').max(80),
  code: z.string().trim().min(2, 'الكود العسكري مطلوب').max(40),
  rankId: z.number().int().positive(),
  notes: z.string().trim().max(300).optional().default(''),
});

const editOfficerSchema = z.object({
  name: z.string().trim().min(2).max(80).optional(),
  code: z.string().trim().min(2).max(40).optional(),
  rankId: z.number().int().positive().optional(),
  notes: z.string().trim().max(300).optional(),
  isActive: z.boolean().optional(),
});

const permissionsShape = z.object({
  canViewDashboard: z.boolean(),
  canViewOfficers: z.boolean(),
  canToggleDuty: z.boolean(),
  canToggleOtherDuty: z.boolean(),
  canViewMap: z.boolean(),
  canCreateReport: z.boolean(),
  canClaimReport: z.boolean(),
  canCloseReport: z.boolean(),
  canAccessRecruitment: z.boolean(),
  canHire: z.boolean(),
  canPromote: z.boolean(),
  canDemote: z.boolean(),
  canEditOfficer: z.boolean(),
  canDismiss: z.boolean(),
});

// ---------- Public Routes ----------

app.get('/api/public-config', (_req, res) => {
  const settings = getSettings();
  res.json({
    departmentName: settings.departmentName,
    officialSubtitle: settings.officialSubtitle,
    welcomeDurationMs: settings.welcomeDurationMs,
  });
});

// ---------- Auth Routes ----------

app.post('/api/auth/login', (req, res) => {
  const ipKey = `login:${req.ip ?? 'unknown'}`;
  if (!checkRateLimit(ipKey, 15, 60_000)) {
    res.status(429).json({ error: 'تم تجاوز عدد المحاولات المسموح بها، يرجى الانتظار دقيقة.' });
    return;
  }

  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'بيانات غير صالحة' });
    return;
  }

  const { name, code } = parsed.data;
  const row = db
    .prepare(
      'SELECT id, is_active FROM officers WHERE LOWER(TRIM(name)) = LOWER(TRIM(?)) AND LOWER(TRIM(code)) = LOWER(TRIM(?))'
    )
    .get(name, code) as { id: number; is_active: number } | undefined;

  if (!row) {
    recordFailedAttempt(ipKey, 60_000);
    res.status(401).json({ error: 'الاسم العسكري أو الكود العسكري غير صحيح.' });
    return;
  }

  if (row.is_active !== 1) {
    res.status(403).json({ error: 'تم فصل هذا الحساب من قطاع LSPD-LD ولا يمكنه تسجيل الدخول.' });
    return;
  }

  clearRateLimit(ipKey);

  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 12).toISOString();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);

  db.prepare('INSERT INTO sessions (token_hash, officer_id, is_admin, created_at, expires_at) VALUES (?, ?, 0, ?, ?)').run(
    tokenHash,
    row.id,
    now,
    expiresAt
  );

  db.prepare('UPDATE officers SET is_online = 1, last_login_at = ?, updated_at = ? WHERE id = ?').run(
    now,
    now,
    row.id
  );

  const settings = getSettings();
  const officer = getOfficerById(row.id, settings)!;

  const audit = addAuditLog({
    category: 'auth',
    action: 'تسجيل دخول',
    actorName: officer.name,
    actorCode: officer.code,
    target: officer.name,
    details: `تسجيل دخول ناجح برتبة ${officer.rankName}`,
  });

  broadcast({ type: 'officer:updated', officer });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({
    token,
    session: {
      officer,
      isAdmin: false,
      permissions: officer.effectivePermissions!,
      recruitmentMinRankLevel: settings.recruitmentMinRankLevel,
    },
  });
});

app.post('/api/auth/logout', requireAuth, (req: AuthedRequest, res) => {
  const officer = req.officer!;
  const now = new Date().toISOString();

  db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.tokenHash!);

  // Check if officer still has any other active session
  const remaining = (
    db.prepare('SELECT COUNT(*) as c FROM sessions WHERE officer_id = ?').get(officer.id) as { c: number }
  ).c;
  if (remaining === 0) {
    db.prepare('UPDATE officers SET is_online = 0, updated_at = ? WHERE id = ?').run(now, officer.id);
  }

  const updatedOfficer = getOfficerById(officer.id, getSettings())!;
  const audit = addAuditLog({
    category: 'auth',
    action: 'تسجيل خروج',
    actorName: officer.name,
    actorCode: officer.code,
    target: officer.name,
    details: 'تسجيل خروج آمن من النظام',
  });

  broadcast({ type: 'officer:updated', officer: updatedOfficer });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ ok: true });
});

app.get('/api/bootstrap', requireAuth, (req: AuthedRequest, res) => {
  const settings = getSettings();
  const officer = getOfficerById(req.officer!.id, settings)!;
  const ranks = getAllRanks();
  const officers = hasPermission(req, 'canViewOfficers') ? getAllOfficers(false, settings) : [officer];
  const reports = hasPermission(req, 'canViewMap') ? getAllReports() : [];

  res.json({
    session: {
      officer,
      isAdmin: Boolean(req.isAdmin),
      permissions: req.isAdmin
        ? Object.fromEntries(Object.keys(officer.effectivePermissions!).map((k) => [k, true]))
        : officer.effectivePermissions!,
      recruitmentMinRankLevel: settings.recruitmentMinRankLevel,
    },
    settings,
    ranks,
    officers,
    reports,
  });
});

// ---------- Officers & Duty Status ----------

app.get(
  '/api/officers',
  requireAuth,
  requirePermission('canViewOfficers', 'لا تملك صلاحية عرض قائمة العساكر.'),
  (_req, res) => {
    const settings = getSettings();
    res.json({ officers: getAllOfficers(false, settings) });
  }
);

app.post('/api/officers/:id/duty', requireAuth, (req: AuthedRequest, res) => {
  const targetId = Number(req.params.id);
  if (!Number.isInteger(targetId) || targetId <= 0) {
    res.status(400).json({ error: 'معرّف العسكري غير صالح.' });
    return;
  }

  const parsed = z.object({ isOnline: z.boolean() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'يرجى تحديد الحالة المطلوبة.' });
    return;
  }

  const actor = req.officer!;
  const isSelf = actor.id === targetId;

  if (isSelf && !hasPermission(req, 'canToggleDuty')) {
    res.status(403).json({ error: 'لا تملك صلاحية تغيير حالة الاتصال الخاصة بك.' });
    return;
  }
  if (!isSelf && !hasPermission(req, 'canToggleOtherDuty')) {
    res.status(403).json({
      error: 'تغيير حالة دخول وخروج العساكر الآخرين يتطلب صلاحية إشرافية (رئيس رقباء فأعلى) أو مسؤول البرنامج.',
    });
    return;
  }

  const target = getOfficerById(targetId);
  if (!target || !target.isActive) {
    res.status(404).json({ error: 'العسكري غير موجود أو مفصول من القطاع.' });
    return;
  }

  const now = new Date().toISOString();
  db.prepare('UPDATE officers SET is_online = ?, last_login_at = CASE WHEN ? = 1 THEN ? ELSE last_login_at END, updated_at = ? WHERE id = ?').run(
    parsed.data.isOnline ? 1 : 0,
    parsed.data.isOnline ? 1 : 0,
    now,
    now,
    targetId
  );

  const updated = getOfficerById(targetId, getSettings())!;
  const audit = addAuditLog({
    category: 'duty',
    action: parsed.data.isOnline ? 'تسجيل دخول عسكري' : 'تسجيل خروج عسكري',
    actorName: actor.name,
    actorCode: actor.code,
    isAdminAction: Boolean(req.isAdmin),
    target: `${updated.name} (${updated.code})`,
    details: parsed.data.isOnline ? 'تم تحويل الحالة إلى متصل' : 'تم تحويل الحالة إلى غير متصل',
  });

  broadcast({ type: 'officer:updated', officer: updated });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ officer: updated });
});

// ---------- Reports & GTA V Map ----------

app.get(
  '/api/reports',
  requireAuth,
  requirePermission('canViewMap', 'لا تملك صلاحية عرض خريطة البلاغات.'),
  (_req, res) => {
    res.json({ reports: getAllReports() });
  }
);

app.post(
  '/api/reports',
  requireAuth,
  requirePermission('canCreateReport', 'لا تملك صلاحية إرسال البلاغات.'),
  (req: AuthedRequest, res) => {
    const parsed = createReportSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'بيانات البلاغ غير صالحة.' });
      return;
    }

    const actor = req.officer!;
    const now = new Date().toISOString();
    const { type, locationName, description, x, y } = parsed.data;

    const info = db
      .prepare(`
        INSERT INTO reports (type, location_name, description, x, y, status, created_by_id, created_by_name, created_by_code, created_at)
        VALUES (?, ?, ?, ?, ?, 'open', ?, ?, ?, ?)
      `)
      .run(type, locationName, description, x, y, actor.id, actor.name, actor.code, now);

    const report = getReportById(Number(info.lastInsertRowid))!;
    const typeAr = type === 'distress' ? 'استغاثة' : type === 'robbery' ? 'سرقة' : 'إطلاق نار';
    const audit = addAuditLog({
      category: 'reports',
      action: 'إنشاء بلاغ جديد',
      actorName: actor.name,
      actorCode: actor.code,
      target: `بلاغ ${typeAr} #${report.id}`,
      details: `${locationName}${description ? ` — ${description}` : ''}`,
    });

    broadcast({ type: 'report:created', report });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.status(201).json({ report });
  }
);

app.post(
  '/api/reports/:id/claim',
  requireAuth,
  requirePermission('canClaimReport', 'لا تملك صلاحية استلام البلاغات.'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = getReportById(id);
    if (!existing) {
      res.status(404).json({ error: 'البلاغ غير موجود.' });
      return;
    }
    if (existing.status === 'closed') {
      res.status(409).json({ error: 'لا يمكن استلام بلاغ مغلق.' });
      return;
    }

    const actor = req.officer!;
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE reports
      SET status = 'claimed', claimed_by_id = ?, claimed_by_name = ?, claimed_by_code = ?, claimed_at = ?
      WHERE id = ?
    `).run(actor.id, actor.name, actor.code, now, id);

    const report = getReportById(id)!;
    const audit = addAuditLog({
      category: 'reports',
      action: 'استلام بلاغ',
      actorName: actor.name,
      actorCode: actor.code,
      target: `بلاغ #${id}`,
      details: `تم استلام البلاغ في موقع: ${report.locationName}`,
    });

    broadcast({ type: 'report:updated', report });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.json({ report });
  }
);

app.post(
  '/api/reports/:id/close',
  requireAuth,
  requirePermission('canCloseReport', 'لا تملك صلاحية إغلاق البلاغات.'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const existing = getReportById(id);
    if (!existing) {
      res.status(404).json({ error: 'البلاغ غير موجود.' });
      return;
    }
    if (existing.status === 'closed') {
      res.json({ report: existing });
      return;
    }

    const actor = req.officer!;
    const now = new Date().toISOString();
    db.prepare(`
      UPDATE reports
      SET status = 'closed', closed_by_name = ?, closed_at = ?
      WHERE id = ?
    `).run(actor.name, now, id);

    const report = getReportById(id)!;
    const audit = addAuditLog({
      category: 'reports',
      action: 'إغلاق بلاغ',
      actorName: actor.name,
      actorCode: actor.code,
      isAdminAction: Boolean(req.isAdmin),
      target: `بلاغ #${id}`,
      details: `تم إغلاق البلاغ في موقع: ${report.locationName}`,
    });

    broadcast({ type: 'report:updated', report });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.json({ report });
  }
);

app.delete('/api/reports/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = getReportById(id);
  if (!existing) {
    res.status(404).json({ error: 'البلاغ غير موجود.' });
    return;
  }

  db.prepare('DELETE FROM reports WHERE id = ?').run(id);
  const actor = req.officer!;
  const audit = addAuditLog({
    category: 'admin',
    action: 'حذف بلاغ',
    actorName: actor.name,
    actorCode: actor.code,
    isAdminAction: true,
    target: `بلاغ #${id}`,
    details: `حذف نهائي لبلاغ في موقع: ${existing.locationName}`,
  });

  broadcast({ type: 'report:deleted', reportId: id });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ ok: true, id });
});

// ---------- Recruitment & Dismissal (STRICTLY > رائد OR Admin) ----------

app.get('/api/recruitment/overview', requireAuth, requireRecruitmentAccess, (_req, res) => {
  const settings = getSettings();
  res.json({
    officers: getAllOfficers(true, settings),
    ranks: getAllRanks(),
    logs: getPersonnelLogs(150),
    minRankLevel: settings.recruitmentMinRankLevel,
  });
});

app.post(
  '/api/recruitment/hire',
  requireAuth,
  requireRecruitmentAccess,
  requirePermission('canHire', 'لا تملك صلاحية توظيف عساكر جدد.'),
  (req: AuthedRequest, res) => {
    const parsed = hireSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'بيانات التوظيف غير صالحة.' });
      return;
    }

    const { name, code, rankId, notes } = parsed.data;
    const rank = db.prepare('SELECT id, name, level FROM ranks WHERE id = ?').get(rankId) as
      | { id: number; name: string; level: number }
      | undefined;
    if (!rank) {
      res.status(400).json({ error: 'الرتبة المحددة غير موجودة.' });
      return;
    }

    const actor = req.officer!;
    if (!req.isAdmin && rank.level > actor.rankLevel) {
      res.status(403).json({ error: 'لا يمكنك توظيف عسكري برتبة أعلى من رتبتك الحالية.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM officers WHERE LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?)')
      .get(name, code);
    if (dup) {
      res.status(409).json({ error: 'يوجد عسكري مسجل بالفعل بنفس الاسم أو الكود العسكري.' });
      return;
    }

    const now = new Date().toISOString();
    const info = db
      .prepare(`
        INSERT INTO officers (name, code, rank_id, is_online, is_active, created_at, updated_at, notes)
        VALUES (?, ?, ?, 0, 1, ?, ?, ?)
      `)
      .run(name, code.toUpperCase(), rank.id, now, now, notes);

    const newOfficer = getOfficerById(Number(info.lastInsertRowid), getSettings())!;
    const pLog = addPersonnelLog({
      action: 'hire',
      officerId: newOfficer.id,
      officerName: newOfficer.name,
      officerCode: newOfficer.code,
      previousRank: null,
      newRank: newOfficer.rankName,
      performedByName: actor.name,
      performedByCode: actor.code,
      details: notes || `تم توظيف ${newOfficer.name} برتبة ${newOfficer.rankName}`,
    });
    const audit = addAuditLog({
      category: 'recruitment',
      action: 'توظيف عسكري جديد',
      actorName: actor.name,
      actorCode: actor.code,
      isAdminAction: Boolean(req.isAdmin),
      target: `${newOfficer.name} (${newOfficer.code})`,
      details: `برتبة ${newOfficer.rankName}`,
    });

    broadcast({ type: 'officer:updated', officer: newOfficer });
    broadcast({ type: 'logs:personnel', log: pLog });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.status(201).json({ officer: newOfficer, log: pLog });
  }
);

app.post(
  '/api/recruitment/:id/promote',
  requireAuth,
  requireRecruitmentAccess,
  requirePermission('canPromote', 'لا تملك صلاحية ترقية العساكر.'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const target = getOfficerById(id);
    if (!target || !target.isActive) {
      res.status(404).json({ error: 'العسكري غير موجود أو مفصول.' });
      return;
    }

    const bodyRankId = z.object({ rankId: z.number().int().positive().optional(), reason: z.string().trim().max(250).optional() }).safeParse(req.body ?? {});
    const ranks = getAllRanks();
    let nextRank = bodyRankId.success && bodyRankId.data.rankId
      ? ranks.find((r) => r.id === bodyRankId.data.rankId)
      : ranks.find((r) => r.level > target.rankLevel);

    if (!nextRank || nextRank.level <= target.rankLevel) {
      res.status(400).json({ error: 'لا توجد رتبة أعلى متاحة للترقية.' });
      return;
    }

    const actor = req.officer!;
    if (!req.isAdmin && nextRank.level > actor.rankLevel) {
      res.status(403).json({ error: 'لا يمكنك الترقية إلى رتبة أعلى من رتبتك.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE officers SET rank_id = ?, updated_at = ? WHERE id = ?').run(nextRank.id, now, id);
    const updated = getOfficerById(id, getSettings())!;

    const reason = (bodyRankId.success && bodyRankId.data.reason) || `ترقية من ${target.rankName} إلى ${updated.rankName}`;
    const pLog = addPersonnelLog({
      action: 'promote',
      officerId: id,
      officerName: updated.name,
      officerCode: updated.code,
      previousRank: target.rankName,
      newRank: updated.rankName,
      performedByName: actor.name,
      performedByCode: actor.code,
      details: reason,
    });
    const audit = addAuditLog({
      category: 'recruitment',
      action: 'ترقية عسكري',
      actorName: actor.name,
      actorCode: actor.code,
      isAdminAction: Boolean(req.isAdmin),
      target: `${updated.name} (${updated.code})`,
      details: `${target.rankName} ← ${updated.rankName}`,
    });

    broadcast({ type: 'officer:updated', officer: updated });
    broadcast({ type: 'logs:personnel', log: pLog });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.json({ officer: updated, log: pLog });
  }
);

app.post(
  '/api/recruitment/:id/demote',
  requireAuth,
  requireRecruitmentAccess,
  requirePermission('canDemote', 'لا تملك صلاحية تخفيض رتب العساكر.'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const target = getOfficerById(id);
    if (!target || !target.isActive) {
      res.status(404).json({ error: 'العسكري غير موجود أو مفصول.' });
      return;
    }

    const actor = req.officer!;
    if (!req.isAdmin && target.rankLevel > actor.rankLevel) {
      res.status(403).json({ error: 'لا يمكنك تخفيض رتبة عسكري أعلى منك رتبة.' });
      return;
    }

    const bodyParse = z.object({ rankId: z.number().int().positive().optional(), reason: z.string().trim().max(250).optional() }).safeParse(req.body ?? {});
    const ranks = getAllRanks();
    const prevRank = bodyParse.success && bodyParse.data.rankId
      ? ranks.find((r) => r.id === bodyParse.data.rankId)
      : [...ranks].reverse().find((r) => r.level < target.rankLevel);

    if (!prevRank || prevRank.level >= target.rankLevel) {
      res.status(400).json({ error: 'لا توجد رتبة أدنى متاحة للتخفيض.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare('UPDATE officers SET rank_id = ?, updated_at = ? WHERE id = ?').run(prevRank.id, now, id);
    const updated = getOfficerById(id, getSettings())!;

    const reason = (bodyParse.success && bodyParse.data.reason) || `تخفيض رتبة من ${target.rankName} إلى ${updated.rankName}`;
    const pLog = addPersonnelLog({
      action: 'demote',
      officerId: id,
      officerName: updated.name,
      officerCode: updated.code,
      previousRank: target.rankName,
      newRank: updated.rankName,
      performedByName: actor.name,
      performedByCode: actor.code,
      details: reason,
    });
    const audit = addAuditLog({
      category: 'recruitment',
      action: 'تخفيض رتبة عسكري',
      actorName: actor.name,
      actorCode: actor.code,
      isAdminAction: Boolean(req.isAdmin),
      target: `${updated.name} (${updated.code})`,
      details: `${target.rankName} ← ${updated.rankName}`,
    });

    broadcast({ type: 'officer:updated', officer: updated });
    broadcast({ type: 'logs:personnel', log: pLog });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.json({ officer: updated, log: pLog });
  }
);

app.patch(
  '/api/recruitment/:id',
  requireAuth,
  requireRecruitmentAccess,
  requirePermission('canEditOfficer', 'لا تملك صلاحية تعديل بيانات العساكر.'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const target = getOfficerById(id);
    if (!target) {
      res.status(404).json({ error: 'العسكري غير موجود.' });
      return;
    }

    const parsed = editOfficerSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: parsed.error.issues[0]?.message ?? 'بيانات التعديل غير صالحة.' });
      return;
    }

    const actor = req.officer!;
    if (!req.isAdmin && target.rankLevel > actor.rankLevel) {
      res.status(403).json({ error: 'لا يمكنك تعديل بيانات عسكري أعلى منك رتبة.' });
      return;
    }

    const newName = parsed.data.name ?? target.name;
    const newCode = parsed.data.code ? parsed.data.code.toUpperCase() : target.code;
    const newRankId = parsed.data.rankId ?? target.rankId;
    const newNotes = parsed.data.notes ?? target.notes;
    const newIsActive = typeof parsed.data.isActive === 'boolean' ? (parsed.data.isActive ? 1 : 0) : (target.isActive ? 1 : 0);

    const rank = db.prepare('SELECT id, name, level FROM ranks WHERE id = ?').get(newRankId) as
      | { id: number; name: string; level: number }
      | undefined;
    if (!rank) {
      res.status(400).json({ error: 'الرتبة المحددة غير موجودة.' });
      return;
    }
    if (!req.isAdmin && rank.level > actor.rankLevel) {
      res.status(403).json({ error: 'لا يمكنك منح رتبة أعلى من رتبتك.' });
      return;
    }

    const dup = db
      .prepare('SELECT id FROM officers WHERE id != ? AND (LOWER(name) = LOWER(?) OR LOWER(code) = LOWER(?))')
      .get(id, newName, newCode);
    if (dup) {
      res.status(409).json({ error: 'الاسم أو الكود العسكري مستخدم بالفعل لعسكري آخر.' });
      return;
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE officers SET name = ?, code = ?, rank_id = ?, notes = ?, is_active = ?, updated_at = ?
      WHERE id = ?
    `).run(newName, newCode, newRankId, newNotes, newIsActive, now, id);

    if (newIsActive === 0) {
      db.prepare('DELETE FROM sessions WHERE officer_id = ?').run(id);
      db.prepare('UPDATE officers SET is_online = 0 WHERE id = ?').run(id);
      revokeOfficerSockets(id, 'تم إيقاف حسابك أو فصلك من القطاع.');
    }

    const updated = getOfficerById(id, getSettings())!;
    const changes: string[] = [];
    if (newName !== target.name) changes.push(`الاسم: ${target.name} ← ${newName}`);
    if (newCode !== target.code) changes.push(`الكود: ${target.code} ← ${newCode}`);
    if (rank.id !== target.rankId) changes.push(`الرتبة: ${target.rankName} ← ${rank.name}`);
    if (newNotes !== target.notes) changes.push('تم تحديث الملاحظات');
    if (changes.length === 0) changes.push('تحديث بيانات الملف العسكري');

    const pLog = addPersonnelLog({
      action: 'edit',
      officerId: id,
      officerName: updated.name,
      officerCode: updated.code,
      previousRank: target.rankName,
      newRank: updated.rankName,
      performedByName: actor.name,
      performedByCode: actor.code,
      details: changes.join(' · '),
    });
    const audit = addAuditLog({
      category: req.isAdmin ? 'admin' : 'recruitment',
      action: 'تعديل بيانات عسكري',
      actorName: actor.name,
      actorCode: actor.code,
      isAdminAction: Boolean(req.isAdmin),
      target: `${updated.name} (${updated.code})`,
      details: changes.join(' · '),
    });

    broadcast({ type: 'officer:updated', officer: updated });
    broadcast({ type: 'logs:personnel', log: pLog });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.json({ officer: updated, log: pLog });
  }
);

app.post(
  '/api/recruitment/:id/dismiss',
  requireAuth,
  requireRecruitmentAccess,
  requirePermission('canDismiss', 'لا تملك صلاحية فصل العساكر.'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const actor = req.officer!;
    if (id === actor.id && !req.isAdmin) {
      res.status(400).json({ error: 'لا يمكنك فصل حسابك بنفسك.' });
      return;
    }

    const target = getOfficerById(id);
    if (!target) {
      res.status(404).json({ error: 'العسكري غير موجود.' });
      return;
    }
    if (!req.isAdmin && target.rankLevel >= actor.rankLevel) {
      res.status(403).json({ error: 'لا يمكنك فصل عسكري بنفس رتبتك أو أعلى منك.' });
      return;
    }

    const reasonParse = z.object({ reason: z.string().trim().max(250).optional() }).safeParse(req.body ?? {});
    const reason = (reasonParse.success && reasonParse.data.reason) || 'فصل إداري من قطاع LSPD-LD';

    const now = new Date().toISOString();
    db.prepare('UPDATE officers SET is_active = 0, is_online = 0, updated_at = ? WHERE id = ?').run(now, id);
    db.prepare('DELETE FROM sessions WHERE officer_id = ?').run(id);
    revokeOfficerSockets(id, 'تم فصلك من قطاع LSPD-LD.');

    const updated = getOfficerById(id, getSettings())!;
    const pLog = addPersonnelLog({
      action: 'dismiss',
      officerId: id,
      officerName: updated.name,
      officerCode: updated.code,
      previousRank: target.rankName,
      newRank: 'مفصول',
      performedByName: actor.name,
      performedByCode: actor.code,
      details: reason,
    });
    const audit = addAuditLog({
      category: req.isAdmin ? 'admin' : 'recruitment',
      action: 'فصل عسكري',
      actorName: actor.name,
      actorCode: actor.code,
      isAdminAction: Boolean(req.isAdmin),
      target: `${updated.name} (${updated.code})`,
      details: reason,
    });

    broadcast({ type: 'officer:updated', officer: updated });
    broadcast({ type: 'logs:personnel', log: pLog });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.json({ officer: updated, log: pLog });
  }
);

app.post(
  '/api/recruitment/:id/restore',
  requireAuth,
  requireRecruitmentAccess,
  requirePermission('canHire', 'لا تملك صلاحية إعادة توظيف العساكر.'),
  (req: AuthedRequest, res) => {
    const id = Number(req.params.id);
    const target = getOfficerById(id);
    if (!target) {
      res.status(404).json({ error: 'العسكري غير موجود.' });
      return;
    }

    const actor = req.officer!;
    const now = new Date().toISOString();
    db.prepare('UPDATE officers SET is_active = 1, updated_at = ? WHERE id = ?').run(now, id);
    const updated = getOfficerById(id, getSettings())!;

    const pLog = addPersonnelLog({
      action: 'restore',
      officerId: id,
      officerName: updated.name,
      officerCode: updated.code,
      previousRank: 'مفصول',
      newRank: updated.rankName,
      performedByName: actor.name,
      performedByCode: actor.code,
      details: 'إعادة تفعيل الخدمة في القطاع',
    });
    const audit = addAuditLog({
      category: req.isAdmin ? 'admin' : 'recruitment',
      action: 'إعادة عسكري للخدمة',
      actorName: actor.name,
      actorCode: actor.code,
      isAdminAction: Boolean(req.isAdmin),
      target: `${updated.name} (${updated.code})`,
      details: `أُعيد برتبة ${updated.rankName}`,
    });

    broadcast({ type: 'officer:updated', officer: updated });
    broadcast({ type: 'logs:personnel', log: pLog });
    broadcast({ type: 'logs:audit', log: audit }, true);

    res.json({ officer: updated, log: pLog });
  }
);

// ---------- Program Admin Panel (Secret PIN Verified Server-Side) ----------

app.post('/api/admin/standalone-unlock', (req, res) => {
  const rateKey = `admin-standalone:${req.ip ?? 'unknown'}`;
  if (!checkRateLimit(rateKey, 5, 60_000)) {
    res.status(429).json({ error: 'تم حظر محاولات الدخول مؤقتاً لكثرة المحاولات الخاطئة. انتظر دقيقة.' });
    return;
  }

  const parsed = z.object({ pin: z.string().trim().min(1, 'يرجى إدخال الرمز السري').max(40) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'الرمز السري غير صالح.' });
    return;
  }

  if (!verifyAdminPin(parsed.data.pin)) {
    recordFailedAttempt(rateKey, 60_000);
    addAuditLog({
      category: 'security',
      action: 'محاولة فاشلة لدخول لوحة المسؤول المباشر',
      actorName: 'دخول مباشر',
      actorCode: 'ADMIN-PIN',
      target: 'لوحة مسؤول البرنامج',
      details: 'إدخال رمز سري غير صحيح من شاشة الآيباد',
    });
    res.status(403).json({ error: 'الرمز السري غير صحيح. تم رفض الدخول من جهة الخادم.' });
    return;
  }

  const topOfficerRow = db
    .prepare(
      `SELECT o.id FROM officers o
       JOIN ranks r ON r.id = o.rank_id
       WHERE o.is_active = 1
       ORDER BY r.level DESC, o.id ASC
       LIMIT 1`
    )
    .get() as { id: number } | undefined;

  if (!topOfficerRow) {
    res.status(500).json({ error: 'لا يوجد حساب عسكري نشط لربط جلسة المسؤول.' });
    return;
  }

  clearRateLimit(rateKey);
  const now = new Date().toISOString();
  const expiresAt = new Date(Date.now() + 1000 * 60 * 60 * 12).toISOString();
  const token = crypto.randomBytes(32).toString('base64url');
  const tokenHash = hashToken(token);

  db.prepare('INSERT INTO sessions (token_hash, officer_id, is_admin, created_at, expires_at) VALUES (?, ?, 1, ?, ?)').run(
    tokenHash,
    topOfficerRow.id,
    now,
    expiresAt
  );

  const settings = getSettings();
  const officer = getOfficerById(topOfficerRow.id, settings)!;
  const audit = addAuditLog({
    category: 'admin',
    action: 'تفعيل وضع مسؤول البرنامج (مباشر)',
    actorName: 'مسؤول البرنامج',
    actorCode: 'ADMIN',
    isAdminAction: true,
    target: 'لوحة التحكم الكاملة',
    details: 'دخول مباشر من شاشة الآيباد عبر الرمز السري',
  });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({
    token,
    session: {
      officer,
      isAdmin: true,
      permissions: Object.fromEntries(Object.keys(officer.effectivePermissions!).map((k) => [k, true])),
      recruitmentMinRankLevel: settings.recruitmentMinRankLevel,
    },
  });
});

app.post('/api/admin/unlock', requireAuth, (req: AuthedRequest, res) => {
  const rateKey = `admin:${req.ip ?? 'unknown'}:${req.officer!.id}`;
  if (!checkRateLimit(rateKey, 5, 60_000)) {
    res.status(429).json({ error: 'تم حظر محاولات الدخول مؤقتاً لكثرة المحاولات الخاطئة. انتظر دقيقة.' });
    return;
  }

  const parsed = z.object({ pin: z.string().trim().min(1, 'يرجى إدخال الرمز السري').max(40) }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'الرمز السري غير صالح.' });
    return;
  }

  if (!verifyAdminPin(parsed.data.pin)) {
    recordFailedAttempt(rateKey, 60_000);
    addAuditLog({
      category: 'security',
      action: 'محاولة فاشلة لدخول لوحة المسؤول',
      actorName: req.officer!.name,
      actorCode: req.officer!.code,
      target: 'لوحة مسؤول البرنامج',
      details: 'إدخال رمز سري غير صحيح',
    });
    res.status(403).json({ error: 'الرمز السري غير صحيح. تم رفض الدخول من جهة الخادم.' });
    return;
  }

  clearRateLimit(rateKey);
  db.prepare('UPDATE sessions SET is_admin = 1 WHERE token_hash = ?').run(req.tokenHash!);
  updateSocketAdminFlag(req.tokenHash!, true);

  const actor = req.officer!;
  const audit = addAuditLog({
    category: 'admin',
    action: 'تفعيل وضع مسؤول البرنامج',
    actorName: actor.name,
    actorCode: actor.code,
    isAdminAction: true,
    target: 'لوحة التحكم الكاملة',
    details: 'تم التحقق من الرمز السري بنجاح وفتح الصلاحيات الكاملة',
  });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ ok: true, isAdmin: true });
});

app.post('/api/admin/lock', requireAuth, (req: AuthedRequest, res) => {
  const shouldRevoke = Boolean(req.body && typeof req.body === 'object' && req.body.revoke === true);
  if (shouldRevoke) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(req.tokenHash!);
  } else {
    db.prepare('UPDATE sessions SET is_admin = 0 WHERE token_hash = ?').run(req.tokenHash!);
  }
  updateSocketAdminFlag(req.tokenHash!, false);
  res.json({ ok: true, isAdmin: false });
});

app.get('/api/admin/overview', requireAuth, requireAdmin, (_req, res) => {
  const settings = getSettings();
  const activeSessionsCount = (
    db.prepare('SELECT COUNT(*) as c FROM sessions WHERE expires_at > ?').get(new Date().toISOString()) as {
      c: number;
    }
  ).c;

  res.json({
    officers: getAllOfficers(true, settings),
    ranks: getAllRanks(),
    reports: getAllReports(),
    settings,
    personnelLogs: getPersonnelLogs(200),
    auditLogs: getAuditLogs(300),
    activeSessionsCount,
  });
});

app.patch('/api/admin/officers/:id/permissions', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const target = getOfficerById(id);
  if (!target) {
    res.status(404).json({ error: 'العسكري غير موجود.' });
    return;
  }

  const parsed = z.object({ overrides: permissionsShape.partial().nullable() }).safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات الصلاحيات غير صالحة.' });
    return;
  }

  const json = parsed.data.overrides ? JSON.stringify(parsed.data.overrides) : null;
  db.prepare('UPDATE officers SET permission_overrides_json = ?, updated_at = ? WHERE id = ?').run(
    json,
    new Date().toISOString(),
    id
  );

  const updated = getOfficerById(id, getSettings())!;
  const actor = req.officer!;
  const pLog = addPersonnelLog({
    action: 'permissions',
    officerId: id,
    officerName: updated.name,
    officerCode: updated.code,
    previousRank: target.rankName,
    newRank: updated.rankName,
    performedByName: actor.name,
    performedByCode: actor.code,
    details: parsed.data.overrides ? 'تحديث صلاحيات مخصصة للمستخدم' : 'إعادة تعيين الصلاحيات للافتراضي حسب الرتبة',
  });
  const audit = addAuditLog({
    category: 'admin',
    action: 'تعديل صلاحيات مستخدم',
    actorName: actor.name,
    actorCode: actor.code,
    isAdminAction: true,
    target: `${updated.name} (${updated.code})`,
    details: pLog.details,
  });

  broadcast({ type: 'officer:updated', officer: updated });
  broadcast({ type: 'logs:personnel', log: pLog });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ officer: updated });
});

app.post('/api/admin/officers/:id/force-logout', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const target = getOfficerById(id);
  if (!target) {
    res.status(404).json({ error: 'العسكري غير موجود.' });
    return;
  }
  db.prepare('DELETE FROM sessions WHERE officer_id = ?').run(id);
  db.prepare('UPDATE officers SET is_online = 0, updated_at = ? WHERE id = ?').run(new Date().toISOString(), id);
  revokeOfficerSockets(id, 'تم إنهاء جلستك من قِبل مسؤول البرنامج.');

  const updated = getOfficerById(id, getSettings())!;
  const audit = addAuditLog({
    category: 'admin',
    action: 'إنهاء جلسة قسري',
    actorName: req.officer!.name,
    actorCode: req.officer!.code,
    isAdminAction: true,
    target: `${updated.name} (${updated.code})`,
    details: 'تم إخراج الحساب وإنهاء جميع جلساته النشطة',
  });

  broadcast({ type: 'officer:updated', officer: updated });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ officer: updated });
});

app.delete('/api/admin/officers/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  if (id === req.officer!.id) {
    res.status(400).json({ error: 'لا يمكنك حذف حسابك النشط حالياً.' });
    return;
  }
  const target = getOfficerById(id);
  if (!target) {
    res.status(404).json({ error: 'العسكري غير موجود.' });
    return;
  }

  db.prepare('DELETE FROM sessions WHERE officer_id = ?').run(id);
  db.prepare('DELETE FROM officers WHERE id = ?').run(id);
  revokeOfficerSockets(id, 'تم حذف هذا الحساب نهائياً من النظام.');

  const pLog = addPersonnelLog({
    action: 'delete',
    officerId: null,
    officerName: target.name,
    officerCode: target.code,
    previousRank: target.rankName,
    newRank: 'محذوف نهائياً',
    performedByName: req.officer!.name,
    performedByCode: req.officer!.code,
    details: 'حذف السجل العسكري نهائياً من لوحة مسؤول البرنامج',
  });
  const audit = addAuditLog({
    category: 'admin',
    action: 'حذف عسكري نهائياً',
    actorName: req.officer!.name,
    actorCode: req.officer!.code,
    isAdminAction: true,
    target: `${target.name} (${target.code})`,
    details: `كان برتبة ${target.rankName}`,
  });

  broadcast({ type: 'officer:deleted', officerId: id });
  broadcast({ type: 'logs:personnel', log: pLog });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ ok: true, id });
});

app.post('/api/admin/ranks', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      name: z.string().trim().min(2).max(50),
      level: z.number().int().min(1).max(99),
      badgeColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/),
      permissions: permissionsShape,
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات الرتبة غير صالحة.' });
    return;
  }

  const dup = db
    .prepare('SELECT id FROM ranks WHERE name = ? OR level = ?')
    .get(parsed.data.name, parsed.data.level);
  if (dup) {
    res.status(409).json({ error: 'اسم الرتبة أو مستواها الرقمي موجود بالفعل.' });
    return;
  }

  db.prepare('INSERT INTO ranks (name, level, badge_color, permissions_json) VALUES (?, ?, ?, ?)').run(
    parsed.data.name,
    parsed.data.level,
    parsed.data.badgeColor,
    JSON.stringify(parsed.data.permissions)
  );

  const ranks = getAllRanks();
  const audit = addAuditLog({
    category: 'admin',
    action: 'إضافة رتبة جديدة',
    actorName: req.officer!.name,
    actorCode: req.officer!.code,
    isAdminAction: true,
    target: parsed.data.name,
    details: `المستوى ${parsed.data.level}`,
  });

  broadcast({ type: 'ranks:updated', ranks });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.status(201).json({ ranks });
});

app.patch('/api/admin/ranks/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT * FROM ranks WHERE id = ?').get(id) as
    | { id: number; name: string; level: number; badge_color: string; permissions_json: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'الرتبة غير موجودة.' });
    return;
  }

  const parsed = z
    .object({
      name: z.string().trim().min(2).max(50).optional(),
      level: z.number().int().min(1).max(99).optional(),
      badgeColor: z.string().regex(/^#[0-9A-Fa-f]{6}$/).optional(),
      permissions: permissionsShape.optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'بيانات تحديث الرتبة غير صالحة.' });
    return;
  }

  const name = parsed.data.name ?? existing.name;
  const level = parsed.data.level ?? existing.level;
  const badgeColor = parsed.data.badgeColor ?? existing.badge_color;
  const perms = parsed.data.permissions ? JSON.stringify(parsed.data.permissions) : existing.permissions_json;

  const dup = db
    .prepare('SELECT id FROM ranks WHERE id != ? AND (name = ? OR level = ?)')
    .get(id, name, level);
  if (dup) {
    res.status(409).json({ error: 'يوجد رتبة أخرى بنفس الاسم أو المستوى الرقمي.' });
    return;
  }

  db.prepare('UPDATE ranks SET name = ?, level = ?, badge_color = ?, permissions_json = ? WHERE id = ?').run(
    name,
    level,
    badgeColor,
    perms,
    id
  );

  const ranks = getAllRanks();
  const audit = addAuditLog({
    category: 'admin',
    action: 'تعديل رتبة وصلاحياتها',
    actorName: req.officer!.name,
    actorCode: req.officer!.code,
    isAdminAction: true,
    target: name,
    details: `المستوى ${level}`,
  });

  broadcast({ type: 'ranks:updated', ranks });
  // Push updated officers since rank names/levels/permissions changed
  const settings = getSettings();
  for (const off of getAllOfficers(true, settings)) {
    broadcast({ type: 'officer:updated', officer: off });
  }
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ ranks });
});

app.delete('/api/admin/ranks/:id', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const id = Number(req.params.id);
  const existing = db.prepare('SELECT id, name FROM ranks WHERE id = ?').get(id) as
    | { id: number; name: string }
    | undefined;
  if (!existing) {
    res.status(404).json({ error: 'الرتبة غير موجودة.' });
    return;
  }
  const used = (db.prepare('SELECT COUNT(*) as c FROM officers WHERE rank_id = ?').get(id) as { c: number }).c;
  if (used > 0) {
    res.status(409).json({ error: 'لا يمكن حذف رتبة مرتبطة بعساكر حاليين. انقل العساكر أولاً.' });
    return;
  }

  db.prepare('DELETE FROM ranks WHERE id = ?').run(id);
  const ranks = getAllRanks();
  const audit = addAuditLog({
    category: 'admin',
    action: 'حذف رتبة',
    actorName: req.officer!.name,
    actorCode: req.officer!.code,
    isAdminAction: true,
    target: existing.name,
    details: 'تم حذف رتبة غير مستخدمة',
  });

  broadcast({ type: 'ranks:updated', ranks });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ ranks });
});

app.patch('/api/admin/settings', requireAuth, requireAdmin, (req: AuthedRequest, res) => {
  const parsed = z
    .object({
      departmentName: z.string().trim().min(2).max(40).optional(),
      officialSubtitle: z.string().trim().min(2).max(80).optional(),
      recruitmentMinRankLevel: z.number().int().min(1).max(99).optional(),
      allowSelfDutyToggle: z.boolean().optional(),
      allowAllReportCreation: z.boolean().optional(),
      welcomeDurationMs: z.number().int().min(1000).max(8000).optional(),
      defaultMapLayer: z.enum(['roadmap', 'atlas', 'satellite']).optional(),
      newAdminPin: z.string().trim().min(4).max(32).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'إعدادات غير صالحة.' });
    return;
  }

  const upsert = db.prepare(
    'INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  );
  const d = parsed.data;
  if (d.departmentName !== undefined) upsert.run('department_name', d.departmentName);
  if (d.officialSubtitle !== undefined) upsert.run('official_subtitle', d.officialSubtitle);
  if (d.recruitmentMinRankLevel !== undefined) {
    upsert.run('recruitment_min_rank_level', String(d.recruitmentMinRankLevel));
  }
  if (d.allowSelfDutyToggle !== undefined) upsert.run('allow_self_duty_toggle', d.allowSelfDutyToggle ? '1' : '0');
  if (d.allowAllReportCreation !== undefined) {
    upsert.run('allow_all_report_creation', d.allowAllReportCreation ? '1' : '0');
  }
  if (d.welcomeDurationMs !== undefined) upsert.run('welcome_duration_ms', String(d.welcomeDurationMs));
  if (d.defaultMapLayer !== undefined) upsert.run('default_map_layer', d.defaultMapLayer);
  if (d.newAdminPin) setAdminPin(d.newAdminPin);

  const settings = getSettings();
  const audit = addAuditLog({
    category: 'admin',
    action: 'تحديث إعدادات البرنامج',
    actorName: req.officer!.name,
    actorCode: req.officer!.code,
    isAdminAction: true,
    target: 'إعدادات النظام',
    details: d.newAdminPin ? 'تم تحديث الإعدادات وتغيير الرمز السري للمسؤول' : 'تم تحديث إعدادات القطاع والصلاحيات',
  });

  broadcast({ type: 'settings:updated', settings });
  broadcast({ type: 'logs:audit', log: audit }, true);

  res.json({ settings });
});

// Fallback 404 for unknown /api routes
app.use('/api', (_req, res) => {
  res.status(404).json({ error: 'المسار المطلوب غير موجود.' });
});

// ---------- Vite / Static Serving ----------

async function startServer() {
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const PORT = Number(process.env.PORT) || 3000;
  server.listen(PORT, '0.0.0.0', () => {
    console.log(`LSPD-LD server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start LSPD-LD server:', err);
  process.exit(1);
});
