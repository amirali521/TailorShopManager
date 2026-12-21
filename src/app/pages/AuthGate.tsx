import React, { useState } from 'react';
import { Scissors, ShieldCheck, ArrowLeft, Smartphone } from 'lucide-react';
import { Link } from 'react-router-dom';
import { signInWithGoogle } from '../services/authService';
import { CompactButton, PWAInstallButton } from '../components/CompactUI';

export const AuthGate: React.FC = () => {
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGoogleSignIn = async () => {
    if (loading) return;
    setError(null);
    setLoading(true);
    try {
      await signInWithGoogle();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Sign-in failed. Please try again.';
      setError(msg);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="tsm-app min-h-screen flex flex-col items-center justify-center p-4 bg-[var(--tsm-bg)] text-[var(--tsm-on-surface)]">
      <div className="w-full max-w-sm rounded-3xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] shadow-xl p-6 text-center">
        <div className="w-14 h-14 rounded-2xl tsm-grad-gold flex items-center justify-center mx-auto mb-4 shadow-md">
          <Scissors className="w-7 h-7 text-white" />
        </div>

        <h1 className="tsm-font-display text-2xl font-bold text-[var(--tsm-on-surface)]">
          Tailor Workspace
        </h1>
        <p className="text-xs text-[var(--tsm-on-surface-variant)] mt-1.5 leading-relaxed">
          Sign in with your Google account to sync customers, measurements, ledgers, fabric stock, staff wages, and B2B bills live with Android.
        </p>

        {error && (
          <div className="mt-4 rounded-xl bg-[var(--tsm-error-container)] border border-[var(--tsm-error)]/30 text-[var(--tsm-error)] text-xs p-2.5 text-left">
            {error}
          </div>
        )}

        <button
          type="button"
          disabled={loading}
          onClick={() => void handleGoogleSignIn()}
          className="mt-5 w-full h-11 rounded-xl tsm-grad-gold font-bold text-xs flex items-center justify-center gap-2.5 shadow-md hover:brightness-105 transition disabled:opacity-60 cursor-pointer"
        >
          <svg className="w-4 h-4 bg-white rounded-full p-0.5" viewBox="0 0 24 24">
            <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
            <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
            <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
            <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
          </svg>
          <span>{loading ? 'Connecting...' : 'Continue with Google'}</span>
        </button>

        <div className="mt-4 flex items-center justify-center gap-1.5 text-[11px] text-[var(--tsm-tertiary)] font-medium">
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>Google Sign-In Only • Live Cloud Sync</span>
        </div>

        <div className="mt-5 pt-4 border-t border-[var(--tsm-outline-variant)] flex items-center justify-between gap-2">
          <Link
            to="/"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--tsm-on-surface-variant)] hover:text-[var(--tsm-primary)] no-underline"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Website</span>
          </Link>
          <PWAInstallButton compact />
          <a
            href="https://play.google.com/store/apps/details?id=com.tailorshopmanager.tsm"
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-semibold text-[var(--tsm-primary)] no-underline"
          >
            <Smartphone className="w-3.5 h-3.5" />
            <span>Android</span>
          </a>
        </div>
      </div>
      <div className="mt-4 flex items-center gap-2">
        <CompactButton variant="ghost" size="xs" onClick={() => window.location.assign('/')}>
          Back to TailorShopManager Support
        </CompactButton>
      </div>
    </div>
  );
};
