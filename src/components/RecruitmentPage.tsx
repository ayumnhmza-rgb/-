import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Edit3,
  History,
  Lock,
  RotateCcw,
  UserMinus,
  UserPlus,
  X,
} from 'lucide-react';
import { apiFetch, ApiError } from '../lib/api';
import { formatDateTimeAr, PERSONNEL_ACTION_LABELS } from '../lib/format';
import type { Officer, PersonnelLog, Rank } from '../types/lspd';

interface RecruitmentPageProps {
  currentOfficer: Officer;
  isAdmin: boolean;
  onNotify: (msg: string, tone?: 'success' | 'error') => void;
  refreshTrigger: number;
}

export function RecruitmentPage({ currentOfficer, isAdmin, onNotify, refreshTrigger }: RecruitmentPageProps) {
  const [officers, setOfficers] = useState<Officer[]>([]);
  const [ranks, setRanks] = useState<Rank[]>([]);
  const [logs, setLogs] = useState<PersonnelLog[]>([]);
  const [loading, setLoading] = useState(true);
  const [deniedError, setDeniedError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<'manage' | 'hire' | 'logs'>('manage');

  // Hire form
  const [hireName, setHireName] = useState('');
  const [hireCode, setHireCode] = useState('');
  const [hireRankId, setHireRankId] = useState<number>(0);
  const [hireNotes, setHireNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Edit modal
  const [editing, setEditing] = useState<Officer | null>(null);
  const [editName, setEditName] = useState('');
  const [editCode, setEditCode] = useState('');
  const [editRankId, setEditRankId] = useState(0);
  const [editNotes, setEditNotes] = useState('');

  // Dismiss modal
  const [dismissing, setDismissing] = useState<Officer | null>(null);
  const [dismissReason, setDismissReason] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setDeniedError(null);
    try {
      const data = await apiFetch<{
        officers: Officer[];
        ranks: Rank[];
        logs: PersonnelLog[];
      }>('/api/recruitment/overview');
      setOfficers(data.officers);
      setRanks(data.ranks);
      setLogs(data.logs);
      if (data.ranks.length > 0 && hireRankId === 0) {
        setHireRankId(data.ranks[0].id);
      }
    } catch (err) {
      if (err instanceof ApiError && err.status === 403) {
        setDeniedError(err.message);
      } else {
        onNotify(err instanceof Error ? err.message : 'تعذر تحميل بيانات التوظيف', 'error');
      }
    } finally {
      setLoading(false);
    }
  }, [hireRankId, onNotify]);

  useEffect(() => {
    void loadData();
  }, [loadData, refreshTrigger]);

  const selectableRanks = isAdmin
    ? ranks
    : ranks.filter((r) => r.level <= currentOfficer.rankLevel);

  async function handleHire(e: FormEvent) {
    e.preventDefault();
    if (!hireName.trim() || !hireCode.trim() || !hireRankId) {
      onNotify('يرجى تعبئة الاسم العسكري والكود وتحديد الرتبة.', 'error');
      return;
    }
    setSubmitting(true);
    try {
      await apiFetch('/api/recruitment/hire', {
        method: 'POST',
        body: JSON.stringify({
          name: hireName.trim(),
          code: hireCode.trim(),
          rankId: hireRankId,
          notes: hireNotes.trim(),
        }),
      });
      setHireName('');
      setHireCode('');
      setHireNotes('');
      onNotify('تم توظيف العسكري الجديد بنجاح وإضافته للسجل.');
      setActiveTab('manage');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل توظيف العسكري', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handlePromote(officer: Officer) {
    try {
      await apiFetch(`/api/recruitment/${officer.id}/promote`, { method: 'POST' });
      onNotify(`تمت ترقية ${officer.name} بنجاح.`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل تنفيذ الترقية', 'error');
    }
  }

  async function handleDemote(officer: Officer) {
    try {
      await apiFetch(`/api/recruitment/${officer.id}/demote`, { method: 'POST' });
      onNotify(`تم تخفيض رتبة ${officer.name} بنجاح.`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل تخفيض الرتبة', 'error');
    }
  }

  async function handleSaveEdit(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/recruitment/${editing.id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editName.trim(),
          code: editCode.trim(),
          rankId: editRankId,
          notes: editNotes.trim(),
        }),
      });
      onNotify('تم حفظ تعديلات العسكري بنجاح.');
      setEditing(null);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل تعديل البيانات', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDismiss(e: FormEvent) {
    e.preventDefault();
    if (!dismissing) return;
    setSubmitting(true);
    try {
      await apiFetch(`/api/recruitment/${dismissing.id}/dismiss`, {
        method: 'POST',
        body: JSON.stringify({ reason: dismissReason.trim() || undefined }),
      });
      onNotify(`تم فصل ${dismissing.name} من القطاع وإيقاف جلساته.`);
      setDismissing(null);
      setDismissReason('');
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل تنفيذ الفصل', 'error');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRestore(officer: Officer) {
    try {
      await apiFetch(`/api/recruitment/${officer.id}/restore`, { method: 'POST' });
      onNotify(`تمت إعادة ${officer.name} للخدمة.`);
      await loadData();
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'فشل إعادة العسكري', 'error');
    }
  }

  if (loading && officers.length === 0 && !deniedError) {
    return (
      <div className="rounded-xl bg-[#0E0E12] border border-[#26262B] p-12 text-center text-sm text-[#A1A1AA]">
        جاري التحقق من الصلاحيات وتحميل بيانات شؤون العساكر...
      </div>
    );
  }

  if (deniedError) {
    return (
      <div className="max-w-xl mx-auto mt-10 rounded-xl bg-[#0E0E12] border border-red-500/35 p-10 text-center space-y-4 animate-fade-in">
        <div className="w-14 h-14 mx-auto rounded-full bg-red-950/60 border border-red-500/40 flex items-center justify-center">
          <Lock className="w-6 h-6 text-red-400" />
        </div>
        <h2 className="font-display font-bold text-2xl text-white">الوصول مرفوض من الخادم</h2>
        <p className="text-sm text-[#E4E4E7] leading-relaxed">{deniedError}</p>
        <p className="text-xs text-[#A1A1AA]">
          رتبتك الحالية: <span className="text-white font-semibold">{currentOfficer.rankName}</span> — يلزم رتبة أعلى من رائد (مقدم فأعلى)
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-2xl text-white">قسم التحكم بالتوظيف والفصل</h2>
          <p className="mt-1 text-sm text-[#A1A1AA]">
            صلاحية محمية للرتب الأعلى من رتبة رائد — توظيف، ترقية، تخفيض، تعديل وفصل العساكر.
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0E0E12] border border-[#26262B] self-start">
          <button
            type="button"
            onClick={() => setActiveTab('manage')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              activeTab === 'manage' ? 'bg-[#DC2626] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            إدارة العساكر
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('hire')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
              activeTab === 'hire' ? 'bg-[#DC2626] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>توظيف جديد</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('logs')}
            className={`px-3.5 py-1.5 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors inline-flex items-center gap-1.5 ${
              activeTab === 'logs' ? 'bg-[#DC2626] text-white' : 'text-[#A1A1AA] hover:text-white'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span>السجل ({logs.length})</span>
          </button>
        </div>
      </div>

      {activeTab === 'hire' && (
        <section className="max-w-2xl rounded-xl bg-[#0E0E12] border border-[#26262B] p-6 sm:p-8">
          <h3 className="font-display font-bold text-lg text-white mb-5">توظيف عسكري جديد</h3>
          <form onSubmit={handleHire} className="space-y-5">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-sm font-medium text-[#E4E4E7] mb-2">الاسم العسكري</label>
                <input
                  type="text"
                  required
                  value={hireName}
                  onChange={(e) => setHireName(e.target.value)}
                  placeholder="مثال: عبدالعزيز السالم"
                  className="w-full h-10 px-3.5 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white placeholder-[#52525B] focus:outline-none focus:border-[#DC2626]"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-[#E4E4E7] mb-2">الكود العسكري</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={hireCode}
                  onChange={(e) => setHireCode(e.target.value)}
                  placeholder="LD-405"
                  className="w-full h-10 px-3.5 rounded-lg bg-[#050505] border border-[#2E2427] text-sm font-mono text-white text-right placeholder-[#52525B] focus:outline-none focus:border-[#DC2626]"
                />
              </div>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#E4E4E7] mb-2">الرتبة العسكرية</label>
              <select
                value={hireRankId}
                onChange={(e) => setHireRankId(Number(e.target.value))}
                className="w-full h-10 px-3.5 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white focus:outline-none focus:border-[#DC2626]"
              >
                {selectableRanks.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.name} (مستوى {r.level})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-sm font-medium text-[#E4E4E7] mb-2">ملاحظات إدارية (اختياري)</label>
              <textarea
                rows={3}
                value={hireNotes}
                onChange={(e) => setHireNotes(e.target.value)}
                placeholder="التخصص أو القطاع الميداني..."
                className="w-full p-3.5 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white placeholder-[#52525B] focus:outline-none focus:border-[#DC2626]"
              />
            </div>

            <button
              type="submit"
              disabled={submitting}
              className="h-11 px-6 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm inline-flex items-center gap-2 transition-colors"
            >
              <UserPlus className="w-4 h-4" />
              <span>{submitting ? 'جاري التوظيف...' : 'اعتماد التوظيف'}</span>
            </button>
          </form>
        </section>
      )}

      {activeTab === 'manage' && (
        <section className="rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-right">
              <thead>
                <tr className="border-b border-[#26262B] text-xs text-[#A1A1AA]">
                  <th className="py-3.5 px-6 font-medium whitespace-nowrap">العسكري</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap">الكود</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap">الرتبة</th>
                  <th className="py-3.5 px-4 font-medium whitespace-nowrap">الخدمة</th>
                  <th className="py-3.5 px-6 font-medium whitespace-nowrap text-left">إجراءات التحكم</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#26262B]/80">
                {officers.map((officer) => {
                  const canModify = isAdmin || officer.rankLevel <= currentOfficer.rankLevel;
                  const canDismissRow = isAdmin || (officer.id !== currentOfficer.id && officer.rankLevel < currentOfficer.rankLevel);
                  return (
                    <tr
                      key={officer.id}
                      className={`hover:bg-[#181012] transition-colors ${!officer.isActive ? 'opacity-65' : ''}`}
                    >
                      <td className="py-3.5 px-6 font-medium text-white whitespace-nowrap">{officer.name}</td>
                      <td className="py-3.5 px-4 font-mono text-[#E4E4E7] tabular-nums whitespace-nowrap">
                        {officer.code}
                      </td>
                      <td className="py-3.5 px-4 font-medium whitespace-nowrap" style={{ color: officer.rankBadgeColor }}>
                        {officer.rankName}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={officer.isActive ? 'text-emerald-400' : 'text-red-400'}>
                          {officer.isActive ? (officer.isOnline ? 'على رأس العمل (متصل)' : 'على رأس العمل') : 'مفصول'}
                        </span>
                      </td>
                      <td className="py-3.5 px-6 text-left whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {officer.isActive ? (
                            <>
                              <button
                                type="button"
                                disabled={!canModify}
                                onClick={() => void handlePromote(officer)}
                                title="ترقية"
                                className="px-2.5 py-1.5 rounded-md bg-red-600/15 hover:bg-red-600/30 disabled:opacity-35 disabled:cursor-not-allowed text-red-300 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                              >
                                <ArrowUp className="w-3.5 h-3.5" />
                                <span>ترقية</span>
                              </button>
                              <button
                                type="button"
                                disabled={!canModify}
                                onClick={() => void handleDemote(officer)}
                                title="تخفيض رتبة"
                                className="px-2.5 py-1.5 rounded-md bg-[#1A1A1F] hover:bg-[#27181B] disabled:opacity-35 disabled:cursor-not-allowed text-[#E4E4E7] text-xs font-medium inline-flex items-center gap-1 transition-colors"
                              >
                                <ArrowDown className="w-3.5 h-3.5" />
                                <span>تخفيض</span>
                              </button>
                              <button
                                type="button"
                                disabled={!canModify}
                                onClick={() => {
                                  setEditing(officer);
                                  setEditName(officer.name);
                                  setEditCode(officer.code);
                                  setEditRankId(officer.rankId);
                                  setEditNotes(officer.notes);
                                }}
                                className="px-2.5 py-1.5 rounded-md bg-[#1A1A1F] hover:bg-[#27181B] disabled:opacity-35 disabled:cursor-not-allowed text-white text-xs font-medium inline-flex items-center gap-1 transition-colors"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                                <span>تعديل</span>
                              </button>
                              <button
                                type="button"
                                disabled={!canDismissRow}
                                onClick={() => {
                                  setDismissing(officer);
                                  setDismissReason('');
                                }}
                                className="px-2.5 py-1.5 rounded-md bg-red-600/15 hover:bg-red-600/30 disabled:opacity-35 disabled:cursor-not-allowed text-red-300 text-xs font-medium inline-flex items-center gap-1 transition-colors"
                              >
                                <UserMinus className="w-3.5 h-3.5" />
                                <span>فصل</span>
                              </button>
                            </>
                          ) : (
                            <button
                              type="button"
                              onClick={() => void handleRestore(officer)}
                              className="px-3 py-1.5 rounded-md bg-emerald-600/20 hover:bg-emerald-600/30 text-emerald-300 text-xs font-medium inline-flex items-center gap-1.5 transition-colors"
                            >
                              <RotateCcw className="w-3.5 h-3.5" />
                              <span>إعادة للخدمة</span>
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {activeTab === 'logs' && (
        <section className="rounded-xl bg-[#0E0E12] border border-[#26262B] overflow-hidden">
          <div className="px-6 py-4 border-b border-[#26262B]">
            <h3 className="font-display font-bold text-base text-white">سجل التوظيف والترقيات والفصل</h3>
          </div>
          {logs.length === 0 ? (
            <div className="p-10 text-center text-sm text-[#A1A1AA]">لا توجد عمليات مسجلة بعد.</div>
          ) : (
            <div className="divide-y divide-[#26262B]">
              {logs.map((log) => (
                <div key={log.id} className="px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-sm">
                      <span className="font-semibold text-[#F87171]">
                        {PERSONNEL_ACTION_LABELS[log.action] ?? log.action}
                      </span>
                      <span aria-hidden="true" className="text-[#3F3F46]">·</span>
                      <span className="text-white font-medium">{log.officerName}</span>
                      <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">({log.officerCode})</span>
                    </div>
                    <p className="text-xs text-[#E4E4E7]">
                      {log.previousRank && log.newRank ? `${log.previousRank} ← ${log.newRank} · ` : ''}
                      {log.details}
                    </p>
                  </div>
                  <div className="text-xs text-[#A1A1AA] sm:text-left shrink-0 tabular-nums">
                    <p>بواسطة: {log.performedByName}</p>
                    <p>{formatDateTimeAr(log.createdAt)}</p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Edit Officer Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl bg-[#0E0E12] border border-[#2E2427] p-6 animate-fade-in">
            <div className="flex items-center justify-between mb-5">
              <h3 className="font-display font-bold text-lg text-white">تعديل بيانات العسكري</h3>
              <button type="button" onClick={() => setEditing(null)} className="text-[#A1A1AA] hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <form onSubmit={handleSaveEdit} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">الاسم العسكري</label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white focus:outline-none focus:border-[#DC2626]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">الكود العسكري</label>
                <input
                  type="text"
                  required
                  dir="ltr"
                  value={editCode}
                  onChange={(e) => setEditCode(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm font-mono text-white text-right focus:outline-none focus:border-[#DC2626]"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">الرتبة</label>
                <select
                  value={editRankId}
                  onChange={(e) => setEditRankId(Number(e.target.value))}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white focus:outline-none focus:border-[#DC2626]"
                >
                  {selectableRanks.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">ملاحظات</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full p-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white focus:outline-none focus:border-[#DC2626]"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditing(null)}
                  className="px-4 py-2 rounded-lg text-sm text-[#E4E4E7] hover:bg-[#1A1A1F]"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm"
                >
                  حفظ التعديلات
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Dismiss Modal */}
      {dismissing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-xl bg-[#0E0E12] border border-red-500/40 p-6 animate-fade-in">
            <div className="flex items-center justify-between mb-4">
              <h3 className="font-display font-bold text-lg text-white">تأكيد فصل عسكري</h3>
              <button type="button" onClick={() => setDismissing(null)} className="text-[#A1A1AA] hover:text-white p-1">
                <X className="w-5 h-5" />
              </button>
            </div>
            <p className="text-sm text-[#E4E4E7] mb-4">
              هل أنت متأكد من فصل <span className="font-semibold text-white">{dismissing.name}</span> ({dismissing.code})؟
              سيتم إنهاء جلسته فوراً ومنعه من تسجيل الدخول.
            </p>
            <form onSubmit={handleConfirmDismiss} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">سبب الفصل</label>
                <input
                  type="text"
                  value={dismissReason}
                  onChange={(e) => setDismissReason(e.target.value)}
                  placeholder="مخالفة إدارية / إنهاء خدمة..."
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white focus:outline-none focus:border-red-500"
                />
              </div>
              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDismissing(null)}
                  className="px-4 py-2 rounded-lg text-sm text-[#E4E4E7] hover:bg-[#1A1A1F]"
                >
                  إلغاء
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-5 py-2 rounded-lg bg-red-600 hover:bg-red-700 text-white font-semibold text-sm"
                >
                  تأكيد الفصل
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
