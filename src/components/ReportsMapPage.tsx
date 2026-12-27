import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import L from 'leaflet';
import {
  CheckCircle2,
  Crosshair,
  Hand,
  Layers,
  MapPin,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  GTA_LANDMARKS,
  REPORT_TYPE_META,
  type DispatchReport,
  type RankPermissions,
  type ReportType,
} from '../types/lspd';
import { formatDateTimeAr, formatRelativeAr, formatTimeAr } from '../lib/format';

interface ReportsMapPageProps {
  reports: DispatchReport[];
  permissions: RankPermissions;
  isAdmin: boolean;
  defaultLayer: 'roadmap' | 'atlas' | 'satellite';
  selectedReportId: number | null;
  onSelectReport: (id: number | null) => void;
  onCreateReport: (payload: {
    type: ReportType;
    locationName: string;
    description: string;
    x: number;
    y: number;
  }) => Promise<void>;
  onClaimReport: (id: number) => Promise<void>;
  onCloseReport: (id: number) => Promise<void>;
  onDeleteReport: (id: number) => Promise<void>;
}

const MAP_LAYERS: Record<'roadmap' | 'atlas' | 'satellite', { label: string; url: string; bg: string }> = {
  roadmap: {
    label: 'خريطة الطرق',
    url: '/src/assets/images/gtav_map_roadmap.jpg',
    bg: '#104e8b',
  },
  atlas: {
    label: 'الأطلس',
    url: '/src/assets/images/gtav_map_atlas.jpg',
    bg: '#0fa8d2',
  },
  satellite: {
    label: 'القمر الصناعي',
    url: '/src/assets/images/gtav_map_satellite.jpg',
    bg: '#0a1929',
  },
};

const MAP_BOUNDS: L.LatLngBoundsExpression = [
  [0, 0],
  [1000, 1000],
];

export function ReportsMapPage({
  reports,
  permissions,
  isAdmin,
  defaultLayer,
  selectedReportId,
  onSelectReport,
  onCreateReport,
  onClaimReport,
  onCloseReport,
  onDeleteReport,
}: ReportsMapPageProps) {
  const mapElRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const imageOverlayRef = useRef<L.ImageOverlay | null>(null);
  const markersLayerRef = useRef<L.LayerGroup | null>(null);
  const draftMarkerRef = useRef<L.Marker | null>(null);

  const [layer, setLayer] = useState<'roadmap' | 'atlas' | 'satellite'>(defaultLayer);
  const [statusFilter, setStatusFilter] = useState<'active' | 'all' | 'open' | 'claimed' | 'closed'>('active');
  const [typeFilter, setTypeFilter] = useState<'all' | ReportType>('all');

  // Create Report Drawer / Mode
  const [creatingMode, setCreatingMode] = useState(false);
  const [newType, setNewType] = useState<ReportType>('distress');
  const [newLocation, setNewLocation] = useState(GTA_LANDMARKS[0].name);
  const [newDescription, setNewDescription] = useState('');
  const [newCoords, setNewCoords] = useState<{ x: number; y: number }>({
    x: GTA_LANDMARKS[0].x,
    y: GTA_LANDMARKS[0].y,
  });
  const [submitting, setSubmitting] = useState(false);
  const [busyActionId, setBusyActionId] = useState<number | null>(null);

  const creatingModeRef = useRef(creatingMode);
  creatingModeRef.current = creatingMode;

  const filteredReports = useMemo(() => {
    return reports.filter((r) => {
      if (statusFilter === 'active' && r.status === 'closed') return false;
      if (statusFilter !== 'all' && statusFilter !== 'active' && r.status !== statusFilter) return false;
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      return true;
    });
  }, [reports, statusFilter, typeFilter]);

  const selectedReport = useMemo(
    () => reports.find((r) => r.id === selectedReportId) ?? null,
    [reports, selectedReportId]
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapElRef.current || mapRef.current) return;

    const map = L.map(mapElRef.current, {
      crs: L.CRS.Simple,
      minZoom: -1,
      maxZoom: 3,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      attributionControl: false,
      maxBounds: [
        [-120, -120],
        [1120, 1120],
      ],
      maxBoundsViscosity: 0.85,
    });

    const overlay = L.imageOverlay(MAP_LAYERS[layer].url, MAP_BOUNDS).addTo(map);
    const markerGroup = L.layerGroup().addTo(map);

    map.fitBounds(MAP_BOUNDS);
    map.setView([360, 480], 0.25);

    map.on('click', (e: L.LeafletMouseEvent) => {
      if (!creatingModeRef.current) return;
      const x = Math.round(Math.min(1000, Math.max(0, e.latlng.lng)));
      const y = Math.round(Math.min(1000, Math.max(0, e.latlng.lat)));
      setNewCoords({ x, y });
      // Suggest nearest landmark name if very close
      let nearest = null as (typeof GTA_LANDMARKS)[number] | null;
      let bestDist = 42;
      for (const lm of GTA_LANDMARKS) {
        const d = Math.hypot(lm.x - x, lm.y - y);
        if (d < bestDist) {
          bestDist = d;
          nearest = lm;
        }
      }
      if (nearest) {
        setNewLocation(nearest.name);
      } else {
        setNewLocation(`إحداثية ميدانية (${x}, ${y})`);
      }
    });

    mapRef.current = map;
    imageOverlayRef.current = overlay;
    markersLayerRef.current = markerGroup;

    // Ensure crisp sizing after flex layout settles
    const resizeTimer = window.setTimeout(() => map.invalidateSize(), 150);

    return () => {
      window.clearTimeout(resizeTimer);
      map.remove();
      mapRef.current = null;
      imageOverlayRef.current = null;
      markersLayerRef.current = null;
      draftMarkerRef.current = null;
    };
  }, []);

  // Switch map layer
  useEffect(() => {
    if (!imageOverlayRef.current || !mapElRef.current) return;
    imageOverlayRef.current.setUrl(MAP_LAYERS[layer].url);
    mapElRef.current.style.background = MAP_LAYERS[layer].bg;
  }, [layer]);

  // Render report markers
  useEffect(() => {
    const group = markersLayerRef.current;
    if (!group) return;
    group.clearLayers();

    for (const report of filteredReports) {
      const meta = REPORT_TYPE_META[report.type];
      const isFlashing = report.status !== 'closed';
      const icon = L.divIcon({
        className: '',
        iconSize: [34, 34],
        iconAnchor: [17, 17],
        html: `
          <div class="lspd-map-marker-wrap" aria-label="${meta.label}">
            ${isFlashing ? `<span class="lspd-marker-pulse is-${report.type}"></span>` : ''}
            <span class="lspd-marker-core is-${report.type} ${isFlashing ? 'is-flashing' : 'is-closed'}"></span>
          </div>
        `,
      });

      const marker = L.marker([report.y, report.x], { icon });
      marker.bindTooltip(
        `<div style="font-weight:700;color:${report.type === 'shooting' ? '#fff' : meta.borderHex}">${meta.label}</div><div>${report.locationName}</div><div style="font-size:11px;color:#a1a1aa">${formatTimeAr(report.createdAt)}</div>`,
        { direction: 'top', offset: [0, -14], className: 'lspd-tooltip' }
      );
      marker.on('click', () => {
        onSelectReport(report.id);
      });
      marker.addTo(group);
    }
  }, [filteredReports, onSelectReport]);

  // Draft placement marker when creating report
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (creatingMode) {
      if (!draftMarkerRef.current) {
        const icon = L.divIcon({
          className: '',
          iconSize: [24, 24],
          iconAnchor: [12, 12],
          html: '<div class="lspd-draft-pin"></div>',
        });
        draftMarkerRef.current = L.marker([newCoords.y, newCoords.x], { icon }).addTo(map);
      } else {
        draftMarkerRef.current.setLatLng([newCoords.y, newCoords.x]);
      }
    } else if (draftMarkerRef.current) {
      draftMarkerRef.current.remove();
      draftMarkerRef.current = null;
    }
  }, [creatingMode, newCoords]);

  // Fly to selected report
  useEffect(() => {
    if (!selectedReport || !mapRef.current) return;
    mapRef.current.flyTo([selectedReport.y, selectedReport.x], Math.max(mapRef.current.getZoom(), 1.25), {
      duration: 0.6,
    });
  }, [selectedReport?.id]);

  async function handleSubmitReport(e: FormEvent) {
    e.preventDefault();
    if (!newLocation.trim()) return;
    setSubmitting(true);
    try {
      await onCreateReport({
        type: newType,
        locationName: newLocation.trim(),
        description: newDescription.trim(),
        x: newCoords.x,
        y: newCoords.y,
      });
      setNewDescription('');
      setCreatingMode(false);
    } finally {
      setSubmitting(false);
    }
  }

  async function runAction(id: number, fn: (id: number) => Promise<void>) {
    setBusyActionId(id);
    try {
      await fn(id);
    } finally {
      setBusyActionId(null);
    }
  }

  const canCreate = isAdmin || permissions.canCreateReport;
  const canClaim = isAdmin || permissions.canClaimReport;
  const canClose = isAdmin || permissions.canCloseReport;

  return (
    <div className="space-y-5 animate-fade-in">
      {/* Page Header & Legend */}
      <div className="flex flex-col xl:flex-row xl:items-end justify-between gap-4">
        <div>
          <h2 className="font-display font-bold text-2xl text-white">قسم البلاغات والخريطة</h2>
          <div className="mt-1.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-[#E4E4E7]">
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#2563EB] inline-block" />
              بلاغ استغاثة (أزرق)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#DC2626] inline-block" />
              بلاغ سرقة (أحمر)
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="w-2.5 h-2.5 rounded-full bg-[#020617] border border-white inline-block" />
              بلاغ إطلاق نار (أسود)
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Map Style Selector */}
          <div className="flex items-center gap-1 p-1 rounded-lg bg-[#0E0E12] border border-[#26262B]">
            <Layers className="w-3.5 h-3.5 text-[#71717A] mx-1.5" />
            {(Object.keys(MAP_LAYERS) as Array<keyof typeof MAP_LAYERS>).map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => setLayer(key)}
                className={`px-3 py-1 rounded-md text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  layer === key ? 'bg-[#DC2626] text-white' : 'text-[#A1A1AA] hover:text-white'
                }`}
              >
                {MAP_LAYERS[key].label}
              </button>
            ))}
          </div>

          {canCreate && (
            <button
              type="button"
              onClick={() => {
                setCreatingMode((prev) => !prev);
                onSelectReport(null);
              }}
              className={`h-9 px-4 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 ${
                creatingMode
                  ? 'bg-red-600/20 text-red-300 border border-red-500/40'
                  : 'bg-[#DC2626] hover:bg-[#B91C1C] text-white'
              }`}
            >
              {creatingMode ? <X className="w-3.5 h-3.5" /> : <Plus className="w-3.5 h-3.5" />}
              <span>{creatingMode ? 'إلغاء إرسال البلاغ' : 'إرسال بلاغ جديد'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Main Split: GTA V Interactive Map + Side Dispatch Feed */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5 items-stretch">
        {/* Map Column */}
        <div className="xl:col-span-8 relative rounded-xl overflow-hidden border border-[#26262B] bg-[#0E0E12] min-h-[480px] lg:min-h-[640px]">
          <div
            ref={mapElRef}
            className="lspd-map-container w-full h-full min-h-[480px] lg:min-h-[640px] z-0"
            style={{ cursor: creatingMode ? 'crosshair' : 'grab' }}
          />

          {creatingMode && (
            <div className="absolute top-3 right-3 left-3 sm:left-auto z-[400] px-4 py-2.5 rounded-lg bg-[#080809]/92 border border-[#DC2626]/60 backdrop-blur-sm text-xs text-white flex items-center gap-2">
              <Crosshair className="w-4 h-4 text-[#F87171] shrink-0" />
              <span>اضغط على أي موقع في خريطة GTA V لتحديد مكان البلاغ مباشرة.</span>
            </div>
          )}

          {/* Map quick-focus landmark selector */}
          <div className="absolute bottom-3 right-3 z-[400] flex items-center gap-2">
            <select
              aria-label="الانتقال السريع إلى موقع"
              defaultValue=""
              onChange={(e) => {
                const lm = GTA_LANDMARKS.find((item) => item.id === e.target.value);
                if (!lm || !mapRef.current) return;
                mapRef.current.flyTo([lm.y, lm.x], 1.5, { duration: 0.6 });
                if (creatingMode) {
                  setNewCoords({ x: lm.x, y: lm.y });
                  setNewLocation(lm.name);
                }
              }}
              className="h-9 px-3 rounded-lg bg-[#080809]/92 border border-[#2E2427] text-xs text-white focus:outline-none focus:border-[#DC2626]"
            >
              <option value="" disabled>انتقال سريع لموقع...</option>
              {GTA_LANDMARKS.map((lm) => (
                <option key={lm.id} value={lm.id}>
                  {lm.name}
                </option>
              ))}
            </select>
          </div>

          {/* Selected Report Details Floating Sheet */}
          {selectedReport && !creatingMode && (
            <div className="absolute bottom-3 left-3 right-3 sm:right-auto sm:w-[360px] z-[400] rounded-xl bg-[#080809]/95 border border-[#2E2427] backdrop-blur-md p-5 shadow-2xl animate-fade-in">
              <div className="flex items-start justify-between gap-3 mb-3">
                <div>
                  <span
                    className={`inline-block text-xs font-semibold mb-1 ${REPORT_TYPE_META[selectedReport.type].textClass}`}
                  >
                    {REPORT_TYPE_META[selectedReport.type].label} ({REPORT_TYPE_META[selectedReport.type].colorLabel}) · #{selectedReport.id}
                  </span>
                  <h3 className="font-display font-bold text-base text-white">{selectedReport.locationName}</h3>
                </div>
                <button
                  type="button"
                  onClick={() => onSelectReport(null)}
                  className="text-[#A1A1AA] hover:text-white p-1"
                  aria-label="إغلاق التفاصيل"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {selectedReport.description && (
                <p className="text-xs text-[#E4E4E7] leading-relaxed mb-3">{selectedReport.description}</p>
              )}

              <div className="space-y-1.5 text-xs text-[#A1A1AA] border-t border-[#26262B] pt-3 mb-4">
                <div className="flex justify-between gap-2">
                  <span>وقت الإرسال</span>
                  <span className="text-white tabular-nums">{formatDateTimeAr(selectedReport.createdAt)}</span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>الإحداثيات</span>
                  <span className="font-mono text-[#E4E4E7] tabular-nums">
                    X: {Math.round(selectedReport.x)} / Y: {Math.round(selectedReport.y)}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>المرسل</span>
                  <span className="text-white">
                    {selectedReport.createdByName} ({selectedReport.createdByCode})
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span>الحالة</span>
                  <span
                    className={
                      selectedReport.status === 'open'
                        ? 'text-amber-300 font-medium'
                        : selectedReport.status === 'claimed'
                        ? 'text-red-300 font-medium'
                        : 'text-emerald-400 font-medium'
                    }
                  >
                    {selectedReport.status === 'open'
                      ? 'مفتوح (بانتظار الاستلام)'
                      : selectedReport.status === 'claimed'
                      ? `مستلم بواسطة ${selectedReport.claimedByName}`
                      : `مغلق (${selectedReport.closedByName ?? '—'})`}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedReport.status !== 'closed' && canClaim && (
                  <button
                    type="button"
                    disabled={busyActionId === selectedReport.id}
                    onClick={() => void runAction(selectedReport.id, onClaimReport)}
                    className="flex-1 h-9 px-3 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <Hand className="w-3.5 h-3.5" />
                    <span>{selectedReport.status === 'claimed' ? 'تحديث الاستلام لي' : 'استلام البلاغ'}</span>
                  </button>
                )}
                {selectedReport.status !== 'closed' && canClose && (
                  <button
                    type="button"
                    disabled={busyActionId === selectedReport.id}
                    onClick={() => void runAction(selectedReport.id, onCloseReport)}
                    className="flex-1 h-9 px-3 rounded-lg bg-[#1A1A1F] hover:bg-emerald-900/60 text-emerald-300 border border-[#3A2226] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>إغلاق البلاغ</span>
                  </button>
                )}
                {isAdmin && (
                  <button
                    type="button"
                    disabled={busyActionId === selectedReport.id}
                    onClick={async () => {
                      await runAction(selectedReport.id, onDeleteReport);
                      onSelectReport(null);
                    }}
                    className="h-9 px-3 rounded-lg bg-red-950/60 hover:bg-red-900/70 text-red-300 border border-red-500/40 text-xs font-semibold inline-flex items-center justify-center gap-1"
                    title="حذف البلاغ"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Right Side Panel: Either New Report Form OR Live Reports List */}
        <div className="xl:col-span-4 rounded-xl bg-[#0E0E12] border border-[#26262B] flex flex-col max-h-[640px] overflow-hidden">
          {creatingMode ? (
            <form onSubmit={handleSubmitReport} className="p-5 space-y-4 overflow-y-auto">
              <div className="border-b border-[#26262B] pb-3">
                <h3 className="font-display font-bold text-lg text-white">إرسال بلاغ جديد</h3>
                <p className="text-xs text-[#A1A1AA] mt-0.5">
                  سيظهر البلاغ فوراً مع علامة تومض على خريطة جميع المستخدمين.
                </p>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-2">نوع البلاغ</label>
                <div className="grid grid-cols-3 gap-2">
                  {(['distress', 'robbery', 'shooting'] as ReportType[]).map((type) => {
                    const meta = REPORT_TYPE_META[type];
                    const active = newType === type;
                    return (
                      <button
                        key={type}
                        type="button"
                        onClick={() => setNewType(type)}
                        className={`p-2.5 rounded-lg border text-xs font-semibold text-center transition-colors ${
                          active
                            ? type === 'distress'
                              ? 'bg-[#2563EB]/25 border-[#60A5FA] text-white'
                              : type === 'robbery'
                              ? 'bg-red-600/25 border-red-400 text-white'
                              : 'bg-black border-white text-white'
                            : 'bg-[#050505] border-[#2E2427] text-[#A1A1AA] hover:text-white'
                        }`}
                      >
                        {meta.label.replace('بلاغ ', '')}
                        <span className="block text-[10px] opacity-80 mt-0.5">{meta.colorLabel}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">اختر موقعاً معروفاً</label>
                <select
                  onChange={(e) => {
                    const lm = GTA_LANDMARKS.find((item) => item.id === e.target.value);
                    if (!lm) return;
                    setNewLocation(lm.name);
                    setNewCoords({ x: lm.x, y: lm.y });
                    mapRef.current?.flyTo([lm.y, lm.x], 1.5, { duration: 0.5 });
                  }}
                  defaultValue={GTA_LANDMARKS[0].id}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white focus:outline-none focus:border-[#DC2626]"
                >
                  {GTA_LANDMARKS.map((lm) => (
                    <option key={lm.id} value={lm.id}>
                      {lm.name} — {lm.zone}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">اسم الموقع</label>
                <input
                  type="text"
                  required
                  value={newLocation}
                  onChange={(e) => setNewLocation(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <div className="flex items-center justify-between text-xs text-[#A1A1AA] px-3 py-2 rounded-lg bg-[#050505] border border-[#26262B] tabular-nums">
                <span>إحداثيات الخريطة</span>
                <span className="font-mono text-[#F87171]">
                  X: {newCoords.x} · Y: {newCoords.y}
                </span>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#E4E4E7] mb-1.5">تفاصيل البلاغ</label>
                <textarea
                  rows={3}
                  value={newDescription}
                  onChange={(e) => setNewDescription(e.target.value)}
                  placeholder="وصف الحالة، عدد المشتبه بهم، المركبات..."
                  className="w-full p-3 rounded-lg bg-[#050505] border border-[#2E2427] text-sm text-white placeholder-[#52525B] focus:outline-none focus:border-[#DC2626]"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full h-11 rounded-lg bg-[#DC2626] hover:bg-[#B91C1C] text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors"
              >
                <MapPin className="w-4 h-4" />
                <span>{submitting ? 'جاري الإرسال...' : 'نشر البلاغ فوراً'}</span>
              </button>
            </form>
          ) : (
            <>
              <div className="p-4 border-b border-[#26262B] space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-bold text-base text-white">قائمة البلاغات</h3>
                  <span className="font-mono text-xs text-[#A1A1AA] tabular-nums">{filteredReports.length}</span>
                </div>

                <div className="flex flex-wrap gap-1">
                  {([
                    ['active', 'النشطة'],
                    ['open', 'مفتوحة'],
                    ['claimed', 'مستلمة'],
                    ['closed', 'مغلقة'],
                    ['all', 'الكل'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setStatusFilter(key)}
                      className={`px-2.5 py-1 rounded-md text-xs font-medium transition-colors ${
                        statusFilter === key
                          ? 'bg-[#DC2626] text-white'
                          : 'bg-[#050505] text-[#A1A1AA] hover:text-white'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>

                <div className="flex flex-wrap gap-1">
                  {([
                    ['all', 'جميع الأنواع'],
                    ['distress', 'استغاثة'],
                    ['robbery', 'سرقة'],
                    ['shooting', 'إطلاق نار'],
                  ] as const).map(([key, label]) => (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setTypeFilter(key)}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors ${
                        typeFilter === key
                          ? 'bg-[#1A1A1F] text-white border border-[#DC2626]/60'
                          : 'text-[#A1A1AA] hover:text-white border border-transparent'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex-1 overflow-y-auto divide-y divide-[#26262B]">
                {filteredReports.length === 0 ? (
                  <div className="p-8 text-center text-sm text-[#A1A1AA]">
                    لا توجد بلاغات مطابقة للتصفية الحالية.
                  </div>
                ) : (
                  filteredReports.map((report) => {
                    const meta = REPORT_TYPE_META[report.type];
                    const selected = selectedReportId === report.id;
                    return (
                      <div
                        key={report.id}
                        onClick={() => onSelectReport(report.id)}
                        role="button"
                        tabIndex={0}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') onSelectReport(report.id);
                        }}
                        className={`p-4 cursor-pointer transition-colors ${
                          selected ? 'bg-[#211014]' : 'hover:bg-[#181012]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className={`text-xs font-semibold ${meta.textClass}`}>
                              {meta.label} · #{report.id}
                            </p>
                            <p className="text-sm font-semibold text-white truncate mt-0.5">
                              {report.locationName}
                            </p>
                          </div>
                          <span className="text-[11px] text-[#A1A1AA] tabular-nums whitespace-nowrap shrink-0">
                            {formatTimeAr(report.createdAt)}
                          </span>
                        </div>

                        {report.description && (
                          <p className="text-xs text-[#A1A1AA] line-clamp-2 mt-1.5">{report.description}</p>
                        )}

                        <div className="mt-2.5 flex items-center justify-between text-[11px] text-[#A1A1AA]">
                          <span>{formatRelativeAr(report.createdAt)}</span>
                          <span
                            className={
                              report.status === 'open'
                                ? 'text-amber-300'
                                : report.status === 'claimed'
                                ? 'text-red-300'
                                : 'text-emerald-400'
                            }
                          >
                            {report.status === 'open'
                              ? 'بانتظار الاستلام'
                              : report.status === 'claimed'
                              ? `مستلم: ${report.claimedByName}`
                              : 'مغلق'}
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
