import { useEffect, useState } from 'react';

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type Listener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let installedState = false;
let initialized = false;
const listeners = new Set<Listener>();

function checkStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function notify() {
  listeners.forEach((fn) => fn());
}

/**
 * Attaches beforeinstallprompt & appinstalled listeners once globally so the
 * browser's native desktop install prompt is never lost during route or auth
 * transitions (e.g. "/" -> "/app" or AuthGate -> AppShell).
 */
export function initPWAInstallCapture(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;
  installedState = checkStandalone();

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notify();
  });

  window.addEventListener('appinstalled', () => {
    installedState = true;
    deferredPrompt = null;
    notify();
  });

  const mq = window.matchMedia('(display-mode: standalone)');
  const onChange = (e: MediaQueryListEvent) => {
    if (e.matches) {
      installedState = true;
      deferredPrompt = null;
      notify();
    }
  };
  if (typeof mq.addEventListener === 'function') {
    mq.addEventListener('change', onChange);
  }
}

initPWAInstallCapture();

export function usePWAInstall() {
  const [, forceUpdate] = useState(0);
  const [browserKind, setBrowserKind] = useState<
    'ios' | 'android' | 'safari-mac' | 'firefox' | 'chromium'
  >('chromium');

  useEffect(() => {
    initPWAInstallCapture();
    const ua = window.navigator.userAgent.toLowerCase();
    if (/iphone|ipad|ipod/.test(ua)) {
      setBrowserKind('ios');
    } else if (/android/.test(ua)) {
      setBrowserKind('android');
    } else if (/firefox/.test(ua)) {
      setBrowserKind('firefox');
    } else if (/safari/.test(ua) && !/chrome|crios|edg|opr|opera/.test(ua)) {
      setBrowserKind('safari-mac');
    } else {
      setBrowserKind('chromium');
    }

    const onUpdate = () => forceUpdate((n) => n + 1);
    listeners.add(onUpdate);
    return () => {
      listeners.delete(onUpdate);
    };
  }, []);

  const install = async (): Promise<'accepted' | 'dismissed' | 'unavailable'> => {
    if (!deferredPrompt) return 'unavailable';
    const promptEvent = deferredPrompt;
    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === 'accepted') {
        installedState = true;
        deferredPrompt = null;
        notify();
        return 'accepted';
      }
      deferredPrompt = null;
      notify();
      return 'dismissed';
    } catch {
      return 'unavailable';
    }
  };

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled: installedState,
    isIOS: browserKind === 'ios',
    isAndroid: browserKind === 'android',
    browserKind,
    install,
  };
}
