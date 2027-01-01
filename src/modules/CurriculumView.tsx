import React, { useMemo, useState } from 'react';
import {
  BookMarked,
  BookOpen,
  CalendarDays,
  FileText,
  Filter,
  FolderOpen,
  GraduationCap,
  Layers,
  Target,
} from 'lucide-react';
import { AppDatabase, NavRoute } from '../types/app';
import { useTeachingMaterialsData } from '../hooks/useTeachingMaterialsData';
import { cn } from '../components/ui/primitives';
import { CpTpAtpTab } from './curriculum/CpTpAtpTab';
import { ProtaPromesTab } from './curriculum/ProtaPromesTab';
import { LessonPlanTab } from './curriculum/LessonPlanTab';
import { ResourcesTab } from './curriculum/ResourcesTab';

interface CurriculumViewProps {
  db: AppDatabase;
  initialTab?: string;
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void;
  notify: (title: string, tone?: 'success' | 'error' | 'info') => void;
  onNavigate: (route: NavRoute, options?: { tab?: string; classId?: string }) => void;
}

const VALID_TABS = new Set(['cp-tp', 'prota-promes', 'modul', 'bahan']);

function mapInitialTab(raw?: string): string {
  if (!raw) return 'cp-tp';
  if (VALID_TABS.has(raw)) return raw;
  if (raw === 'prota' || raw === 'promes') return 'prota-promes';
  if (raw === 'cp') return 'cp-tp';
  return 'cp-tp';
}

export const CurriculumView: React.FC<CurriculumViewProps> = ({
  db,
  initialTab,
  onUpdate,
  notify,
  onNavigate,
}) => {
  const labels = db.settings.labels;
  const isK13 = db.settings.curriculumPreset === 'k13';
  const data = useTeachingMaterialsData(db, onUpdate);

  const [activeTab, setActiveTab] = useState<string>(mapInitialTab(initialTab));

  // Global Filter Header state
  const uniqueMapel = useMemo(
    () => Array.from(new Set(db.classes.map((c) => c.mapel).filter(Boolean))),
    [db.classes],
  );
  const uniqueTingkat = useMemo(
    () => Array.from(new Set(db.classes.map((c) => c.tingkat).filter(Boolean))),
    [db.classes],
  );

  const [mapelFilter, setMapelFilter] = useState<string>('all');
  const [tingkatFilter, setTingkatFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>('all');

  const matchingClassIds = useMemo(() => {
    const matched = db.classes.filter((c) => {
      if (mapelFilter !== 'all' && c.mapel !== mapelFilter) return false;
      if (tingkatFilter !== 'all' && c.tingkat !== tingkatFilter) return false;
      return true;
    });
    return new Set(matched.map((c) => c.id));
  }, [db.classes, mapelFilter, tingkatFilter]);

  const activeClass = useMemo(
    () => db.classes.find((c) => matchingClassIds.has(c.id)) || db.classes[0],
    [db.classes, matchingClassIds],
  );

  const filteredCapaian = useMemo(
    () => data.capaianList.filter((c) => matchingClassIds.size === 0 || matchingClassIds.has(c.classId)),
    [data.capaianList, matchingClassIds],
  );

  const filteredObjectives = useMemo(
    () => data.objectives.filter((o) => matchingClassIds.size === 0 || matchingClassIds.has(o.classId)),
    [data.objectives, matchingClassIds],
  );

  const filteredPlans = useMemo(
    () =>
      data.lessonPlans.filter(
        (p) =>
          matchingClassIds.size === 0 ||
          matchingClassIds.has(p.classId) ||
          (p.classIds || []).some((cid) => matchingClassIds.has(cid)),
      ),
    [data.lessonPlans, matchingClassIds],
  );

  const filteredObjectiveIds = useMemo(
    () => new Set(filteredObjectives.map((o) => o.id)),
    [filteredObjectives],
  );

  const filteredResources = useMemo(
    () =>
      data.teachingResources.filter(
        (r) => !r.tpId || matchingClassIds.size === 0 || filteredObjectiveIds.has(r.tpId),
      ),
    [data.teachingResources, filteredObjectiveIds, matchingClassIds],
  );

  const totalPlanJP = useMemo(
    () => filteredObjectives.reduce((sum, o) => sum + (Number(o.alokasiJP) || 0), 0),
    [filteredObjectives],
  );

  const readyPlansCount = useMemo(
    () => filteredPlans.filter((p) => p.status === 'Siap Pakai' || p.status === 'Dipakai di Kelas').length,
    [filteredPlans],
  );

  const tabs = [
    {
      id: 'cp-tp',
      label: isK13 ? 'KI, KD & IPK' : `${labels.capaian}, ${labels.tujuan} & ${labels.alur}`,
      count: filteredObjectives.length,
      icon: Layers,
    },
    {
      id: 'prota-promes',
      label: `${labels.prota} & ${labels.promes}`,
      icon: CalendarDays,
    },
    {
      id: 'modul',
      label: labels.modulAjar,
      count: filteredPlans.length,
      icon: FileText,
    },
    {
      id: 'bahan',
      label: 'Bahan Ajar & Media',
      count: filteredResources.length,
      icon: FolderOpen,
    },
  ];

  const curriculumLabel = isK13
    ? 'Kurikulum 2013'
    : db.settings.curriculumPreset === 'kemenag'
      ? 'Kemenag'
      : 'Kurikulum Merdeka';

  return (
    <div className="space-y-5 font-sans">
      {/* Vibrant Page Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start sm:items-center gap-4">
          <div className="flex h-14 w-14 shrink-0 items-center justify-center rounded-2xl bg-[#2563EB] text-white shadow-[0_6px_16px_rgba(37,99,235,0.28)]">
            <BookOpen className="h-7 w-7" strokeWidth={2} />
          </div>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-[#0F2440]">Perangkat Ajar</h1>
            <p className="mt-0.5 text-sm text-[#4F6A8C]">
              Alur perencanaan lengkap: {labels.capaian} → {labels.tujuan} → {labels.prota}/{labels.promes} →{' '}
              {labels.modulAjar} &amp; katalog bahan ajar.
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#BFEBD2] bg-[#ECFDF5] px-3 py-1.5 text-xs font-semibold text-[#166534]">
            <BookMarked className="h-3.5 w-3.5 text-[#16A34A]" />
            {curriculumLabel}
          </span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-[#D4E3FA] bg-[#EFF6FF] px-3 py-1.5 text-xs font-semibold tabular-nums text-[#1D4ED8]">
            TA {data.academicYear}
          </span>
        </div>
      </div>

      {/* 4 Pastel KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#D4E3FA] bg-gradient-to-br from-[#F0F6FF] to-[#E2EEFF] p-4 shadow-[0_2px_8px_rgba(37,99,235,0.06)]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#3B5980]">
              {isK13 ? 'Kompetensi Inti (KI)' : `Elemen / ${labels.capaian}`}
            </p>
            <p className="mt-1 text-3xl font-extrabold leading-none tracking-tight tabular-nums text-[#0F2440]">
              {filteredCapaian.length}
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-[#4F6A8C]">
              Dasar penyusunan {labels.tujuan}
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#D6E7FF] text-[#2563EB]">
            <Layers className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#BFEBD2] bg-gradient-to-br from-[#F0FDF4] to-[#DCFCE7] p-4 shadow-[0_2px_8px_rgba(22,163,74,0.06)]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#166534]">
              Total {labels.tujuan}
            </p>
            <p className="mt-1 text-3xl font-extrabold leading-none tracking-tight tabular-nums text-[#0F2440]">
              {filteredObjectives.length}
            </p>
            <p className="mt-1.5 text-[11px] font-medium tabular-nums text-[#166534]/80">
              {totalPlanJP} JP teralokasi setahun
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#C9F5DB] text-[#16A34A]">
            <Target className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#F6D7A8] bg-gradient-to-br from-[#FFF9EE] to-[#FFEFD5] p-4 shadow-[0_2px_8px_rgba(217,119,6,0.06)]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#9A5B0B]">{labels.modulAjar}</p>
            <p className="mt-1 text-3xl font-extrabold leading-none tracking-tight tabular-nums text-[#0F2440]">
              {filteredPlans.length}
            </p>
            <p className="mt-1.5 text-[11px] font-medium tabular-nums text-[#9A5B0B]/85">
              {readyPlansCount} siap pakai / terpakai
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#FDE4B8] text-[#D97706]">
            <FileText className="h-6 w-6" />
          </div>
        </div>

        <div className="flex items-center justify-between gap-3 rounded-2xl border border-[#DDD0FA] bg-gradient-to-br from-[#F7F3FF] to-[#EDE5FF] p-4 shadow-[0_2px_8px_rgba(124,58,237,0.06)]">
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#5B21B6]">Bahan Ajar &amp; Media</p>
            <p className="mt-1 text-3xl font-extrabold leading-none tracking-tight tabular-nums text-[#0F2440]">
              {filteredResources.length}
            </p>
            <p className="mt-1.5 text-[11px] font-medium text-[#5B21B6]/80">
              Slide, LKPD, PDF &amp; tautan
            </p>
          </div>
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-[#E2D6FC] text-[#7C3AED]">
            <FolderOpen className="h-6 w-6" />
          </div>
        </div>
      </div>

      {/* Global Filter Header + Sub-Tabs Bar */}
      <div className="rounded-2xl border border-[#DCE6F3] bg-white p-4 shadow-[0_2px_10px_rgba(15,41,74,0.04)] space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <BookOpen className="h-3.5 w-3.5 text-[#2563EB]" />
              Mata Pelajaran
            </span>
            <select
              value={mapelFilter}
              onChange={(e) => setMapelFilter(e.target.value)}
              aria-label="Filter Mata Pelajaran"
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            >
              <option value="all">Semua Mata Pelajaran</option>
              {uniqueMapel.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <GraduationCap className="h-3.5 w-3.5 text-[#2563EB]" />
              Tingkat / Fase
            </span>
            <select
              value={tingkatFilter}
              onChange={(e) => setTingkatFilter(e.target.value)}
              aria-label="Filter Tingkat atau Fase"
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            >
              <option value="all">Semua Tingkat / Fase</option>
              {uniqueTingkat.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <CalendarDays className="h-3.5 w-3.5 text-[#2563EB]" />
              Tahun Ajaran
            </span>
            <select
              value={data.academicYear}
              disabled
              aria-label="Tahun Ajaran Aktif"
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F1F5F9] px-3 py-2 text-sm font-medium tabular-nums text-[#334E6F] cursor-not-allowed"
            >
              <option value={data.academicYear}>TA {data.academicYear} (Aktif)</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <Filter className="h-3.5 w-3.5 text-[#2563EB]" />
              Status Dokumen
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter Status Dokumen"
              className="w-full rounded-xl border border-[#D5E1F0] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#2563EB] focus:bg-white focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
            >
              <option value="all">Semua Status Dokumen</option>
              <option value="Draf">Draf</option>
              <option value="Siap Pakai">Siap Pakai</option>
              <option value="Dipakai di Kelas">Dipakai di Kelas</option>
              <option value="Arsip">Arsip</option>
            </select>
          </label>
        </div>

        <div className="border-t border-[#E6EEF8] pt-3 overflow-x-auto">
          <div className="inline-flex min-w-max items-center gap-1.5 rounded-xl bg-[#F2F6FC] p-1 border border-[#E2EBF6]">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isActive = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={cn(
                    'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-xs sm:text-sm font-semibold transition-all whitespace-nowrap',
                    isActive
                      ? 'bg-[#2563EB] text-white shadow-[0_4px_10px_rgba(37,99,235,0.24)]'
                      : 'text-[#3B5980] hover:bg-white hover:text-[#0F2440]',
                  )}
                >
                  <Icon className={cn('h-4 w-4 shrink-0', isActive ? 'text-white' : 'text-[#2563EB]')} />
                  <span>{tab.label}</span>
                  {typeof tab.count === 'number' ? (
                    <span
                      className={cn(
                        'inline-flex min-w-[20px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
                        isActive
                          ? 'bg-white/25 text-white'
                          : 'bg-[#E2EEFF] text-[#1D4ED8]',
                      )}
                    >
                      {tab.count}
                    </span>
                  ) : null}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* Active Sub-Tab */}
      {activeTab === 'cp-tp' ? (
        <CpTpAtpTab
          db={db}
          filteredCapaian={filteredCapaian}
          filteredObjectives={filteredObjectives}
          activeClass={activeClass}
          isK13={isK13}
          onUpsertCapaian={data.upsertCapaian}
          onDeleteCapaian={data.deleteCapaian}
          onUpsert={data.upsertObjective}
          onAddMany={data.addManyObjectives}
          onDelete={data.deleteObjective}
          onUpdateSemester={data.updateObjectiveSemester}
          onReorder={data.reorderObjectives}
          notify={notify}
          onNavigate={onNavigate}
        />
      ) : null}

      {activeTab === 'prota-promes' ? (
        <ProtaPromesTab
          db={db}
          filteredObjectives={filteredObjectives}
          promesMappings={data.promesMappings}
          activeClass={activeClass}
          academicYear={data.academicYear}
          getLockedWeeks={data.getLockedWeeks}
          computeEffectiveJP={data.computeEffectiveJP}
          onSetCellJP={data.setPromesCellJP}
          onAutoDistribute={data.autoDistributePromesJP}
          notify={notify}
        />
      ) : null}

      {activeTab === 'modul' ? (
        <LessonPlanTab
          db={db}
          filteredPlans={filteredPlans}
          filteredObjectives={filteredObjectives}
          activeClass={activeClass}
          statusFilter={statusFilter}
          onUpsert={data.upsertLessonPlan}
          onDuplicate={data.duplicateLessonPlan}
          onUpdateStatus={data.updateLessonPlanStatus}
          onDelete={data.deleteLessonPlan}
          notify={notify}
          onNavigate={onNavigate}
        />
      ) : null}

      {activeTab === 'bahan' ? (
        <ResourcesTab
          db={db}
          resources={filteredResources}
          objectives={filteredObjectives}
          lessonPlans={filteredPlans}
          onUpsert={data.upsertResource}
          onDelete={data.deleteResource}
          notify={notify}
        />
      ) : null}
    </div>
  );
};
