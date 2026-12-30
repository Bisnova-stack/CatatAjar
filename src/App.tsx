import { useCallback, useEffect, useRef, useState } from 'react';
import { AppDatabase, NavRoute, ToastMessage } from './types/app';
import { SyncState, loadDatabase, saveDatabaseLocal } from './services/storageService';
import {
  SessionBundle,
  TursoSyncScheduler,
  applyPullPayload,
  computeSyncDiff,
  consumeAuthCodeFromHash,
  fetchCurrentSession,
  initDriveFolders,
  isCloudBackendConfigured,
  loadCachedCloudState,
  logoutCloudSession,
  pullFromTurso,
  saveCloudCursor,
  startGoogleLogin,
} from './services/tursoSyncClient';
import { uid } from './utils/grades';
import { AppShell } from './components/layout/AppShell';
import { DashboardView } from './modules/DashboardView';
import { ClassesView } from './modules/ClassesView';
import { CurriculumView } from './modules/CurriculumView';
import { KbmView } from './modules/KbmView';
import { AssessmentView } from './modules/AssessmentView';
import { ReportsView } from './modules/ReportsView';
import { SettingsView } from './modules/SettingsView';
import { LandingPage } from './modules/LandingPage';
import { LegalDocKind, LegalPage } from './modules/LegalPage';
import { OpeningSplash, SplashStatusKind } from './components/OpeningSplash';
import { cn } from './components/ui/primitives';

type EntryScreen = 'landing' | 'privacy' | 'terms' | 'app';

const ENTRY_MODE_KEY = 'catatajar_entry_mode_v1';

function isDirectLegalRoute(): boolean {
  const page = new URLSearchParams(window.location.search).get('page');
  return page === 'privacy' || page === 'terms';
}

function detectInitialScreen(): EntryScreen {
  const params = new URLSearchParams(window.location.search);
  const page = params.get('page');
  if (page === 'privacy') return 'privacy';
  if (page === 'terms') return 'terms';

  const hash = window.location.hash || '';
  if (hash.includes('auth_code=')) return 'app';

  try {
    const savedMode = window.localStorage.getItem(ENTRY_MODE_KEY);
    if (savedMode === 'demo' || savedMode === 'cloud') return 'app';
  } catch {
    // Abaikan error storage
  }
  return 'landing';
}

export default function App() {
  const cloudConfigured = isCloudBackendConfigured();
  const [screen, setScreen] = useState<EntryScreen>(() => detectInitialScreen());
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [navOptions, setNavOptions] = useState<{ tab?: string; classId?: string }>({});
  const [syncState, setSyncState] = useState<SyncState>('saved_local');
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [authError, setAuthError] = useState<string | null>(() => {
    const hash = window.location.hash || '';
    if (!hash.includes('auth_error=')) return null;
    const params = new URLSearchParams(hash.replace(/^#/, ''));
    const err = params.get('auth_error');
    window.history.replaceState(null, '', window.location.pathname + window.location.search);
    return err;
  });
  const [cloudSession, setCloudSession] = useState<SessionBundle | null>(null);
  const [showSplash, setShowSplash] = useState<boolean>(() => !isDirectLegalRoute());
  const [splashAuthReady, setSplashAuthReady] = useState<boolean>(() => !cloudConfigured);
  const [splashStatus, setSplashStatus] = useState<SplashStatusKind>(() => {
    if (cloudConfigured) return 'checking';
    try {
      const savedMode = window.localStorage.getItem(ENTRY_MODE_KEY);
      if (savedMode === 'demo') return 'demo_ready';
    } catch {
      // Abaikan error storage
    }
    return 'guest_ready';
  });

  const syncTimer = useRef<number | null>(null);
  const cloudSchedulerRef = useRef<TursoSyncScheduler | null>(null);
  const prevDbRef = useRef<AppDatabase>(db);

  const notify = useCallback((title: string, tone: ToastMessage['tone'] = 'info') => {
    const id = uid('toast');
    setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  }, []);

  const persistDb = useCallback(
    (prevSnapshot: AppDatabase, next: AppDatabase) => {
      setSyncState('syncing');
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
      syncTimer.current = window.setTimeout(() => {
        try {
          saveDatabaseLocal(next);
          if (cloudSchedulerRef.current && cloudSession) {
            const diff = computeSyncDiff(prevSnapshot, next);
            cloudSchedulerRef.current.enqueueDiff(next, diff);
          } else {
            setSyncState('saved_local');
          }
        } catch {
          setSyncState('error');
        }
      }, 220);
    },
    [cloudSession],
  );

  // Inisialisasi sesi Cloud & delta-sync saat VITE_WORKER_URL aktif
  // Sekaligus mendeteksi sesi Google aktif di balik OpeningSplash agar pengguna lama langsung ke Dashboard.
  useEffect(() => {
    if (!cloudConfigured) return;

    let cancelled = false;
    let settled = false;

    const markSplashReady = (kind: SplashStatusKind) => {
      if (cancelled || settled) return;
      settled = true;
      setSplashStatus(kind);
      setSplashAuthReady(true);
    };

    // Pengaman agar splash tidak pernah menggantung bila jaringan lambat/offline
    const splashTimeout = window.setTimeout(() => {
      let fallbackMode = '';
      try {
        fallbackMode = window.localStorage.getItem(ENTRY_MODE_KEY) || '';
      } catch {
        // Abaikan
      }
      markSplashReady(
        fallbackMode === 'cloud'
          ? 'google_ready'
          : fallbackMode === 'demo'
          ? 'demo_ready'
          : 'guest_ready',
      );
    }, 3600);

    const bootstrapCloud = async () => {
      let savedMode = '';
      try {
        savedMode = window.localStorage.getItem(ENTRY_MODE_KEY) || '';
      } catch {
        // Abaikan
      }

      try {
        // 1. Tangkap #auth_code dari redirect OAuth lintas domain jika ada
        let session = await consumeAuthCodeFromHash();
        if (!session) {
          // Selalu cek cookie sesi Google aktif di server agar pengguna yang pernah login langsung ke Dashboard
          try {
            session = await fetchCurrentSession();
          } catch (err) {
            if (savedMode === 'cloud') throw err;
            if (!cancelled) {
              markSplashReady(savedMode === 'demo' ? 'demo_ready' : 'guest_ready');
            }
            return;
          }
        }

        if (cancelled) return;
        try {
          window.localStorage.setItem(ENTRY_MODE_KEY, 'cloud');
        } catch {
          // Abaikan
        }
        setCloudSession(session);
        setRoute('dashboard');
        setScreen('app');
        markSplashReady('google_ready');

        // 2. Render instan dari cache IndexedDB bila tersedia
        const cached = await loadCachedCloudState();
        if (!cancelled && cached.db) {
          setDb(cached.db);
          prevDbRef.current = cached.db;
        }

        // 3. Siapkan scheduler delta-sync ke Turso
        const scheduler = new TursoSyncScheduler({
          debounceMs: 2500,
          onStateChange: (state, err) => {
            setSyncState(state === 'saved_cloud' ? 'saved_cloud' : state === 'error' ? 'error' : state);
            if (state === 'error' && err) notify(err.message, 'error');
          },
        });
        if (cached.pending) scheduler.hydratePending(cached.pending);
        cloudSchedulerRef.current = scheduler;

        // 4. Tarik pembaruan delta (atau snapshot awal) dari Turso
        setSyncState('syncing');
        const pulled = await pullFromTurso(cached.lastServerTime);
        if (cancelled) return;

        const merged = applyPullPayload(cached.db || prevDbRef.current, pulled);
        if (session.user.email && !merged.settings.profile.emailGuru) {
          merged.settings = {
            ...merged.settings,
            profile: { ...merged.settings.profile, emailGuru: session.user.email },
          };
        }
        setDb(merged);
        prevDbRef.current = merged;
        saveDatabaseLocal(merged);
        await saveCloudCursor(pulled.serverTime, merged);
        setSyncState('saved_cloud');

        // 5. Pastikan folder Drive Media & Arsip Cetak siap (non-blocking)
        if (!session.workspace.driveMediaFolderId) {
          void initDriveFolders()
            .then((ws) => {
              setCloudSession((prev) => (prev ? { ...prev, workspace: ws } : prev));
            })
            .catch(() => undefined);
        }

        // Flush antrean saat tab disembunyikan/ditutup
        const handleHide = () => {
          void scheduler.flush();
        };
        window.addEventListener('visibilitychange', handleHide);
        window.addEventListener('pagehide', handleHide);
        return () => {
          window.removeEventListener('visibilitychange', handleHide);
          window.removeEventListener('pagehide', handleHide);
        };
      } catch (err) {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Sesi Google berakhir.';
        const isReauth =
          typeof err === 'object' && err !== null && 'code' in err && (err as { code?: string }).code === 'REAUTH_REQUIRED';

        if (isReauth || (window.location.hash || '').includes('auth_code=')) {
          if (savedMode === 'cloud' || (window.location.hash || '').includes('auth_code=')) {
            setAuthError(msg);
          }
          try {
            window.localStorage.removeItem(ENTRY_MODE_KEY);
          } catch {
            // Abaikan
          }
          setCloudSession(null);
          setScreen('landing');
          markSplashReady('guest_ready');
        } else if (savedMode === 'cloud') {
          // Offline / gangguan jaringan sementara: tetap buka Dashboard dari cache lokal
          setRoute('dashboard');
          setScreen('app');
          markSplashReady('google_ready');
        } else {
          markSplashReady(savedMode === 'demo' ? 'demo_ready' : 'guest_ready');
        }
      } finally {
        window.clearTimeout(splashTimeout);
      }
    };

    let cleanupListeners: (() => void) | undefined;
    void bootstrapCloud().then((fn) => {
      if (typeof fn === 'function') cleanupListeners = fn;
    });

    return () => {
      cancelled = true;
      window.clearTimeout(splashTimeout);
      cleanupListeners?.();
      cloudSchedulerRef.current?.dispose();
      cloudSchedulerRef.current = null;
    };
  }, [cloudConfigured, notify]);

  useEffect(() => {
    return () => {
      if (syncTimer.current) window.clearTimeout(syncTimer.current);
    };
  }, []);

  const handleUpdate = useCallback(
    (updater: (prev: AppDatabase) => AppDatabase) => {
      setDb((prev) => {
        const next = updater(prev);
        persistDb(prev, next);
        prevDbRef.current = next;
        return next;
      });
    },
    [persistDb],
  );

  const handleReplaceDb = useCallback(
    (next: AppDatabase) => {
      const prevSnapshot = prevDbRef.current;
      setDb(next);
      prevDbRef.current = next;
      persistDb(prevSnapshot, next);
    },
    [persistDb],
  );

  const handleNavigate = useCallback((nextRoute: NavRoute, options?: { tab?: string; classId?: string }) => {
    setRoute(nextRoute);
    setNavOptions(options || {});
    window.scrollTo({ top: 0 });
  }, []);

  const handleOpenLegal = useCallback((kind: LegalDocKind) => {
    setScreen(kind);
    window.scrollTo({ top: 0 });
  }, []);

  const handleEnterDemo = useCallback(() => {
    try {
      window.localStorage.setItem(ENTRY_MODE_KEY, 'demo');
    } catch {
      // Abaikan error storage
    }
    setScreen('app');
    setRoute('dashboard');
    window.scrollTo({ top: 0 });
    notify('Masuk ke mode Demo Lokal CatatAjar.', 'info');
  }, [notify]);

  const handleReturnHome = useCallback(async () => {
    if (cloudSession) {
      await cloudSchedulerRef.current?.flush();
      await logoutCloudSession();
      cloudSchedulerRef.current?.dispose();
      cloudSchedulerRef.current = null;
      setCloudSession(null);
      notify('Anda telah keluar dari akun Google.', 'info');
    }
    try {
      window.localStorage.removeItem(ENTRY_MODE_KEY);
    } catch {
      // Abaikan error storage
    }
    setScreen('landing');
    window.scrollTo({ top: 0 });
  }, [cloudSession, notify]);

  const handleSplashComplete = useCallback(() => {
    setShowSplash(false);
  }, []);

  const splashOverlay = showSplash ? (
    <OpeningSplash
      authReady={splashAuthReady}
      statusKind={splashStatus}
      onComplete={handleSplashComplete}
    />
  ) : null;

  const toastStack =
    toasts.length > 0 ? (
      <div
        aria-live="polite"
        className="fixed bottom-4 right-4 z-[60] flex flex-col gap-2 max-w-sm w-[calc(100vw-2rem)]"
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            className={cn(
              'rounded-lg border px-4 py-2.5 text-sm font-medium shadow-md',
              t.tone === 'success' && 'border-[#86D9B1] bg-[#D1F2E1] text-[#0E5A36]',
              t.tone === 'error' && 'border-[#EEA4A0] bg-[#FADAD8] text-[#8B1E1E]',
              t.tone === 'info' && 'border-[#93B8EA] bg-[#D5E5FA] text-[#0F2440]',
            )}
          >
            {t.title}
          </div>
        ))}
      </div>
    ) : null;

  if (screen === 'privacy' || screen === 'terms') {
    return (
      <>
        <LegalPage
          kind={screen}
          onBack={() => {
            setScreen('landing');
            window.scrollTo({ top: 0 });
          }}
          onSwitch={(next) => handleOpenLegal(next)}
        />
        {toastStack}
      </>
    );
  }

  if (screen === 'landing') {
    return (
      <>
        <LandingPage
          cloudConfigured={cloudConfigured}
          authError={authError}
          onDismissAuthError={() => setAuthError(null)}
          onGoogleLogin={() => startGoogleLogin()}
          onEnterDemo={handleEnterDemo}
          onOpenLegal={handleOpenLegal}
        />
        {splashOverlay}
        {toastStack}
      </>
    );
  }

  return (
    <>
      <AppShell
        activeRoute={route}
        onNavigate={handleNavigate}
        settings={db.settings}
        syncState={syncState}
        isCloudSession={Boolean(cloudSession)}
        onReturnHome={handleReturnHome}
      >
      {route === 'dashboard' ? <DashboardView db={db} onNavigate={handleNavigate} /> : null}
      {route === 'kelas' ? (
        <ClassesView
          key={`kelas-${navOptions.tab || 'default'}`}
          db={db}
          initialTab={navOptions.tab}
          onUpdate={handleUpdate}
          notify={notify}
        />
      ) : null}
      {route === 'perangkat' ? (
        <CurriculumView
          key={`perangkat-${navOptions.tab || 'default'}`}
          db={db}
          initialTab={navOptions.tab}
          onUpdate={handleUpdate}
          notify={notify}
          onNavigate={handleNavigate}
        />
      ) : null}
      {route === 'kbm' ? (
        <KbmView
          db={db}
          initialTab={navOptions.tab}
          initialClassId={navOptions.classId}
          onUpdate={handleUpdate}
          notify={notify}
        />
      ) : null}
      {route === 'asesmen' ? (
        <AssessmentView db={db} onUpdate={handleUpdate} notify={notify} onNavigate={handleNavigate} />
      ) : null}
      {route === 'laporan' ? (
        <ReportsView db={db} onUpdate={handleUpdate} onNavigate={handleNavigate} notify={notify} />
      ) : null}
      {route === 'pengaturan' ? (
        <SettingsView
          db={db}
          initialTab={navOptions.tab}
          cloudStatus={{
            connected: Boolean(cloudSession),
            email: cloudSession?.user.email,
            plan: cloudSession?.subscription.plan,
            mediaFolderReady: Boolean(cloudSession?.workspace.driveMediaFolderId),
          }}
          onUpdate={handleUpdate}
          onReplaceDb={handleReplaceDb}
          notify={notify}
        />
      ) : null}

      {toastStack}
      </AppShell>
      {splashOverlay}
    </>
  );
}
