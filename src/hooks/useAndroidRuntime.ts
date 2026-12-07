import { useEffect, useRef } from 'react';
import { Capacitor, PluginListenerHandle } from '@capacitor/core';
import { App as CapApp } from '@capacitor/app';
import { StatusBar } from '@capacitor/status-bar';
import { ScreenOrientation } from '@capacitor/screen-orientation';

interface AndroidRuntimeOptions {
  isPlaying: boolean;
  onHardwareBack: () => boolean; // returns true if consumed (e.g., closed modal or returned to menu)
  onAppBackground?: () => void;
  onAppResume?: () => void;
}

export function useAndroidRuntime({
  isPlaying,
  onHardwareBack,
  onAppBackground,
  onAppResume,
}: AndroidRuntimeOptions) {
  const backHandlerRef = useRef(onHardwareBack);
  const bgHandlerRef = useRef(onAppBackground);
  const resumeHandlerRef = useRef(onAppResume);
  backHandlerRef.current = onHardwareBack;
  bgHandlerRef.current = onAppBackground;
  resumeHandlerRef.current = onAppResume;

  // Native immersive fullscreen + orientation lock + hardware back button
  useEffect(() => {
    const handles: PluginListenerHandle[] = [];

    const setupNative = async () => {
      if (Capacitor.isNativePlatform()) {
        try {
          await StatusBar.setOverlaysWebView({ overlay: true });
          await StatusBar.hide();
        } catch {
          // Ignore on unsupported devices
        }

        try {
          await ScreenOrientation.lock({ orientation: 'landscape' });
        } catch {
          // Ignore on desktop/tablet split-screen
        }

        const backHandle = await CapApp.addListener('backButton', ({ canGoBack }) => {
          const handled = backHandlerRef.current();
          if (!handled) {
            if (canGoBack) {
              window.history.back();
            } else {
              CapApp.minimizeApp().catch(() => {
                CapApp.exitApp().catch(() => {});
              });
            }
          }
        });
        handles.push(backHandle);

        const stateHandle = await CapApp.addListener('appStateChange', ({ isActive }) => {
          if (isActive) {
            StatusBar.hide().catch(() => {});
            resumeHandlerRef.current?.();
          } else {
            bgHandlerRef.current?.();
          }
        });
        handles.push(stateHandle);
      }
    };

    setupNative();

    const handleVisibility = () => {
      if (document.hidden) {
        bgHandlerRef.current?.();
      } else {
        resumeHandlerRef.current?.();
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibility);
      handles.forEach((h) => h.remove().catch(() => {}));
    };
  }, []);

  // Screen Wake Lock while actively driving (keeps screen awake on Android even without touching pedals)
  useEffect(() => {
    if (!isPlaying) return;
    let wakeLock: { release: () => Promise<void> } | null = null;
    let cancelled = false;

    const requestWakeLock = async () => {
      try {
        const nav = navigator as unknown as {
          wakeLock?: { request: (type: 'screen') => Promise<{ release: () => Promise<void> }> };
        };
        if (nav.wakeLock) {
          const lock = await nav.wakeLock.request('screen');
          if (cancelled) {
            lock.release().catch(() => {});
          } else {
            wakeLock = lock;
          }
        }
      } catch {
        // WakeLock not available or denied
      }
    };

    requestWakeLock();

    return () => {
      cancelled = true;
      if (wakeLock) {
        wakeLock.release().catch(() => {});
      }
    };
  }, [isPlaying]);
}
