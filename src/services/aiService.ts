import { AIConfig, DifficultyLevel, ExamKind, Jenjang, QuestionType } from '../types/app';
import { stripScoresFromReportDescription } from '../utils/grades';

function cleanJsonString(raw: string): string {
  const trimmed = raw.trim();
  const fenced = trimmed.match(/^```(?:json)?\s*([\s\S]*?)\s*```$/i);
  if (fenced) return fenced[1].trim();
  const firstBrace = trimmed.indexOf('{');
  const firstBracket = trimmed.indexOf('[');
  const start =
    firstBrace === -1 ? firstBracket : firstBracket === -1 ? firstBrace : Math.min(firstBrace, firstBracket);
  if (start > 0) return trimmed.slice(start);
  return trimmed;
}

const RETIRED_GEMINI_MODELS = new Set([
  'gemini-2.5-flash',
  'gemini-2.5-pro',
  'gemini-2.0-flash',
  'gemini-2.0-pro',
  'gemini-2.0-flash-thinking',
  'gemini-1.5-flash',
  'gemini-1.5-pro',
  'gemini-pro',
]);

export function resolveActiveGeminiModel(model?: string): string {
  const cleaned = (model || '').trim().replace(/^models\//, '');
  if (!cleaned || RETIRED_GEMINI_MODELS.has(cleaned)) return 'gemini-helium';
  return cleaned;
}

async function requestStructuredJson<T>(config: AIConfig, systemPrompt: string, userPrompt: string): Promise<T> {
  const key = config.apiKey.trim();
  if (!key) {
    throw new Error('API key AI belum diisi. Silakan atur di menu Pengaturan → AI (BYOK).');
  }

  let textOutput = '';

  if (config.provider === 'gemini') {
    const activeModel = resolveActiveGeminiModel(config.model);
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      activeModel,
    )}:generateContent?key=${encodeURIComponent(key)}`;
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          responseMimeType: 'application/json',
        },
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(`Gemini menolak permintaan (${res.status}). Periksa API key atau model Anda. ${errBody.slice(0, 160)}`);
    }
    const data = await res.json();
    textOutput = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
  } else {
    const url =
      config.provider === 'openrouter'
        ? 'https://openrouter.ai/api/v1/chat/completions'
        : 'https://api.openai.com/v1/chat/completions';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${key}`,
    };
    if (config.provider === 'openrouter') {
      headers['HTTP-Referer'] = window.location.origin;
      headers['X-Title'] = 'CatatAjar';
    }
    const res = await fetch(url, {
      method: 'POST',
      headers,
      body: JSON.stringify({
        model: config.model,
        temperature: 0.4,
        response_format: { type: 'json_object' },
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!res.ok) {
      const errBody = await res.text().catch(() => '');
      throw new Error(
        `${config.provider === 'openrouter' ? 'OpenRouter' : 'OpenAI'} menolak permintaan (${res.status}). ${errBody.slice(0, 120)}`,
      );
    }
    const data = await res.json();
    textOutput = data?.choices?.[0]?.message?.content ?? '';
  }

  if (!textOutput) {
    throw new Error('Respon AI kosong. Coba ulangi beberapa saat lagi.');
  }

  try {
    return JSON.parse(cleanJsonString(textOutput)) as T;
  } catch {
    throw new Error('Format JSON dari AI tidak terbaca. Coba ganti model atau ulangi permintaan.');
  }
}

export async function testAIConnection(config: AIConfig): Promise<{ ok: boolean; message: string; latencyMs: number }> {
  const start = performance.now();
  try {
    const result = await requestStructuredJson<{ status?: string }>(
      config,
      'Jawab hanya dalam format JSON valid: {"status":"terhubung"}.',
      'Uji koneksi singkat.',
    );
    const latencyMs = Math.round(performance.now() - start);
    if (result) {
      const modelLabel = config.provider === 'gemini' ? resolveActiveGeminiModel(config.model) : config.model;
      return {
        ok: true,
        message: `Terhubung ke ${modelLabel} (${latencyMs} ms).`,
        latencyMs,
      };
    }
    return { ok: false, message: 'Respon tidak lengkap.', latencyMs };
  } catch (err) {
    const latencyMs = Math.round(performance.now() - start);
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Gagal menghubungi layanan AI.',
      latencyMs,
    };
  }
}

export interface GeneratedObjectiveItem {
  kode: string;
  elemen: string;
  capaianText: string;
  tujuanText: string;
  alokasiJP: number;
  asesmen: string;
}

export async function generateObjectivesAI(
  config: AIConfig,
  params: {
    jenjang: Jenjang;
    tingkat: string;
    mapel: string;
    semester: string;
    topikUtama: string;
    jumlah: number;
    labelCP: string;
    labelTP: string;
  },
): Promise<GeneratedObjectiveItem[]> {
  const system =
    'Anda adalah ahli penyusun perangkat ajar sekolah Indonesia. Kembalikan JSON valid dengan skema: { "items": [{ "kode": "string", "elemen": "string", "capaianText": "string", "tujuanText": "string", "alokasiJP": number, "asesmen": "string" }] }. Bahasa Indonesia baku, ringkas, dan siap dipakai guru.';
  const user = `Buatkan ${params.jumlah} baris pemetaan ${params.labelCP} dan ${params.labelTP} untuk jenjang ${params.jenjang}, ${params.tingkat}, mata pelajaran ${params.mapel}, semester ${params.semester}. Fokus materi: ${
    params.topikUtama || 'Materi inti semester ini'
  }.`;
  const data = await requestStructuredJson<{ items: GeneratedObjectiveItem[] }>(config, system, user);
  return Array.isArray(data.items) ? data.items : [];
}

export interface GeneratedLessonPlan {
  judul: string;
  pemantik: string;
  pendahuluan: string;
  kegiatanInti: string;
  penutup: string;
  mediaSumber: string;
  asesmen: string;
  rubrik: string;
  refleksi: string;
}

export async function generateLessonPlanAI(
  config: AIConfig,
  params: {
    jenjang: Jenjang;
    tingkat: string;
    mapel: string;
    tujuan: string;
    durasiJP: number;
    labelModul: string;
    konteksTambahan: string;
  },
): Promise<GeneratedLessonPlan> {
  const system =
    'Anda adalah asisten perancang pembelajaran guru Indonesia. Kembalikan JSON valid dengan kunci persis: judul, pemantik, pendahuluan, kegiatanInti, penutup, mediaSumber, asesmen, rubrik, refleksi (semua string bahasa Indonesia rapi dan praktis).';
  const user = `Susun ${params.labelModul} untuk jenjang ${params.jenjang} ${params.tingkat} mata pelajaran ${params.mapel}, durasi ${params.durasiJP} JP. Tujuan pembelajaran: ${params.tujuan}. Catatan tambahan: ${
    params.konteksTambahan || '-'
  }.`;
  return requestStructuredJson<GeneratedLessonPlan>(config, system, user);
}

export interface GeneratedQuestionItem {
  type: QuestionType;
  difficulty: DifficultyLevel;
  indikatorKisi: string;
  pertanyaan: string;
  opsi: string[];
  kunciJawaban: string;
  skor: number;
}

export async function generateQuestionsAI(
  config: AIConfig,
  params: {
    jenjang: Jenjang;
    tingkat: string;
    mapel: string;
    materi: string;
    examKind: ExamKind;
    type: QuestionType;
    difficulty: DifficultyLevel;
    jumlah: number;
  },
): Promise<GeneratedQuestionItem[]> {
  const pgOpsiHint =
    params.jenjang === 'SMA/MA' || params.jenjang === 'SMK/MAK'
      ? 'Untuk Pilihan Ganda, sertakan 5 opsi (A sampai E).'
      : 'Untuk Pilihan Ganda, sertakan 4 opsi (A sampai D).';
  const system = `Anda adalah pembuat kisi-kisi dan soal ujian sekolah Indonesia. ${pgOpsiHint} Kembalikan JSON valid dengan skema: { "items": [{ "type": "Pilihan Ganda" | "Isian Singkat" | "Esai", "difficulty": "Mudah" | "Sedang" | "Sukar", "indikatorKisi": "string", "pertanyaan": "string", "opsi": ["string",...], "kunciJawaban": "string", "skor": number }] }. Untuk non-Pilihan Ganda, isi opsi dengan array kosong [].`;
  const user = `Buat ${params.jumlah} soal ${params.type} tingkat kesulitan ${params.difficulty} untuk ${params.examKind}, jenjang ${params.jenjang} ${params.tingkat}, mapel ${params.mapel}. Materi/TP: ${params.materi}.`;
  const data = await requestStructuredJson<{ items: GeneratedQuestionItem[] }>(config, system, user);
  return Array.isArray(data.items) ? data.items : [];
}

export async function generateReportDescriptionAI(
  config: AIConfig,
  params: {
    namaSiswa: string;
    mapel: string;
    kktp: number;
    nilaiTerkuat: string;
    nilaiTerlemah: string;
    konteksTP: string;
  },
): Promise<string> {
  const system =
    'Anda adalah guru mapel Indonesia yang menulis deskripsi capaian kompetensi e-Rapor resmi (Permendikbudristek 21/2022 & PPA Kurikulum Merdeka). Wajib: maksimal 2 kalimat (< 300 karakter), bernada positif dan memotivasi, berbasis kompetensi/TP yang sudah dikuasai dan yang perlu pendampingan. DILARANG mencantumkan angka nilai mentah, batas KKTP, atau nama instrumen seperti "tugas", "praktik", "formatif", "sumatif", "unjuk kerja", "ulangan", "STS/SAS/UTS/UAS". Kembalikan JSON valid: { "deskripsi": "string" }.';
  const user = `Nama siswa: ${params.namaSiswa}. Mapel: ${params.mapel}. Kompetensi yang sudah sangat dikuasai: ${params.nilaiTerkuat}. Kompetensi yang perlu penguatan/pendampingan: ${params.nilaiTerlemah}. Konteks TP: ${params.konteksTP}. Tulis deskripsi naratif kompetensi saja tanpa menyebut angka atau jenis penilaian.`;
  const data = await requestStructuredJson<{ deskripsi: string }>(config, system, user);
  const raw = stripScoresFromReportDescription((data.deskripsi || '').trim());
  return raw.length > 300 ? `${raw.slice(0, 297).trim()}...` : raw;
}

export interface DerivedObjectiveItem {
  kode: string;
  elemen: string;
  tujuanText: string;
  ipkText?: string;
  alokasiJP: number;
  semester: 'Ganjil' | 'Genap';
  asesmen: string;
}

export async function deriveObjectivesFromCPAI(
  config: AIConfig,
  params: {
    jenjang: Jenjang;
    tingkat: string;
    mapel: string;
    cpCode: string;
    cpText: string;
    targetCount: number;
    totalJP: number;
    isK13: boolean;
  },
): Promise<DerivedObjectiveItem[]> {
  const label = params.isK13 ? 'Kompetensi Dasar (KD) & Indikator Pencapaian Kompetensi (IPK)' : 'Tujuan Pembelajaran (TP) berurutan (ATP)';
  const system =
    'Anda adalah ahli kurikulum sekolah Indonesia. Turunkan teks CP/KI induk menjadi butir TP/KD berurutan dari awal hingga akhir tahun agar total alokasiJP mendekati target. Kembalikan JSON valid: { "items": [{ "kode": "string", "elemen": "string", "tujuanText": "string", "ipkText": "string", "alokasiJP": number, "semester": "Ganjil" | "Genap", "asesmen": "string" }] }.';
  const user = `Jenjang: ${params.jenjang}, ${params.tingkat}, Mapel: ${params.mapel}. Kode induk: ${params.cpCode || '-'}. Teks CP/KI induk: "${params.cpText}". Turunkan menjadi ${params.targetCount} butir ${label} dengan total alokasi sekitar ${params.totalJP} JP dalam setahun.`;
  const data = await requestStructuredJson<{ items: DerivedObjectiveItem[] }>(config, system, user);
  return Array.isArray(data.items) ? data.items : [];
}

export type LessonSectionTarget = 'pemantik' | 'skenario' | 'lkpd_rubrik';

export async function generateLessonSectionAI(
  config: AIConfig,
  params: {
    section: LessonSectionTarget;
    jenjang: Jenjang;
    tingkat: string;
    mapel: string;
    tujuan: string;
    learningModel: string;
    durasiJP: number;
  },
): Promise<Record<string, unknown>> {
  if (params.section === 'pemantik') {
    const system =
      'Kembalikan JSON valid bahasa Indonesia: { "pemahamanBermakna": "string", "pemantik": "string" }. Pemantik berupa 2–3 pertanyaan pendek yang menggugah rasa ingin tahu siswa.';
    const user = `Jenjang ${params.jenjang} ${params.tingkat}, mapel ${params.mapel}. Tujuan: ${params.tujuan}.`;
    return requestStructuredJson(config, system, user);
  }
  if (params.section === 'skenario') {
    const system =
      'Susun langkah pembelajaran sesuai sintaks model belajar yang diminta beserta catatan diferensiasi. Kembalikan JSON valid: { "pendahuluan": "string", "kegiatanInti": "string", "penutup": "string", "diferensiasi": { "konten": "string", "proses": "string", "produk": "string", "pengayaan": "string", "remedial": "string" } }.';
    const user = `Model: ${params.learningModel}. Jenjang ${params.jenjang} ${params.tingkat}, mapel ${params.mapel}, ${params.durasiJP} JP. Tujuan: ${params.tujuan}.`;
    return requestStructuredJson(config, system, user);
  }
  const system =
    'Buat rancangan LKPD singkat, 3 baris rubrik asesmen (Diagnostik, Formatif, Sumatif), dan 2–3 glosarium. Kembalikan JSON valid: { "lkpd": { "judul": "string", "petunjuk": "string", "langkah": "string" }, "rubrikItems": [{ "tahap": "Diagnostik" | "Formatif" | "Sumatif", "aspek": "string", "kriteria": "string" }], "glosarium": [{ "istilah": "string", "definisi": "string" }] }.';
  const user = `Jenjang ${params.jenjang} ${params.tingkat}, mapel ${params.mapel}. Tujuan: ${params.tujuan}. Model: ${params.learningModel}.`;
  return requestStructuredJson(config, system, user);
}

// ============================================================================
// 4 Fitur AI Baru: Jurnal, Remedial, Batch Rapor, Analisis Kelas
// ============================================================================

export interface GeneratedJournalDraft {
  kegiatan: string;
  kendalaRefleksi: string;
  tindakLanjut: string;
}

export async function draftTeachingJournalAI(
  config: AIConfig,
  params: {
    jenjang: Jenjang;
    tingkat: string;
    mapel: string;
    materiRingkas: string;
    catatanSingkat: string;
    keterlaksanaan: 'Tuntas' | 'Sebagian' | 'Belum';
    tujuanText?: string;
    jamKe?: string;
  },
): Promise<GeneratedJournalDraft> {
  const system =
    'Anda adalah asisten guru Indonesia yang merapikan jurnal mengajar harian agar baku, ringkas, dan siap supervisi kepala sekolah/pengawas. Kembalikan JSON valid dengan kunci persis: { "kegiatan": "string", "kendalaRefleksi": "string", "tindakLanjut": "string" }. Gunakan bahasa Indonesia profesional, masing-masing 1–3 kalimat padat.';
  const user = `Jenjang ${params.jenjang} ${params.tingkat}, mapel ${params.mapel}, jam ke-${params.jamKe || '-'}. Status keterlaksanaan: ${params.keterlaksanaan}. Topik/materi: "${params.materiRingkas}". Tujuan pembelajaran: "${params.tujuanText || '-'}". Poin catatan guru saat ini: "${params.catatanSingkat || 'Belum ada catatan detail, susun alur kegiatan belajar wajar sesuai topik.'}".`;
  const data = await requestStructuredJson<Partial<GeneratedJournalDraft>>(config, system, user);
  return {
    kegiatan: String(data.kegiatan || '').trim(),
    kendalaRefleksi: String(data.kendalaRefleksi || '').trim(),
    tindakLanjut: String(data.tindakLanjut || '').trim(),
  };
}

export interface GeneratedRemedialPlan {
  ringkasanMateri: string;
  strategiPendampingan: string;
  latihanPenguatan: string[];
  catatanSingkat: string;
}

export async function generateRemedialPlanAI(
  config: AIConfig,
  params: {
    jenjang: Jenjang;
    tingkat: string;
    mapel: string;
    labelTP: string;
    tpLemah: string[];
    isMerdeka: boolean;
  },
): Promise<GeneratedRemedialPlan> {
  const modeLabel = params.isMerdeka ? 'pendampingan/penguatan (Perlu Bimbingan)' : 'remedial';
  const system = `Anda adalah ahli strategi ${modeLabel} guru sekolah Indonesia. Jangan menyebut nama siswa. Kembalikan JSON valid: { "ringkasanMateri": "string", "strategiPendampingan": "string", "latihanPenguatan": ["string", "string", "string"], "catatanSingkat": "string" }. catatanSingkat maksimal 1 kalimat (<140 karakter) siap ditempel ke kolom tindak lanjut guru.`;
  const user = `Jenjang ${params.jenjang} ${params.tingkat}, mapel ${params.mapel}. Daftar ${params.labelTP} yang belum dikuasai optimal: ${params.tpLemah.join('; ') || `materi inti ${params.mapel}`}. Susun rencana ${modeLabel} praktis dan 3 soal/aktivitas latihan penguatan singkat.`;
  const data = await requestStructuredJson<Partial<GeneratedRemedialPlan>>(config, system, user);
  return {
    ringkasanMateri: String(data.ringkasanMateri || '').trim(),
    strategiPendampingan: String(data.strategiPendampingan || '').trim(),
    latihanPenguatan: Array.isArray(data.latihanPenguatan) ? data.latihanPenguatan.map((x) => String(x).trim()).filter(Boolean) : [],
    catatanSingkat: String(data.catatanSingkat || '').trim(),
  };
}

export interface BatchReportStudentInput {
  studentId: string;
  namaSiswa: string;
  nilaiTerkuat: string;
  nilaiTerlemah: string;
}

export interface BatchReportStudentResult {
  studentId: string;
  deskripsi: string;
}

/**
 * Menghasilkan deskripsi rapor massal dalam batch 8 siswa per panggilan AI
 * agar cepat, hemat token, dan tahan rate limit API gratis.
 * Tidak mencantumkan angka nilai mentah maupun nama instrumen penilaian.
 */
export async function generateBatchReportDescriptionsAI(
  config: AIConfig,
  params: {
    mapel: string;
    konteksTP: string;
    students: BatchReportStudentInput[];
    onProgress?: (done: number, total: number) => void;
  },
): Promise<BatchReportStudentResult[]> {
  const CHUNK_SIZE = 8;
  const results: BatchReportStudentResult[] = [];
  const total = params.students.length;

  for (let i = 0; i < total; i += CHUNK_SIZE) {
    const chunk = params.students.slice(i, i + CHUNK_SIZE);
    const system =
      'Anda adalah guru mapel Indonesia yang menulis deskripsi capaian kompetensi e-Rapor resmi (Permendikbudristek 21/2022 & PPA). Untuk SETIAP siswa pada daftar, tulis tepat 2 kalimat (< 300 karakter), bernada positif dan memotivasi, berbasis kompetensi yang dikuasai dan yang perlu penguatan. DILARANG mencantumkan angka nilai, batas KKTP, atau kata instrumen seperti "tugas", "praktik", "formatif", "sumatif", "unjuk kerja", "ulangan", "STS/SAS/UTS/UAS". Kembalikan JSON valid: { "items": [{ "studentId": "string", "deskripsi": "string" }] }.';
    const user = `Mapel: ${params.mapel}. Konteks TP: ${params.konteksTP}. Daftar siswa:\n${chunk
      .map(
        (s, idx) =>
          `${idx + 1}. studentId="${s.studentId}" | nama="${s.namaSiswa}" | kuat="${s.nilaiTerkuat}" | perluPenguatan="${s.nilaiTerlemah}"`,
      )
      .join('\n')}`;

    const data = await requestStructuredJson<{ items?: Array<{ studentId?: string; deskripsi?: string }> }>(
      config,
      system,
      user,
    );
    const mapById = new Map<string, string>();
    (Array.isArray(data.items) ? data.items : []).forEach((it) => {
      if (it.studentId && it.deskripsi) {
        const clean = stripScoresFromReportDescription(String(it.deskripsi).trim());
        mapById.set(it.studentId, clean.length > 300 ? `${clean.slice(0, 297).trim()}...` : clean);
      }
    });

    for (const s of chunk) {
      const desc = mapById.get(s.studentId);
      if (desc) results.push({ studentId: s.studentId, deskripsi: desc });
    }
    params.onProgress?.(Math.min(i + chunk.length, total), total);
  }

  return results;
}

export interface GeneratedClassAnalysis {
  ringkasan: string;
  kekuatan: string;
  areaPerbaikan: string;
  rekomendasi: string;
}

/**
 * Privasi terjaga: HANYA menerima angka agregat & ringkasan TP, TANPA nama/NIS/NISN siswa.
 */
export async function generateClassAnalysisAI(
  config: AIConfig,
  params: {
    jenjang: Jenjang;
    labelKelas: string;
    mapel: string;
    semester: string;
    kktp: number;
    totalSiswa: number;
    dinilai: number;
    rataRata: number | null;
    persenTuntas: number;
    jumlahPengayaan: number;
    jumlahRemedial: number;
    jumlahPerhatianHadir: number;
    tpTerkuat?: string;
    tpTerlemah?: string;
  },
): Promise<GeneratedClassAnalysis> {
  const system =
    'Anda adalah konsultan evaluasi pembelajaran sekolah Indonesia. Susun narasi analisis ketuntasan kelas yang objektif, berbasis data, dan siap dilampirkan dalam laporan supervisi Kepala Sekolah/Pengawas. Kembalikan JSON valid: { "ringkasan": "string", "kekuatan": "string", "areaPerbaikan": "string", "rekomendasi": "string" }. Gunakan bahasa Indonesia baku dan padat (masing-masing 1–3 kalimat).';
  const user = `Jenjang: ${params.jenjang}. Kelas: ${params.labelKelas}. Mapel: ${params.mapel}. Semester: ${params.semester}. Batas ketuntasan: ${params.kktp}. Total siswa: ${params.totalSiswa} (dinilai: ${params.dinilai}). Rata-rata: ${params.rataRata ?? '-'}. Ketuntasan: ${params.persenTuntas}%. Pengayaan: ${params.jumlahPengayaan} siswa. Perlu bimbingan/remedial: ${params.jumlahRemedial} siswa. Perhatian kehadiran (<85% atau Alpa>=3): ${params.jumlahPerhatianHadir} siswa. TP paling dikuasai: ${params.tpTerkuat || '-'}. TP paling perlu penguatan: ${params.tpTerlemah || '-'}.`;
  const data = await requestStructuredJson<Partial<GeneratedClassAnalysis>>(config, system, user);
  return {
    ringkasan: String(data.ringkasan || '').trim(),
    kekuatan: String(data.kekuatan || '').trim(),
    areaPerbaikan: String(data.areaPerbaikan || '').trim(),
    rekomendasi: String(data.rekomendasi || '').trim(),
  };
}


