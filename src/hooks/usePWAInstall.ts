import { useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PWAInstallSnapshot {
  deferredPrompt: BeforeInstallPromptEvent | null;
  isInstalled: boolean;
  isIOS: boolean;
}

function detectStandalone(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

function detectIOS(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent.toLowerCase();
  const isClassicIOS = /iphone|ipad|ipod/.test(ua);
  const isIPadOS =
    window.navigator.platform === 'MacIntel' &&
    window.navigator.maxTouchPoints > 1;
  return isClassicIOS || isIPadOS;
}

let snapshot: PWAInstallSnapshot = {
  deferredPrompt: null,
  isInstalled: detectStandalone(),
  isIOS: detectIOS(),
};

const listeners = new Set<(next: PWAInstallSnapshot) => void>();
let initialized = false;

function emit(patch: Partial<PWAInstallSnapshot>) {
  snapshot = { ...snapshot, ...patch };
  for (const listener of listeners) {
    listener(snapshot);
  }
}

function initPWAListeners() {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  const mediaQuery = window.matchMedia('(display-mode: standalone)');
  const syncStandalone = () => {
    if (detectStandalone()) {
      emit({ isInstalled: true, deferredPrompt: null });
    }
  };

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    emit({
      deferredPrompt: e as BeforeInstallPromptEvent,
      isInstalled: detectStandalone(),
    });
  });

  window.addEventListener('appinstalled', () => {
    emit({ isInstalled: true, deferredPrompt: null });
  });

  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', syncStandalone);
  }
}

export function usePWAInstall() {
  const [state, setState] = useState<PWAInstallSnapshot>(() => {
    initPWAListeners();
    return snapshot;
  });

  useEffect(() => {
    initPWAListeners();
    setState(snapshot);
    listeners.add(setState);
    return () => {
      listeners.delete(setState);
    };
  }, []);

  const install = async (): Promise<boolean> => {
    const promptEvent = snapshot.deferredPrompt;
    if (!promptEvent) return false;
    await promptEvent.prompt();
    const { outcome } = await promptEvent.userChoice;
    if (outcome === 'accepted') {
      emit({ isInstalled: true, deferredPrompt: null });
      return true;
    }
    emit({ deferredPrompt: null });
    return false;
  };

  return {
    isInstallable: Boolean(state.deferredPrompt) && !state.isInstalled,
    isInstalled: state.isInstalled,
    isIOS: state.isIOS,
    install,
  };
}

initPWAListeners();

