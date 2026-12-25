import React, { useEffect, useRef, useState } from 'react';
import { useApp } from '../context/AppContext';

export const ADSENSE_CLIENT_ID = 'ca-pub-6317800439853246';

declare global {
  interface Window {
    adsbygoogle?: unknown[];
  }
}

interface AdSenseBannerProps {
  /** Optional AdSense display ad unit slot ID. If omitted, falls back to VITE_ADSENSE_BANNER_SLOT. */
  slot?: string;
  className?: string;
  /** Render in app dashboard (checks online state & skips Electron/file wrappers). */
  inDashboard?: boolean;
}

function isUnsupportedDesktopShell(): boolean {
  if (typeof window === 'undefined') return true;
  if (window.location.protocol === 'file:' || window.location.protocol === 'app:') return true;
  const ua = (window.navigator.userAgent || '').toLowerCase();
  return ua.includes('electron/');
}

/**
 * Renders a responsive Google AdSense display banner only when:
 * - Running on a normal HTTPS/HTTP web browser (never Electron/file wrappers)
 * - An ad slot ID is configured (prop or VITE_ADSENSE_BANNER_SLOT)
 * - The browser is online
 *
 * The container stays collapsed (0 height, hidden) until Google AdSense marks
 * the unit with data-ad-status="filled", preventing empty placeholder boxes or
 * broken UI before approval or when blocked.
 */
export const AdSenseBanner: React.FC<AdSenseBannerProps> = ({
  slot,
  className = '',
  inDashboard = false,
}) => {
  const insRef = useRef<HTMLModElement | null>(null);
  const pushedRef = useRef(false);
  const [filled, setFilled] = useState(false);

  const envSlot = (import.meta.env.VITE_ADSENSE_BANNER_SLOT || '').trim();
  const resolvedSlot = (slot || envSlot).trim();
  const isBrowserAllowed = !isUnsupportedDesktopShell();
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine;
  const shouldAttempt = Boolean(resolvedSlot) && isBrowserAllowed && isOnline;

  useEffect(() => {
    if (!shouldAttempt || pushedRef.current) return;
    const node = insRef.current;
    if (!node) return;

    const observer = new MutationObserver(() => {
      const status = node.getAttribute('data-ad-status');
      if (status === 'filled') {
        setFilled(true);
      } else if (status === 'unfilled') {
        setFilled(false);
      }
    });
    observer.observe(node, { attributes: true, attributeFilter: ['data-ad-status'] });

    try {
      (window.adsbygoogle = window.adsbygoogle || []).push({});
      pushedRef.current = true;
    } catch {
      // AdSense script blocked, offline, or site not approved yet — remain collapsed.
    }

    return () => {
      observer.disconnect();
    };
  }, [shouldAttempt]);

  if (!shouldAttempt) return null;

  return (
    <div
      className={`no-print w-full overflow-hidden transition-all ${
        filled ? `opacity-100 ${className}` : 'h-0 max-h-0 m-0 p-0 opacity-0 pointer-events-none'
      }`}
      aria-hidden={!filled}
    >
      {filled && inDashboard && (
        <div className="text-[9px] font-semibold uppercase tracking-wider text-center opacity-50 mb-1">
          Advertisement
        </div>
      )}
      <div className="w-full max-w-4xl mx-auto flex justify-center">
        <ins
          ref={insRef}
          className="adsbygoogle block w-full"
          data-ad-client={ADSENSE_CLIENT_ID}
          data-ad-slot={resolvedSlot}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </div>
  );
};

/** Dashboard-aware wrapper that hides the banner immediately while offline. */
export const DashboardAdBanner: React.FC<{ className?: string }> = ({ className = '' }) => {
  const { isOnline } = useApp();
  if (!isOnline) return null;
  return <AdSenseBanner inDashboard className={className} />;
};
