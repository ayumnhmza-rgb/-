import { ArrowLeft, MapPin, Power, ShieldAlert, UserCheck, Users } from 'lucide-react';
import type { DispatchReport, Officer, RankPermissions } from '../types/lspd';
import { REPORT_TYPE_META } from '../types/lspd';
import { formatRelativeAr, formatTimeAr } from '../lib/format';

interface DashboardPageProps {
  currentOfficer: Officer;
  officers: Officer[];
  reports: DispatchReport[];
  permissions: RankPermissions;
  isAdmin: boolean;
  recruitmentMinRankLevel: number;
  onToggleOwnDuty: () => void;
  dutyLoading: boolean;
  onNavigate: (page: 'dashboard' | 'officers' | 'recruitment' | 'map' | 'admin') => void;
  onSelectReport: (reportId: number) => void;
}

export function DashboardPage({
  currentOfficer,
  officers,
  reports,
  permissions,
  isAdmin,
  recruitmentMinRankLevel,
  onToggleOwnDuty,
  dutyLoading,
  onNavigate,
  onSelectReport,
}: DashboardPageProps) {
  const onlineCount = officers.filter((o) => o.isOnline).length;
  const offlineCount = officers.filter((o) => !o.isOnline).length;
  const activeReports = reports.filter((r) => r.status !== 'closed');
  const openReports = reports.filter((r) => r.status === 'open');
  const canRecruitment = isAdmin || (currentOfficer.rankLevel >= recruitmentMinRankLevel && permissions.canAccessRecruitment) || currentOfficer.permissionOverrides?.canAccessRecruitment === true;

  return (
    <div className="space-y-8 animate-fade-in">
      {/* Officer Profile Banner */}
      <section className="rounded-xl bg-[#0E0E12] border border-[#26262B] border-t-2 border-t-[#DC2626]/80 shadow-[0_14px_40px_rgba(0,0,0,0.55)] p-6 sm:p-8 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-4">
          <p className="text-xs font-medium text-[#F87171]">البطاقة العسكرية للعسكري المسجل دخول</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-x-10 gap-y-4">
            <div>
              <p className="text-xs text-[#A1A1AA] mb-1">الاسم العسكري</p>
              <p className="font-display font-bold text-xl text-white">{currentOfficer.name}</p>
            </div>
            <div>
              <p className="text-xs text-[#A1A1AA] mb-1">الكود العسكري</p>
              <p className="font-mono font-semibold text-xl text-[#F87171] tabular-nums">{currentOfficer.code}</p>
            </div>
            <div>
              <p className="text-xs text-[#A1A1AA] mb-1">الرتبة العسكرية</p>
              <p className="font-semibold text-lg" style={{ color: currentOfficer.rankBadgeColor }}>
                {currentOfficer.rankName}
              </p>
            </div>
            <div>
              <p className="text-xs text-[#A1A1AA] mb-1">حالة العسكري</p>
              <p
                className={`font-semibold text-lg ${
                  currentOfficer.isOnline ? 'text-emerald-400' : 'text-[#A1A1AA]'
                }`}
              >
                {currentOfficer.isOnline ? 'متصل' : 'غير متصل'}
              </p>
            </div>
          </div>
          {isAdmin && (
            <p className="text-xs text-[#E0C068]">
              صلاحية مسؤول البرنامج مفعلة حالياً على هذه الجلسة
            </p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          {(permissions.canToggleDuty || isAdmin) && (
            <button
              type="button"
              onClick={onToggleOwnDuty}
              disabled={dutyLoading}
              className={`h-11 px-5 rounded-lg font-semibold text-sm flex items-center gap-2 transition-colors whitespace-nowrap shrink-0 ${
                currentOfficer.isOnline
                  ? 'bg-[#1A1A1F] hover:bg-red-950/70 text-red-300 border border-[#3A2226] hover:border-red-500/40'
                  : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
              }`}
            >
              <Power className="w-4 h-4" />
              <span>
                {dutyLoading
                  ? 'جاري التحديث...'
                  : currentOfficer.isOnline
                  ? 'تحويل إلى غير متصل'
                  : 'تحويل إلى متصل'}
              </span>
            </button>
          )}
        </div>
      </section>

      {/* Operational KPI Strip — single row, hairline dividers */}
      <section className="grid grid-cols-2 lg:grid-cols-4 rounded-xl bg-[#0E0E12] border border-[#26262B] shadow-[0_10px_28px_rgba(0,0,0,0.45)] divide-y lg:divide-y-0 lg:divide-x lg:divide-x-reverse divide-[#26262B]">
        <div className="p-5 sm:p-6">
          <p className="text-xs text-[#A1A1AA] mb-2">العساكر المتصلون</p>
          <p className="font-mono font-semibold text-3xl text-emerald-400 tabular-nums">{onlineCount}</p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-xs text-[#A1A1AA] mb-2">غير المتصلين</p>
          <p className="font-mono font-semibold text-3xl text-[#E4E4E7] tabular-nums">{offlineCount}</p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-xs text-[#A1A1AA] mb-2">البلاغات النشطة</p>
          <p className="font-mono font-semibold text-3xl text-red-400 tabular-nums">{activeReports.length}</p>
        </div>
        <div className="p-5 sm:p-6">
          <p className="text-xs text-[#A1A1AA] mb-2">بانتظار الاستلام</p>
          <p className="font-mono font-semibold text-3xl text-amber-400 tabular-nums">{openReports.length}</p>
        </div>
      </section>

      {/* 2-Column Split: Active Reports & Quick Section Navigation */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <section className="lg:col-span-7 rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#26262B] flex items-center justify-between gap-4">
            <h2 className="font-display font-bold text-lg text-white">أحدث البلاغات النشطة</h2>
            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="text-xs font-medium text-[#F87171] hover:text-white flex items-center gap-1.5 whitespace-nowrap shrink-0 transition-colors"
            >
              <span>فتح خريطة البلاغات</span>
              <ArrowLeft className="w-3.5 h-3.5" />
            </button>
          </div>

          {activeReports.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#A1A1AA]">
              لا توجد بلاغات نشطة حالياً في شوارع لوس سانتوس.
            </div>
          ) : (
            <div className="divide-y divide-[#26262B]">
              {activeReports.slice(0, 6).map((report) => {
                const meta = REPORT_TYPE_META[report.type];
                return (
                  <button
                    key={report.id}
                    type="button"
                    onClick={() => {
                      onSelectReport(report.id);
                      onNavigate('map');
                    }}
                    className="w-full text-right px-6 py-4 hover:bg-[#161012] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className={`font-semibold ${meta.textClass}`}>{meta.label}</span>
                        <span aria-hidden="true" className="text-[#3F3F46]">·</span>
                        <span className="text-white font-medium truncate">{report.locationName}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#A1A1AA]">
                        <span className="tabular-nums">{formatTimeAr(report.createdAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>{formatRelativeAr(report.createdAt)}</span>
                        {report.claimedByName ? (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-red-300">مستلم: {report.claimedByName}</span>
                          </>
                        ) : (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-300">بانتظار استلام دورية</span>
                          </>
                        )}
                      </div>
                    </div>
                    <span className="text-xs text-[#F87171] whitespace-nowrap shrink-0">عرض على الخريطة</span>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#26262B]">
            <h2 className="font-display font-bold text-lg text-white">الوصول السريع للأقسام</h2>
          </div>
          <div className="divide-y divide-[#26262B]">
            <button
              type="button"
              onClick={() => onNavigate('officers')}
              className="w-full text-right px-6 py-4 hover:bg-[#161012] transition-colors flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <Users className="w-5 h-5 text-[#F87171] shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-white">قسم العساكر</p>
                  <p className="text-xs text-[#A1A1AA] truncate">
                    إدارة المتصلين وغير المتصلين والبحث بالاسم أو الكود
                  </p>
                </div>
              </div>
              <ArrowLeft className="w-4 h-4 text-[#71717A] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('map')}
              className="w-full text-right px-6 py-4 hover:bg-[#161012] transition-colors flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <MapPin className="w-5 h-5 text-red-400 shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-white">قسم البلاغات والخريطة</p>
                  <p className="text-xs text-[#A1A1AA] truncate">
                    خريطة GTA V الأصلية مع بلاغات الاستغاثة والسرقة وإطلاق النار
                  </p>
                </div>
              </div>
              <ArrowLeft className="w-4 h-4 text-[#71717A] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('recruitment')}
              className="w-full text-right px-6 py-4 hover:bg-[#161012] transition-colors flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <UserCheck className={`w-5 h-5 shrink-0 ${canRecruitment ? 'text-[#E0C068]' : 'text-[#52525B]'}`} />
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-white">التحكم بالتوظيف والفصل</p>
                  <p className="text-xs text-[#A1A1AA] truncate">
                    {canRecruitment
                      ? 'متاح لك حسب رتبتك: التوظيف والترقية والتعديل والفصل'
                      : 'مخصص للرتب الأعلى من رتبة رائد فقط'}
                  </p>
                </div>
              </div>
              <ArrowLeft className="w-4 h-4 text-[#71717A] shrink-0" />
            </button>

            <button
              type="button"
              onClick={() => onNavigate('admin')}
              className="w-full text-right px-6 py-4 hover:bg-[#161012] transition-colors flex items-center justify-between gap-4"
            >
              <div className="flex items-center gap-3.5 min-w-0">
                <ShieldAlert className="w-5 h-5 text-[#F87171] shrink-0" />
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-white">مسؤول البرنامج</p>
                  <p className="text-xs text-[#A1A1AA] truncate">
                    {isAdmin ? 'مفتوح الآن — لوحة التحكم الكاملة' : 'يتطلب إدخال الرمز السري للمسؤول'}
                  </p>
                </div>
              </div>
              <ArrowLeft className="w-4 h-4 text-[#71717A] shrink-0" />
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}
