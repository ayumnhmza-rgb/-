export interface RankPermissions {
  canViewDashboard: boolean;
  canViewOfficers: boolean;
  canToggleDuty: boolean;
  canToggleOtherDuty: boolean;
  canViewMap: boolean;
  canCreateReport: boolean;
  canClaimReport: boolean;
  canCloseReport: boolean;
  canAccessRecruitment: boolean;
  canHire: boolean;
  canPromote: boolean;
  canDemote: boolean;
  canEditOfficer: boolean;
  canDismiss: boolean;
}

export interface Rank {
  id: number;
  name: string;
  level: number;
  badgeColor: string;
  permissions: RankPermissions;
  officerCount?: number;
}

export interface Officer {
  id: number;
  name: string;
  code: string;
  rankId: number;
  rankName: string;
  rankLevel: number;
  rankBadgeColor: string;
  isOnline: boolean;
  isActive: boolean;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
  notes: string;
  permissionOverrides: Partial<RankPermissions> | null;
  effectivePermissions?: RankPermissions;
}

export interface AuthSession {
  officer: Officer;
  isAdmin: boolean;
  permissions: RankPermissions;
  recruitmentMinRankLevel: number;
}

export type ReportType = 'distress' | 'robbery' | 'shooting';
export type ReportStatus = 'open' | 'claimed' | 'closed';

export interface DispatchReport {
  id: number;
  type: ReportType;
  locationName: string;
  description: string;
  x: number;
  y: number;
  status: ReportStatus;
  createdById: number | null;
  createdByName: string;
  createdByCode: string;
  claimedById: number | null;
  claimedByName: string | null;
  claimedByCode: string | null;
  closedByName: string | null;
  createdAt: string;
  claimedAt: string | null;
  closedAt: string | null;
}

export type PersonnelAction =
  | 'hire'
  | 'promote'
  | 'demote'
  | 'edit'
  | 'dismiss'
  | 'restore'
  | 'delete'
  | 'permissions';

export interface PersonnelLog {
  id: number;
  action: PersonnelAction;
  officerId: number | null;
  officerName: string;
  officerCode: string;
  previousRank: string | null;
  newRank: string | null;
  performedByName: string;
  performedByCode: string;
  details: string;
  createdAt: string;
}

export interface AuditLog {
  id: number;
  category: string;
  action: string;
  actorName: string;
  actorCode: string;
  isAdminAction: boolean;
  target: string;
  details: string;
  createdAt: string;
}

export interface SystemSettings {
  departmentName: string;
  officialSubtitle: string;
  recruitmentMinRankLevel: number;
  allowSelfDutyToggle: boolean;
  allowAllReportCreation: boolean;
  welcomeDurationMs: number;
  defaultMapLayer: 'roadmap' | 'atlas' | 'satellite';
}

export interface GtaLandmark {
  id: string;
  name: string;
  zone: string;
  x: number;
  y: number;
}

export const GTA_LANDMARKS: GtaLandmark[] = [
  { id: 'mission_row', name: 'مركز شرطة ميشن رو (LSPD HQ)', zone: 'وسط لوس سانتوس', x: 503, y: 205 },
  { id: 'pacific_standard', name: 'بنك باسيفيك ستاندرد', zone: 'ألتا - وسط المدينة', x: 465, y: 256 },
  { id: 'vinewood_blvd', name: 'شارع فاينوود', zone: 'فاينوود', x: 455, y: 312 },
  { id: 'rockford_hills', name: 'روكفورد هيلز', zone: 'غرب لوس سانتوس', x: 378, y: 254 },
  { id: 'vespucci_beach', name: 'شاطئ فسبوتشي / ديل بيرو', zone: 'الساحل الغربي', x: 318, y: 202 },
  { id: 'grove_street', name: 'ديفيس - شارع جروف', zone: 'جنوب لوس سانتوس', x: 472, y: 158 },
  { id: 'mirror_park', name: 'ميرور بارك', zone: 'شرق لوس سانتوس', x: 558, y: 226 },
  { id: 'lsia', name: 'مطار لوس سانتوس الدولي (LSIA)', zone: 'جنوب غرب لوس سانتوس', x: 356, y: 98 },
  { id: 'ls_port', name: 'ميناء لوس سانتوس', zone: 'المنطقة الصناعية الجنوبية', x: 525, y: 112 },
  { id: 'chumash', name: 'تشوماش - الطريق الساحلي', zone: 'غرب بلين كاونتي', x: 215, y: 376 },
  { id: 'fort_zancudo', name: 'قاعدة فورت زانكودو', zone: 'شمال غرب لاجو زانكودو', x: 288, y: 576 },
  { id: 'bolingbroke', name: 'سجن بولينغبروك الفيدرالي', zone: 'وسط بلين كاونتي', x: 625, y: 525 },
  { id: 'sandy_shores', name: 'ساندي شورز', zone: 'جنوب بحر ألامو', x: 608, y: 602 },
  { id: 'grapeseed', name: 'جرابسيد', zone: 'شمال شرق بحر ألامو', x: 650, y: 716 },
  { id: 'paleto_bay', name: 'باليتو باي', zone: 'أقصى شمال الولاية', x: 438, y: 862 },
];

export const REPORT_TYPE_META: Record<
  ReportType,
  { label: string; colorLabel: string; hex: string; borderHex: string; badgeClass: string; textClass: string }
> = {
  distress: {
    label: 'بلاغ استغاثة',
    colorLabel: 'أزرق',
    hex: '#2563EB',
    borderHex: '#93C5FD',
    badgeClass: 'bg-blue-600/20 text-blue-300 border-blue-500/40',
    textClass: 'text-blue-400',
  },
  robbery: {
    label: 'بلاغ سرقة',
    colorLabel: 'أحمر',
    hex: '#DC2626',
    borderHex: '#FCA5A5',
    badgeClass: 'bg-red-600/20 text-red-300 border-red-500/40',
    textClass: 'text-red-400',
  },
  shooting: {
    label: 'بلاغ إطلاق نار',
    colorLabel: 'أسود',
    hex: '#09090B',
    borderHex: '#F8FAFC',
    badgeClass: 'bg-black text-white border-white/60',
    textClass: 'text-slate-100',
  },
};

export const PERMISSION_LABELS: { key: keyof RankPermissions; label: string }[] = [
  { key: 'canViewDashboard', label: 'دخول الصفحة الرئيسية' },
  { key: 'canViewOfficers', label: 'عرض قائمة العساكر' },
  { key: 'canToggleDuty', label: 'تسجيل دخوله وخروجه' },
  { key: 'canToggleOtherDuty', label: 'تسجيل دخول/خروج باقي العساكر' },
  { key: 'canViewMap', label: 'عرض خريطة البلاغات' },
  { key: 'canCreateReport', label: 'إرسال بلاغ جديد' },
  { key: 'canClaimReport', label: 'استلام البلاغات' },
  { key: 'canCloseReport', label: 'إغلاق البلاغات' },
  { key: 'canAccessRecruitment', label: 'دخول قسم التوظيف والفصل' },
  { key: 'canHire', label: 'توظيف عساكر جدد' },
  { key: 'canPromote', label: 'ترقية العساكر' },
  { key: 'canDemote', label: 'تخفيض رتب العساكر' },
  { key: 'canEditOfficer', label: 'تعديل بيانات العساكر' },
  { key: 'canDismiss', label: 'فصل العساكر' },
];

export type WsMessage =
  | { type: 'auth:ok'; officerId: number }
  | { type: 'auth:error'; message: string }
  | { type: 'officer:updated'; officer: Officer }
  | { type: 'officer:deleted'; officerId: number }
  | { type: 'report:created'; report: DispatchReport }
  | { type: 'report:updated'; report: DispatchReport }
  | { type: 'report:deleted'; reportId: number }
  | { type: 'ranks:updated'; ranks: Rank[] }
  | { type: 'settings:updated'; settings: SystemSettings }
  | { type: 'logs:personnel'; log: PersonnelLog }
  | { type: 'logs:audit'; log: AuditLog }
  | { type: 'session:revoked'; reason: string };
