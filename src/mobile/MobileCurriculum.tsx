import React, { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Printer,
  Search,
  Wand2,
} from 'lucide-react';
import { AppDatabase, LessonPlan, ToastMessage } from '../types/app';
import { useTeachingMaterialsData } from '../hooks/useTeachingMaterialsData';
import {
  exportLessonPlanDocx,
  exportLessonPlanPdf,
  exportObjectivesPdf,
} from '../services/exportService';
import { cn } from '../components/ui/primitives';
import {
  MobileEmpty,
  MobileFilterTrigger,
  MobileSegmented,
  MobileSheet,
  mBtnPrimaryCls,
  mBtnSecondaryCls,
  mCardCls,
  mInputCls,
  mLabelCls,
  mSelectCls,
} from './ui';

interface MobileCurriculumProps {
  db: AppDatabase;
  initialTab?: string;
  activeClassId?: string;
  onSelectClass?: (classId: string) => void;
  onTabChange?: (tab: string) => void;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: ToastMessage['tone']) => void;
}

type CurrTab = 'cptp' | 'promes' | 'modul' | 'bahan';

export const MobileCurriculum: React.FC<MobileCurriculumProps> = ({
  db,
  initialTab,
  activeClassId: sharedClassId,
  onSelectClass,
  onTabChange,
  onUpdate,
  notify,
}) => {
  const {
    capaianList,
    objectives,
    promesMappings,
    lessonPlans,
    teachingResources,
    getLockedWeeks,
    autoDistributePromesJP,
  } = useTeachingMaterialsData(db, onUpdate);

  const resolveTab = (t?: string): CurrTab =>
    t === 'promes' || t === 'modul' || t === 'bahan' ? t : 'cptp';

  const [tab, setTab] = useState<CurrTab>(() => resolveTab(initialTab));
  const [classId, setClassId] = useState<string>(sharedClassId || db.classes[0]?.id || '');
  const [search, setSearch] = useState('');
  const [filterOpen, setFilterOpen] = useState(false);
  const [expandedCpId, setExpandedCpId] = useState<string | null>(null);
  const [previewPlan, setPreviewPlan] = useState<LessonPlan | null>(null);

  useEffect(() => {
    if (initialTab) setTab(resolveTab(initialTab));
  }, [initialTab]);

  useEffect(() => {
    if (sharedClassId && db.classes.some((c) => c.id === sharedClassId)) {
      setClassId(sharedClassId);
    }
  }, [sharedClassId, db.classes]);

  const handleTabChange = (next: CurrTab) => {
    setTab(next);
    onTabChange?.(next);
  };

  const handleClassChange = (nextId: string) => {
    setClassId(nextId);
    onSelectClass?.(nextId);
  };

  const activeClassId =
    db.classes.some((c) => c.id === classId) ? classId : db.classes[0]?.id || '';
  const activeClass = useMemo(
    () => db.classes.find((c) => c.id === activeClassId),
    [db.classes, activeClassId],
  );
  const q = search.trim().toLowerCase();

  const filteredObjectives = useMemo(
    () =>
      objectives
        .filter((o) => !activeClassId || o.classId === activeClassId)
        .filter(
          (o) =>
            !q ||
            o.kode.toLowerCase().includes(q) ||
            o.tujuanText.toLowerCase().includes(q) ||
            o.elemen.toLowerCase().includes(q),
        ),
    [objectives, activeClassId, q],
  );

  const filteredCp = useMemo(
    () =>
      capaianList
        .filter((c) => !activeClassId || c.classId === activeClassId)
        .filter(
          (c) =>
            !q ||
            c.cpCode.toLowerCase().includes(q) ||
            c.elemen.toLowerCase().includes(q) ||
            c.capaianText.toLowerCase().includes(q),
        ),
    [capaianList, activeClassId, q],
  );

  const filteredPlans = useMemo(
    () =>
      lessonPlans
        .filter(
          (p) =>
            !activeClassId ||
            p.classId === activeClassId ||
            (p.classIds || []).includes(activeClassId),
        )
        .filter(
          (p) =>
            !q ||
            p.judul.toLowerCase().includes(q) ||
            p.tujuan.toLowerCase().includes(q),
        ),
    [lessonPlans, activeClassId, q],
  );

  const filteredResources = useMemo(
    () =>
      teachingResources.filter(
        (r) => !q || r.title.toLowerCase().includes(q) || r.notes.toLowerCase().includes(q),
      ),
    [teachingResources, q],
  );

  const promesJpByTp = useMemo(() => {
    const map = new Map<string, number>();
    promesMappings.forEach((m) => {
      map.set(m.tpId, (map.get(m.tpId) || 0) + m.jpCount);
    });
    return map;
  }, [promesMappings]);

  const handleAutoDistribute = () => {
    const sem = db.settings.profile.semester;
    const semObjs = filteredObjectives.filter((o) => o.semester === sem);
    if (semObjs.length === 0) {
      notify(`Belum ada ${db.settings.labels.tujuan} untuk semester ${sem}.`, 'error');
      return;
    }
    autoDistributePromesJP(semObjs, activeClass?.jpPerMinggu || 4, sem);
    notify(`${db.settings.labels.promes} ${sem} berhasil didistribusikan otomatis.`, 'success');
  };

  return (
    <div className="space-y-2.5">
      <MobileSegmented
        active={tab}
        onChange={handleTabChange}
        items={[
          { id: 'cptp', label: `${db.settings.labels.capaian}/${db.settings.labels.tujuan}` },
          { id: 'promes', label: db.settings.labels.promes },
          { id: 'modul', label: 'Modul', count: filteredPlans.length },
          { id: 'bahan', label: 'Bahan' },
        ]}
      />

      {activeClass ? (
        <MobileFilterTrigger
          label={`${activeClass.nama} · ${activeClass.mapel} · ${activeClass.jpPerMinggu} JP/mgg`}
          onClick={() => setFilterOpen(true)}
          rightSlot={<span className="text-[11.5px] font-semibold text-[#1D4ED8] shrink-0">Ganti</span>}
        />
      ) : null}

      <div className="relative">
        <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6C88AA]" />
        <input
          type="search"
          className={cn(mInputCls, 'pl-9')}
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari perangkat ajar..."
        />
      </div>

      {/* TAB: CP / TP (Read-friendly) */}
      {tab === 'cptp' ? (
        filteredCp.length === 0 && filteredObjectives.length === 0 ? (
          <MobileEmpty
            title={`Belum ada ${db.settings.labels.capaian}/${db.settings.labels.tujuan}`}
            description="Tambahkan atau susun perangkat ajar lengkap melalui layar desktop."
          />
        ) : (
          <div className="space-y-2">
            {filteredCp.map((cp) => {
              const expanded = expandedCpId === cp.id;
              const children = filteredObjectives.filter((o) => o.cpId === cp.id);
              return (
                <div key={cp.id} className={cn(mCardCls, 'overflow-hidden')}>
                  <button
                    type="button"
                    onClick={() => setExpandedCpId(expanded ? null : cp.id)}
                    className="flex w-full items-start justify-between gap-2 p-3 text-left"
                  >
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold text-[#4F6A8C]">
                        {cp.cpCode} · {cp.elemen} · {cp.phase}
                      </p>
                      <p
                        className={cn(
                          'mt-1 text-[12.5px] leading-relaxed text-[#0F2440]',
                          !expanded && 'line-clamp-2',
                        )}
                      >
                        {cp.capaianText}
                      </p>
                    </div>
                    {expanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0 text-[#4F6A8C] mt-0.5" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0 text-[#4F6A8C] mt-0.5" />
                    )}
                  </button>
                  {expanded && children.length > 0 ? (
                    <div className="border-t border-[#DCE7F5] divide-y divide-[#DCE7F5] bg-[#EBF2FB]">
                      {children.map((o) => (
                        <div key={o.id} className="px-3 py-2.5">
                          <p className="text-[11px] font-semibold text-[#4F6A8C] tabular-nums">
                            {o.kode} · {o.semester} · {o.alokasiJP} JP
                          </p>
                          <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#0F2440]">
                            {o.tujuanText}
                          </p>
                        </div>
                      ))}
                    </div>
                  ) : null}
                </div>
              );
            })}

            {filteredObjectives.filter((o) => !o.cpId).length > 0 ? (
              <div className={cn(mCardCls, 'overflow-hidden divide-y divide-[#DCE7F5]')}>
                {filteredObjectives
                  .filter((o) => !o.cpId)
                  .map((o) => (
                    <div key={o.id} className="p-3">
                      <p className="text-[11px] font-semibold text-[#4F6A8C] tabular-nums">
                        {o.kode} · {o.elemen} · {o.semester} · {o.alokasiJP} JP
                      </p>
                      <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#0F2440]">
                        {o.tujuanText}
                      </p>
                    </div>
                  ))}
              </div>
            ) : null}
          </div>
        )
      ) : null}

      {/* TAB: PROTA / PROMES */}
      {tab === 'promes' ? (
        <div className="space-y-2">
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleAutoDistribute}
              className={cn(mBtnPrimaryCls, 'w-full')}
            >
              <Wand2 className="h-3.5 w-3.5" />
              <span>Auto-Distribusi</span>
            </button>
            <button
              type="button"
              onClick={() =>
                exportObjectivesPdf(filteredObjectives, activeClass, db.settings, {
                  promesMappings,
                  promesSemester: db.settings.profile.semester,
                  lockedMap: getLockedWeeks(db.settings.profile.semester),
                })
              }
              className={cn(mBtnSecondaryCls, 'w-full')}
            >
              <Printer className="h-3.5 w-3.5" />
              <span>Cetak PDF</span>
            </button>
          </div>

          {filteredObjectives.length === 0 ? (
            <MobileEmpty title="Belum ada tujuan pembelajaran" />
          ) : (
            <div className={cn(mCardCls, 'overflow-hidden divide-y divide-[#DCE7F5]')}>
              {filteredObjectives.map((o) => {
                const dist = promesJpByTp.get(o.id) || 0;
                const pct = o.alokasiJP > 0 ? Math.min(100, Math.round((dist / o.alokasiJP) * 100)) : 0;
                return (
                  <div key={o.id} className="p-3">
                    <div className="flex items-center justify-between gap-2 text-[11px] text-[#4F6A8C]">
                      <span className="font-bold text-[#0F2440]">{o.kode} · {o.semester}</span>
                      <span className="tabular-nums font-semibold">
                        {dist}/{o.alokasiJP} JP
                      </span>
                    </div>
                    <p className="mt-1 text-[12.5px] leading-relaxed text-[#334E6F]">{o.tujuanText}</p>
                    <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-[#DCE7F5]">
                      <div
                        className="h-full rounded-full bg-[#1D4ED8]"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : null}

      {/* TAB: MODUL AJAR (Read & Quick Download Focus) */}
      {tab === 'modul' ? (
        filteredPlans.length === 0 ? (
          <MobileEmpty
            title={`Belum ada ${db.settings.labels.modulAjar}`}
            description="Buat modul ajar lengkap melalui layar desktop agar nyaman disusun."
          />
        ) : (
          <div className="space-y-2">
            {filteredPlans.map((plan) => {
              const obj = objectives.find((o) => o.id === plan.objectiveId);
              return (
                <div key={plan.id} className={cn(mCardCls, 'p-3')}>
                  <p className="text-[11px] font-medium text-[#4F6A8C] tabular-nums">
                    Pert. {plan.pertemuanKe} · {plan.durasiJP} JP · {plan.status || 'Draf'}
                  </p>
                  <h3 className="mt-0.5 text-[13.5px] font-bold text-[#0F2440] leading-snug">
                    {plan.judul}
                  </h3>
                  {plan.tujuan ? (
                    <p className="mt-1 text-[12px] leading-relaxed text-[#334E6F] line-clamp-2">
                      {plan.tujuan}
                    </p>
                  ) : null}
                  <div className="mt-2.5 flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => setPreviewPlan(plan)}
                      className={cn(mBtnPrimaryCls, 'flex-1')}
                    >
                      Baca
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        void exportLessonPlanDocx(plan, activeClass, obj, db.settings)
                      }
                      className={mBtnSecondaryCls}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Word</span>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        exportLessonPlanPdf(plan, activeClass, obj, db.settings)
                      }
                      className={mBtnSecondaryCls}
                    >
                      <Printer className="h-3.5 w-3.5" />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : null}

      {/* TAB: BAHAN AJAR */}
      {tab === 'bahan' ? (
        filteredResources.length === 0 ? (
          <MobileEmpty
            title="Belum ada bahan ajar"
            description="Tautan materi, slide, video, atau LKPD akan tampil di sini."
          />
        ) : (
          <div className={cn(mCardCls, 'overflow-hidden divide-y divide-[#DCE7F5]')}>
            {filteredResources.map((r) => (
              <div key={r.id} className="flex items-start justify-between gap-2 p-3">
                <div className="min-w-0">
                  <p className="text-[10.5px] font-semibold uppercase text-[#4F6A8C]">
                    {r.resourceType}
                  </p>
                  <p className="text-[13px] font-semibold text-[#0F2440] truncate">{r.title}</p>
                  {r.notes ? (
                    <p className="mt-0.5 text-[11.5px] text-[#4F6A8C] line-clamp-2">{r.notes}</p>
                  ) : null}
                </div>
                {r.urlOrDriveId && r.urlOrDriveId.startsWith('http') ? (
                  <a
                    href={r.urlOrDriveId}
                    target="_blank"
                    rel="noreferrer"
                    className={cn(mBtnSecondaryCls, 'h-8 px-2.5 text-[11.5px]')}
                  >
                    <ExternalLink className="h-3.5 w-3.5" />
                    <span>Buka</span>
                  </a>
                ) : null}
              </div>
            ))}
          </div>
        )
      ) : null}

      {/* Filter Sheet */}
      <MobileSheet
        open={filterOpen}
        onClose={() => setFilterOpen(false)}
        title="Pilih Kelas"
      >
        <div>
          <label className={mLabelCls}>Kelas / Mata Pelajaran</label>
          <select
            className={mSelectCls}
            value={activeClassId}
            onChange={(e) => {
              handleClassChange(e.target.value);
              setFilterOpen(false);
            }}
          >
            {db.classes.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nama} — {c.mapel}
              </option>
            ))}
          </select>
        </div>
      </MobileSheet>

      {/* Readable Lesson Plan Preview Sheet */}
      <MobileSheet
        open={Boolean(previewPlan)}
        onClose={() => setPreviewPlan(null)}
        title={previewPlan?.judul || ''}
        subtitle={
          previewPlan
            ? `Pertemuan ${previewPlan.pertemuanKe} · ${previewPlan.durasiJP} JP · ${previewPlan.status || 'Draf'}`
            : undefined
        }
        footer={
          previewPlan ? (
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() =>
                  void exportLessonPlanDocx(
                    previewPlan,
                    activeClass,
                    objectives.find((o) => o.id === previewPlan.objectiveId),
                    db.settings,
                  )
                }
                className={cn(mBtnSecondaryCls, 'w-full')}
              >
                <FileText className="h-3.5 w-3.5" />
                <span>Unduh Word</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  exportLessonPlanPdf(
                    previewPlan,
                    activeClass,
                    objectives.find((o) => o.id === previewPlan.objectiveId),
                    db.settings,
                  )
                }
                className={cn(mBtnPrimaryCls, 'w-full')}
              >
                <Printer className="h-3.5 w-3.5" />
                <span>Unduh PDF</span>
              </button>
            </div>
          ) : undefined
        }
      >
        {previewPlan ? (
          <div className="space-y-3 text-[12.5px] leading-relaxed text-[#334E6F]">
            {[
              { label: 'Tujuan Pembelajaran', value: previewPlan.tujuan },
              { label: 'Pemahaman Bermakna', value: previewPlan.pemahamanBermakna },
              { label: 'Pertanyaan Pemantik', value: previewPlan.pemantik },
              { label: 'Pendahuluan', value: previewPlan.pendahuluan },
              { label: 'Kegiatan Inti', value: previewPlan.kegiatanInti },
              { label: 'Penutup', value: previewPlan.penutup },
              { label: 'Asesmen', value: previewPlan.asesmen },
              { label: 'Refleksi Guru', value: previewPlan.refleksi },
            ]
              .filter((sec) => Boolean(sec.value && sec.value.trim()))
              .map((sec) => (
                <div key={sec.label}>
                  <h4 className="text-[11px] font-semibold text-[#0F2440] mb-0.5">{sec.label}</h4>
                  <p className="whitespace-pre-line">{sec.value}</p>
                </div>
              ))}
          </div>
        ) : null}
      </MobileSheet>
    </div>
  );
};
