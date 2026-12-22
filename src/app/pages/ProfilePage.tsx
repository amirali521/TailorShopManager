import React, { useEffect, useState } from 'react';
import {
  LogOut,
  Palette,
  Lock,
  Shield,
  Handshake,
  MessageSquare,
  FileJson,
  Wallet,
  Download,
  Upload,
  Cloud,
} from 'lucide-react';
import { writeBatch, doc } from 'firebase/firestore';
import { db } from '../firebase/config';
import { useApp } from '../context/AppContext';
import { saveProfileSettings, setB2bEnabled, signOutAccount } from '../services/authService';
import { leaveHelperMode } from '../services/helperService';
import {
  CompactButton,
  CompactInput,
  CompactTextarea,
} from '../components/CompactUI';
import type { ControlTab } from './AppShell';
import { StaffPage } from './StaffPage';
import { B2bPage } from './B2bPage';
import { ChatsPage } from './ChatsPage';

export const ProfilePage: React.FC<{
  activeControlTab: ControlTab;
  onSelectControlTab: (t: ControlTab) => void;
}> = ({ activeControlTab, onSelectControlTab }) => {
  const {
    user,
    profile,
    isSubUser,
    activeOwnerId,
    ownerShopName,
    ownerPhone,
    ownerAddress,
    helperLink,
    isB2bVisible,
    pinEnabled,
    pinCode,
    configurePin,
    customers,
    templates,
    fields,
    customerMeasurements,
    measurementValues,
    inventory,
    ledgers,
    orders,
    payments,
    employees,
    employeeWork,
    employeePayments,
    showToast,
  } = useApp();

  // Brand Identity state
  const [personalName, setPersonalName] = useState('');
  const [personalPhone, setPersonalPhone] = useState('');
  const [personalAddress, setPersonalAddress] = useState('');
  const [shopName, setShopName] = useState('');
  const [shopPhone, setShopPhone] = useState('');
  const [shopAddress, setShopAddress] = useState('');
  const [savingBrand, setSavingBrand] = useState(false);

  // PIN Locker state
  const [newPin, setNewPin] = useState(pinCode || '');
  const [pinBusy, setPinBusy] = useState(false);

  // JSON Backup state
  const [jsonText, setJsonText] = useState('');
  const [importBusy, setImportBusy] = useState(false);

  useEffect(() => {
    setPersonalName(profile?.personalName || user?.displayName || '');
    setPersonalPhone(profile?.phone || '');
    setPersonalAddress(profile?.address || '');
    setShopName(profile?.shopName || '');
    setShopPhone(profile?.shopPhone || '');
    setShopAddress(profile?.shopAddress || '');
  }, [profile, user]);

  // Ensure activeControlTab is valid for current role
  useEffect(() => {
    if (isSubUser && ['brand', 'staff', 'chat', 'cloud'].includes(activeControlTab)) {
      onSelectControlTab('wage_log');
    } else if (!isSubUser && activeControlTab === 'wage_log') {
      onSelectControlTab('brand');
    } else if (activeControlTab === 'b2b' && !isB2bVisible) {
      onSelectControlTab(isSubUser ? 'wage_log' : 'brand');
    }
  }, [isSubUser, isB2bVisible, activeControlTab, onSelectControlTab]);

  const tabOptions: Array<{ id: ControlTab; label: string; icon: React.ReactNode }> = (() => {
    if (isSubUser) {
      const list: Array<{ id: ControlTab; label: string; icon: React.ReactNode }> = [
        { id: 'wage_log', label: 'Wage Log', icon: <Wallet className="w-3.5 h-3.5" /> },
      ];
      if (isB2bVisible) list.push({ id: 'b2b', label: 'B2B Ledger', icon: <Handshake className="w-3.5 h-3.5" /> });
      list.push(
        { id: 'pin', label: 'PIN Locker', icon: <Lock className="w-3.5 h-3.5" /> },
        { id: 'backup', label: 'JSON Backup', icon: <FileJson className="w-3.5 h-3.5" /> }
      );
      return list;
    }
    const list: Array<{ id: ControlTab; label: string; icon: React.ReactNode }> = [
      { id: 'brand', label: 'Brand Identity', icon: <Palette className="w-3.5 h-3.5" /> },
      { id: 'pin', label: 'PIN Locker', icon: <Lock className="w-3.5 h-3.5" /> },
      { id: 'staff', label: 'Staff Station', icon: <Shield className="w-3.5 h-3.5" /> },
    ];
    if (isB2bVisible) list.push({ id: 'b2b', label: 'B2B Ledger', icon: <Handshake className="w-3.5 h-3.5" /> });
    list.push(
      { id: 'chat', label: 'Chat', icon: <MessageSquare className="w-3.5 h-3.5" /> },
      { id: 'backup', label: 'JSON Backup', icon: <FileJson className="w-3.5 h-3.5" /> }
    );
    return list;
  })();

  const buildBackupJson = () =>
    JSON.stringify(
      {
        version: 1,
        exportedAt: Date.now(),
        ownerId: activeOwnerId,
        shop_profile: {
          name: ownerShopName || '',
          phone: ownerPhone || '',
          address: ownerAddress || '',
        },
        customers,
        sizing_templates: templates,
        measurement_fields: fields,
        customer_measurements: customerMeasurements,
        measurement_values: measurementValues,
        inventory_items: inventory,
        ledger_records: ledgers,
        order_records: orders,
        payment_records: payments,
        employees,
        employee_work_records: employeeWork,
        employee_payment_records: employeePayments,
      },
      null,
      2
    );

  const handleExportFile = () => {
    const data = buildBackupJson();
    const blob = new Blob([data], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `tailorshop-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Backup file exported');
  };

  const handleImportJson = async (raw: string) => {
    if (!raw.trim() || importBusy) return;
    setImportBusy(true);
    try {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      const cols = [
        'customers',
        'sizing_templates',
        'measurement_fields',
        'customer_measurements',
        'measurement_values',
        'inventory_items',
        'ledger_records',
        'order_records',
        'payment_records',
        'employees',
        'employee_work_records',
        'employee_payment_records',
      ];
      let count = 0;
      const batch = writeBatch(db);
      for (const col of cols) {
        const items = parsed[col];
        if (!Array.isArray(items)) continue;
        for (const item of items as Array<{ id?: string }>) {
          if (!item?.id) continue;
          batch.set(
            doc(db, 'users', activeOwnerId, col, item.id),
            { ...item, userId: activeOwnerId, isSynced: true, updatedAt: Date.now() },
            { merge: true }
          );
          count++;
        }
      }
      await batch.commit();

      const sp = parsed.shop_profile as { name?: string; phone?: string; address?: string } | undefined;
      if (sp && typeof sp === 'object' && !isSubUser && user) {
        const importedName = typeof sp.name === 'string' ? sp.name.trim() : '';
        const importedPhone = typeof sp.phone === 'string' ? sp.phone.trim() : '';
        const importedAddress = typeof sp.address === 'string' ? sp.address.trim() : '';
        if (importedName || importedPhone || importedAddress) {
          await saveProfileSettings(user.uid, {
            personalName: profile?.personalName || user.displayName || '',
            ownerName: profile?.ownerName || profile?.personalName || user.displayName || '',
            phone: profile?.phone || '',
            address: profile?.address || '',
            shopName: importedName || profile?.shopName || '',
            shopPhone: importedPhone || profile?.shopPhone || '',
            shopAddress: importedAddress || profile?.shopAddress || '',
            email: user.email || profile?.email || '',
          });
        }
      }

      showToast(`Imported ${count} records`);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Invalid JSON backup');
    } finally {
      setImportBusy(false);
    }
  };

  return (
    <div className="space-y-2 md:space-y-4 animate-tsm-in">
      {/* Mobile-only Control Center Preferences Heading */}
      <div className="md:hidden">
        <h2 className="tsm-font-display text-lg font-bold leading-tight">Control Center Preferences</h2>
        <p className="text-[11px] text-[var(--tsm-on-surface-variant)] leading-tight mt-0.5">
          Configure app locks, branding, staff helpers and backups
        </p>
      </div>

      {/* Connected Account Banner */}
      <div className="rounded-xl md:rounded-2xl bg-[var(--tsm-primary-container)] border border-[var(--tsm-primary)]/30 px-3 md:px-4 py-2 md:py-2.5 flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs md:text-sm font-bold text-[var(--tsm-on-primary-container)] truncate">
            Connected: {profile?.personalName || user?.displayName || user?.email || 'Account'}
          </div>
          <div className="text-[10px] md:text-[11px] font-semibold text-[var(--tsm-primary)] truncate">
            Access: {isSubUser ? `Helper of ${helperLink?.ownerShopName || helperLink?.ownerName || 'Owner'}` : 'Shop Owner (Auto-Synced)'}
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {isSubUser && helperLink && user && (
            <CompactButton
              variant="outlined"
              size="xs"
              onClick={() => void leaveHelperMode(helperLink.ownerId, user.uid).then(() => showToast('Returned to your own shop'))}
            >
              Leave Helper
            </CompactButton>
          )}
          <CompactButton variant="crimson" size="xs" onClick={() => void signOutAccount()}>
            <LogOut className="w-3 h-3" />
            <span>Sign Out</span>
          </CompactButton>
        </div>
      </div>

      {/* Mobile-only Horizontal Sub-Tab Bar (Desktop/Tablet uses persistent sidebar) */}
      <div className="md:hidden flex items-center gap-1.5 overflow-x-auto pb-1">
        {tabOptions.map((t) => {
          const active = activeControlTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => onSelectControlTab(t.id)}
              className={`h-7 px-2.5 rounded-full text-[11px] font-semibold inline-flex items-center gap-1.5 whitespace-nowrap border transition cursor-pointer ${
                active
                  ? 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]'
                  : 'bg-[var(--tsm-surface)] text-[var(--tsm-on-surface-variant)] border-[var(--tsm-outline-variant)]'
              }`}
            >
              {t.icon}
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Tab Content */}
      {activeControlTab === 'brand' && !isSubUser && (
        <div className="space-y-3 md:space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 md:gap-4">
            <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-3.5 md:p-5 space-y-3">
              <div>
                <div className="text-xs md:text-sm font-bold text-[var(--tsm-primary)]">Personal Profile (Proprietor)</div>
                <p className="hidden md:block text-[11px] text-[var(--tsm-on-surface-variant)] mt-0.5">
                  Shown in chat directory and partner invitations.
                </p>
              </div>
              <CompactInput label="Your Name" value={personalName} onChange={(e) => setPersonalName(e.target.value)} />
              <div className="grid sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-2.5">
                <CompactInput label="Personal Phone" value={personalPhone} onChange={(e) => setPersonalPhone(e.target.value)} />
                <CompactInput label="Personal Address" value={personalAddress} onChange={(e) => setPersonalAddress(e.target.value)} />
              </div>
            </div>

            <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-3.5 md:p-5 space-y-3">
              <div>
                <div className="text-xs md:text-sm font-bold text-[var(--tsm-primary)]">Shop Information (Optional)</div>
                <p className="hidden md:block text-[11px] text-[var(--tsm-on-surface-variant)] mt-0.5">
                  Printed on sizing tickets, statements, and B2B receipts.
                </p>
              </div>
              <CompactInput label="Shop Name" value={shopName} onChange={(e) => setShopName(e.target.value)} placeholder="Optional tailoring shop name" />
              <div className="grid sm:grid-cols-2 md:grid-cols-1 lg:grid-cols-2 gap-2.5">
                <CompactInput label="Shop Phone" value={shopPhone} onChange={(e) => setShopPhone(e.target.value)} />
                <CompactInput label="Shop Address" value={shopAddress} onChange={(e) => setShopAddress(e.target.value)} />
              </div>
            </div>
          </div>

          <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
            {/* B2B Material Ledger Toggle Card */}
            <div className="flex-1 rounded-2xl bg-[var(--tsm-b2b-tint)] border border-[var(--tsm-b2b-border)] p-3.5 md:px-4 md:py-3.5 flex items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-[var(--tsm-b2b-teal)]">B2B Material Ledger</div>
                <div className="text-[11px] text-[var(--tsm-on-surface-variant)]">
                  Enable wholesale supplier/buyer billing tab separate from customer ledgers.
                </div>
              </div>
              <input
                type="checkbox"
                checked={Boolean(profile?.b2bEnabled)}
                onChange={(e) => {
                  if (!user) return;
                  void setB2bEnabled(user.uid, e.target.checked, isSubUser).then(() =>
                    showToast(e.target.checked ? 'B2B Ledger enabled' : 'B2B Ledger hidden')
                  );
                }}
                className="w-5 h-5 accent-[var(--tsm-b2b-teal)] cursor-pointer shrink-0"
              />
            </div>

            <CompactButton
              variant="gold"
              size="md"
              className="w-full md:w-auto md:min-w-[200px] md:h-11 md:px-6 shrink-0"
              disabled={savingBrand}
              onClick={async () => {
                if (!user) return;
                setSavingBrand(true);
                try {
                  await saveProfileSettings(user.uid, {
                    personalName,
                    phone: personalPhone,
                    address: personalAddress,
                    shopName,
                    shopPhone,
                    shopAddress,
                    email: user.email || '',
                  });
                  showToast('Profile settings saved');
                } finally {
                  setSavingBrand(false);
                }
              }}
            >
              {savingBrand ? 'Saving...' : 'Save Profile Settings'}
            </CompactButton>
          </div>
        </div>
      )}

      {activeControlTab === 'pin' && (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-start">
          <div className="md:col-span-7 rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4 md:p-5 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-xs md:text-sm font-bold">App PIN Lock &amp; Security</div>
                <div className="text-[11px] text-[var(--tsm-on-surface-variant)]">
                  Protect this browser session with a 4–6 digit PIN.
                </div>
              </div>
              <input
                type="checkbox"
                checked={pinEnabled}
                onChange={(e) => {
                  if (e.target.checked && newPin.trim().length < 4) {
                    showToast('Enter a 4–6 digit PIN first');
                    return;
                  }
                  configurePin(e.target.checked, newPin.trim());
                  showToast(e.target.checked ? 'PIN lock enabled' : 'PIN lock disabled');
                }}
                className="w-5 h-5 accent-[var(--tsm-primary)] cursor-pointer shrink-0"
              />
            </div>
            <CompactInput
              label="PIN Code (4–6 digits)"
              type="password"
              inputMode="numeric"
              maxLength={6}
              value={newPin}
              onChange={(e) => setNewPin(e.target.value.replace(/\D/g, ''))}
              placeholder="1234"
            />
            <CompactButton
              variant="gold"
              size="md"
              disabled={pinBusy || newPin.length < 4}
              onClick={() => {
                setPinBusy(true);
                configurePin(true, newPin);
                showToast('PIN saved and enabled');
                setPinBusy(false);
              }}
            >
              Save PIN
            </CompactButton>
          </div>
          <div className="hidden md:block md:col-span-5 rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-5 space-y-2">
            <div className="text-xs font-bold text-[var(--tsm-primary)]">Device Lock Notes</div>
            <p className="text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed">
              The PIN locker stays local to this browser or tablet so shared counter devices stay protected without affecting cloud sync or helper accounts.
            </p>
          </div>
        </div>
      )}

      {activeControlTab === 'staff' && !isSubUser && <StaffPage />}
      {activeControlTab === 'wage_log' && isSubUser && <StaffPage helperMode />}
      {activeControlTab === 'b2b' && isB2bVisible && <B2bPage />}
      {activeControlTab === 'chat' && !isSubUser && <ChatsPage />}

      {activeControlTab === 'backup' && (
        <div className="grid grid-cols-1 md:grid-cols-[300px_1fr] gap-4 items-start">
          <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4 md:p-5 space-y-3">
            <div>
              <div className="text-xs md:text-sm font-bold">Unified JSON Portability</div>
              <div className="text-[11px] text-[var(--tsm-on-surface-variant)] mt-1 leading-relaxed">
                Export or restore your customers, measurements, templates, inventory, ledgers, and staff records.
              </div>
            </div>

            <div className="flex flex-wrap md:flex-col gap-2">
              <CompactButton variant="gold" size="md" className="md:w-full" onClick={handleExportFile}>
                <Download className="w-3.5 h-3.5" />
                <span>Export File</span>
              </CompactButton>
              <label className="inline-flex items-center justify-center gap-1.5 h-8 md:h-9 md:w-full px-3 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs font-semibold cursor-pointer hover:bg-[var(--tsm-surface-variant)] transition">
                <Upload className="w-3.5 h-3.5" />
                <span>Import File</span>
                <input
                  type="file"
                  accept="application/json"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = () => {
                      const txt = String(reader.result || '');
                      setJsonText(txt);
                      void handleImportJson(txt);
                    };
                    reader.readAsText(file);
                  }}
                />
              </label>
              <CompactButton variant="outlined" size="md" className="md:w-full" onClick={() => setJsonText(buildBackupJson())}>
                Load Current
              </CompactButton>
            </div>
          </div>

          <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4 md:p-5 space-y-3">
            <CompactTextarea
              label="Backup JSON Payload"
              rows={9}
              value={jsonText}
              onChange={(e) => setJsonText(e.target.value)}
              placeholder="Paste exported JSON backup code here..."
              className="font-mono text-[11px]"
            />

            <div className="flex md:justify-end">
              <CompactButton
                variant="emerald"
                size="md"
                disabled={!jsonText.trim() || importBusy}
                onClick={() => void handleImportJson(jsonText)}
              >
                {importBusy ? 'Saving...' : 'Import Code'}
              </CompactButton>
            </div>
          </div>
        </div>
      )}

      {activeControlTab === 'cloud' && (
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-6 md:p-10 text-center space-y-2 max-w-xl">
          <Cloud className="w-9 h-9 text-[var(--tsm-primary)] mx-auto" />
          <div className="text-sm font-bold">Cloud Backup &amp; Live Sync</div>
          <p className="text-xs text-[var(--tsm-on-surface-variant)]">
            Your workspace is automatically synced with your Google account.
          </p>
        </div>
      )}
    </div>
  );
};
