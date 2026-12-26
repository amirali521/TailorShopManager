import React, { useState } from 'react';
import { X, Download } from 'lucide-react';
import { usePWAInstall } from '../hooks/usePWAInstall';

export const CompactButton: React.FC<
  React.ButtonHTMLAttributes<HTMLButtonElement> & {
    variant?: 'gold' | 'emerald' | 'slate' | 'teal' | 'amber' | 'crimson' | 'outlined' | 'ghost';
    size?: 'xs' | 'sm' | 'md';
  }
> = ({ variant = 'gold', size = 'sm', className = '', children, ...props }) => {
  const heightCls =
    size === 'xs'
      ? 'h-6 px-2 text-[11px] rounded-full'
      : size === 'sm'
      ? 'h-8 px-3 text-xs rounded-lg'
      : 'h-9 px-3.5 text-xs rounded-lg';

  const variantCls =
    variant === 'gold'
      ? 'tsm-grad-gold shadow-sm hover:brightness-105'
      : variant === 'emerald'
      ? 'tsm-grad-emerald shadow-sm hover:brightness-105'
      : variant === 'slate'
      ? 'tsm-grad-slate shadow-sm hover:brightness-105'
      : variant === 'teal'
      ? 'tsm-grad-teal shadow-sm hover:brightness-105'
      : variant === 'amber'
      ? 'tsm-grad-amber shadow-sm hover:brightness-105'
      : variant === 'crimson'
      ? 'tsm-grad-crimson shadow-sm hover:brightness-105'
      : variant === 'outlined'
      ? 'border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-[var(--tsm-on-surface)] hover:bg-[var(--tsm-surface-variant)]'
      : 'bg-transparent text-[var(--tsm-primary)] hover:bg-[var(--tsm-primary-container)]/50';

  return (
    <button
      {...props}
      className={`inline-flex items-center justify-center gap-1.5 font-semibold whitespace-nowrap transition active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed cursor-pointer ${heightCls} ${variantCls} ${className}`}
    >
      {children}
    </button>
  );
};

export const CompactInput: React.FC<
  React.InputHTMLAttributes<HTMLInputElement> & { label?: string }
> = ({ label, className = '', ...props }) => {
  return (
    <label className="block w-full">
      {label && (
        <span className="block text-[11px] font-semibold text-[var(--tsm-on-surface-variant)] mb-1">
          {label}
        </span>
      )}
      <input
        {...props}
        dir={props.dir || 'auto'}
        className={`w-full h-9 px-3 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-[var(--tsm-on-surface)] text-xs placeholder:text-[var(--tsm-on-surface-variant)]/60 focus:outline-none focus:border-[var(--tsm-primary)] focus:ring-1 focus:ring-[var(--tsm-primary)]/30 transition ${className}`}
      />
    </label>
  );
};

export const CompactTextarea: React.FC<
  React.TextareaHTMLAttributes<HTMLTextAreaElement> & { label?: string }
> = ({ label, className = '', ...props }) => {
  return (
    <label className="block w-full">
      {label && (
        <span className="block text-[11px] font-semibold text-[var(--tsm-on-surface-variant)] mb-1">
          {label}
        </span>
      )}
      <textarea
        {...props}
        dir={props.dir || 'auto'}
        className={`w-full px-3 py-2 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-[var(--tsm-on-surface)] text-xs placeholder:text-[var(--tsm-on-surface-variant)]/60 focus:outline-none focus:border-[var(--tsm-primary)] focus:ring-1 focus:ring-[var(--tsm-primary)]/30 transition ${className}`}
      />
    </label>
  );
};

/**
 * Ultra-compact 24px filter pill matching Android chat filter pill preference.
 */
export const FilterPill24: React.FC<{
  active: boolean;
  label: string;
  onClick: () => void;
  tone?: 'gold' | 'teal' | 'emerald';
}> = ({ active, label, onClick, tone = 'gold' }) => {
  const activeCls =
    tone === 'teal'
      ? 'bg-[var(--tsm-b2b-teal)] text-white border-[var(--tsm-b2b-teal)]'
      : tone === 'emerald'
      ? 'bg-[var(--tsm-tertiary)] text-white border-[var(--tsm-tertiary)]'
      : 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]';

  return (
    <button
      type="button"
      onClick={onClick}
      className={`h-6 px-2.5 rounded-full text-[11px] font-semibold border whitespace-nowrap inline-flex items-center justify-center transition cursor-pointer ${
        active
          ? activeCls
          : 'bg-[var(--tsm-surface)] text-[var(--tsm-on-surface-variant)] border-[var(--tsm-outline-variant)] hover:bg-[var(--tsm-surface-variant)]'
      }`}
    >
      {label}
    </button>
  );
};

export const ModalSheet: React.FC<{
  open: boolean;
  onClose: () => void;
  title?: string;
  subtitle?: string;
  headerRight?: React.ReactNode;
  maxWidth?: string;
  children: React.ReactNode;
  footer?: React.ReactNode;
  hideClose?: boolean;
  zIndexClass?: string;
}> = ({
  open,
  onClose,
  title,
  subtitle,
  headerRight,
  maxWidth = 'max-w-md',
  children,
  footer,
  hideClose = false,
  zIndexClass = 'z-[120]',
}) => {
  if (!open) return null;
  return (
    <div
      className={`fixed inset-0 ${zIndexClass} flex items-center justify-center bg-black/45 backdrop-blur-[2px] p-3 animate-tsm-in`}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className={`w-full ${maxWidth} max-h-[90vh] flex flex-col rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] shadow-2xl overflow-hidden`}
      >
        {(title || subtitle || headerRight || !hideClose) && (
          <div className="flex items-start justify-between gap-2 px-4 pt-3.5 pb-2.5 border-b border-[var(--tsm-outline-variant)] shrink-0">
            <div className="min-w-0">
              {title && (
                <h3 className="tsm-font-display text-lg font-bold text-[var(--tsm-on-surface)] leading-tight truncate">
                  {title}
                </h3>
              )}
              {subtitle && (
                <p className="text-[11px] text-[var(--tsm-on-surface-variant)] mt-0.5 truncate">
                  {subtitle}
                </p>
              )}
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              {headerRight}
              {!hideClose && (
                <button
                  type="button"
                  onClick={onClose}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--tsm-on-surface-variant)] hover:bg-[var(--tsm-surface-variant)] cursor-pointer"
                  aria-label="Close"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        )}
        <div className="flex-1 overflow-y-auto px-4 py-3">{children}</div>
        {footer && (
          <div className="px-4 py-2.5 border-t border-[var(--tsm-outline-variant)] bg-[var(--tsm-surface-variant)]/40 shrink-0 flex items-center justify-end gap-2">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
};

export const EmptyState: React.FC<{
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  action?: React.ReactNode;
}> = ({ icon, title, subtitle, action }) => (
  <div className="flex flex-col items-center justify-center text-center py-10 px-6 rounded-2xl border border-dashed border-[var(--tsm-outline)] bg-[var(--tsm-surface)]/70">
    <div className="w-11 h-11 rounded-2xl bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] flex items-center justify-center mb-3">
      {icon}
    </div>
    <h4 className="tsm-font-display text-base font-bold text-[var(--tsm-on-surface)]">{title}</h4>
    <p className="text-xs text-[var(--tsm-on-surface-variant)] mt-1 max-w-xs leading-relaxed">
      {subtitle}
    </p>
    {action && <div className="mt-3">{action}</div>}
  </div>
);

export const ConfirmDialog: React.FC<{
  open: boolean;
  title: string;
  message: string;
  confirmLabel?: string;
  tone?: 'crimson' | 'gold' | 'teal';
  busy?: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}> = ({
  open,
  title,
  message,
  confirmLabel = 'Confirm',
  tone = 'crimson',
  busy = false,
  onCancel,
  onConfirm,
}) => (
  <ModalSheet
    open={open}
    onClose={() => !busy && onCancel()}
    title={title}
    maxWidth="max-w-sm"
    footer={
      <>
        <CompactButton variant="outlined" onClick={onCancel} disabled={busy}>
          Cancel
        </CompactButton>
        <CompactButton variant={tone} onClick={onConfirm} disabled={busy}>
          {busy ? 'Saving...' : confirmLabel}
        </CompactButton>
      </>
    }
  >
    <p className="text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed">{message}</p>
  </ModalSheet>
);

export const PWAInstallButton: React.FC<{
  compact?: boolean;
  variant?: 'button' | 'menu';
  label?: string;
  onAction?: () => void;
}> = ({ compact = false, variant = 'button', label, onAction }) => {
  const { isInstallable, isInstalled, browserKind, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const displayLabel =
    label ||
    (variant === 'menu'
      ? 'Install App'
      : browserKind === 'ios'
      ? 'Install iOS'
      : 'Install App');

  const handleClick = async () => {
    if (isInstallable) {
      const result = await install();
      if (result === 'accepted') {
        onAction?.();
      } else if (result === 'unavailable') {
        setShowGuide(true);
      }
      return;
    }
    setShowGuide(true);
  };

  const guideTitle =
    browserKind === 'ios'
      ? 'Install on iPhone / iPad'
      : browserKind === 'android'
      ? 'Install on Android'
      : browserKind === 'safari-mac'
      ? 'Install on Mac (Safari)'
      : browserKind === 'firefox'
      ? 'Install from Firefox'
      : 'Install to Desktop';

  const trigger =
    variant === 'menu' ? (
      <button
        type="button"
        onClick={() => void handleClick()}
        className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-bold bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] hover:bg-[var(--tsm-primary)] hover:text-white border border-[var(--tsm-primary)]/30 transition cursor-pointer whitespace-nowrap"
      >
        <Download className="w-4 h-4 shrink-0" />
        <span>{displayLabel}</span>
      </button>
    ) : (
      <CompactButton
        variant="outlined"
        size={compact ? 'xs' : 'sm'}
        onClick={() => void handleClick()}
        className="border-[var(--tsm-primary)]/40 text-[var(--tsm-primary)]"
      >
        <Download className="w-3.5 h-3.5" />
        <span>{displayLabel}</span>
      </CompactButton>
    );

  return (
    <>
      {trigger}
      <ModalSheet
        open={showGuide}
        onClose={() => setShowGuide(false)}
        title={guideTitle}
        maxWidth="max-w-xs"
        footer={<CompactButton onClick={() => setShowGuide(false)}>Got it</CompactButton>}
      >
        {browserKind === 'ios' ? (
          <p className="text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed">
            1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.
            <br />
            2. Scroll down and tap <strong>Add to Home Screen</strong>.
          </p>
        ) : browserKind === 'android' ? (
          <p className="text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed">
            This browser doesn&apos;t support one-tap app popups automatically.
            <br />
            <br />
            1. Tap the browser menu (<strong>⋮</strong> or <strong>≡</strong>) and select{' '}
            <strong>Add to Home screen</strong> or <strong>Install app</strong>.
            <br />
            2. Or open this site in <strong>Google Chrome</strong> for direct installation.
          </p>
        ) : browserKind === 'safari-mac' ? (
          <p className="text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed">
            1. Open the <strong>File</strong> menu in Safari.
            <br />
            2. Click <strong>Add to Dock...</strong> to install TailorShopManager as a desktop app.
          </p>
        ) : browserKind === 'firefox' ? (
          <p className="text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed">
            Firefox desktop doesn&apos;t support direct app installs. Open this site in{' '}
            <strong>Google Chrome</strong> or <strong>Microsoft Edge</strong> and click{' '}
            <strong>Install App</strong> to add it to your desktop.
          </p>
        ) : (
          <p className="text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed">
            Your browser didn&apos;t show the automatic install popup (this happens if it&apos;s already installed, in Incognito, or inside a lite/unsupported browser).
            <br />
            <br />
            1. Click the <strong>Install</strong> icon on the right side of the address bar in{' '}
            <strong>Chrome</strong> or <strong>Edge</strong>.
            <br />
            2. Or open the menu (<strong>⋮</strong>) &rarr; <strong>Save and share</strong> /{' '}
            <strong>Apps</strong> &rarr; <strong>Install TailorShopManager</strong>.
          </p>
        )}
      </ModalSheet>
    </>
  );
};
