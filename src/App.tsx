import { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { AppDatabase, NavRoute, ToastMessage } from './types/app';
import { SyncState, loadDatabase, saveDatabaseLocal } from './services/storageService';
import {
  CloudSyncError,
  SessionBundle,
  TursoSyncScheduler,
  applyPullPayload,
  computeSyncDiff,
  consumeAuthCodeFromHash,
  fetchCurrentSession,
  initDriveFolders,
  isAuthorizedAdminSession,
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
import { OnboardingPage } from './modules/OnboardingPage';
import { AdminView } from './modules/AdminView';
import { OpeningSplash, SplashStatusKind } from './components/OpeningSplash';
import { resetDashboardGuideForUser } from './components/GettingStartedGuide';
import { ExpiredAccountModal } from './components/ExpiredAccountModal';
import { queuePWAPromptAfterOnboarding, useOnlineStatus } from './hooks/usePWAInstall';
import { useIsMobile } from './hooks/useIsMobile';
import { createEmptyDatabase } from './services/seedData';
import { cn } from './components/ui/primitives';
import { MobileShell } from './mobile/MobileShell';
import { MobileDashboard } from './mobile/MobileDashboard';
import { MobileClasses } from './mobile/MobileClasses';
import { MobileKbm } from './mobile/MobileKbm';
import { MobileAssessment } from './mobile/MobileAssessment';
import { MobileCurriculum } from './mobile/MobileCurriculum';

type EntryScreen = 'landing' | 'privacy' | 'terms' | 'onboarding' | 'app';

const ENTRY_MODE_KEY = 'catatajar_entry_mode_v1';
const ACTIVE_CLASS_KEY = 'catatajar_active_class_v1';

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
  const isMobile = useIsMobile();
  const isOnline = useOnlineStatus();
  const cloudConfigured = isCloudBackendConfigured();
  const [screen, setScreen] = useState<EntryScreen>(() => detectInitialScreen());
  const [db, setDb] = useState<AppDatabase>(() => loadDatabase());
  const [route, setRoute] = useState<NavRoute>('dashboard');
  const [navOptions, setNavOptions] = useState<{ tab?: string; classId?: string }>({});
  const [sharedClassId, setSharedClassId] = useState<string>(() => {
    try {
      return window.localStorage.getItem(ACTIVE_CLASS_KEY) || '';
    } catch {
      return '';
    }
  });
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
    const duration = tone === 'error' ? 6000 : 3800;
    setToasts((prev) => [...prev.slice(-2), { id, title, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, duration);
  }, []);

  const handleSelectClass = useCallback((classId: string) => {
    setSharedClassId(classId);
    try {
      if (classId) window.localStorage.setItem(ACTIVE_CLASS_KEY, classId);
      else window.localStorage.removeItem(ACTIVE_CLASS_KEY);
    } catch {
      // Abaikan error storage
    }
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
        const hadAuthCode = (window.location.hash || '').includes('auth_code=');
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

        // 2. Render instan dari cache IndexedDB bila tersedia & cocok dengan akun Google yang aktif
        const cached = await loadCachedCloudState();
        const cachedEmail = (cached.db?.settings.profile.emailGuru || '').trim().toLowerCase();
        const activeEmail = (session.user.email || '').trim().toLowerCase();
        const cachedMatchesUser =
          Boolean(cached.db) && (!cachedEmail || !activeEmail || cachedEmail === activeEmail);

        if (!cancelled && cachedMatchesUser && cached.db) {
          setDb(cached.db);
          prevDbRef.current = cached.db;
          if (cached.db.settings.onboardingCompleted) {
            setRoute('dashboard');
            setScreen('app');
            markSplashReady('google_ready');
          }
        }

        // 3. Siapkan scheduler delta-sync ke Turso
        const scheduler = new TursoSyncScheduler({
          debounceMs: 2500,
          onStateChange: (state, err) => {
            setSyncState(state === 'saved_cloud' ? 'saved_cloud' : state === 'error' ? 'error' : state);
            if (state === 'error' && err) {
              if (err instanceof CloudSyncError && err.code === 'SUBSCRIPTION_EXPIRED') {
                setCloudSession((prev) =>
                  prev ? { ...prev, subscription: { ...prev.subscription, status: 'expired' } } : prev,
                );
              }
              notify(err.message, 'error');
            }
          },
        });
        if (cachedMatchesUser && cached.pending) scheduler.hydratePending(cached.pending);
        cloudSchedulerRef.current = scheduler;

        // 4. Tarik pembaruan delta (atau snapshot awal) dari Turso
        setSyncState('syncing');
        const pulled = await pullFromTurso(cachedMatchesUser ? cached.lastServerTime : null);
        if (cancelled) return;

        // Untuk akun Google yang baru pertama kali mendaftar (belum punya settings di Turso),
        // gunakan database kosong agar tidak mewarisi data contoh Demo Lokal.
        const isBrandNewCloudAccount = !pulled.delta && !pulled.settings && (!cachedMatchesUser || !cached.db);
        const baseForMerge = isBrandNewCloudAccount
          ? createEmptyDatabase()
          : (cachedMatchesUser && cached.db) || prevDbRef.current;
        const merged = applyPullPayload(baseForMerge, pulled);

        if (isBrandNewCloudAccount) {
          merged.settings = {
            ...merged.settings,
            onboardingCompleted: false,
            profile: {
              ...merged.settings.profile,
              namaGuru: session.user.name || '',
              emailGuru: session.user.email || '',
              namaSekolah: '',
              kota: '',
            },
          };
        } else {
          if (session.user.email && !merged.settings.profile.emailGuru) {
            merged.settings = {
              ...merged.settings,
              profile: { ...merged.settings.profile, emailGuru: session.user.email },
            };
          }
          if (
            session.user.name &&
            (!merged.settings.profile.namaGuru || merged.settings.profile.namaGuru === 'Guru Mata Pelajaran')
          ) {
            merged.settings = {
              ...merged.settings,
              profile: { ...merged.settings.profile, namaGuru: session.user.name },
            };
          }
        }

        // Jika pengguna baru belum menyelesaikan form onboarding, arahkan ke halaman Onboarding!
        const needsOnboarding =
          !merged.settings.onboardingCompleted &&
          (hadAuthCode ||
            !cachedMatchesUser ||
            !cached.db?.settings.onboardingCompleted ||
            isBrandNewCloudAccount ||
            pulled.settings?.onboardingCompleted === false);

        setDb(merged);
        prevDbRef.current = merged;
        saveDatabaseLocal(merged);
        await saveCloudCursor(pulled.serverTime, merged);
        setSyncState('saved_cloud');

        if (needsOnboarding) {
          setScreen('onboarding');
        } else {
          const wantsAdmin = new URLSearchParams(window.location.search).get('page') === 'admin';
          setRoute(wantsAdmin && isAuthorizedAdminSession(session) ? 'admin' : 'dashboard');
          setScreen('app');
        }
        markSplashReady('google_ready');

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

  const handleNavigate = useCallback(
    (nextRoute: NavRoute, options?: { tab?: string; classId?: string }) => {
      if (options?.classId) {
        handleSelectClass(options.classId);
      }
      setRoute(nextRoute);
      setNavOptions(options || {});
      window.scrollTo({ top: 0 });
    },
    [handleSelectClass],
  );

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

  const handleCompleteOnboarding = useCallback(
    (nextSettings: AppDatabase['settings']) => {
      const prevSnapshot = prevDbRef.current;
      const next: AppDatabase = {
        ...prevSnapshot,
        settings: nextSettings,
      };
      setDb(next);
      prevDbRef.current = next;
      saveDatabaseLocal(next);

      if (cloudSchedulerRef.current && cloudSession) {
        const diff = computeSyncDiff(prevSnapshot, next);
        cloudSchedulerRef.current.enqueueDiff(next, diff);
        void cloudSchedulerRef.current.flush();
      } else {
        setSyncState('saved_local');
      }

      const userEmail = nextSettings.profile.emailGuru || cloudSession?.user.email;
      queuePWAPromptAfterOnboarding(userEmail);
      resetDashboardGuideForUser(userEmail);
      setRoute('dashboard');
      setScreen('app');
      window.scrollTo({ top: 0 });
      notify('Identitas berhasil disimpan. Pasang CatatAjar atau lanjut ke panduan awal!', 'success');
    },
    [cloudSession, notify],
  );

  const checkSessionExpired = useCallback((session: SessionBundle | null): boolean => {
    if (!session || isAuthorizedAdminSession(session)) return false;
    const sub = session.subscription;
    if (!sub) return false;
    if (sub.status !== 'active') return true;
    if (sub.validUntil) {
      const expiryMs = Date.parse(sub.validUntil);
      if (!Number.isNaN(expiryMs) && expiryMs <= Date.now()) return true;
    }
    return false;
  }, []);

  const isAccountExpired = checkSessionExpired(cloudSession);

  const handleRefreshSessionStatus = useCallback(async (): Promise<boolean> => {
    try {
      const fresh = await fetchCurrentSession();
      setCloudSession(fresh);
      const stillExpired = checkSessionExpired(fresh);
      if (!stillExpired) {
        notify('Masa aktif akun Anda telah aktif kembali. Selamat mengajar!', 'success');
      }
      return !stillExpired;
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Gagal memeriksa status akun.', 'error');
      return false;
    }
  }, [checkSessionExpired, notify]);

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
        className={cn(
          'fixed z-[90] flex flex-col gap-1.5',
          isMobile
            ? isOnline
              ? 'top-[calc(54px+env(safe-area-inset-top))] left-3 right-3'
              : 'top-[calc(94px+env(safe-area-inset-top))] left-3 right-3'
            : 'bottom-4 right-4 max-w-sm w-[calc(100vw-2rem)]',
        )}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            role={t.tone === 'error' ? 'alert' : 'status'}
            className={cn(
              'flex items-start justify-between gap-2 rounded-lg border font-medium shadow-md',
              isMobile ? 'px-3 py-2 text-[12px]' : 'px-3.5 py-2.5 text-sm',
              t.tone === 'success' && 'border-[#86D9B1] bg-[#D1F2E1] text-[#0E5A36]',
              t.tone === 'error' && 'border-[#EEA4A0] bg-[#FADAD8] text-[#8B1E1E]',
              t.tone === 'info' && 'border-[#93B8EA] bg-[#D5E5FA] text-[#0F2440]',
            )}
          >
            <span className="min-w-0 leading-snug">{t.title}</span>
            <button
              type="button"
              onClick={() => setToasts((prev) => prev.filter((item) => item.id !== t.id))}
              aria-label="Tutup notifikasi"
              className="shrink-0 rounded p-0.5 opacity-70 hover:opacity-100 hover:bg-black/5"
            >
              <X className="h-3.5 w-3.5" />
            </button>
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

  if (screen === 'onboarding') {
    return (
      <>
        <OnboardingPage
          db={db}
          googleEmail={cloudSession?.user.email}
          googleName={cloudSession?.user.name}
          onComplete={handleCompleteOnboarding}
          onLogout={handleReturnHome}
          notify={notify}
        />
        {splashOverlay}
        {toastStack}
      </>
    );
  }

  return (
    <>
      {isMobile ? (
        <MobileShell
          activeRoute={route}
          activeTab={navOptions.tab}
          onNavigate={handleNavigate}
          settings={db.settings}
          syncState={syncState}
          isCloudSession={Boolean(cloudSession)}
          isAdmin={isAuthorizedAdminSession(cloudSession)}
          onReturnHome={handleReturnHome}
        >
          {route === 'dashboard' ? (
            <MobileDashboard db={db} onNavigate={handleNavigate} />
          ) : null}
          {route === 'kelas' ? (
            <MobileClasses
              db={db}
              initialTab={navOptions.tab}
              activeClassId={sharedClassId}
              onSelectClass={handleSelectClass}
              onTabChange={(nextTab) => setNavOptions((prev) => ({ ...prev, tab: nextTab }))}
              onUpdate={handleUpdate}
              notify={notify}
            />
          ) : null}
          {route === 'perangkat' ? (
            <MobileCurriculum
              db={db}
              initialTab={navOptions.tab}
              activeClassId={sharedClassId}
              onSelectClass={handleSelectClass}
              onTabChange={(nextTab) => setNavOptions((prev) => ({ ...prev, tab: nextTab }))}
              onUpdate={handleUpdate}
              notify={notify}
            />
          ) : null}
          {route === 'kbm' ? (
            <MobileKbm
              db={db}
              initialTab={navOptions.tab}
              initialClassId={navOptions.classId || sharedClassId}
              onSelectClass={handleSelectClass}
              onTabChange={(nextTab) => setNavOptions((prev) => ({ ...prev, tab: nextTab }))}
              onUpdate={handleUpdate}
              notify={notify}
            />
          ) : null}
          {route === 'asesmen' ? (
            <MobileAssessment
              db={db}
              initialTab={navOptions.tab}
              initialClassId={navOptions.classId || sharedClassId}
              onSelectClass={handleSelectClass}
              onTabChange={(nextTab) => setNavOptions((prev) => ({ ...prev, tab: nextTab }))}
              onUpdate={handleUpdate}
              notify={notify}
            />
          ) : null}
          {route === 'laporan' ? (
            <div className="mobile-compact-view">
              <ReportsView
                db={db}
                initialClassId={navOptions.classId}
                onSelectClass={handleSelectClass}
                onUpdate={handleUpdate}
                onNavigate={handleNavigate}
                notify={notify}
              />
            </div>
          ) : null}
          {route === 'pengaturan' ? (
            <div className="mobile-compact-view">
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
            </div>
          ) : null}
          {route === 'admin' ? (
            <div className="mobile-compact-view">
              <AdminView cloudSession={cloudSession} notify={notify} />
            </div>
          ) : null}
          {toastStack}
        </MobileShell>
      ) : (
        <AppShell
          activeRoute={route}
          onNavigate={handleNavigate}
          settings={db.settings}
          syncState={syncState}
          isCloudSession={Boolean(cloudSession)}
          isAdmin={isAuthorizedAdminSession(cloudSession)}
          onReturnHome={handleReturnHome}
        >
          {route === 'dashboard' ? <DashboardView db={db} onNavigate={handleNavigate} /> : null}
          {route === 'admin' ? <AdminView cloudSession={cloudSession} notify={notify} /> : null}
          {route === 'kelas' ? (
            <ClassesView
              key={`kelas-${navOptions.tab || 'default'}`}
              db={db}
              initialTab={navOptions.tab}
              activeClassId={sharedClassId}
              onSelectClass={handleSelectClass}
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
              key={`kbm-${navOptions.tab || 'presensi'}-${navOptions.classId || 'default'}`}
              db={db}
              initialTab={navOptions.tab}
              initialClassId={navOptions.classId || sharedClassId}
              onSelectClass={handleSelectClass}
              onUpdate={handleUpdate}
              notify={notify}
            />
          ) : null}
          {route === 'asesmen' ? (
            <AssessmentView
              key={`asesmen-${navOptions.tab || 'nilai'}`}
              db={db}
              initialTab={navOptions.tab}
              initialClassId={navOptions.classId || sharedClassId}
              onSelectClass={handleSelectClass}
              onUpdate={handleUpdate}
              notify={notify}
              onNavigate={handleNavigate}
            />
          ) : null}
          {route === 'laporan' ? (
            <ReportsView
              db={db}
              initialClassId={navOptions.classId}
              onSelectClass={handleSelectClass}
              onUpdate={handleUpdate}
              onNavigate={handleNavigate}
              notify={notify}
            />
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
      )}
      {isAccountExpired && cloudSession ? (
        <ExpiredAccountModal
          session={cloudSession}
          onRefreshStatus={handleRefreshSessionStatus}
          onLogout={() => void handleReturnHome()}
        />
      ) : null}
      {splashOverlay}
    </>
  );
}
