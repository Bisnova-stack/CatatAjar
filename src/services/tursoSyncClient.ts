/**
 * CatatAjar Cloud Sync Client — Full Turso Delta-Sync + Google Drive Media Upload
 *
 * - Data aplikasi (kelas, siswa, CP/TP, Prota/Promes, Modul Ajar, presensi, jurnal, soal, nilai, remedial)
 *   disinkronkan secara DELTA (hanya baris yang berubah/terhapus) ke Turso melalui worker.js.
 * - Foto jurnal, logo sekolah, & arsip cetak diunggah LANGSUNG Browser -> Google Drive user (0 beban ke Worker).
 * - Cache lokal IndexedDB menjaga render instan (<50ms) dan melindungi antrean saat offline.
 */

import { AppDatabase } from '../types/app';
import { createEmptyDatabase } from './seedData';

const GOOGLE_DRIVE_UPLOAD_API =
  'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink,webContentLink';

const IDB_NAME = 'ruangajar_turso_cache_v1';
const IDB_STORE = 'kv';
const IDB_DB_KEY = 'app_database';
const IDB_CURSOR_KEY = 'last_server_time';
const IDB_PENDING_KEY = 'pending_diff';
const SESSION_TOKEN_STORAGE_KEY = 'ruangajar_worker_session';

const MAX_OPS_PER_PUSH = 500;

export type EntityCollectionKey =
  | 'classes'
  | 'students'
  | 'schedules'
  | 'calendar'
  | 'capaianList'
  | 'objectives'
  | 'promesMappings'
  | 'lessonPlans'
  | 'teachingResources'
  | 'attendance'
  | 'journals'
  | 'questions'
  | 'grades'
  | 'remedialRecords';

export const ENTITY_COLLECTION_KEYS: EntityCollectionKey[] = [
  'classes',
  'students',
  'schedules',
  'calendar',
  'capaianList',
  'objectives',
  'promesMappings',
  'lessonPlans',
  'teachingResources',
  'attendance',
  'journals',
  'questions',
  'grades',
  'remedialRecords',
];

export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  role: 'user' | 'admin';
  tokenStatus: 'active' | 'revoked';
}

export interface SubscriptionInfo {
  plan: 'trial' | 'free' | 'pro' | 'school';
  status: 'active' | 'past_due' | 'expired';
  validUntil: string | null;
  maxClasses: number;
}

export interface DriveWorkspaceInfo {
  driveFolderId: string;
  driveMediaFolderId: string;
  driveExportFolderId: string;
  lastProvisionedAt: string | null;
}

export interface SessionBundle {
  user: AuthUser;
  subscription: SubscriptionInfo;
  workspace: DriveWorkspaceInfo;
}

export interface CollectionPatch<T = Record<string, unknown>> {
  upserts: T[];
  deletedIds: string[];
}

export interface SyncPayload {
  settings?: AppDatabase['settings'] | null;
  changes: Partial<Record<EntityCollectionKey, CollectionPatch>>;
}

export interface SyncPullResponse {
  serverTime: string;
  delta: boolean;
  settings: Partial<AppDatabase['settings']> | null;
  collections: Record<EntityCollectionKey, CollectionPatch>;
}

export class CloudSyncError extends Error {
  code: 'REAUTH_REQUIRED' | 'SUBSCRIPTION_EXPIRED' | 'NETWORK_ERROR' | 'API_ERROR';
  status: number;

  constructor(code: CloudSyncError['code'], status: number, message: string) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

// ============================================================================
// Worker Auth State (Google Drive access_token HANYA di RAM, bukan localStorage)
// ============================================================================

let memoryDriveAccessToken = '';
let memoryDriveTokenExpiresAt = 0;
let inflightRefreshPromise: Promise<SessionBundle> | null = null;

export function getWorkerBaseUrl(): string {
  const raw = (import.meta.env.VITE_WORKER_URL as string | undefined) || '';
  return raw.trim().replace(/\/+$/, '');
}

export function isCloudBackendConfigured(): boolean {
  return Boolean(getWorkerBaseUrl());
}

function getStoredSessionToken(): string {
  try {
    return window.sessionStorage.getItem(SESSION_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

function setStoredSessionToken(token: string): void {
  try {
    if (token) window.sessionStorage.setItem(SESSION_TOKEN_STORAGE_KEY, token);
    else window.sessionStorage.removeItem(SESSION_TOKEN_STORAGE_KEY);
  } catch {
    // Abaikan jika browser membatasi sessionStorage
  }
}

function workerHeaders(extra?: Record<string, string>): Record<string, string> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(extra || {}) };
  const bearer = getStoredSessionToken();
  if (bearer) headers.Authorization = `Bearer ${bearer}`;
  return headers;
}

export function startGoogleLogin(redirectTo?: string): void {
  const base = getWorkerBaseUrl();
  if (!base) throw new Error('VITE_WORKER_URL belum dikonfigurasi.');
  const target = redirectTo || window.location.origin;
  window.location.href = `${base}/auth/google/start?redirect_to=${encodeURIComponent(target)}`;
}

/**
 * Tukar #auth_code sekali pakai dari URL fragment setelah OAuth callback lintas domain.
 * Menghapus fragment dari address bar seketika.
 */
export async function consumeAuthCodeFromHash(): Promise<SessionBundle | null> {
  const hash = window.location.hash || '';
  if (!hash.includes('auth_code=')) return null;

  const params = new URLSearchParams(hash.replace(/^#/, ''));
  const code = params.get('auth_code') || '';
  window.history.replaceState(null, '', window.location.pathname + window.location.search);
  if (!code) return null;

  const res = await fetch(`${getWorkerBaseUrl()}/auth/exchange`, {
    method: 'POST',
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ code }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new CloudSyncError('REAUTH_REQUIRED', res.status, data.error || 'Gagal menukar kode login.');
  }

  if (data.sessionToken) setStoredSessionToken(data.sessionToken);
  memoryDriveAccessToken = data.accessToken || '';
  memoryDriveTokenExpiresAt = Number(data.accessTokenExpiresAt || 0);

  return {
    user: data.user,
    subscription: data.subscription,
    workspace: data.workspace,
  };
}

export async function fetchCurrentSession(): Promise<SessionBundle> {
  const res = await fetch(`${getWorkerBaseUrl()}/api/me`, {
    method: 'GET',
    credentials: 'include',
    headers: workerHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      setStoredSessionToken('');
      throw new CloudSyncError('REAUTH_REQUIRED', 401, data.error || 'Belum masuk.');
    }
    throw new CloudSyncError('API_ERROR', res.status, data.error || 'Gagal memuat profil akun.');
  }
  return { user: data.user, subscription: data.subscription, workspace: data.workspace };
}

/**
 * Single-flight refresh mutex untuk Google Drive access_token.
 */
export async function refreshCloudSession(): Promise<SessionBundle> {
  if (inflightRefreshPromise) return inflightRefreshPromise;

  inflightRefreshPromise = (async () => {
    const res = await fetch(`${getWorkerBaseUrl()}/auth/refresh`, {
      method: 'POST',
      credentials: 'include',
      headers: workerHeaders(),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      memoryDriveAccessToken = '';
      memoryDriveTokenExpiresAt = 0;
      if (res.status === 401) {
        setStoredSessionToken('');
        throw new CloudSyncError('REAUTH_REQUIRED', 401, data.error || 'Sesi Google berakhir. Silakan login ulang.');
      }
      if (res.status === 403) {
        throw new CloudSyncError('SUBSCRIPTION_EXPIRED', 403, data.error || 'Masa aktif akun berakhir.');
      }
      throw new CloudSyncError('API_ERROR', res.status, data.error || 'Gagal memperbarui token Google Drive.');
    }
    memoryDriveAccessToken = data.accessToken || '';
    memoryDriveTokenExpiresAt = Number(data.accessTokenExpiresAt || 0);
    return { user: data.user, subscription: data.subscription, workspace: data.workspace };
  })().finally(() => {
    inflightRefreshPromise = null;
  });

  return inflightRefreshPromise;
}

export async function logoutCloudSession(): Promise<void> {
  memoryDriveAccessToken = '';
  memoryDriveTokenExpiresAt = 0;
  setStoredSessionToken('');
  const base = getWorkerBaseUrl();
  if (!base) return;
  await fetch(`${base}/auth/logout`, {
    method: 'POST',
    credentials: 'include',
    headers: workerHeaders(),
  }).catch(() => undefined);
}

export async function initDriveFolders(): Promise<DriveWorkspaceInfo> {
  const res = await fetch(`${getWorkerBaseUrl()}/api/drive/init`, {
    method: 'POST',
    credentials: 'include',
    headers: workerHeaders(),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new CloudSyncError('REAUTH_REQUIRED', 401, data.error || 'Silakan login ulang.');
    throw new CloudSyncError('API_ERROR', res.status, data.error || 'Gagal menyiapkan folder Google Drive.');
  }
  return data.workspace;
}

// ============================================================================
// Direct Google Drive Media Upload (0 beban request/CPU ke Worker!)
// ============================================================================

async function getValidDriveAccessToken(): Promise<string> {
  if (memoryDriveAccessToken && Date.now() < memoryDriveTokenExpiresAt - 120_000) {
    return memoryDriveAccessToken;
  }
  await refreshCloudSession();
  return memoryDriveAccessToken;
}

export async function uploadMediaToDrive(
  mediaFolderId: string,
  fileName: string,
  blob: Blob,
): Promise<{ fileId: string; webViewLink: string; webContentLink: string }> {
  const doUpload = async (token: string) => {
    const metadata = {
      name: fileName,
      parents: mediaFolderId ? [mediaFolderId] : undefined,
      appProperties: { app: 'catatajar', role: 'media' },
    };
    const form = new FormData();
    form.append('metadata', new Blob([JSON.stringify(metadata)], { type: 'application/json' }));
    form.append('file', blob);
    return fetch(GOOGLE_DRIVE_UPLOAD_API, {
      method: 'POST',
      headers: { Authorization: `Bearer ${token}` },
      body: form,
    });
  };

  let token = await getValidDriveAccessToken();
  let res = await doUpload(token);

  if (res.status === 401) {
    memoryDriveAccessToken = '';
    memoryDriveTokenExpiresAt = 0;
    token = await getValidDriveAccessToken();
    res = await doUpload(token);
  }
  if (!res.ok) {
    const errText = await res.text().catch(() => '');
    throw new CloudSyncError('API_ERROR', res.status, `Upload Drive gagal (${res.status}): ${errText.slice(0, 120)}`);
  }

  const data = await res.json();
  return {
    fileId: data.id || '',
    webViewLink: data.webViewLink || '',
    webContentLink: data.webContentLink || '',
  };
}

// ============================================================================
// Turso Delta-Sync API (Pull & Chunked Push via worker.js)
// ============================================================================

export async function pullFromTurso(since?: string | null): Promise<SyncPullResponse> {
  const qs = since ? `?since=${encodeURIComponent(since)}` : '';
  let res: Response;
  try {
    res = await fetch(`${getWorkerBaseUrl()}/api/sync/pull${qs}`, {
      method: 'GET',
      credentials: 'include',
      headers: workerHeaders(),
    });
  } catch {
    throw new CloudSyncError('NETWORK_ERROR', 0, 'Koneksi terputus. Menampilkan cache lokal.');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) throw new CloudSyncError('REAUTH_REQUIRED', 401, data.error || 'Silakan login ulang.');
    if (res.status === 403) throw new CloudSyncError('SUBSCRIPTION_EXPIRED', 403, data.error || 'Masa aktif berakhir.');
    throw new CloudSyncError('API_ERROR', res.status, data.error || 'Gagal menarik pembaruan data.');
  }
  return data as SyncPullResponse;
}

export async function pushToTurso(payload: SyncPayload): Promise<{ serverTime: string; applied: number }> {
  const chunks = chunkSyncPayload(payload, MAX_OPS_PER_PUSH);
  let lastServerTime = new Date().toISOString();
  let totalApplied = 0;

  for (const chunk of chunks) {
    let res: Response;
    try {
      res = await fetch(`${getWorkerBaseUrl()}/api/sync/push`, {
        method: 'POST',
        credentials: 'include',
        headers: workerHeaders(),
        body: JSON.stringify(chunk),
      });
    } catch {
      throw new CloudSyncError('NETWORK_ERROR', 0, 'Koneksi terputus. Perubahan diantrekan di perangkat ini.');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      if (res.status === 401) throw new CloudSyncError('REAUTH_REQUIRED', 401, data.error || 'Silakan login ulang.');
      if (res.status === 403) throw new CloudSyncError('SUBSCRIPTION_EXPIRED', 403, data.error || 'Masa aktif berakhir.');
      throw new CloudSyncError('API_ERROR', res.status, data.error || 'Gagal menyimpan perubahan ke server.');
    }
    lastServerTime = data.serverTime || lastServerTime;
    totalApplied += Number(data.applied || 0);
  }

  return { serverTime: lastServerTime, applied: totalApplied };
}

// ============================================================================
// Delta Diffing & Merging Helpers (hanya kirim baris yang benar-benar berubah!)
// ============================================================================

function getEntityKey(key: EntityCollectionKey, item: Record<string, unknown>, fallbackSemester: string): string {
  if (key === 'grades') {
    const sid = String(item.studentId || '');
    const cid = String(item.classId || '');
    if (!sid || !cid) return '';
    const sem = String(item.semester || fallbackSemester || 'Ganjil');
    const ta = String(item.tahunAjaran || 'default');
    return `${sid}__${cid}__${sem}__${ta}`;
  }
  return String(item.id || '');
}

function stripSettingsLocalSecrets(settings: AppDatabase['settings']): Partial<AppDatabase['settings']> {
  const logo = settings.profile?.logoDataUrl || '';
  return {
    jenjang: settings.jenjang,
    curriculumPreset: settings.curriculumPreset,
    labels: settings.labels,
    kktp: settings.kktp,
    scaleMode: settings.scaleMode,
    weights: settings.weights,
    profile: {
      ...settings.profile,
      logoDataUrl: logo.startsWith('data:') ? '' : logo,
    },
    onboardingCompleted: settings.onboardingCompleted,
  };
}

export function computeSyncDiff(prevDb: AppDatabase, nextDb: AppDatabase): SyncPayload {
  const changes: SyncPayload['changes'] = {};
  const fallbackSem = nextDb.settings?.profile?.semester || 'Ganjil';

  const prevSafeSettings = stripSettingsLocalSecrets(prevDb.settings);
  const nextSafeSettings = stripSettingsLocalSecrets(nextDb.settings);
  const settingsChanged = JSON.stringify(prevSafeSettings) !== JSON.stringify(nextSafeSettings);

  for (const key of ENTITY_COLLECTION_KEYS) {
    const prevList = ((prevDb[key] as unknown as Record<string, unknown>[]) || []);
    const nextList = ((nextDb[key] as unknown as Record<string, unknown>[]) || []);

    const prevMap = new Map<string, string>();
    for (const item of prevList) {
      const id = getEntityKey(key, item, fallbackSem);
      if (id) prevMap.set(id, JSON.stringify(item));
    }

    const upserts: Record<string, unknown>[] = [];
    const seenIds = new Set<string>();
    for (const item of nextList) {
      const id = getEntityKey(key, item, fallbackSem);
      if (!id) continue;
      seenIds.add(id);
      const serialized = JSON.stringify(item);
      if (prevMap.get(id) !== serialized) {
        upserts.push(item);
      }
    }

    const deletedIds: string[] = [];
    for (const oldId of prevMap.keys()) {
      if (!seenIds.has(oldId)) deletedIds.push(oldId);
    }

    if (upserts.length > 0 || deletedIds.length > 0) {
      changes[key] = { upserts, deletedIds };
    }
  }

  return {
    settings: settingsChanged ? nextDb.settings : null,
    changes,
  };
}

export function isSyncPayloadEmpty(payload: SyncPayload): boolean {
  if (payload.settings) return false;
  return ENTITY_COLLECTION_KEYS.every((k) => {
    const p = payload.changes[k];
    return !p || (p.upserts.length === 0 && p.deletedIds.length === 0);
  });
}

export function mergeSyncPayload(target: SyncPayload, incoming: SyncPayload): SyncPayload {
  const mergedChanges: SyncPayload['changes'] = { ...target.changes };

  for (const key of ENTITY_COLLECTION_KEYS) {
    const nextPatch = incoming.changes[key];
    if (!nextPatch) continue;

    const current = mergedChanges[key] || { upserts: [], deletedIds: [] };
    const upsertMap = new Map<string, Record<string, unknown>>();
    const deletedSet = new Set<string>(current.deletedIds);
    const sem = incoming.settings?.profile?.semester || target.settings?.profile?.semester || 'Ganjil';

    for (const item of current.upserts) {
      const id = getEntityKey(key, item, sem);
      if (id) upsertMap.set(id, item);
    }
    for (const item of nextPatch.upserts) {
      const id = getEntityKey(key, item, sem);
      if (id) {
        upsertMap.set(id, item);
        deletedSet.delete(id);
      }
    }
    for (const delId of nextPatch.deletedIds) {
      upsertMap.delete(delId);
      deletedSet.add(delId);
    }

    mergedChanges[key] = {
      upserts: Array.from(upsertMap.values()),
      deletedIds: Array.from(deletedSet),
    };
  }

  return {
    settings: incoming.settings || target.settings || null,
    changes: mergedChanges,
  };
}

export function applyPullPayload(localDb: AppDatabase | null, payload: SyncPullResponse): AppDatabase {
  const base = localDb ? { ...localDb } : createEmptyDatabase();

  if (payload.settings) {
    // Pertahankan ai.apiKey lokal & logo base64 lokal bila server belum menyimpan URL Drive
    base.settings = {
      ...base.settings,
      ...payload.settings,
      labels: { ...base.settings.labels, ...(payload.settings.labels || {}) },
      weights: { ...base.settings.weights, ...(payload.settings.weights || {}) },
      profile: {
        ...base.settings.profile,
        ...(payload.settings.profile || {}),
        logoDataUrl: payload.settings.profile?.logoDataUrl || base.settings.profile.logoDataUrl,
      },
      ai: base.settings.ai,
    };
  }

  const fallbackSem = base.settings.profile.semester;

  for (const key of ENTITY_COLLECTION_KEYS) {
    const patch = payload.collections[key];
    if (!patch) continue;

    if (!payload.delta) {
      // Snapshot penuh: ganti langsung daftar koleksi lokal
      (base as unknown as Record<string, unknown>)[key] = patch.upserts;
      continue;
    }

    if (patch.upserts.length === 0 && patch.deletedIds.length === 0) continue;

    const currentList = ((base[key] as unknown as Record<string, unknown>[]) || []);
    const map = new Map<string, Record<string, unknown>>();
    for (const item of currentList) {
      const id = getEntityKey(key, item, fallbackSem);
      if (id) map.set(id, item);
    }
    for (const item of patch.upserts) {
      const id = getEntityKey(key, item, fallbackSem);
      if (id) map.set(id, item);
    }
    for (const delId of patch.deletedIds) {
      map.delete(delId);
    }
    (base as unknown as Record<string, unknown>)[key] = Array.from(map.values());
  }

  return base;
}

function chunkSyncPayload(payload: SyncPayload, maxOps: number): SyncPayload[] {
  const chunks: SyncPayload[] = [];
  let current: SyncPayload = { settings: payload.settings || null, changes: {} };
  let count = current.settings ? 1 : 0;

  const flushChunk = () => {
    if (!isSyncPayloadEmpty(current)) chunks.push(current);
    current = { settings: null, changes: {} };
    count = 0;
  };

  for (const key of ENTITY_COLLECTION_KEYS) {
    const patch = payload.changes[key];
    if (!patch) continue;

    for (const item of patch.upserts) {
      if (count >= maxOps) flushChunk();
      const bucket = current.changes[key] || { upserts: [], deletedIds: [] };
      bucket.upserts.push(item);
      current.changes[key] = bucket;
      count++;
    }
    for (const id of patch.deletedIds) {
      if (count >= maxOps) flushChunk();
      const bucket = current.changes[key] || { upserts: [], deletedIds: [] };
      bucket.deletedIds.push(id);
      current.changes[key] = bucket;
      count++;
    }
  }

  flushChunk();
  return chunks;
}

// ============================================================================
// Debounced Delta-Sync Scheduler (hemat kuota Worker & Turso, tahan offline)
// ============================================================================

export class TursoSyncScheduler {
  private timer: number | null = null;
  private pending: SyncPayload = { settings: null, changes: {} };
  private flushing = false;
  private readonly debounceMs: number;
  private readonly onStateChange?: (state: 'idle' | 'syncing' | 'saved_cloud' | 'error', err?: Error) => void;

  constructor(options?: {
    debounceMs?: number;
    onStateChange?: (state: 'idle' | 'syncing' | 'saved_cloud' | 'error', err?: Error) => void;
  }) {
    this.debounceMs = options?.debounceMs ?? 2500;
    this.onStateChange = options?.onStateChange;
  }

  enqueueDiff(nextDb: AppDatabase, diff: SyncPayload): void {
    void idbSet(IDB_DB_KEY, nextDb);
    if (isSyncPayloadEmpty(diff)) return;

    this.pending = mergeSyncPayload(this.pending, diff);
    void idbSet(IDB_PENDING_KEY, this.pending);

    if (this.timer !== null) window.clearTimeout(this.timer);
    // Tambahkan sedikit random jitter (0-400ms) agar ribuan guru tidak menembak di ms yang sama
    const jitter = Math.floor(Math.random() * 400);
    this.timer = window.setTimeout(() => {
      void this.flush();
    }, this.debounceMs + jitter);
  }

  hydratePending(pending: SyncPayload): void {
    this.pending = mergeSyncPayload(this.pending, pending);
  }

  async flush(): Promise<void> {
    if (this.timer !== null) {
      window.clearTimeout(this.timer);
      this.timer = null;
    }
    if (this.flushing || isSyncPayloadEmpty(this.pending)) return;

    const snapshot = this.pending;
    this.pending = { settings: null, changes: {} };
    this.flushing = true;
    this.onStateChange?.('syncing');

    try {
      await pushToTurso(snapshot);
      await idbSet(IDB_PENDING_KEY, this.pending);
      this.onStateChange?.('saved_cloud');
    } catch (err) {
      this.pending = mergeSyncPayload(snapshot, this.pending);
      await idbSet(IDB_PENDING_KEY, this.pending);
      this.onStateChange?.('error', err instanceof Error ? err : new Error('Gagal sinkronisasi'));
    } finally {
      this.flushing = false;
      if (!isSyncPayloadEmpty(this.pending) && this.timer === null) {
        this.timer = window.setTimeout(() => {
          void this.flush();
        }, 5000);
      }
    }
  }

  dispose(): void {
    if (this.timer !== null) window.clearTimeout(this.timer);
    this.timer = null;
  }
}

// ============================================================================
// IndexedDB Cache Helpers
// ============================================================================

function openIdb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = window.indexedDB.open(IDB_NAME, 1);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(IDB_STORE)) {
        db.createObjectStore(IDB_STORE);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function idbGet<T>(key: string): Promise<T | null> {
  try {
    const db = await openIdb();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => resolve((req.result as T) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function idbSet<T>(key: string, value: T): Promise<void> {
  try {
    const db = await openIdb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      tx.objectStore(IDB_STORE).put(value, key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // Abaikan error quota / mode privat
  }
}

export async function loadCachedCloudState(): Promise<{
  db: AppDatabase | null;
  lastServerTime: string | null;
  pending: SyncPayload | null;
}> {
  const [db, lastServerTime, pending] = await Promise.all([
    idbGet<AppDatabase>(IDB_DB_KEY),
    idbGet<string>(IDB_CURSOR_KEY),
    idbGet<SyncPayload>(IDB_PENDING_KEY),
  ]);
  return { db, lastServerTime, pending };
}

export async function saveCloudCursor(serverTime: string, db: AppDatabase): Promise<void> {
  await Promise.all([
    idbSet(IDB_CURSOR_KEY, serverTime),
    idbSet(IDB_DB_KEY, db),
  ]);
}

// ============================================================================
// Admin Panel Client API (otorisasi ketat diverifikasi ulang oleh worker.js)
// ============================================================================

export const PRIMARY_ADMIN_EMAIL = 'narabis250309@gmail.com';

export function isAuthorizedAdminSession(session: SessionBundle | null): boolean {
  if (!session?.user) return false;
  return (
    session.user.role === 'admin' &&
    session.user.email.trim().toLowerCase() === PRIMARY_ADMIN_EMAIL
  );
}

export interface SystemAnnouncement {
  enabled: boolean;
  title?: string;
  message?: string;
  tone?: 'info' | 'warning' | 'danger' | 'success';
  updatedBy?: string;
  updatedAt?: string | null;
}

export interface AdminOverviewResponse {
  generatedAt: string;
  schemaVersion: number;
  dbStatus: string;
  users: {
    total: number;
    active7d: number;
    active30d: number;
    new30d: number;
    revoked: number;
    driveReady: number;
    onboardingCompleted: number;
  };
  subscriptions: {
    byPlan: Record<'trial' | 'free' | 'pro' | 'school', number>;
    byStatus: Record<'active' | 'past_due' | 'expired', number>;
    expiringSoon7d: number;
  };
  contentTotals: {
    classes: number;
    students: number;
    lessonPlans: number;
    journals: number;
  };
  integrations: {
    tursoApiConfigured: boolean;
    cloudflareApiConfigured: boolean;
  };
}

export interface AdminMetricsResponse {
  generatedAt: string;
  turso: {
    live: boolean;
    error: string | null;
    rowsRead: number | null;
    rowsWritten: number | null;
    storageBytes: number | null;
    estimatedStorageBytes: number;
    totalTableRows: number;
    tables: Array<{ name: string; rows: number; bytes: number }>;
  };
  worker: {
    live: boolean;
    error: string | null;
    requests30d: number;
    errors30d: number;
    cpuTimeP50Ms: number | null;
    cpuTimeP99Ms: number | null;
    internalRequestsToday: number;
    internalRequests30d: number;
    internalErrors4xx30d: number;
    internalErrors5xx30d: number;
    endpoints: Array<{ endpoint: string; requests: number; errors4xx: number; errors5xx: number }>;
    dailySeries: Array<{ day: string; requests: number; errors: number }>;
  };
}

export interface AdminUserRow {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  role: 'user' | 'admin';
  tokenStatus: 'active' | 'revoked';
  createdAt: string;
  lastLoginAt: string;
  subscription: SubscriptionInfo;
  driveReady: boolean;
  onboardingCompleted: boolean;
  counts: {
    classes: number;
    students: number;
    journals: number;
  };
}

export interface AdminUsersResponse {
  total: number;
  limit: number;
  offset: number;
  users: AdminUserRow[];
}

export interface AdminAuditLogRow {
  id: string;
  adminEmail: string;
  action: string;
  targetUserId: string;
  targetEmail: string;
  detail: Record<string, unknown>;
  createdAt: string;
}

async function adminFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const base = getWorkerBaseUrl();
  if (!base) {
    throw new CloudSyncError('API_ERROR', 0, 'VITE_WORKER_URL belum dikonfigurasi.');
  }
  const res = await fetch(`${base}${path}`, {
    ...init,
    credentials: 'include',
    headers: workerHeaders(init?.headers as Record<string, string> | undefined),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      throw new CloudSyncError('REAUTH_REQUIRED', 401, data.error || 'Silakan masuk ulang.');
    }
    throw new CloudSyncError('API_ERROR', res.status, data.error || `Gagal memuat data admin (${res.status}).`);
  }
  return data as T;
}

export async function fetchPublicAnnouncement(): Promise<SystemAnnouncement> {
  const base = getWorkerBaseUrl();
  if (!base) return { enabled: false };
  try {
    const res = await fetch(`${base}/api/announcement`, { method: 'GET' });
    if (!res.ok) return { enabled: false };
    return (await res.json()) as SystemAnnouncement;
  } catch {
    return { enabled: false };
  }
}

export function fetchAdminOverview(): Promise<AdminOverviewResponse> {
  return adminFetch<AdminOverviewResponse>('/api/admin/overview');
}

export function fetchAdminMetrics(): Promise<AdminMetricsResponse> {
  return adminFetch<AdminMetricsResponse>('/api/admin/metrics');
}

export function fetchAdminUsers(params: {
  search?: string;
  plan?: string;
  status?: string;
  limit?: number;
  offset?: number;
}): Promise<AdminUsersResponse> {
  const qs = new URLSearchParams();
  if (params.search) qs.set('search', params.search);
  if (params.plan) qs.set('plan', params.plan);
  if (params.status) qs.set('status', params.status);
  if (params.limit) qs.set('limit', String(params.limit));
  if (params.offset) qs.set('offset', String(params.offset));
  const query = qs.toString();
  return adminFetch<AdminUsersResponse>(`/api/admin/users${query ? `?${query}` : ''}`);
}

export function updateAdminUserSubscription(
  userId: string,
  payload: { plan: string; status: string; validUntil: string | null; maxClasses: number },
): Promise<{ ok: boolean; subscription: SubscriptionInfo }> {
  return adminFetch(`/api/admin/users/${encodeURIComponent(userId)}`, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  });
}

export function revokeAdminUserToken(userId: string): Promise<{ ok: boolean }> {
  return adminFetch(`/api/admin/users/${encodeURIComponent(userId)}/revoke`, {
    method: 'POST',
  });
}

export function fetchAdminAnnouncement(): Promise<SystemAnnouncement> {
  return adminFetch<SystemAnnouncement>('/api/admin/announcement');
}

export function saveAdminAnnouncement(payload: {
  enabled: boolean;
  title: string;
  message: string;
  tone: 'info' | 'warning' | 'danger' | 'success';
}): Promise<SystemAnnouncement> {
  return adminFetch<SystemAnnouncement>('/api/admin/announcement', {
    method: 'PUT',
    body: JSON.stringify(payload),
  });
}

export function fetchAdminAuditLogs(limit = 50): Promise<{ logs: AdminAuditLogRow[] }> {
  return adminFetch<{ logs: AdminAuditLogRow[] }>(`/api/admin/audit-logs?limit=${limit}`);
}

