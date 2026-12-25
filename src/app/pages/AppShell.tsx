import React, { useState } from 'react';
import {
  Scissors,
  Users,
  Package,
  Ruler,
  UserCircle,
  Bell,
  Menu,
  X,
  Check,
  Trash2,
  Sun,
  Moon,
  Lock,
  Palette,
  Shield,
  Handshake,
  MessageSquare,
  FileJson,
  Wallet,
  Cloud,
  AlertTriangle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fmtDateTime } from '../firebase/format';
import {
  clearAllNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from '../services/notificationService';
import { CompactButton, ModalSheet, PWAInstallButton } from '../components/CompactUI';
import { DashboardAdBanner } from '../components/AdSenseBanner';

export type MainTab = 'customers' | 'inventory' | 'templates' | 'profile';
export type ControlTab =
  | 'brand'
  | 'pin'
  | 'staff'
  | 'b2b'
  | 'chat'
  | 'backup'
  | 'wage_log'
  | 'cloud';

interface AppShellProps {
  activeTab: MainTab;
  onSelectTab: (tab: MainTab) => void;
  activeControlTab: ControlTab;
  onSelectControlTab: (tab: ControlTab) => void;
  onOpenDeleteAccount: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  activeTab,
  onSelectTab,
  activeControlTab,
  onSelectControlTab,
  onOpenDeleteAccount,
  children,
}) => {
  const {
    user,
    isSubUser,
    isB2bVisible,
    isOnline,
    theme,
    toggleTheme,
    notifications,
    unreadCount,
    toast,
    showToast,
    isPinLocked,
    unlockPin,
  } = useApp();

  const [showAlerts, setShowAlerts] = useState(false);
  const [showDrawer, setShowDrawer] = useState(false);
  const [pinAttempt, setPinAttempt] = useState('');
  const [pinError, setPinError] = useState(false);

  const mainNavItems: Array<{ id: MainTab; label: string; icon: React.ReactNode }> = [
    { id: 'customers', label: 'Customers', icon: <Users className="w-4 h-4" /> },
    { id: 'inventory', label: 'Inventory', icon: <Package className="w-4 h-4" /> },
    { id: 'templates', label: 'Templates', icon: <Ruler className="w-4 h-4" /> },
    { id: 'profile', label: 'Profile', icon: <UserCircle className="w-4 h-4" /> },
  ];

  // Exact role-based Control Center menu tabs matching Android spec verbatim
  const controlItems: Array<{ id: ControlTab; label: string; icon: React.ReactNode }> = (() => {
    if (!user) {
      return [
        { id: 'cloud', label: 'Cloud Backup', icon: <Cloud className="w-4 h-4" /> },
        { id: 'pin', label: 'PIN Locker', icon: <Lock className="w-4 h-4" /> },
        { id: 'backup', label: 'JSON Backup', icon: <FileJson className="w-4 h-4" /> },
      ];
    }
    if (isSubUser) {
      const list: Array<{ id: ControlTab; label: string; icon: React.ReactNode }> = [
        { id: 'wage_log', label: 'Wage Log', icon: <Wallet className="w-4 h-4" /> },
      ];
      if (isB2bVisible) {
        list.push({ id: 'b2b', label: 'B2B Ledger', icon: <Handshake className="w-4 h-4" /> });
      }
      list.push(
        { id: 'pin', label: 'PIN Locker', icon: <Lock className="w-4 h-4" /> },
        { id: 'backup', label: 'JSON Backup', icon: <FileJson className="w-4 h-4" /> }
      );
      return list;
    }
    const list: Array<{ id: ControlTab; label: string; icon: React.ReactNode }> = [
      { id: 'brand', label: 'Brand Identity', icon: <Palette className="w-4 h-4" /> },
      { id: 'pin', label: 'PIN Locker', icon: <Lock className="w-4 h-4" /> },
      { id: 'staff', label: 'Staff Station', icon: <Shield className="w-4 h-4" /> },
    ];
    if (isB2bVisible) {
      list.push({ id: 'b2b', label: 'B2B Ledger', icon: <Handshake className="w-4 h-4" /> });
    }
    list.push(
      { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-4 h-4" /> },
      { id: 'backup', label: 'JSON Backup', icon: <FileJson className="w-4 h-4" /> }
    );
    return list;
  })();

  const handleOpenControlTab = (tab: ControlTab) => {
    onSelectControlTab(tab);
    onSelectTab('profile');
    setShowDrawer(false);
  };

  const activeMainLabel =
    mainNavItems.find((m) => m.id === activeTab)?.label || 'Customers';
  const activeControlLabel =
    controlItems.find((c) => c.id === activeControlTab)?.label || 'Brand Identity';
  const desktopPageTitle =
    activeTab === 'profile' ? activeControlLabel : activeMainLabel;
  const desktopBreadcrumb =
    activeTab === 'profile' ? 'Control Center' : 'Tailor Workspace';

  if (isPinLocked) {
    return (
      <div className="tsm-app min-h-screen flex items-center justify-center p-4" data-theme={theme}>
        <div className="w-full max-w-xs rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-5 shadow-xl text-center">
          <div className="w-12 h-12 rounded-2xl tsm-grad-gold flex items-center justify-center mx-auto mb-3">
            <Lock className="w-5 h-5 text-white" />
          </div>
          <h2 className="tsm-font-display text-xl font-bold">PIN Locker</h2>
          <p className="text-xs text-[var(--tsm-on-surface-variant)] mt-1">
            Enter your workspace PIN to continue
          </p>
          <input
            type="password"
            inputMode="numeric"
            maxLength={6}
            value={pinAttempt}
            onChange={(e) => {
              setPinAttempt(e.target.value);
              setPinError(false);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                if (!unlockPin(pinAttempt)) setPinError(true);
              }
            }}
            placeholder="••••"
            className="mt-4 w-full h-10 text-center tracking-[0.5em] text-base font-bold rounded-xl border border-[var(--tsm-outline)] bg-[var(--tsm-bg)]"
          />
          {pinError && (
            <p className="text-[11px] text-[var(--tsm-error)] mt-1.5 font-semibold">Incorrect PIN</p>
          )}
          <CompactButton
            variant="gold"
            className="w-full mt-3"
            onClick={() => {
              if (!unlockPin(pinAttempt)) setPinError(true);
            }}
          >
            Unlock Workspace
          </CompactButton>
        </div>
      </div>
    );
  }

  return (
    <div
      className="tsm-app min-h-screen flex flex-col md:flex-row bg-[var(--tsm-bg)] text-[var(--tsm-on-surface)]"
      data-theme={theme}
    >
      {/* Desktop / Tablet Sidebar Navigation Rail (>= 768px) */}
      <aside className="hidden md:flex md:flex-col md:w-56 lg:w-64 shrink-0 border-r border-[var(--tsm-outline-variant)] bg-[var(--tsm-surface)] sticky top-0 h-screen">
        <div className="flex items-center gap-2.5 px-4 h-14 border-b border-[var(--tsm-outline-variant)] shrink-0">
          <div className="w-8 h-8 rounded-xl tsm-grad-gold flex items-center justify-center shadow-sm shrink-0">
            <Scissors className="w-4 h-4 text-white" />
          </div>
          <div className="min-w-0">
            <div className="tsm-font-display text-sm font-bold leading-tight truncate">
              Tailor Workspace
            </div>
            <div className="inline-flex items-center gap-1 mt-0.5 text-[9px] font-bold text-[var(--tsm-tertiary)] leading-none">
              <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-[var(--tsm-tertiary)]' : 'bg-[var(--tsm-pending-amber)]'}`} />
              <span>{isOnline ? 'Uploaded & Synced' : 'Offline Mode'}</span>
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-0.5 overflow-y-auto">
          <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-on-surface-variant)]/70">
            Workspace
          </div>
          {mainNavItems
            .filter((item) => item.id !== 'profile')
            .map((item) => {
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] font-bold'
                      : 'text-[var(--tsm-on-surface-variant)] hover:bg-[var(--tsm-surface-variant)] hover:text-[var(--tsm-on-surface)]'
                  }`}
                >
                  {item.icon}
                  <span>{item.label}</span>
                </button>
              );
            })}

          <div className="pt-4 mt-3 border-t border-[var(--tsm-outline-variant)] space-y-0.5">
            <div className="px-2.5 pb-1 text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-on-surface-variant)]/70">
              Control Center
            </div>
            {controlItems.map((ci) => {
              const active = activeTab === 'profile' && activeControlTab === ci.id;
              return (
                <button
                  key={ci.id}
                  type="button"
                  onClick={() => handleOpenControlTab(ci.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-semibold transition cursor-pointer whitespace-nowrap ${
                    active
                      ? 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] font-bold'
                      : 'text-[var(--tsm-on-surface-variant)] hover:bg-[var(--tsm-surface-variant)] hover:text-[var(--tsm-on-surface)]'
                  }`}
                >
                  {ci.icon}
                  <span>{ci.label}</span>
                </button>
              );
            })}
          </div>
        </nav>

        <div className="p-3 border-t border-[var(--tsm-outline-variant)] space-y-2 shrink-0">
          <PWAInstallButton variant="menu" label="Install Desktop App" />
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleTheme}
              className="w-full h-8 px-2.5 rounded-lg border border-[var(--tsm-outline-variant)] bg-[var(--tsm-bg)] text-[11px] font-semibold flex items-center justify-center gap-1.5 hover:bg-[var(--tsm-surface-variant)] transition cursor-pointer"
            >
              {theme === 'light' ? <Moon className="w-3.5 h-3.5" /> : <Sun className="w-3.5 h-3.5" />}
              <span>{theme === 'light' ? 'Dark Mode' : 'Light Mode'}</span>
            </button>
          </div>
          {!isSubUser && user && (
            <button
              type="button"
              onClick={onOpenDeleteAccount}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-[11px] font-semibold text-[var(--tsm-error)] hover:bg-[var(--tsm-error-container)] transition cursor-pointer"
            >
              <AlertTriangle className="w-3.5 h-3.5" />
              <span>Delete Account</span>
            </button>
          )}
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 min-h-screen">
        {/* Persistent Top App Bar */}
        <header className="sticky top-0 z-40 h-14 px-3 md:px-6 lg:px-8 flex items-center justify-between gap-3 border-b border-[var(--tsm-outline-variant)] bg-[var(--tsm-surface)]/95 backdrop-blur-md shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="md:hidden w-9 h-9 rounded-xl tsm-grad-gold flex items-center justify-center shadow-sm shrink-0">
              <Scissors className="w-4.5 h-4.5 text-white" />
            </div>
            {/* Mobile Brand Header */}
            <div className="md:hidden min-w-0">
              <h1 className="tsm-font-display text-lg font-bold leading-none text-[var(--tsm-on-surface)] truncate">
                Tailor Workspace
              </h1>
              <div className="mt-1 inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)] text-[10px] font-bold leading-none">
                <span className={`w-1.5 h-1.5 rounded-full ${isOnline ? 'bg-[var(--tsm-tertiary)]' : 'bg-[var(--tsm-pending-amber)] animate-pulse'}`} />
                <span>{isOnline ? 'Uploaded & Synced' : 'Offline — Cached'}</span>
              </div>
            </div>
            {/* Tablet / Desktop Contextual Title */}
            <div className="hidden md:flex items-center gap-2 min-w-0">
              <span className="text-xs font-medium text-[var(--tsm-on-surface-variant)] whitespace-nowrap">
                {desktopBreadcrumb}
              </span>
              <span className="text-xs text-[var(--tsm-outline)]">/</span>
              <h1 className="tsm-font-display text-lg font-bold leading-none text-[var(--tsm-on-surface)] truncate">
                {desktopPageTitle}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <div className="hidden sm:block md:hidden">
              <PWAInstallButton compact />
            </div>
            {user && (
              <span className="hidden md:inline-block text-[11px] font-medium text-[var(--tsm-on-surface-variant)] max-w-[200px] truncate">
                {isSubUser ? 'Helper Access' : user.displayName || user.email}
              </span>
            )}
            <button
              type="button"
              onClick={toggleTheme}
              className="md:hidden w-8 h-8 rounded-full bg-[var(--tsm-surface-variant)] flex items-center justify-center text-[var(--tsm-on-surface)] cursor-pointer"
              aria-label="Toggle theme"
            >
              {theme === 'light' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => setShowAlerts(true)}
              className="relative w-8 h-8 rounded-full bg-[var(--tsm-surface-variant)] flex items-center justify-center text-[var(--tsm-on-surface)] hover:bg-[var(--tsm-primary-container)] transition cursor-pointer"
              aria-label="Alerts"
            >
              <Bell className="w-4 h-4" />
              {unreadCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-[var(--tsm-error)] text-white text-[9px] font-bold flex items-center justify-center">
                  {unreadCount > 99 ? '99+' : unreadCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={() => setShowDrawer(true)}
              className="md:hidden w-8 h-8 rounded-full flex items-center justify-center text-[var(--tsm-on-surface)] hover:bg-[var(--tsm-surface-variant)] transition cursor-pointer"
              aria-label="Control Center Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
          </div>
        </header>

        {/* Scrollable Workspace Body */}
        <main className="flex-1 w-full max-w-[1440px] mx-auto px-3 md:px-6 lg:px-8 pt-3 md:pt-5 pb-20 md:pb-8">
          {children}
          <DashboardAdBanner className="mt-6 pt-3 border-t border-[var(--tsm-outline-variant)]/60" />
        </main>
      </div>

      {/* Mobile Bottom Navigation Bar (4 Tabs — Exact Order) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-40 h-16 px-2 border-t border-[var(--tsm-outline-variant)] bg-[var(--tsm-surface)]/95 backdrop-blur-md grid grid-cols-4 items-center">
        {mainNavItems.map((item) => {
          const active = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onSelectTab(item.id)}
              className="flex flex-col items-center justify-center gap-0.5 py-1 cursor-pointer"
            >
              <span
                className={`px-4 py-1 rounded-full transition ${
                  active
                    ? 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)]'
                    : 'text-[var(--tsm-on-surface-variant)]'
                }`}
              >
                {item.icon}
              </span>
              <span
                className={`text-[10px] font-semibold leading-none ${
                  active ? 'text-[var(--tsm-primary)] font-bold' : 'text-[var(--tsm-on-surface-variant)]'
                }`}
              >
                {item.label}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Right-Side "Control Center Menu" Drawer */}
      {showDrawer && (
        <div
          className="fixed inset-0 z-[130] bg-black/45 backdrop-blur-[1px] flex justify-end animate-tsm-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setShowDrawer(false);
          }}
        >
          <div className="w-72 max-w-[85vw] h-full bg-[var(--tsm-surface)] border-l border-[var(--tsm-outline-variant)] shadow-2xl flex flex-col">
            <div className="px-4 py-3.5 border-b border-[var(--tsm-outline-variant)] flex items-center justify-between">
              <div>
                <h2 className="tsm-font-display text-base font-bold">Control Center Menu</h2>
                <p className="text-[10px] text-[var(--tsm-on-surface-variant)]">
                  {isSubUser ? 'Helper Access Mode' : 'Shop Owner Console'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowDrawer(false)}
                className="w-7 h-7 rounded-full hover:bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto p-2.5 space-y-1">
              {controlItems.map((ci) => {
                const active = activeTab === 'profile' && activeControlTab === ci.id;
                return (
                  <button
                    key={ci.id}
                    type="button"
                    onClick={() => handleOpenControlTab(ci.id)}
                    className={`w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      active
                        ? 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)]'
                        : 'text-[var(--tsm-on-surface)] hover:bg-[var(--tsm-surface-variant)]'
                    }`}
                  >
                    {ci.icon}
                    <span>{ci.label}</span>
                  </button>
                );
              })}
              <div className="pt-2 mt-2 border-t border-[var(--tsm-outline-variant)] px-0.5">
                <PWAInstallButton
                  variant="menu"
                  label="Install App"
                  onAction={() => setShowDrawer(false)}
                />
              </div>
            </div>

            {!isSubUser && user && (
              <div className="p-3 border-t border-[var(--tsm-outline-variant)] bg-[var(--tsm-error-container)]/35">
                <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-error)] mb-1">
                  Account Zone
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowDrawer(false);
                    onOpenDeleteAccount();
                  }}
                  className="w-full text-left px-3 py-2 rounded-xl border border-[var(--tsm-error)]/30 bg-[var(--tsm-surface)] hover:bg-[var(--tsm-error-container)] transition cursor-pointer"
                >
                  <div className="text-xs font-bold text-[var(--tsm-error)]">Delete Account</div>
                  <div className="text-[10px] text-[var(--tsm-on-surface-variant)]">
                    30-day recovery lock before wipe
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* Alerts & Activity History Modal */}
      <ModalSheet
        open={showAlerts}
        onClose={() => setShowAlerts(false)}
        title="Alerts & Activity History"
        subtitle={`${unreadCount} unread notification${unreadCount === 1 ? '' : 's'}`}
        maxWidth="max-w-md"
        headerRight={
          notifications.length > 0 && user ? (
            <div className="flex items-center gap-1">
              <CompactButton
                variant="outlined"
                size="xs"
                onClick={() => void markAllNotificationsRead(user.uid, notifications).then(() => showToast('All marked read'))}
              >
                <Check className="w-3 h-3" />
                <span>Mark All Read</span>
              </CompactButton>
              <CompactButton
                variant="crimson"
                size="xs"
                onClick={() => void clearAllNotifications(user.uid, notifications).then(() => showToast('Alerts cleared'))}
              >
                <Trash2 className="w-3 h-3" />
                <span>Clear All</span>
              </CompactButton>
            </div>
          ) : null
        }
      >
        {notifications.length === 0 ? (
          <div className="py-10 text-center text-xs text-[var(--tsm-on-surface-variant)]">
            No alerts or notifications yet.
          </div>
        ) : (
          <div className="space-y-2">
            {notifications.map((n) => (
              <div
                key={n.id}
                onClick={() => {
                  if (!n.isRead && user) void markNotificationRead(user.uid, n.id);
                }}
                className={`rounded-xl p-3 border cursor-pointer transition ${
                  n.isRead
                    ? 'bg-[var(--tsm-surface)] border-[var(--tsm-outline-variant)] opacity-80'
                    : 'bg-[var(--tsm-primary-container)]/50 border-[var(--tsm-primary)]/40'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="text-xs font-bold text-[var(--tsm-on-surface)]">{n.title}</div>
                  {!n.isRead && <span className="w-2 h-2 rounded-full bg-[var(--tsm-primary)] mt-1 shrink-0" />}
                </div>
                <p className="text-[11px] text-[var(--tsm-on-surface-variant)] mt-0.5 leading-relaxed">
                  {n.message}
                </p>
                <div className="text-[10px] text-[var(--tsm-on-surface-variant)]/70 mt-1">
                  {fmtDateTime(n.timestamp)}
                </div>
              </div>
            ))}
          </div>
        )}
      </ModalSheet>

      {/* Floating Toast Notification */}
      {toast && (
        <div className="no-print fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-[180] px-4 py-2 rounded-full bg-[#181512] text-[#FBF8F3] text-xs font-semibold shadow-xl border border-[var(--tsm-primary)]/40 flex items-center gap-2 whitespace-nowrap animate-tsm-in">
          <Check className="w-3.5 h-3.5 text-[#F0C252]" />
          <span>{toast}</span>
        </div>
      )}
    </div>
  );
};
