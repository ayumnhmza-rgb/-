import { useEffect, useMemo, useState } from 'react';
import { Pin, Plus, Search, Trash2 } from 'lucide-react';
import { formatDateTimeAr } from '../../../lib/format';

interface NoteItem {
  id: string;
  title: string;
  body: string;
  pinned: boolean;
  updatedAt: string;
}

const STORAGE_KEY = 'lspd_ld_ipad_notes_v1';

const DEFAULT_NOTES: NoteItem[] = [
  {
    id: 'welcome-note',
    title: 'تعليمات غرفة العمليات LSPD-LD',
    body: 'تأكد من تسجيل الدخول في تطبيق LSPD_LD وتحديث حالة الاتصال قبل بدء الدورية الميدانية.\n\nأولويات البلاغات:\n• بلاغ إطلاق نار (أسود) — استجابة فورية\n• بلاغ سرقة (أحمر) — تأمين المحيط\n• بلاغ استغاثة (أزرق) — تعزيز أقرب وحدة',
    pinned: true,
    updatedAt: new Date().toISOString(),
  },
];

export function NotesApp() {
  const [notes, setNotes] = useState<NoteItem[]>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved) as NoteItem[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return DEFAULT_NOTES;
  });

  const [selectedId, setSelectedId] = useState<string>(notes[0]?.id ?? '');
  const [query, setQuery] = useState('');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(notes));
    } catch {
      // Ignore quota errors
    }
  }, [notes]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...notes]
      .filter((n) => !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q))
      .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.updatedAt.localeCompare(a.updatedAt));
  }, [notes, query]);

  const selected = notes.find((n) => n.id === selectedId) ?? filtered[0] ?? null;

  function createNote() {
    const newNote: NoteItem = {
      id: `note-${Date.now()}`,
      title: 'ملاحظة جديدة',
      body: '',
      pinned: false,
      updatedAt: new Date().toISOString(),
    };
    setNotes((prev) => [newNote, ...prev]);
    setSelectedId(newNote.id);
  }

  function updateSelected(patch: Partial<NoteItem>) {
    if (!selected) return;
    setNotes((prev) =>
      prev.map((n) =>
        n.id === selected.id ? { ...n, ...patch, updatedAt: new Date().toISOString() } : n
      )
    );
  }

  function deleteSelected() {
    if (!selected) return;
    const remaining = notes.filter((n) => n.id !== selected.id);
    setNotes(remaining);
    setSelectedId(remaining[0]?.id ?? '');
  }

  return (
    <div className="h-full min-h-[540px] w-full bg-[#070709] flex flex-col sm:flex-row animate-fade-in">
      {/* Right Column: Notes List */}
      <aside className="w-full sm:w-72 shrink-0 bg-[#0C0C0F] border-b sm:border-b-0 sm:border-l border-[#26262B] flex flex-col">
        <div className="p-4 border-b border-[#26262B] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-white">الملاحظات</h2>
            <button
              type="button"
              onClick={createNote}
              className="h-8 px-2.5 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center gap-1 transition-colors"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>جديدة</span>
            </button>
          </div>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[#71717A] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="بحث في الملاحظات..."
              className="w-full h-9 pr-9 pl-3 rounded-lg bg-[#050505] border border-[#26262B] text-xs text-white placeholder-[#71717A] focus:outline-none focus:border-[#DC2626]"
            />
          </div>
        </div>

        <div className="flex-1 overflow-y-auto divide-y divide-[#1C1C20] max-h-56 sm:max-h-none">
          {filtered.length === 0 ? (
            <p className="p-6 text-xs text-[#71717A] text-center">لا توجد ملاحظات.</p>
          ) : (
            filtered.map((n) => (
              <button
                key={n.id}
                type="button"
                onClick={() => setSelectedId(n.id)}
                className={`w-full text-right p-4 transition-colors ${
                  selected?.id === n.id ? 'bg-[#1D1114]' : 'hover:bg-[#141418]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <p className="text-sm font-semibold text-white truncate">{n.title || 'بدون عنوان'}</p>
                  {n.pinned && <Pin className="w-3 h-3 text-amber-400 shrink-0" />}
                </div>
                <p className="text-xs text-[#A1A1AA] line-clamp-1 mt-1">{n.body || 'لا يوجد نص...'}</p>
                <p className="text-[10px] text-[#71717A] mt-1.5 tabular-nums">{formatDateTimeAr(n.updatedAt)}</p>
              </button>
            ))
          )}
        </div>
      </aside>

      {/* Left Column: Active Note Editor */}
      <div className="flex-1 flex flex-col bg-[#070709]">
        {selected ? (
          <>
            <div className="px-5 py-3 border-b border-[#26262B] flex items-center justify-between gap-3">
              <span className="text-[11px] text-[#A1A1AA] tabular-nums">
                آخر تعديل: {formatDateTimeAr(selected.updatedAt)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => updateSelected({ pinned: !selected.pinned })}
                  className={`h-8 px-2.5 rounded-lg border text-xs inline-flex items-center gap-1 transition-colors ${
                    selected.pinned
                      ? 'bg-amber-500/20 border-amber-500/40 text-amber-300'
                      : 'bg-[#141418] border-[#26262B] text-[#A1A1AA] hover:text-white'
                  }`}
                >
                  <Pin className="w-3.5 h-3.5" />
                  <span>{selected.pinned ? 'مثبتة' : 'تثبيت'}</span>
                </button>
                <button
                  type="button"
                  onClick={deleteSelected}
                  className="h-8 px-2.5 rounded-lg bg-red-950/60 hover:bg-red-900/70 border border-red-500/35 text-red-300 text-xs inline-flex items-center gap-1 transition-colors"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>حذف</span>
                </button>
              </div>
            </div>

            <div className="flex-1 p-5 sm:p-7 flex flex-col gap-3">
              <input
                type="text"
                value={selected.title}
                onChange={(e) => updateSelected({ title: e.target.value })}
                placeholder="عنوان الملاحظة..."
                className="w-full bg-transparent font-display font-bold text-2xl text-white placeholder-[#52525B] focus:outline-none"
              />
              <textarea
                value={selected.body}
                onChange={(e) => updateSelected({ body: e.target.value })}
                placeholder="اكتب ملاحظاتك أو تقاريرك الميدانية هنا..."
                className="flex-1 min-h-[280px] w-full bg-transparent text-sm text-[#E4E4E7] leading-relaxed placeholder-[#52525B] focus:outline-none resize-none"
              />
            </div>
          </>
        ) : (
          <div className="flex-1 flex flex-col items-center justify-center p-8 text-center">
            <p className="text-sm text-[#A1A1AA] mb-4">اختر ملاحظة أو أنشئ ملاحظة جديدة.</p>
            <button
              type="button"
              onClick={createNote}
              className="px-4 py-2 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold"
            >
              ملاحظة جديدة
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
