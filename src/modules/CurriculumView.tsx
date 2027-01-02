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
  SlidersHorizontal,
  Target,
} from 'lucide-react';
import { AppDatabase, NavRoute } from '../types/app';
import { useTeachingMaterialsData } from '../hooks/useTeachingMaterialsData';
import { Button, Drawer, Field, KpiStrip, PageHeader, SegmentedTabs, Select, StatusBadge } from '../components/ui/primitives';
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
  const [filterSheetOpen, setFilterSheetOpen] = useState<boolean>(false);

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
    <div className="space-y-4 font-sans">
      <PageHeader
        title="Perangkat Ajar"
        subtitle={`Alur perencanaan: ${labels.capaian} → ${labels.tujuan} → ${labels.prota}/${labels.promes} → ${labels.modulAjar} & bahan ajar.`}
        icon={BookOpen}
        meta={
          <div className="hidden sm:flex items-center gap-1.5">
            <StatusBadge tone="emerald">
              <BookMarked className="mr-1 h-3 w-3" />
              {curriculumLabel}
            </StatusBadge>
            <StatusBadge tone="blue">TA {data.academicYear}</StatusBadge>
          </div>
        }
      />

      <KpiStrip
        items={[
          {
            id: 'capaian',
            label: isK13 ? 'Kompetensi Inti (KI)' : `Elemen / ${labels.capaian}`,
            value: filteredCapaian.length,
            sublabel: `Dasar penyusunan ${labels.tujuan}`,
            icon: Layers,
            tone: 'blue',
            onClick: () => setActiveTab('cp-tp'),
          },
          {
            id: 'tp',
            label: `Total ${labels.tujuan}`,
            value: filteredObjectives.length,
            sublabel: `${totalPlanJP} JP / tahun`,
            icon: Target,
            tone: 'emerald',
            onClick: () => setActiveTab('prota-promes'),
          },
          {
            id: 'modul',
            label: labels.modulAjar,
            value: filteredPlans.length,
            sublabel: `${readyPlansCount} siap pakai`,
            icon: FileText,
            tone: 'amber',
            onClick: () => setActiveTab('modul'),
          },
          {
            id: 'bahan',
            label: 'Bahan Ajar',
            value: filteredResources.length,
            sublabel: 'Slide, LKPD, PDF & tautan',
            icon: FolderOpen,
            tone: 'slate',
            onClick: () => setActiveTab('bahan'),
          },
        ]}
      />

      {/* Global Filter Header + Sub-Tabs Bar */}
      <div className="rounded-xl border border-[#BFD2EA] bg-[#F2F6FC] p-3.5 shadow-[0_1px_2px_rgba(15,41,74,0.04)] space-y-3">
        {/* Mobile compact Bottom Sheet filter trigger (< md) */}
        <button
          type="button"
          onClick={() => setFilterSheetOpen(true)}
          className="flex w-full items-center justify-between gap-3 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 min-h-[44px] text-left active:scale-[0.99] md:hidden"
        >
          <div className="min-w-0">
            <p className="text-xs font-bold text-slate-900 truncate">
              {mapelFilter === 'all' ? 'Semua Mapel' : mapelFilter}
              {' · '}
              {tingkatFilter === 'all' ? 'Semua Tingkat' : tingkatFilter}
            </p>
            <p className="text-[11px] text-slate-500 truncate">
              TA {data.academicYear} · Status: {statusFilter === 'all' ? 'Semua' : statusFilter}
            </p>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-[11px] font-semibold text-slate-700">
            <SlidersHorizontal className="h-3.5 w-3.5" />
            Filter
          </span>
        </button>

        {/* Desktop 4-col Filter Grid (md:) */}
        <div className="hidden md:grid grid-cols-2 gap-3 lg:grid-cols-4">
          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <BookOpen className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Mata Pelajaran
            </span>
            <select
              value={mapelFilter}
              onChange={(e) => setMapelFilter(e.target.value)}
              aria-label="Filter Mata Pelajaran"
              className="w-full rounded-xl border border-[#BFD2EA] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#1D4ED8] focus:bg-[#F7FAFF] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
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
              <GraduationCap className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Tingkat / Fase
            </span>
            <select
              value={tingkatFilter}
              onChange={(e) => setTingkatFilter(e.target.value)}
              aria-label="Filter Tingkat atau Fase"
              className="w-full rounded-xl border border-[#BFD2EA] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#1D4ED8] focus:bg-[#F7FAFF] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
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
              <CalendarDays className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Tahun Ajaran
            </span>
            <select
              value={data.academicYear}
              disabled
              aria-label="Tahun Ajaran Aktif"
              className="w-full rounded-xl border border-[#BFD2EA] bg-[#EBF2FB] px-3 py-2 text-sm font-medium tabular-nums text-[#334E6F] cursor-not-allowed"
            >
              <option value={data.academicYear}>TA {data.academicYear} (Aktif)</option>
            </select>
          </label>

          <label className="block space-y-1.5">
            <span className="flex items-center gap-1.5 text-xs font-semibold text-[#183153]">
              <Filter className="h-3.5 w-3.5 text-[#1D4ED8]" />
              Status Dokumen
            </span>
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              aria-label="Filter Status Dokumen"
              className="w-full rounded-xl border border-[#BFD2EA] bg-[#F8FBFF] px-3 py-2 text-sm font-medium text-[#0F2440] transition-colors hover:border-[#93B8EA] focus:border-[#1D4ED8] focus:bg-[#F7FAFF] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
            >
              <option value="all">Semua Status Dokumen</option>
              <option value="Draf">Draf</option>
              <option value="Siap Pakai">Siap Pakai</option>
              <option value="Dipakai di Kelas">Dipakai di Kelas</option>
              <option value="Arsip">Arsip</option>
            </select>
          </label>
        </div>

        <div className="border-t border-[#D3E1F4] pt-3">
          <SegmentedTabs tabs={tabs} active={activeTab} onChange={setActiveTab} />
        </div>
      </div>

      {/* Mobile Bottom Sheet: Filter Perangkat Ajar */}
      <Drawer
        open={filterSheetOpen}
        onClose={() => setFilterSheetOpen(false)}
        title="Filter Perangkat Ajar"
        subtitle="Saring dokumen berdasarkan mata pelajaran, tingkat/fase, dan status."
        footer={
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              onClick={() => {
                setMapelFilter('all');
                setTingkatFilter('all');
                setStatusFilter('all');
              }}
            >
              Reset
            </Button>
            <Button variant="primary" onClick={() => setFilterSheetOpen(false)}>
              Terapkan
            </Button>
          </div>
        }
      >
        <div className="space-y-4">
          <Field label="Mata Pelajaran">
            <Select value={mapelFilter} onChange={(e) => setMapelFilter(e.target.value)}>
              <option value="all">Semua Mata Pelajaran</option>
              {uniqueMapel.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Tingkat / Fase">
            <Select value={tingkatFilter} onChange={(e) => setTingkatFilter(e.target.value)}>
              <option value="all">Semua Tingkat / Fase</option>
              {uniqueTingkat.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status Dokumen">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="all">Semua Status Dokumen</option>
              <option value="Draf">Draf</option>
              <option value="Siap Pakai">Siap Pakai</option>
              <option value="Dipakai di Kelas">Dipakai di Kelas</option>
              <option value="Arsip">Arsip</option>
            </Select>
          </Field>
        </div>
      </Drawer>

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
