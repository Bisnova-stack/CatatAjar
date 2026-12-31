import { AttendanceRecord, ClassRoom, GradeScaleMode, GradeWeights, LearningObjective, StudentGradeRow } from '../types/app';

export function uid(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 8)}_${Date.now().toString(36)}`;
}

export function getTodayISO(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getIndonesianDayName(dateStr?: string): 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu' {
  const d = dateStr ? new Date(`${dateStr}T00:00:00`) : new Date();
  const idx = d.getDay(); // 0=Sun..6=Sat
  const map: Array<'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu'> = [
    'Senin', // Sunday preview defaults to Senin
    'Senin',
    'Selasa',
    'Rabu',
    'Kamis',
    'Jumat',
    'Sabtu',
  ];
  return map[idx] || 'Senin';
}

export function formatTanggalID(dateStr: string): string {
  if (!dateStr) return '-';
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return dateStr;
  return d.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export function getShortMonthLabel(month: number): string {
  const names = ['', 'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  return names[month] || '';
}

export function getSemesterMonths(semester: 'Ganjil' | 'Genap'): number[] {
  return semester === 'Ganjil' ? [7, 8, 9, 10, 11, 12] : [1, 2, 3, 4, 5, 6];
}

/**
 * Resolves the calendar year for a given month within an academic year string like "2026/2027".
 * Months Jul-Dec map to the first year, Jan-Jun map to the second year.
 */
export function resolveYearForAcademicMonth(academicYear: string, month: number): number {
  const match = academicYear.match(/(\d{4})\s*\/\s*(\d{4})/);
  if (match) {
    return month >= 7 ? Number(match[1]) : Number(match[2]);
  }
  const single = academicYear.match(/(\d{4})/);
  return single ? Number(single[1]) : new Date().getFullYear();
}

/**
 * Returns the real number of weeks (4 or 5) in a given month matching ceil(daysInMonth / 7).
 */
export function getWeeksCountForMonth(month: number, academicYear = ''): number {
  const year = academicYear ? resolveYearForAcademicMonth(academicYear, month) : new Date().getFullYear();
  const daysInMonth = new Date(year, month, 0).getDate();
  return Math.min(5, Math.ceil(daysInMonth / 7));
}

export function getDefaultDurationJP(jenjang: string): number {
  if (jenjang === 'SD/MI' || jenjang === 'PAUD') return 35;
  if (jenjang === 'SMP/MTs') return 40;
  return 45;
}

export function getParallelObjectivesForClass(
  objectives: LearningObjective[],
  classes: ClassRoom[],
  targetClass: ClassRoom | undefined,
  semester?: 'Ganjil' | 'Genap',
): LearningObjective[] {
  if (!targetClass) return [];
  const parallelIds = new Set(
    classes
      .filter(
        (c) =>
          c.id === targetClass.id ||
          (c.mapel.toLowerCase() === targetClass.mapel.toLowerCase() &&
            c.tingkat.toLowerCase() === targetClass.tingkat.toLowerCase()),
      )
      .map((c) => c.id),
  );
  return objectives
    .filter((o) => parallelIds.has(o.classId) && (!semester || o.semester === semester))
    .sort((a, b) => (a.orderIndex ?? 999) - (b.orderIndex ?? 999));
}

export function getMerdekaWeights(weights: GradeWeights): {
  sumatifTp: number;
  sts: number;
  sas: number;
  total: number;
} {
  const sumatifTp = typeof weights.sumatifTp === 'number' && !Number.isNaN(weights.sumatifTp) ? weights.sumatifTp : 50;
  const sts = typeof weights.sts === 'number' && !Number.isNaN(weights.sts) ? weights.sts : 25;
  const sas = typeof weights.sas === 'number' && !Number.isNaN(weights.sas) ? weights.sas : 25;
  return { sumatifTp, sts, sas, total: sumatifTp + sts + sas };
}

export function computeFinalScore(
  row: Partial<StudentGradeRow>,
  weights: GradeWeights,
  options?: { excludeFormative?: boolean; mode?: 'merdeka' | 'legacy'; tpIds?: string[] },
): number | null {
  if (options?.mode === 'merdeka') {
    const tpMap = row.tpScores || {};
    const keys = options.tpIds && options.tpIds.length > 0 ? options.tpIds : Object.keys(tpMap);
    const tpVals = keys
      .map((id) => tpMap[id])
      .filter((v): v is number => typeof v === 'number' && !Number.isNaN(v));
    const avgTp = tpVals.length > 0 ? tpVals.reduce((a, b) => a + b, 0) / tpVals.length : null;
    const sts = typeof row.sts === 'number' && !Number.isNaN(row.sts) ? row.sts : null;
    const sas = typeof row.sas === 'number' && !Number.isNaN(row.sas) ? row.sas : null;

    // PPA Kurikulum Merdeka: Formatif strictly excluded from numeric report grade
    const mw = getMerdekaWeights(weights);
    const parts = [
      { val: avgTp, weight: mw.sumatifTp },
      { val: sts, weight: mw.sts },
      { val: sas, weight: mw.sas },
    ].filter((p): p is { val: number; weight: number } => p.val !== null);
    if (parts.length === 0) return null;
    const weightedParts = parts.filter((p) => p.weight > 0);
    if (weightedParts.length === 0) {
      return Math.round(parts.reduce((a, p) => a + p.val, 0) / parts.length);
    }
    const totalWeight = weightedParts.reduce((a, p) => a + p.weight, 0);
    const weighted = weightedParts.reduce((a, p) => a + p.val * p.weight, 0) / totalWeight;
    return Math.round(weighted);
  }

  const parts: Array<{ val: number | null | undefined; weight: number }> = [
    { val: row.tugas, weight: weights.tugas },
    { val: row.praktik, weight: weights.praktik },
    { val: row.formatif, weight: options?.excludeFormative ? 0 : weights.formatif },
    { val: row.sumatif, weight: weights.sumatif },
  ];
  const valid = parts.filter((p) => typeof p.val === 'number' && !Number.isNaN(p.val));
  if (valid.length === 0) return null;
  // Filter to components with positive weight when available so 0%-weight formative feedback doesn't skew sum
  const weightedParts = valid.filter((p) => p.weight > 0);
  if (weightedParts.length === 0) {
    const avg = valid.reduce((acc, p) => acc + (p.val as number), 0) / valid.length;
    return Math.round(avg);
  }
  const totalWeight = weightedParts.reduce((acc, p) => acc + p.weight, 0);
  const weighted = weightedParts.reduce((acc, p) => acc + (p.val as number) * p.weight, 0) / totalWeight;
  // Official e-Rapor standard (Kurikulum Merdeka & K-13): rounded integer 0–100
  return Math.round(weighted);
}

/**
 * Official K-13 predicate interval formula: interval = (100 - KKM) / 3
 * Kurikulum Merdeka uses descriptive achievement categories rather than letter grades A/B/C/D.
 */
export function getPredicateIntervalLabel(
  score: number | null,
  kktp: number,
  isLetterPredicate = true,
): string {
  if (score === null) return '-';
  const safeKktp = Math.max(0, Math.min(99, kktp));
  const step = (100 - safeKktp) / 3;
  const boundB = Math.round(safeKktp + step);
  const boundA = Math.round(safeKktp + step * 2);

  if (isLetterPredicate) {
    if (score >= boundA) return 'A';
    if (score >= boundB) return 'B';
    if (score >= safeKktp) return 'C';
    return 'D';
  }
  if (score >= boundA) return 'Sangat Baik';
  if (score >= boundB) return 'Baik';
  if (score >= safeKktp) return 'Cukup';
  return 'Perlu Bimbingan';
}

export function scoreToPredicate(score: number | null, kktp: number): string {
  return getPredicateIntervalLabel(score, kktp, true);
}

export function formatScoreDisplay(
  score: number | null,
  kktp: number,
  mode: GradeScaleMode,
  isMerdeka = false,
): string {
  if (score === null) return '-';
  const num = String(Math.round(score));
  const label = getPredicateIntervalLabel(score, kktp, !isMerdeka);
  if (mode === 'predikat') return label;
  if (mode === 'keduanya') return `${num} (${label})`;
  return num;
}

export function getMasteryStatus(
  score: number | null,
  kktp: number,
  isMerdeka = false,
): 'Tuntas' | 'Remedial' | 'Perlu Bimbingan' | 'Pengayaan' | 'Belum Ada' {
  if (score === null) return 'Belum Ada';
  if (score < kktp) return isMerdeka ? 'Perlu Bimbingan' : 'Remedial';
  const safeKktp = Math.max(0, Math.min(99, kktp));
  const boundA = Math.round(safeKktp + ((100 - safeKktp) / 3) * 2);
  if (score >= boundA) return 'Pengayaan';
  return 'Tuntas';
}

export function computeAttendancePercentage(records: AttendanceRecord[], studentId?: string): number | null {
  let total = 0;
  let present = 0;
  for (const r of records) {
    if (studentId) {
      const s = r.entries[studentId];
      if (s) {
        total += 1;
        if (s === 'H') present += 1;
      }
    } else {
      for (const s of Object.values(r.entries)) {
        total += 1;
        if (s === 'H') present += 1;
      }
    }
  }
  if (total === 0) return null;
  return Math.round((present / total) * 100);
}

export function buildSmartReportDescription(
  nama: string,
  mapel: string,
  row: StudentGradeRow,
  kktp: number,
  objectives: LearningObjective[],
): string {
  // Prefer actual per-TP Sumatif Lingkup Materi scores when entered
  const tpEntries = objectives
    .map((o) => ({ obj: o, val: row.tpScores?.[o.id] }))
    .filter((x): x is { obj: LearningObjective; val: number } => typeof x.val === 'number' && !Number.isNaN(x.val));

  const safeKktp = Math.max(0, Math.min(99, kktp));
  const boundA = Math.round(safeKktp + ((100 - safeKktp) / 3) * 2);

  let text = '';
  if (tpEntries.length > 0) {
    const sorted = [...tpEntries].sort((a, b) => b.val - a.val);
    const best = sorted[0];
    const lowest = sorted[sorted.length - 1];
    const bestText = best.obj.tujuanText.replace(/\.$/, '').trim();
    const lowText = lowest.obj.tujuanText.replace(/\.$/, '').trim();

    if (sorted.length === 1) {
      if (best.val >= boundA) {
        text = `Menunjukkan penguasaan yang sangat baik dalam ${bestText}.`;
      } else if (best.val >= safeKktp) {
        text = `Menunjukkan penguasaan yang baik dalam ${bestText}.`;
      } else {
        text = `Memerlukan pendampingan dan penguatan lebih lanjut dalam ${bestText}.`;
      }
    } else if (best.val >= boundA && lowest.val >= safeKktp) {
      text = `Menunjukkan penguasaan sangat baik dalam ${bestText}. Dapat lebih dioptimalkan dalam ${lowText}.`;
    } else if (lowest.val >= safeKktp) {
      text = `Menunjukkan penguasaan baik dalam ${bestText}. Perlu penguatan konsistensi dalam ${lowText}.`;
    } else {
      text = `Menunjukkan penguasaan baik dalam ${bestText}, namun perlu pendampingan dalam ${lowText}.`;
    }
  } else {
    const validScores = [row.tugas, row.praktik, row.formatif, row.sumatif].filter(
      (v): v is number => typeof v === 'number' && !Number.isNaN(v),
    );
    if (validScores.length === 0) {
      return `${nama} belum memiliki catatan capaian kompetensi ${mapel} pada semester ini.`;
    }
    const avgScore = Math.round(validScores.reduce((s, v) => s + v, 0) / validScores.length);
    const lowest = Math.min(...validScores);
    const topTP = objectives[0]?.tujuanText
      ? objectives[0].tujuanText.replace(/\.$/, '').trim()
      : `konsep esensial ${mapel}`;
    const supportTP =
      objectives.length > 1
        ? objectives[objectives.length - 1].tujuanText.replace(/\.$/, '').trim()
        : `penerapan materi ${mapel}`;

    if (avgScore >= boundA && lowest >= safeKktp) {
      text = `Menunjukkan penguasaan yang sangat baik dalam ${topTP} serta konsisten menerapkan pemahaman pada ${supportTP}.`;
    } else if (lowest >= safeKktp) {
      text = `Menunjukkan penguasaan yang baik dalam ${topTP}. Dapat lebih dioptimalkan lagi dalam ${supportTP}.`;
    } else {
      text = `Menunjukkan pemahaman yang baik dalam ${topTP}, namun masih memerlukan pendampingan dan penguatan dalam ${supportTP}.`;
    }
  }

  const cleaned = stripScoresFromReportDescription(text);
  // Keep concise for Kemendikbudristek e-Rapor character limit (~300 chars)
  return cleaned.length > 300 ? `${cleaned.slice(0, 297).trim()}...` : cleaned;
}

/**
 * Strips raw numeric score annotations such as "(88)", "(92,5)", or "(nilai 85)"
 * from report descriptions while keeping acronyms like "(PLSV)" intact.
 */
export function stripScoresFromReportDescription(text: string): string {
  if (!text) return '';
  return text
    .replace(/\s*\(\s*(?:(?:nilai|skor)\s*[:=]?\s*)?(?:100|[1-9]?\d)(?:[.,]\d+)?\s*(?:\/\s*100|poin|%)?\s*\)/gi, '')
    .replace(/\s{2,}/g, ' ')
    .replace(/\s+([.,;:])/g, '$1')
    .trim();
}

export function isDateInCurrentWeek(dateStr: string): boolean {
  const target = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(target.getTime())) return false;
  const now = new Date();
  const day = now.getDay() || 7; // Mon=1..Sun=7
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(now.getDate() - day + 1);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return target >= monday && target <= sunday;
}

export function compressImageToDataUrl(file: File, maxWidth = 960, quality = 0.72): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result));
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', quality));
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}
