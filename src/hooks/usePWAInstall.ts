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

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return (
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
    );
  });
  const [isIOS] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    return /iphone|ipad|ipod/.test(window.navigator.userAgent.toLowerCase());
  });

  useEffect(() => {
    const mq = window.matchMedia('(display-mode: standalone)');
    const handleDisplayChange = () => {
      setIsInstalled(
        mq.matches || (window.navigator as unknown as { standalone?: boolean }).standalone === true,
      );
    };
    const handleBeforeInstallPrompt = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };
    const handleAppInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
    };

    window.addEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
    window.addEventListener('appinstalled', handleAppInstalled);
    mq.addEventListener?.('change', handleDisplayChange);

    return () => {
      window.removeEventListener('beforeinstallprompt', handleBeforeInstallPrompt);
      window.removeEventListener('appinstalled', handleAppInstalled);
      mq.removeEventListener?.('change', handleDisplayChange);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    await deferredPrompt.prompt();
    const { outcome } = await deferredPrompt.userChoice;
    if (outcome === 'accepted') {
      setIsInstalled(true);
      setDeferredPrompt(null);
      return 'accepted';
    }
    return 'dismissed';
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
