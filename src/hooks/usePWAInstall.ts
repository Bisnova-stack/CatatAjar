import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

const PWA_PROMPT_DONE_KEY = 'catatajar_pwa_prompt_done_v1';
const PWA_PENDING_AFTER_ONBOARDING_KEY = 'catatajar_pwa_pending_after_onboarding_v1';

function normalizeKey(email?: string): string {
  return (email || 'local').trim().toLowerCase() || 'local';
}

function readMap(): Record<string, boolean> {
  try {
    const raw = window.localStorage.getItem(PWA_PROMPT_DONE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

function writeMap(map: Record<string, boolean>): void {
  try {
    window.localStorage.setItem(PWA_PROMPT_DONE_KEY, JSON.stringify(map));
  } catch {
    // Abaikan error quota / mode privat
  }
}

export function isPWAPromptDoneForUser(email?: string): boolean {
  const map = readMap();
  return Boolean(map[normalizeKey(email)]);
}

export function markPWAPromptDoneForUser(email?: string): void {
  const map = readMap();
  map[normalizeKey(email)] = true;
  writeMap(map);
  try {
    window.localStorage.removeItem(PWA_PENDING_AFTER_ONBOARDING_KEY);
  } catch {
    // Abaikan
  }
}

export function queuePWAPromptAfterOnboarding(email?: string): void {
  const map = readMap();
  delete map[normalizeKey(email)];
  writeMap(map);
  try {
    window.localStorage.setItem(PWA_PENDING_AFTER_ONBOARDING_KEY, normalizeKey(email));
  } catch {
    // Abaikan
  }
}

export function isPWAPendingAfterOnboarding(email?: string): boolean {
  try {
    const val = window.localStorage.getItem(PWA_PENDING_AFTER_ONBOARDING_KEY);
    return Boolean(val && val === normalizeKey(email));
  } catch {
    return false;
  }
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

// Tangkap event instalasi sedini mungkin di level modul agar tidak terlewat
// saat pengguna masih berada di halaman Login / Onboarding.
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalIsInstalled = detectStandalone();
let globalListenersBound = false;
const pwaSubscribers = new Set<() => void>();

function notifyPWASubscribers() {
  pwaSubscribers.forEach((cb) => cb());
}

function bindGlobalPWAListeners() {
  if (typeof window === 'undefined' || globalListenersBound) return;
  globalListenersBound = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifyPWASubscribers();
  });

  window.addEventListener('appinstalled', () => {
    globalIsInstalled = true;
    globalDeferredPrompt = null;
    notifyPWASubscribers();
  });

  const mq = window.matchMedia('(display-mode: standalone)');
  mq.addEventListener?.('change', () => {
    globalIsInstalled = detectStandalone();
    notifyPWASubscribers();
  });
}

bindGlobalPWAListeners();

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(
    () => globalDeferredPrompt,
  );
  const [isInstalled, setIsInstalled] = useState<boolean>(() => globalIsInstalled || detectStandalone());
  const [isIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
  });

  useEffect(() => {
    bindGlobalPWAListeners();
    const sync = () => {
      setDeferredPrompt(globalDeferredPrompt);
      setIsInstalled(globalIsInstalled || detectStandalone());
    };
    sync();
    pwaSubscribers.add(sync);
    return () => {
      pwaSubscribers.delete(sync);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    const promptEvent = globalDeferredPrompt;
    if (!promptEvent) return 'unavailable';
    globalDeferredPrompt = null;
    notifyPWASubscribers();

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        globalIsInstalled = true;
        notifyPWASubscribers();
        return 'accepted';
      }
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isIOS,
    install,
  };
}

export function useOnlineStatus(): boolean {
  const [isOnline, setIsOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);

    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
