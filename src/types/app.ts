export type Jenjang = 'PAUD' | 'SD/MI' | 'SMP/MTs' | 'SMA/MA' | 'SMK/MAK';

export type CurriculumPresetId = 'merdeka' | 'k13' | 'kemenag' | 'custom';

export type AIProviderId = 'gemini' | 'openai' | 'openrouter';

export type NavRoute =
  | 'dashboard'
  | 'kelas'
  | 'perangkat'
  | 'kbm'
  | 'asesmen'
  | 'laporan'
  | 'pengaturan'
  | 'admin';

export interface CurriculumLabels {
  capaian: string; // CP / KI
  tujuan: string; // TP / KD
  alur: string; // ATP / Silabus
  ketuntasan: string; // KKTP / KKM
  modulAjar: string; // Modul Ajar / RPP
  prota: string; // Prota
  promes: string; // Promes
  ujianTengah: string; // STS / PTS
  ujianAkhir: string; // SAS / PAS
  ulanganHarian: string; // Formatif / UH
}

export interface GradeWeights {
  tugas: number;
  praktik: number;
  formatif: number;
  sumatif: number;
  sumatifTp?: number;
  sts?: number;
  sas?: number;
}

export type GradeScaleMode = 'angka' | 'predikat' | 'keduanya';

export interface SchoolProfile {
  namaGuru: string;
  nipGuru: string;
  emailGuru: string;
  namaSekolah: string;
  npsn: string;
  alamatSekolah: string;
  kota: string;
  tahunAjaran: string;
  semester: 'Ganjil' | 'Genap';
  namaKepalaSekolah: string;
  nipKepalaSekolah: string;
  pangkatGuru?: string;
  pangkatKepalaSekolah?: string;
  durasiJP?: number;
  logoDataUrl: string;
}

export interface AIConfig {
  provider: AIProviderId;
  model: string;
  apiKey: string;
  lastTestedAt: string | null;
  lastTestStatus: 'idle' | 'ok' | 'error';
  lastTestMessage: string;
}

export interface AppSettings {
  jenjang: Jenjang;
  curriculumPreset: CurriculumPresetId;
  labels: CurriculumLabels;
  kktp: number;
  scaleMode: GradeScaleMode;
  weights: GradeWeights;
  profile: SchoolProfile;
  ai: AIConfig;
  onboardingCompleted: boolean;
  lastSyncedAt?: string | null;
}

export interface ClassRoom {
  id: string;
  nama: string; // e.g. "VII-A" or "V-B"
  tingkat: string; // e.g. "Kelas 7"
  mapel: string; // e.g. "Matematika"
  jpPerMinggu: number;
  kktpOverride: number | null;
  ruang: string;
  waliKelas?: string;
  createdAt: string;
}

export interface Student {
  id: string;
  classId: string;
  nis: string;
  nisn: string;
  nama: string;
  jenisKelamin: 'L' | 'P';
  catatan: string;
}

export type DayName = 'Senin' | 'Selasa' | 'Rabu' | 'Kamis' | 'Jumat' | 'Sabtu';

export interface ScheduleSlot {
  id: string;
  day: DayName;
  jamKe: string; // e.g. "1-2"
  mulai: string; // "07:00"
  selesai: string; // "08:20"
  classId: string;
  ruang: string;
}

export interface CalendarEvent {
  id: string;
  tanggalMulai: string; // YYYY-MM-DD
  tanggalSelesai: string; // YYYY-MM-DD
  judul: string;
  jenis: 'Efektif' | 'Libur' | 'Ujian' | 'Kegiatan';
  semester: 'Ganjil' | 'Genap';
}

export interface CurriculumElement {
  id: string;
  classId: string;
  cpCode: string; // e.g. "CP-MAT-D.1" or "KI-3"
  elemen: string; // e.g. "Bilangan", "Aljabar", "Pengetahuan"
  phase: string; // e.g. "Fase D"
  capaianText: string; // Official government CP / KI text
  orderIndex?: number;
}

export interface LearningObjective {
  id: string;
  classId: string;
  cpId?: string; // Relational link to CurriculumElement.id
  kode: string; // TP-01 / KD-3.1
  elemen: string; // Bilangan / Membaca / etc.
  capaianText: string; // CP / KI reference (synced from parent CP/KI)
  tujuanText: string; // TP / KD text
  alokasiJP: number;
  asesmen: string;
  semester: 'Ganjil' | 'Genap';
  bulanRencana: number[]; // 1..12
  mingguEfektif: string[]; // e.g. "Jul-M3", "Agu-M1"
  // Extended relational fields for curriculum_cp_tp
  cpCode?: string;
  phase?: string;
  kktp?: number;
  ipkText?: string; // Used when curriculum = K-13
  orderIndex?: number;
}

export interface PromesMapping {
  id: string;
  tpId: string;
  academicYear: string;
  semester: 'Ganjil' | 'Genap';
  month: number; // 1..12
  weekNumber: number; // 1..5
  jpCount: number;
}

export type LessonPlanType = 'intrakurikuler' | 'kokurikuler';
export type LessonPlanStatus = 'Draf' | 'Siap Pakai' | 'Dipakai di Kelas' | 'Arsip';

export interface RubricRow {
  tahap: 'Diagnostik' | 'Formatif' | 'Sumatif';
  aspek: string;
  kriteria: string;
}

export interface GlossaryEntry {
  istilah: string;
  definisi: string;
}

export interface LessonPlan {
  id: string;
  classId: string;
  objectiveId: string;
  judul: string;
  pertemuanKe: string;
  durasiJP: number;
  tujuan: string;
  pemantik: string;
  pendahuluan: string;
  kegiatanInti: string;
  penutup: string;
  mediaSumber: string;
  asesmen: string;
  rubrik: string;
  refleksi: string;
  updatedAt: string;
  // Extended structured fields for lesson_plans
  type?: LessonPlanType;
  status?: LessonPlanStatus;
  classIds?: string[];
  learningModel?: string;
  saranaPrasarana?: string;
  profilDimensi?: string;
  pemahamanBermakna?: string;
  diferensiasi?: {
    konten: string;
    proses: string;
    produk: string;
    pengayaan: string;
    remedial: string;
  };
  lkpd?: {
    judul: string;
    petunjuk: string;
    langkah: string;
  };
  rubrikItems?: RubricRow[];
  glosarium?: GlossaryEntry[];
  daftarPustaka?: string;
  driveFileUrl?: string;
}

export type ResourceType = 'slide' | 'pdf' | 'video' | 'link' | 'lkpd';

export interface TeachingResource {
  id: string;
  tpId: string;
  lessonPlanId: string;
  title: string;
  resourceType: ResourceType;
  urlOrDriveId: string;
  fileName?: string;
  notes: string;
  createdAt: string;
}

export type AttendanceStatus = 'H' | 'S' | 'I' | 'A';

export interface AttendanceRecord {
  id: string;
  classId: string;
  tanggal: string; // YYYY-MM-DD
  pertemuanKe: number;
  entries: Record<string, AttendanceStatus>; // studentId -> status
  catatan: string;
  updatedAt: string;
}

export interface TeachingJournal {
  id: string;
  classId: string;
  tanggal: string;
  jamKe: string;
  objectiveId: string;
  materiRingkas: string;
  kegiatan: string;
  kendalaRefleksi: string;
  tindakLanjut: string;
  keterlaksanaan?: 'Tuntas' | 'Sebagian' | 'Belum';
  attendanceSummary?: { H: number; S: number; I: number; A: number };
  fotoDataUrl: string;
  createdAt: string;
}

export type QuestionType = 'Pilihan Ganda' | 'Isian Singkat' | 'Esai';
export type ExamKind = 'Ulangan Harian' | 'STS/PTS' | 'SAS/PAS';
export type DifficultyLevel = 'Mudah' | 'Sedang' | 'Sukar';

export interface QuestionItem {
  id: string;
  classId: string;
  objectiveId: string;
  examKind: ExamKind;
  type: QuestionType;
  difficulty: DifficultyLevel;
  indikatorKisi: string;
  pertanyaan: string;
  opsi: string[]; // for PG (4 options)
  kunciJawaban: string;
  skor: number;
  createdAt: string;
}

export interface RemedialRecord {
  id: string;
  studentId: string;
  classId: string;
  semester: 'Ganjil' | 'Genap';
  objectiveId?: string;
  tanggal: string;
  catatan: string;
  nilaiSebelum: number | null;
  nilaiSesudah: number | null;
  status: 'Belum' | 'Selesai' | 'Pengayaan';
}

export interface StudentGradeRow {
  studentId: string;
  classId: string;
  semester?: 'Ganjil' | 'Genap';
  tahunAjaran?: string;
  tugas: number | null;
  praktik: number | null;
  formatif: number | null;
  sumatif: number | null;
  sts?: number | null;
  sas?: number | null;
  tpScores?: Record<string, number | null>;
  deskripsiRapor: string;
  updatedAt: string;
}

export interface AppDatabase {
  settings: AppSettings;
  classes: ClassRoom[];
  students: Student[];
  schedules: ScheduleSlot[];
  calendar: CalendarEvent[];
  capaianList?: CurriculumElement[];
  objectives: LearningObjective[];
  promesMappings: PromesMapping[];
  lessonPlans: LessonPlan[];
  teachingResources: TeachingResource[];
  attendance: AttendanceRecord[];
  journals: TeachingJournal[];
  questions: QuestionItem[];
  grades: StudentGradeRow[];
  remedialRecords?: RemedialRecord[];
}

export interface ToastMessage {
  id: string;
  title: string;
  tone: 'success' | 'error' | 'info';
}

export const DAYS_ORDER: DayName[] = ['Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

export const CURRICULUM_PRESETS: Record<Exclude<CurriculumPresetId, 'custom'>, {
  name: string;
  description: string;
  labels: CurriculumLabels;
}> = {
  merdeka: {
    name: 'Kurikulum Merdeka',
    description: 'CP, TP, ATP, KKTP, Modul Ajar, STS, SAS',
    labels: {
      capaian: 'CP',
      tujuan: 'TP',
      alur: 'ATP',
      ketuntasan: 'KKTP',
      modulAjar: 'Modul Ajar',
      prota: 'Prota',
      promes: 'Promes',
      ujianTengah: 'STS',
      ujianAkhir: 'SAS',
      ulanganHarian: 'Formatif',
    },
  },
  k13: {
    name: 'Kurikulum 2013 (K-13)',
    description: 'KI, KD, Silabus, KKM, RPP, PTS, PAS',
    labels: {
      capaian: 'KI',
      tujuan: 'KD',
      alur: 'Silabus',
      ketuntasan: 'KKM',
      modulAjar: 'RPP',
      prota: 'Prota',
      promes: 'Promes',
      ujianTengah: 'PTS',
      ujianAkhir: 'PAS',
      ulanganHarian: 'Ulangan Harian',
    },
  },
  kemenag: {
    name: 'Kurikulum Kemenag (Madrasah)',
    description: 'CP Kemenag, TP, ATP, KKTP, Modul Ajar, AM/ASAT',
    labels: {
      capaian: 'CP Kemenag',
      tujuan: 'TP',
      alur: 'ATP',
      ketuntasan: 'KKTP',
      modulAjar: 'Modul Ajar',
      prota: 'Prota',
      promes: 'Prosem',
      ujianTengah: 'ASTS',
      ujianAkhir: 'ASAS',
      ulanganHarian: 'Asesmen Formatif',
    },
  },
};

export const AI_PROVIDER_MODELS: Record<AIProviderId, { label: string; models: string[]; keyUrl: string; guide: string }> = {
  gemini: {
    label: 'Google Gemini',
    models: ['gemini-helium', 'gemini-3.5-flash-lite', 'gemini-4-hydrogen'],
    keyUrl: 'https://aistudio.google.com/apikey',
    guide: 'Buka Google AI Studio, masuk dengan akun Google Anda, klik "Create API Key", lalu salin kunci yang dimulai dengan AIza...',
  },
  openai: {
    label: 'OpenAI',
    models: ['gpt-4o-mini', 'gpt-4.1-mini', 'gpt-4o'],
    keyUrl: 'https://platform.openai.com/api-keys',
    guide: 'Masuk ke platform OpenAI, buka menu API Keys, buat Secret Key baru (dimulai dengan sk-...), pastikan kuota billing aktif.',
  },
  openrouter: {
    label: 'OpenRouter',
    models: ['google/gemini-3.5-flash-lite', 'openai/gpt-4o-mini', 'anthropic/claude-3.5-sonnet'],
    keyUrl: 'https://openrouter.ai/keys',
    guide: 'Masuk ke OpenRouter.ai, buka menu Keys, buat key baru (sk-or-...), pilih model gratis maupun berbayar dalam satu akun.',
  },
};
