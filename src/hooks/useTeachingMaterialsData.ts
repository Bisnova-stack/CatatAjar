import { useCallback, useMemo } from 'react';
import {
  AppDatabase,
  CurriculumElement,
  LearningObjective,
  LessonPlan,
  LessonPlanStatus,
  PromesMapping,
  TeachingResource,
} from '../types/app';
import { getSemesterMonths, getShortMonthLabel, getWeeksCountForMonth, uid } from '../utils/grades';

export interface LockedWeekInfo {
  locked: boolean;
  reason: string;
  jenis?: 'Libur' | 'Ujian' | 'Kegiatan';
}

/**
 * Computes which weeks (1..5) in a given month are locked due to holidays/exams
 * from the Academic Calendar (`db.calendar`).
 */
export function buildLockedWeeksMap(
  calendar: AppDatabase['calendar'],
  semester: 'Ganjil' | 'Genap',
): Map<string, LockedWeekInfo> {
  const map = new Map<string, LockedWeekInfo>();
  for (const ev of calendar) {
    if (ev.semester !== semester) continue;
    if (ev.jenis !== 'Libur' && ev.jenis !== 'Ujian') continue;
    const start = new Date(`${ev.tanggalMulai}T00:00:00`);
    const end = new Date(`${(ev.tanggalSelesai || ev.tanggalMulai)}T00:00:00`);
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) continue;
    const cur = new Date(start);
    while (cur <= end) {
      const m = cur.getMonth() + 1;
      const d = cur.getDate();
      const week = Math.min(5, Math.ceil(d / 7));
      const key = `${m}-M${week}`;
      if (!map.has(key)) {
        map.set(key, { locked: true, reason: ev.judul, jenis: ev.jenis });
      }
      cur.setDate(cur.getDate() + 1);
    }
  }
  return map;
}

/**
 * Centralized hook for Modul Perangkat Ajar.
 * Maps cleanly to Turso multi-tenant tables:
 * - objectives (db.objectives)
 * - promes_mappings (db.promesMappings)
 * - lesson_plans (db.lessonPlans)
 * - teaching_resources (db.teachingResources)
 */
export function useTeachingMaterialsData(
  db: AppDatabase,
  onUpdate: (updater: (prev: AppDatabase) => AppDatabase) => void,
) {
  const semester = db.settings.profile.semester;
  const academicYear = db.settings.profile.tahunAjaran;

  const sortedCapaianList = useMemo(() => {
    const raw = db.capaianList || [];
    return [...raw].sort((a, b) => {
      const oa = typeof a.orderIndex === 'number' ? a.orderIndex : 999;
      const ob = typeof b.orderIndex === 'number' ? b.orderIndex : 999;
      if (oa !== ob) return oa - ob;
      return a.cpCode.localeCompare(b.cpCode);
    });
  }, [db.capaianList]);

  const sortedObjectives = useMemo(() => {
    return [...db.objectives].sort((a, b) => {
      const oa = typeof a.orderIndex === 'number' ? a.orderIndex : 999;
      const ob = typeof b.orderIndex === 'number' ? b.orderIndex : 999;
      if (oa !== ob) return oa - ob;
      return a.kode.localeCompare(b.kode);
    });
  }, [db.objectives]);

  const lockedWeeksGanjil = useMemo(() => buildLockedWeeksMap(db.calendar, 'Ganjil'), [db.calendar]);
  const lockedWeeksGenap = useMemo(() => buildLockedWeeksMap(db.calendar, 'Genap'), [db.calendar]);

  const getLockedWeeks = useCallback(
    (sem: 'Ganjil' | 'Genap') => (sem === 'Ganjil' ? lockedWeeksGanjil : lockedWeeksGenap),
    [lockedWeeksGanjil, lockedWeeksGenap],
  );

  // Total effective weeks & JP per semester / year from Calendar + class JP/week
  const computeEffectiveJP = useCallback(
    (jpPerMinggu: number, sem: 'Ganjil' | 'Genap' | 'Tahunan' = 'Tahunan') => {
      const countForSem = (s: 'Ganjil' | 'Genap') => {
        const months = getSemesterMonths(s);
        const locked = getLockedWeeks(s);
        let effWeeks = 0;
        for (const m of months) {
          const maxW = getWeeksCountForMonth(m, academicYear);
          for (let w = 1; w <= maxW; w++) {
            if (!locked.has(`${m}-M${w}`)) effWeeks += 1;
          }
        }
        return effWeeks;
      };
      if (sem === 'Ganjil') return countForSem('Ganjil') * jpPerMinggu;
      if (sem === 'Genap') return countForSem('Genap') * jpPerMinggu;
      return (countForSem('Ganjil') + countForSem('Genap')) * jpPerMinggu;
    },
    [academicYear, getLockedWeeks],
  );

  const upsertObjective = useCallback(
    (payload: LearningObjective) => {
      onUpdate((prev) => {
        const exists = prev.objectives.some((o) => o.id === payload.id);
        return {
          ...prev,
          objectives: exists
            ? prev.objectives.map((o) => (o.id === payload.id ? payload : o))
            : [...prev.objectives, { ...payload, orderIndex: payload.orderIndex ?? prev.objectives.length }],
        };
      });
    },
    [onUpdate],
  );

  const addManyObjectives = useCallback(
    (items: LearningObjective[]) => {
      onUpdate((prev) => ({
        ...prev,
        objectives: [
          ...prev.objectives,
          ...items.map((item, idx) => ({ ...item, orderIndex: prev.objectives.length + idx })),
        ],
      }));
    },
    [onUpdate],
  );

  const deleteObjective = useCallback(
    (id: string) => {
      onUpdate((prev) => ({
        ...prev,
        objectives: prev.objectives.filter((o) => o.id !== id),
        promesMappings: prev.promesMappings.filter((m) => m.tpId !== id),
      }));
    },
    [onUpdate],
  );

  const upsertCapaian = useCallback(
    (payload: CurriculumElement) => {
      onUpdate((prev) => {
        const list = prev.capaianList || [];
        const exists = list.some((c) => c.id === payload.id);
        const nextList = exists
          ? list.map((c) => (c.id === payload.id ? payload : c))
          : [...list, { ...payload, orderIndex: payload.orderIndex ?? list.length }];
        // Keep child objectives synchronized when editing CP/KI parent
        const nextObjectives = prev.objectives.map((o) =>
          o.cpId === payload.id
            ? {
                ...o,
                classId: payload.classId,
                cpCode: payload.cpCode,
                elemen: payload.elemen,
                phase: payload.phase,
                capaianText: payload.capaianText,
              }
            : o,
        );
        return {
          ...prev,
          capaianList: nextList,
          objectives: nextObjectives,
        };
      });
    },
    [onUpdate],
  );

  const deleteCapaian = useCallback(
    (cpId: string) => {
      onUpdate((prev) => {
        const removedTpIds = new Set(prev.objectives.filter((o) => o.cpId === cpId).map((o) => o.id));
        return {
          ...prev,
          capaianList: (prev.capaianList || []).filter((c) => c.id !== cpId),
          objectives: prev.objectives.filter((o) => o.cpId !== cpId),
          promesMappings: prev.promesMappings.filter((m) => !removedTpIds.has(m.tpId)),
        };
      });
    },
    [onUpdate],
  );

  const updateObjectiveSemester = useCallback(
    (id: string, sem: 'Ganjil' | 'Genap') => {
      onUpdate((prev) => ({
        ...prev,
        objectives: prev.objectives.map((o) => (o.id === id ? { ...o, semester: sem } : o)),
      }));
    },
    [onUpdate],
  );

  const reorderObjectives = useCallback(
    (orderedIds: string[]) => {
      const idxMap = new Map(orderedIds.map((id, i) => [id, i]));
      onUpdate((prev) => ({
        ...prev,
        objectives: prev.objectives.map((o) =>
          idxMap.has(o.id) ? { ...o, orderIndex: idxMap.get(o.id) } : o,
        ),
      }));
    },
    [onUpdate],
  );

  // Promes mapping CRUD (month 1..12, week 1..5, jpCount)
  const setPromesCellJP = useCallback(
    (tpId: string, sem: 'Ganjil' | 'Genap', month: number, weekNumber: number, jpCount: number) => {
      onUpdate((prev) => {
        const existingIdx = prev.promesMappings.findIndex(
          (m) =>
            m.tpId === tpId &&
            m.semester === sem &&
            m.academicYear === academicYear &&
            m.month === month &&
            m.weekNumber === weekNumber,
        );
        let nextMappings: PromesMapping[];
        if (jpCount <= 0) {
          nextMappings = existingIdx >= 0 ? prev.promesMappings.filter((_, i) => i !== existingIdx) : prev.promesMappings;
        } else if (existingIdx >= 0) {
          nextMappings = prev.promesMappings.map((m, i) => (i === existingIdx ? { ...m, jpCount } : m));
        } else {
          nextMappings = [
            ...prev.promesMappings,
            { id: uid('pm'), tpId, academicYear, semester: sem, month, weekNumber, jpCount },
          ];
        }

        // Keep legacy bulanRencana / mingguEfektif synced for backward compatibility with dashboard progress
        const tpMappings = nextMappings.filter((m) => m.tpId === tpId);
        const bulanRencana = Array.from(new Set(tpMappings.map((m) => m.month))).sort((a, b) => a - b);
        const mingguEfektif = tpMappings.map((m) => `${getShortMonthLabel(m.month)}-M${m.weekNumber}`);
        return {
          ...prev,
          promesMappings: nextMappings,
          objectives: prev.objectives.map((o) =>
            o.id === tpId ? { ...o, bulanRencana, mingguEfektif } : o,
          ),
        };
      });
    },
    [academicYear, onUpdate],
  );

  const autoDistributePromesJP = useCallback(
    (classObjectives: LearningObjective[], jpPerWeek: number, sem: 'Ganjil' | 'Genap') => {
      const months = getSemesterMonths(sem);
      const locked = getLockedWeeks(sem);
      const slots: Array<{ month: number; week: number }> = [];
      months.forEach((m) => {
        const maxW = getWeeksCountForMonth(m, academicYear);
        for (let w = 1; w <= maxW; w++) {
          if (!locked.has(`${m}-M${w}`)) slots.push({ month: m, week: w });
        }
      });
      if (slots.length === 0) return;

      const safeJp = Math.max(1, jpPerWeek);
      const tpIds = new Set(classObjectives.map((o) => o.id));
      const newMappings: PromesMapping[] = [];
      let cursor = 0;

      const updatedById = new Map<string, { bulanRencana: number[]; mingguEfektif: string[] }>();

      for (const tp of classObjectives) {
        let remaining = tp.alokasiJP;
        const mSet = new Set<number>();
        const wList: string[] = [];
        while (remaining > 0 && cursor < slots.length) {
          const take = Math.min(safeJp, remaining);
          const slot = slots[cursor];
          newMappings.push({
            id: uid('pm'),
            tpId: tp.id,
            academicYear,
            semester: sem,
            month: slot.month,
            weekNumber: slot.week,
            jpCount: take,
          });
          mSet.add(slot.month);
          wList.push(`${getShortMonthLabel(slot.month)}-M${slot.week}`);
          remaining -= take;
          cursor += 1;
        }
        updatedById.set(tp.id, { bulanRencana: Array.from(mSet), mingguEfektif: wList });
      }

      onUpdate((prev) => ({
        ...prev,
        promesMappings: [
          ...prev.promesMappings.filter((m) => !(tpIds.has(m.tpId) && m.semester === sem)),
          ...newMappings,
        ],
        objectives: prev.objectives.map((o) => {
          const patch = updatedById.get(o.id);
          return patch ? { ...o, ...patch } : o;
        }),
      }));
    },
    [academicYear, getLockedWeeks, onUpdate],
  );

  // Lesson Plan CRUD
  const upsertLessonPlan = useCallback(
    (payload: LessonPlan) => {
      onUpdate((prev) => {
        const exists = prev.lessonPlans.some((p) => p.id === payload.id);
        return {
          ...prev,
          lessonPlans: exists
            ? prev.lessonPlans.map((p) => (p.id === payload.id ? payload : p))
            : [...prev.lessonPlans, payload],
        };
      });
    },
    [onUpdate],
  );

  const duplicateLessonPlan = useCallback(
    (plan: LessonPlan, targetClassId?: string) => {
      const copy: LessonPlan = {
        ...plan,
        id: uid('lp'),
        classId: targetClassId || plan.classId,
        judul: `${plan.judul} (Salinan)`,
        status: 'Draf',
        updatedAt: new Date().toISOString().slice(0, 10),
      };
      onUpdate((prev) => ({ ...prev, lessonPlans: [...prev.lessonPlans, copy] }));
      return copy;
    },
    [onUpdate],
  );

  const updateLessonPlanStatus = useCallback(
    (id: string, status: LessonPlanStatus) => {
      onUpdate((prev) => ({
        ...prev,
        lessonPlans: prev.lessonPlans.map((p) =>
          p.id === id ? { ...p, status, updatedAt: new Date().toISOString().slice(0, 10) } : p,
        ),
      }));
    },
    [onUpdate],
  );

  const deleteLessonPlan = useCallback(
    (id: string) => {
      onUpdate((prev) => ({
        ...prev,
        lessonPlans: prev.lessonPlans.filter((p) => p.id !== id),
      }));
    },
    [onUpdate],
  );

  // Teaching Resources CRUD
  const upsertResource = useCallback(
    (payload: TeachingResource) => {
      onUpdate((prev) => {
        const exists = prev.teachingResources.some((r) => r.id === payload.id);
        return {
          ...prev,
          teachingResources: exists
            ? prev.teachingResources.map((r) => (r.id === payload.id ? payload : r))
            : [...prev.teachingResources, payload],
        };
      });
    },
    [onUpdate],
  );

  const deleteResource = useCallback(
    (id: string) => {
      onUpdate((prev) => ({
        ...prev,
        teachingResources: prev.teachingResources.filter((r) => r.id !== id),
      }));
    },
    [onUpdate],
  );

  return {
    semester,
    academicYear,
    capaianList: sortedCapaianList,
    objectives: sortedObjectives,
    promesMappings: db.promesMappings,
    lessonPlans: db.lessonPlans,
    teachingResources: db.teachingResources,
    getLockedWeeks,
    computeEffectiveJP,
    upsertCapaian,
    deleteCapaian,
    upsertObjective,
    addManyObjectives,
    deleteObjective,
    updateObjectiveSemester,
    reorderObjectives,
    setPromesCellJP,
    autoDistributePromesJP,
    upsertLessonPlan,
    duplicateLessonPlan,
    updateLessonPlanStatus,
    deleteLessonPlan,
    upsertResource,
    deleteResource,
  };
}
