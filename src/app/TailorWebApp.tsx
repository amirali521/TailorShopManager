import React, { useState } from 'react';
import { AppProvider, useApp } from './context/AppContext';
import { AuthGate } from './pages/AuthGate';
import { AppShell, type ControlTab, type MainTab } from './pages/AppShell';
import { CustomersPage } from './pages/CustomersPage';
import { InventoryPage } from './pages/InventoryPage';
import { TemplatesPage } from './pages/TemplatesPage';
import { ProfilePage } from './pages/ProfilePage';
import { ConfirmDialog } from './components/CompactUI';
import { requestAccountDeletion, signOutAccount } from './services/authService';

const TailorWebAppInner: React.FC = () => {
  const {
    authReady,
    user,
    isSubUser,
    isB2bVisible,
    setPendingOpenCustomerLedger,
    setPendingB2bPartner,
    showToast,
  } = useApp();
  const [activeTab, setActiveTab] = useState<MainTab>('customers');
  const [activeControlTab, setActiveControlTab] = useState<ControlTab>('brand');
  const [showDeleteAccount, setShowDeleteAccount] = useState(false);
  const [delBusy, setDelBusy] = useState(false);

  if (!authReady) {
    return (
      <div className="tsm-app min-h-screen flex items-center justify-center bg-[var(--tsm-bg)] text-[var(--tsm-on-surface)]">
        <div className="text-center space-y-2">
          <div className="w-8 h-8 rounded-full border-2 border-[var(--tsm-primary)] border-t-transparent animate-spin mx-auto" />
          <p className="text-xs font-semibold text-[var(--tsm-on-surface-variant)]">
            Loading Tailor Workspace...
          </p>
        </div>
      </div>
    );
  }

  if (!user) {
    return <AuthGate />;
  }

  return (
    <AppShell
      activeTab={activeTab}
      onSelectTab={setActiveTab}
      activeControlTab={activeControlTab}
      onSelectControlTab={setActiveControlTab}
      onOpenDeleteAccount={() => setShowDeleteAccount(true)}
    >
      {activeTab === 'customers' && <CustomersPage />}
      {activeTab === 'inventory' && (
        <InventoryPage
          onOpenCustomerLedger={(customerId) => {
            setPendingOpenCustomerLedger(customerId);
            setActiveTab('customers');
          }}
          onOpenB2bPartnerLedger={(partnerId, partnerName) => {
            if (!isB2bVisible) {
              showToast('B2B Ledger tab is unavailable');
              return;
            }
            setPendingB2bPartner({ id: partnerId, name: partnerName, isReadOnlyBuyer: false });
            setActiveControlTab('b2b');
            setActiveTab('profile');
          }}
        />
      )}
      {activeTab === 'templates' && <TemplatesPage />}
      {activeTab === 'profile' && (
        <ProfilePage
          activeControlTab={activeControlTab}
          onSelectControlTab={setActiveControlTab}
        />
      )}

      <ConfirmDialog
        open={showDeleteAccount && !isSubUser}
        title="Delete Account"
        message="This places a 30-day recovery lock on your account before permanent wipe. Are you sure you want to continue?"
        confirmLabel="Request Deletion"
        tone="crimson"
        busy={delBusy}
        onCancel={() => setShowDeleteAccount(false)}
        onConfirm={async () => {
          setDelBusy(true);
          try {
            await requestAccountDeletion(user.uid);
            showToast('Deletion request recorded');
            setShowDeleteAccount(false);
            await signOutAccount();
          } catch (e) {
            showToast(e instanceof Error ? e.message : 'Unable to request deletion');
          } finally {
            setDelBusy(false);
          }
        }}
      />
    </AppShell>
  );
};

export const TailorWebApp: React.FC = () => (
  <AppProvider>
    <TailorWebAppInner />
  </AppProvider>
);

export default TailorWebApp;
