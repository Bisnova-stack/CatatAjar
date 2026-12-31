import { AppDatabase, CurriculumElement, LearningObjective } from '../types/app';
import { stripScoresFromReportDescription } from '../utils/grades';
import { createEmptyDatabase, createSampleDatabase } from './seedData';
import { resolveActiveGeminiModel } from './aiService';

const STORAGE_KEY = 'ruangajar_byos_db_v1';

export type SyncState = 'idle' | 'syncing' | 'saved_local' | 'saved_cloud' | 'error';

function hydrateCapaianList(
  objectives: LearningObjective[],
  existing?: CurriculumElement[],
): { capaianList: CurriculumElement[]; objectives: LearningObjective[] } {
  if (Array.isArray(existing) && existing.length > 0) {
    const byKey = new Map<string, CurriculumElement>();
    existing.forEach((cp) => byKey.set(`${cp.classId}::${cp.cpCode}::${cp.elemen}`, cp));
    const patchedObjectives = objectives.map((o) => {
      if (o.cpId && existing.some((c) => c.id === o.cpId)) return o;
      const match = byKey.get(`${o.classId}::${o.cpCode || ''}::${o.elemen}`);
      return match ? { ...o, cpId: match.id } : o;
    });
    return { capaianList: existing, objectives: patchedObjectives };
  }

  // Migrasi data lama yang menyimpan cpCode/elemen/capaianText langsung pada objectives
  const derivedMap = new Map<string, CurriculumElement>();
  const derivedList: CurriculumElement[] = [];
  const patchedObjectives = objectives.map((o) => {
    const code = (o.cpCode || '').trim();
    const elem = (o.elemen || 'Umum').trim();
    const key = `${o.classId}::${code}::${elem}`;
    let parent = derivedMap.get(key);
    if (!parent) {
      parent = {
        id: `cp_mig_${derivedList.length + 1}_${o.classId}`,
        classId: o.classId,
        cpCode: code || `CP-${derivedList.length + 1}`,
        elemen: elem,
        phase: o.phase || 'Fase D',
        capaianText: o.capaianText || '',
        orderIndex: derivedList.length,
      };
      derivedMap.set(key, parent);
      derivedList.push(parent);
    }
    return { ...o, cpId: parent.id };
  });
  return { capaianList: derivedList, objectives: patchedObjectives };
}

function normalizeSettings(raw: Partial<AppDatabase['settings']> | undefined): AppDatabase['settings'] {
  const base = createEmptyDatabase().settings;
  const legacyObj = (raw || {}) as Partial<AppDatabase['settings']> & {
    byos?: { lastSyncedAt?: string | null };
  };
  return {
    jenjang: legacyObj.jenjang ?? base.jenjang,
    curriculumPreset: legacyObj.curriculumPreset ?? base.curriculumPreset,
    labels: { ...base.labels, ...(legacyObj.labels || {}) },
    kktp: typeof legacyObj.kktp === 'number' ? legacyObj.kktp : base.kktp,
    scaleMode: legacyObj.scaleMode ?? base.scaleMode,
    weights: { ...base.weights, ...(legacyObj.weights || {}) },
    profile: { ...base.profile, ...(legacyObj.profile || {}) },
    ai: {
      ...base.ai,
      ...(legacyObj.ai || {}),
      model:
        (legacyObj.ai?.provider ?? base.ai.provider) === 'gemini'
          ? resolveActiveGeminiModel(legacyObj.ai?.model)
          : (legacyObj.ai?.model || base.ai.model),
    },
    onboardingCompleted: Boolean(legacyObj.onboardingCompleted ?? base.onboardingCompleted),
    lastSyncedAt: legacyObj.lastSyncedAt ?? legacyObj.byos?.lastSyncedAt ?? base.lastSyncedAt,
  };
}

/**
 * Local-First Storage Service untuk CatatAjar.
 * Mode Demo Lokal disimpan langsung di localStorage browser,
 * sedangkan Mode Cloud disinkronkan secara delta ke Turso melalui worker.js
 * dan file media (foto/logo) diunggah ke Google Drive pengguna (drive.file).
 */
export function loadDatabase(): AppDatabase {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const sample = createSampleDatabase();
      saveDatabaseLocal(sample);
      return sample;
    }
    const parsed = JSON.parse(raw) as Partial<AppDatabase>;
    const base = createEmptyDatabase();
    const rawObjectives = Array.isArray(parsed.objectives) ? parsed.objectives : [];
    const hydrated = hydrateCapaianList(rawObjectives, parsed.capaianList);
    const settings = normalizeSettings(parsed.settings);
    return {
      ...base,
      ...parsed,
      settings,
      classes: Array.isArray(parsed.classes) ? parsed.classes : [],
      students: Array.isArray(parsed.students) ? parsed.students : [],
      schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
      calendar: Array.isArray(parsed.calendar) ? parsed.calendar : [],
      capaianList: hydrated.capaianList,
      objectives: hydrated.objectives,
      promesMappings: Array.isArray(parsed.promesMappings) ? parsed.promesMappings : [],
      lessonPlans: Array.isArray(parsed.lessonPlans) ? parsed.lessonPlans : [],
      teachingResources: Array.isArray(parsed.teachingResources) ? parsed.teachingResources : [],
      attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
      journals: Array.isArray(parsed.journals) ? parsed.journals : [],
      questions: Array.isArray(parsed.questions) ? parsed.questions : [],
      grades: Array.isArray(parsed.grades)
        ? parsed.grades.map((g) => ({
            ...g,
            semester: g.semester || settings.profile.semester,
            tahunAjaran: g.tahunAjaran || settings.profile.tahunAjaran,
            sts: g.sts !== undefined ? g.sts : null,
            sas: g.sas !== undefined ? g.sas : (g.sts === undefined ? g.sumatif ?? null : null),
            tpScores: g.tpScores && typeof g.tpScores === 'object' ? g.tpScores : {},
            deskripsiRapor: stripScoresFromReportDescription(g.deskripsiRapor || ''),
          }))
        : [],
      remedialRecords: Array.isArray(parsed.remedialRecords) ? parsed.remedialRecords : [],
    };
  } catch {
    return createSampleDatabase();
  }
}

export function saveDatabaseLocal(db: AppDatabase): void {
  const stamped: AppDatabase = {
    ...db,
    settings: {
      ...db.settings,
      lastSyncedAt: new Date().toISOString(),
    },
  };
  window.localStorage.setItem(STORAGE_KEY, JSON.stringify(stamped));
}

export function exportDatabaseJson(db: AppDatabase): void {
  const blob = new Blob([JSON.stringify(db, null, 2)], { type: 'application/json;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `catatajar-backup-${new Date().toISOString().slice(0, 10)}.json`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export async function importDatabaseJson(file: File): Promise<AppDatabase> {
  const text = await file.text();
  const parsed = JSON.parse(text) as Partial<AppDatabase>;
  if (!parsed || !parsed.settings || !Array.isArray(parsed.classes)) {
    throw new Error('Struktur berkas cadangan JSON tidak valid.');
  }
  const base = createEmptyDatabase();
  const rawObjectives = Array.isArray(parsed.objectives) ? parsed.objectives : [];
  const hydrated = hydrateCapaianList(rawObjectives, parsed.capaianList);
  const settings = normalizeSettings(parsed.settings);
  return {
    ...base,
    ...parsed,
    settings,
    classes: Array.isArray(parsed.classes) ? parsed.classes : [],
    students: Array.isArray(parsed.students) ? parsed.students : [],
    schedules: Array.isArray(parsed.schedules) ? parsed.schedules : [],
    calendar: Array.isArray(parsed.calendar) ? parsed.calendar : [],
    capaianList: hydrated.capaianList,
    objectives: hydrated.objectives,
    promesMappings: Array.isArray(parsed.promesMappings) ? parsed.promesMappings : [],
    lessonPlans: Array.isArray(parsed.lessonPlans) ? parsed.lessonPlans : [],
    teachingResources: Array.isArray(parsed.teachingResources) ? parsed.teachingResources : [],
    attendance: Array.isArray(parsed.attendance) ? parsed.attendance : [],
    journals: Array.isArray(parsed.journals) ? parsed.journals : [],
    questions: Array.isArray(parsed.questions) ? parsed.questions : [],
    grades: Array.isArray(parsed.grades)
      ? parsed.grades.map((g) => ({
          ...g,
          semester: g.semester || settings.profile.semester,
          tahunAjaran: g.tahunAjaran || settings.profile.tahunAjaran,
          sts: g.sts !== undefined ? g.sts : null,
          sas: g.sas !== undefined ? g.sas : (g.sts === undefined ? g.sumatif ?? null : null),
          tpScores: g.tpScores && typeof g.tpScores === 'object' ? g.tpScores : {},
          deskripsiRapor: stripScoresFromReportDescription(g.deskripsiRapor || ''),
        }))
      : [],
    remedialRecords: Array.isArray(parsed.remedialRecords) ? parsed.remedialRecords : [],
  };
}

export function getByteSizeLabel(db: AppDatabase): string {
  const bytes = new Blob([JSON.stringify(db)]).size;
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}
