import React, { useMemo, useState } from 'react';
import { AppDatabase, NavRoute } from '../types/app';
import { useTeachingMaterialsData } from '../hooks/useTeachingMaterialsData';
import { Card, SegmentedTabs, Select, StatusBadge } from '../components/ui/primitives';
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

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-[#0F2440]">Perangkat Ajar</h1>
          <p className="mt-1 text-sm text-[#4F6A8C]">
            Alur perencanaan lengkap: {labels.capaian} → {labels.tujuan} → {labels.prota}/{labels.promes} →{' '}
            {labels.modulAjar} &amp; katalog bahan ajar.
          </p>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <StatusBadge tone="emerald">
            {isK13 ? 'Kurikulum 2013' : db.settings.curriculumPreset === 'kemenag' ? 'Kemenag' : 'Kurikulum Merdeka'}
          </StatusBadge>
          <StatusBadge tone="slate">TA {data.academicYear}</StatusBadge>
        </div>
      </div>

      {/* Global Filter Header + 4 Horizontal Sub-Tabs */}
      <Card className="p-4 space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Select
            value={mapelFilter}
            onChange={(e) => setMapelFilter(e.target.value)}
            aria-label="Filter Mata Pelajaran"
          >
            <option value="all">Semua Mata Pelajaran</option>
            {uniqueMapel.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>

          <Select
            value={tingkatFilter}
            onChange={(e) => setTingkatFilter(e.target.value)}
            aria-label="Filter Tingkat atau Fase"
          >
            <option value="all">Semua Tingkat / Fase</option>
            {uniqueTingkat.map((t) => (
              <option key={t} value={t}>
                {t}
              </option>
            ))}
          </Select>

          <Select value={data.academicYear} disabled aria-label="Tahun Ajaran Aktif">
            <option value={data.academicYear}>TA {data.academicYear} (Aktif)</option>
          </Select>

          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            aria-label="Filter Status Dokumen"
          >
            <option value="all">Semua Status Dokumen</option>
            <option value="Draf">Draf</option>
            <option value="Siap Pakai">Siap Pakai</option>
            <option value="Dipakai di Kelas">Dipakai di Kelas</option>
            <option value="Arsip">Arsip</option>
          </Select>
        </div>

        <div className="border-t border-[#BFD2EA]/80 pt-3">
          <SegmentedTabs
            tabs={[
              {
                id: 'cp-tp',
                label: isK13 ? 'KI, KD & IPK' : `${labels.capaian}, ${labels.tujuan} & ${labels.alur}`,
                count: filteredObjectives.length,
              },
              {
                id: 'prota-promes',
                label: `${labels.prota} & ${labels.promes}`,
              },
              {
                id: 'modul',
                label: labels.modulAjar,
                count: filteredPlans.length,
              },
              {
                id: 'bahan',
                label: 'Bahan Ajar & Media',
                count: filteredResources.length,
              },
            ]}
            active={activeTab}
            onChange={setActiveTab}
          />
        </div>
      </Card>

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
