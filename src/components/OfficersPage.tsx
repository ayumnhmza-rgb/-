import { useMemo, useState } from 'react';
import { LogIn, LogOut, Search } from 'lucide-react';
import type { Officer, RankPermissions } from '../types/lspd';
import { formatDateTimeAr } from '../lib/format';

interface OfficersPageProps {
  currentOfficer: Officer;
  officers: Officer[];
  permissions: RankPermissions;
  isAdmin: boolean;
  onToggleDuty: (officerId: number, isOnline: boolean) => Promise<void>;
}

export function OfficersPage({
  currentOfficer,
  officers,
  permissions,
  isAdmin,
  onToggleDuty,
}: OfficersPageProps) {
  const [query, setQuery] = useState('');
  const [tab, setTab] = useState<'all' | 'online' | 'offline'>('all');
  const [pendingId, setPendingId] = useState<number | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return officers.filter((o) => {
      if (!q) return true;
      return o.name.toLowerCase().includes(q) || o.code.toLowerCase().includes(q) || o.rankName.toLowerCase().includes(q);
    });
  }, [officers, query]);

  const onlineOfficers = filtered.filter((o) => o.isOnline);
  const offlineOfficers = filtered.filter((o) => !o.isOnline);

  async function handleDuty(officer: Officer, nextOnline: boolean) {
    setPendingId(officer.id);
    try {
      await onToggleDuty(officer.id, nextOnline);
    } finally {
      setPendingId(null);
    }
  }

  function canToggle(officer: Officer): boolean {
    if (isAdmin) return true;
    if (officer.id === currentOfficer.id) return permissions.canToggleDuty;
    return permissions.canToggleOtherDuty;
  }

  function renderTable(list: Officer[], title: string, emptyText: string) {
    return (
      <section className="rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
        <div className="px-6 py-4 border-b border-[#26262B] flex items-center justify-between">
          <h3 className="font-display font-bold text-base text-white">{title}</h3>
          <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">{list.length} عسكري</span>
        </div>

        {list.length === 0 ? (
          <div className="p-8 text-center text-sm text-[#A1A1AA]">{emptyText}</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="border-b border-[#26262B] text-xs text-[#A1A1AA]">
                  <th className="py-3 px-6 font-medium whitespace-nowrap">الاسم العسكري</th>
                  <th className="py-3 px-4 font-medium whitespace-nowrap">الكود العسكري</th>
                  <th className="py-3 px-4 font-medium whitespace-nowrap">الرتبة العسكرية</th>
                  <th className="py-3 px-4 font-medium whitespace-nowrap">الحالة</th>
                  <th className="py-3 px-4 font-medium whitespace-nowrap hidden md:table-cell">آخر دخول</th>
                  <th className="py-3 px-6 font-medium whitespace-nowrap text-left">إجراء</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26262B]/80">
                {list.map((officer) => {
                  const allowed = canToggle(officer);
                  const busy = pendingId === officer.id;
                  return (
                    <tr key={officer.id} className="hover:bg-[#151113] transition-colors">
                      <td className="py-3.5 px-6 font-medium text-white whitespace-nowrap">
                        {officer.name}
                        {officer.id === currentOfficer.id && (
                          <span className="mr-2 text-xs text-[#F87171]">(أنت)</span>
                        )}
                      </td>
                      <td className="py-3.5 px-4 font-mono text-[#E4E4E7] tabular-nums whitespace-nowrap">
                        {officer.code}
                      </td>
                      <td className="py-3.5 px-4 font-medium whitespace-nowrap" style={{ color: officer.rankBadgeColor }}>
                        {officer.rankName}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={officer.isOnline ? 'text-emerald-400 font-medium' : 'text-[#A1A1AA]'}>
                          {officer.isOnline ? 'متصل' : 'غير متصل'}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 text-xs text-[#A1A1AA] tabular-nums whitespace-nowrap hidden md:table-cell">
                        {formatDateTimeAr(officer.lastLoginAt)}
                      </td>
                      <td className="py-3.5 px-6 text-left whitespace-nowrap">
                        {allowed ? (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => handleDuty(officer, !officer.isOnline)}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 transition-colors ${
                              officer.isOnline
                                ? 'bg-[#1A1A1F] hover:bg-red-950/70 text-red-300 border border-[#3A2226]'
                                : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
                            }`}
                          >
                            {officer.isOnline ? (
                              <>
                                <LogOut className="w-3.5 h-3.5" />
                                <span>{busy ? 'جاري...' : 'تسجيل خروج'}</span>
                              </>
                            ) : (
                              <>
                                <LogIn className="w-3.5 h-3.5" />
                                <span>{busy ? 'جاري...' : 'تسجيل دخول'}</span>
                              </>
                            )}
                          </button>
                        ) : (
                          <span className="text-xs text-[#52525B]">صلاحية مشرف</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-2xl text-white">قسم العساكر</h2>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            متابعة حالة الدخول والخروج مباشرة لجميع عساكر قطاع LSPD-LD.
          </p>
        </div>
        <div className="flex items-center gap-2 text-xs text-[#A1A1AA] tabular-nums">
          <span className="text-emerald-400 font-medium">متصل: {officers.filter((o) => o.isOnline).length}</span>
          <span aria-hidden="true">·</span>
          <span>غير متصل: {officers.filter((o) => !o.isOnline).length}</span>
          <span aria-hidden="true">·</span>
          <span>الإجمالي: {officers.length}</span>
        </div>
      </div>

      {/* Toolbar: Search & Segmented Filter */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-[#71717A] absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="البحث بالاسم العسكري أو الكود أو الرتبة..."
            className="w-full h-10 pr-10 pl-4 rounded-lg bg-[#0E0E12] border border-[#2E2427] text-sm text-white placeholder-[#52525B] focus:outline-none focus:border-[#DC2626] focus:ring-2 focus:ring-[#DC2626]/20"
          />
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0E0E12] border border-[#26262B] self-start">
          <button
            type="button"
            onClick={() => setTab('all')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'all' ? 'bg-[#DC2626] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            القائمتان معاً
          </button>
          <button
            type="button"
            onClick={() => setTab('online')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'online' ? 'bg-[#DC2626] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            المسجلين دخول ({onlineOfficers.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('offline')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'offline' ? 'bg-[#DC2626] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            غير المسجلين ({offlineOfficers.length})
          </button>
        </div>
      </div>

      {/* Lists */}
      <div className="space-y-6">
        {(tab === 'all' || tab === 'online') &&
          renderTable(onlineOfficers, 'العساكر المسجلين دخول', 'لا يوجد عساكر مسجلين دخول يطابقون البحث.')}
        {(tab === 'all' || tab === 'offline') &&
          renderTable(offlineOfficers, 'العساكر غير المسجلين دخول', 'لا يوجد عساكر غير متصلين يطابقون البحث.')}
      </div>
    </div>
  );
}
