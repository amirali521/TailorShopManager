import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  Handshake,
  Plus,
  Pencil,
  Trash2,
  Receipt,
  Share2,
  Package,
  FileText,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fmtDayMonth,
  fmtShortDate,
  formatCompactAmount,
  formatPlainQty,
  getPeriodBounds,
  shareText,
  type PeriodFilter,
} from '../firebase/format';
import {
  cancelB2bInvite,
  computeB2bRunningBalances,
  deleteB2bCatalogItem,
  deleteB2bEntry,
  deleteCustomBuyer,
  loadStarterCatalogItems,
  saveB2bCatalogItem,
  saveB2bOrderEntry,
  saveB2bPaymentEntry,
  saveCustomBuyer,
} from '../services/b2bService';
import { fetchPartnerProfile, setB2bEnabled } from '../services/authService';
import type {
  B2bCatalogItem,
  B2bCustomBuyer,
  B2bLedgerEntry,
  B2bLineItem,
  B2bPartnerProfile,
} from '../types/models';
import {
  b2bPartnerIdFor,
  b2bPartnerNameFor,
  getB2bSummaryText,
  isCustomB2bBuyerId,
} from '../types/models';
import {
  CompactButton,
  CompactInput,
  ConfirmDialog,
  EmptyState,
  FilterPill24,
  ModalSheet,
} from '../components/CompactUI';
import { ReceiptModal, type ReceiptPayload } from '../components/ReceiptModal';

export const B2bPage: React.FC = () => {
  const {
    user,
    profile,
    activeOwnerId,
    ownerShopName,
    ownerDisplayName,
    isSubUser,
    b2bPermission,
    b2bLinks,
    b2bCatalog,
    b2bCustomBuyers,
    b2bInvitesSent,
    sellerEntries,
    buyerEntries,
    inventory,
    pendingB2bPartner,
    setPendingB2bPartner,
    showToast,
  } = useApp();

  const [tab, setTab] = useState<'partners' | 'items' | 'purchases'>('partners');
  const [selectedPartner, setSelectedPartner] = useState<{
    id: string;
    name: string;
    isReadOnlyBuyer: boolean;
  } | null>(null);
  const [period, setPeriod] = useState<PeriodFilter>('ALL');
  const [rangeStart, setRangeStart] = useState('');
  const [rangeEnd, setRangeEnd] = useState('');

  // Supply modal state
  const [supplyOpen, setSupplyOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<B2bLedgerEntry | null>(null);
  const [sItems, setSItems] = useState<B2bLineItem[]>([]);
  const [sPayMode, setSPayMode] = useState<'FULL' | 'PARTIAL' | 'PENDING'>('PENDING');
  const [sPaid, setSPaid] = useState('');
  const [sNote, setSNote] = useState('');
  const [sDate, setSDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [sCustomName, setSCustomName] = useState('');
  const [sCustomPrice, setSCustomPrice] = useState('');
  const [sCustomSave, setSCustomSave] = useState(false);
  const [showInvPicker, setShowInvPicker] = useState(false);
  const [sBusy, setSBusy] = useState(false);

  // Payment modal state
  const [payOpen, setPayOpen] = useState(false);
  const [pAmt, setPAmt] = useState('');
  const [pNote, setPNote] = useState('');
  const [pDate, setPDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pBusy, setPBusy] = useState(false);

  // Catalog modal
  const [catModal, setCatModal] = useState<{ open: boolean; editing: B2bCatalogItem | null }>({ open: false, editing: null });
  const [catName, setCatName] = useState('');
  const [catPrice, setCatPrice] = useState('');
  const [catBusy, setCatBusy] = useState(false);

  const [delEntry, setDelEntry] = useState<B2bLedgerEntry | null>(null);
  const [delBusy, setDelBusy] = useState(false);
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);

  // Private custom buyer modal state
  const [buyerModal, setBuyerModal] = useState<{ open: boolean; editing: B2bCustomBuyer | null }>({
    open: false,
    editing: null,
  });
  const [buyerName, setBuyerName] = useState('');
  const [buyerPhone, setBuyerPhone] = useState('');
  const [buyerBusy, setBuyerBusy] = useState(false);
  const [delBuyer, setDelBuyer] = useState<B2bCustomBuyer | null>(null);
  const [delBuyerBusy, setDelBuyerBusy] = useState(false);

  const canAdd = !isSubUser || b2bPermission === 'ADD_ONLY' || b2bPermission === 'ADD_AND_EDIT';
  const canEdit = !isSubUser || b2bPermission === 'ADD_AND_EDIT';

  const customBuyersById = useMemo(() => {
    const map = new Map<string, B2bCustomBuyer>();
    b2bCustomBuyers.forEach((b) => map.set(b.id, b));
    return map;
  }, [b2bCustomBuyers]);

  // Honor cross-tab deep-link from Inventory -> Record
  React.useEffect(() => {
    if (pendingB2bPartner) {
      setSelectedPartner(pendingB2bPartner);
      setPendingB2bPartner(null);
    }
  }, [pendingB2bPartner, setPendingB2bPartner]);

  const mergedPartners = useMemo(() => {
    const map = new Map<string, { id: string; name: string; isCustom: boolean; phone: string }>();
    b2bLinks.forEach((link) => {
      const pId = b2bPartnerIdFor(link, activeOwnerId).trim();
      const pName = b2bPartnerNameFor(link, activeOwnerId).trim();
      if (pId && pId !== activeOwnerId) {
        map.set(pId, { id: pId, name: pName || 'Partner Shop', isCustom: false, phone: '' });
      }
    });
    b2bCustomBuyers.forEach((buyer) => {
      const bId = buyer.id.trim();
      if (bId && bId !== activeOwnerId) {
        map.set(bId, {
          id: bId,
          name: buyer.name.trim() || 'Private Buyer',
          isCustom: true,
          phone: buyer.phone || '',
        });
      }
    });
    sellerEntries.forEach((entry) => {
      const pId = (entry.buyerId || '').trim();
      if (pId && pId !== activeOwnerId && !map.has(pId)) {
        map.set(pId, {
          id: pId,
          name: (entry.buyerName || '').trim() || 'Partner Shop',
          isCustom: isCustomB2bBuyerId(pId),
          phone: '',
        });
      }
    });
    return Array.from(map.values());
  }, [b2bLinks, b2bCustomBuyers, sellerEntries, activeOwnerId]);

  const openAddBuyer = () => {
    setBuyerName('');
    setBuyerPhone('');
    setBuyerModal({ open: true, editing: null });
  };

  const openEditBuyer = (buyer: B2bCustomBuyer) => {
    setBuyerName(buyer.name);
    setBuyerPhone(buyer.phone || '');
    setBuyerModal({ open: true, editing: buyer });
  };

  const handleSaveBuyer = async () => {
    if (!buyerName.trim() || buyerBusy) return;
    setBuyerBusy(true);
    try {
      const saved = await saveCustomBuyer({
        ownerId: activeOwnerId,
        name: buyerName,
        phone: buyerPhone,
        existing: buyerModal.editing,
        isSubUser,
        b2bPermission,
        isB2bCurrentlyEnabled: Boolean(profile?.b2bEnabled),
      });
      if (saved && buyerModal.editing && selectedPartner?.id === saved.id) {
        setSelectedPartner({ id: saved.id, name: saved.name, isReadOnlyBuyer: false });
      }
      showToast(buyerModal.editing ? 'Private buyer updated' : 'Private buyer added');
      setBuyerModal({ open: false, editing: null });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save buyer');
    } finally {
      setBuyerBusy(false);
    }
  };

  const renderBuyerModals = () => {
    const delEntryCount = delBuyer ? sellerEntries.filter((e) => e.buyerId === delBuyer.id).length : 0;
    return (
      <>
        <ModalSheet
          open={buyerModal.open}
          onClose={() => !buyerBusy && setBuyerModal({ open: false, editing: null })}
          title={buyerModal.editing ? 'Edit Private B2B Buyer' : 'Add Private B2B Buyer'}
          subtitle="No invite needed. Visible only to you and your B2B helpers."
          maxWidth="max-w-sm"
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setBuyerModal({ open: false, editing: null })} disabled={buyerBusy}>
                Cancel
              </CompactButton>
              <CompactButton variant="teal" disabled={!buyerName.trim() || buyerBusy} onClick={() => void handleSaveBuyer()}>
                {buyerBusy ? 'Saving...' : 'Save Buyer'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-3">
            <CompactInput label="Buyer or Shop Name" value={buyerName} onChange={(e) => setBuyerName(e.target.value)} placeholder="e.g., Ali Fabrics" />
            <CompactInput label="Phone Number (optional)" value={buyerPhone} onChange={(e) => setBuyerPhone(e.target.value)} placeholder="e.g., 03001234567" />
          </div>
        </ModalSheet>

        <ConfirmDialog
          open={Boolean(delBuyer)}
          title="Delete Buyer?"
          message={
            delBuyer
              ? delEntryCount > 0
                ? `Delete ${delBuyer.name} and all ${delEntryCount} private B2B entr${delEntryCount === 1 ? 'y' : 'ies'} linked to them? Linked inventory stock will be restored.`
                : `Delete private buyer ${delBuyer.name}?`
              : ''
          }
          confirmLabel="Delete"
          busy={delBuyerBusy}
          onCancel={() => setDelBuyer(null)}
          onConfirm={async () => {
            if (!delBuyer) return;
            setDelBuyerBusy(true);
            try {
              await deleteCustomBuyer({
                ownerId: activeOwnerId,
                buyerId: delBuyer.id,
                deleteEntries: delEntryCount > 0,
                isSubUser,
                b2bPermission,
                inventoryItems: inventory,
              });
              if (selectedPartner?.id === delBuyer.id) setSelectedPartner(null);
              showToast('Buyer deleted');
              setDelBuyer(null);
            } catch (e) {
              showToast(e instanceof Error ? e.message : 'Failed to delete buyer');
            } finally {
              setDelBuyerBusy(false);
            }
          }}
        />
      </>
    );
  };

  // Pending sent invites (owner only)
  const pendingSentInvites = useMemo(
    () => (isSubUser ? [] : b2bInvitesSent.filter((i) => i.status === 'PENDING')),
    [isSubUser, b2bInvitesSent]
  );

  // Buyer purchase groups by sellerId (owners only)
  const buyerGroups = useMemo(() => {
    if (isSubUser) return [];
    const map = new Map<string, { sellerId: string; sellerName: string; entries: B2bLedgerEntry[] }>();
    buyerEntries.forEach((e) => {
      const cur = map.get(e.sellerId) || { sellerId: e.sellerId, sellerName: e.sellerName || 'Supplier Shop', entries: [] };
      cur.entries.push(e);
      map.set(e.sellerId, cur);
    });
    return Array.from(map.values());
  }, [isSubUser, buyerEntries]);

  const openReceiptFor = async (mode: 'STATEMENT' | 'SINGLE', entry?: B2bLedgerEntry) => {
    if (!selectedPartner) return;
    const sellerUid = selectedPartner.isReadOnlyBuyer ? selectedPartner.id : activeOwnerId;
    const buyerUid = selectedPartner.isReadOnlyBuyer ? (user?.uid || activeOwnerId) : selectedPartner.id;

    const resolveProfile = async (uid: string, fallback: string): Promise<B2bPartnerProfile> => {
      if (isCustomB2bBuyerId(uid)) {
        const custom = customBuyersById.get(uid);
        return {
          uid,
          shopName: custom?.name || fallback,
          proprietorName: '',
          phone: custom?.phone || '',
          address: '',
        };
      }
      return fetchPartnerProfile(uid, fallback);
    };

    const [sellerProfile, buyerProfile]: [B2bPartnerProfile, B2bPartnerProfile] = await Promise.all([
      resolveProfile(sellerUid, selectedPartner.isReadOnlyBuyer ? selectedPartner.name : ownerShopName),
      resolveProfile(buyerUid, selectedPartner.isReadOnlyBuyer ? ownerShopName : selectedPartner.name),
    ]);

    if (mode === 'SINGLE' && entry) {
      setReceipt({ kind: 'B2B_SINGLE', sellerProfile, buyerProfile, entry });
      return;
    }

    const bounds = getPeriodBounds(
      period,
      rangeStart ? new Date(rangeStart).getTime() : null,
      rangeEnd ? new Date(rangeEnd).getTime() : null
    );
    const pool = (selectedPartner.isReadOnlyBuyer ? buyerEntries : sellerEntries).filter((e) =>
      selectedPartner.isReadOnlyBuyer ? e.sellerId === selectedPartner.id : e.buyerId === selectedPartner.id
    );
    const filtered = pool
      .filter((e) => {
        if (bounds.start !== null && e.createdAt < bounds.start) return false;
        if (bounds.end !== null && e.createdAt > bounds.end) return false;
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);

    const totalSupplied = filtered.filter((e) => e.entryType === 'ORDER').reduce((s, e) => s + e.totalAmount, 0);
    const totalPaid = filtered.reduce((s, e) => s + e.paidAmount, 0);
    const balanceDue = Math.max(0, filtered.reduce((s, e) => s + e.balanceDelta, 0));

    setReceipt({
      kind: 'B2B_STATEMENT',
      sellerProfile,
      buyerProfile,
      isBuyerView: selectedPartner.isReadOnlyBuyer,
      periodLabel: bounds.label,
      entries: filtered,
      totalSupplied,
      totalPaid,
      balanceDue,
    });
  };

  // ==================== PARTNER DETAIL VIEW ====================
  if (selectedPartner) {
    const allPartnerEntries = (selectedPartner.isReadOnlyBuyer ? buyerEntries : sellerEntries).filter((e) =>
      selectedPartner.isReadOnlyBuyer ? e.sellerId === selectedPartner.id : e.buyerId === selectedPartner.id
    );
    // Running balance computed over ALL entries chronologically BEFORE filtering
    const runningMap = computeB2bRunningBalances(allPartnerEntries);

    const bounds = getPeriodBounds(
      period,
      rangeStart ? new Date(rangeStart).getTime() : null,
      rangeEnd ? new Date(rangeEnd).getTime() : null
    );
    const filtered = allPartnerEntries
      .filter((e) => {
        if (bounds.start !== null && e.createdAt < bounds.start) return false;
        if (bounds.end !== null && e.createdAt > bounds.end) return false;
        return true;
      })
      .sort((a, b) => b.createdAt - a.createdAt);

    const totalSupplied = filtered.filter((e) => e.entryType === 'ORDER').reduce((s, e) => s + e.totalAmount, 0);
    const totalPaid = filtered.reduce((s, e) => s + e.paidAmount, 0);
    const balanceDue = Math.max(0, filtered.reduce((s, e) => s + e.balanceDelta, 0));

    const supplyTotal = sItems.reduce((s, i) => s + i.total, 0);
    const effectiveSupplyPaid =
      sPayMode === 'FULL' ? supplyTotal : sPayMode === 'PENDING' ? 0 : Math.min(supplyTotal, Math.max(0, Number(sPaid) || 0));

    const isCustomBuyer = !selectedPartner.isReadOnlyBuyer && isCustomB2bBuyerId(selectedPartner.id);
    const customBuyerObj = customBuyersById.get(selectedPartner.id);
    const displayPartnerName = isCustomBuyer && customBuyerObj ? customBuyerObj.name : selectedPartner.name;

    return (
      <div className="space-y-2.5 animate-tsm-in">
        {/* Teal Header + Statement */}
        <div className="rounded-xl bg-[var(--tsm-b2b-tint)] border border-[var(--tsm-b2b-border)] px-3 py-2 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setSelectedPartner(null)}
              className="w-7 h-7 rounded-full bg-[var(--tsm-surface)] flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4 text-[var(--tsm-b2b-teal)]" />
            </button>
            <div className="min-w-0">
              <div className="tsm-font-display text-sm font-bold truncate text-[var(--tsm-on-surface)]">
                {displayPartnerName}
              </div>
              <div className="text-[10px] text-[var(--tsm-b2b-teal)] font-medium truncate">
                {selectedPartner.isReadOnlyBuyer
                  ? 'Purchase History (Read-Only)'
                  : isCustomBuyer && customBuyerObj?.phone
                  ? `Private Buyer • ${customBuyerObj.phone}`
                  : isCustomBuyer
                  ? 'Private Buyer (Only visible to you)'
                  : 'B2B Customer Account'}
              </div>
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {isCustomBuyer && canEdit && (
              <>
                <button
                  type="button"
                  onClick={() =>
                    openEditBuyer(
                      customBuyerObj || {
                        id: selectedPartner.id,
                        ownerId: activeOwnerId,
                        name: displayPartnerName,
                        phone: '',
                        createdAt: 0,
                        updatedAt: 0,
                      }
                    )
                  }
                  aria-label="Edit private buyer"
                  className="w-7 h-7 rounded-lg bg-[var(--tsm-surface)] text-[var(--tsm-b2b-teal)] flex items-center justify-center cursor-pointer"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDelBuyer(
                      customBuyerObj || {
                        id: selectedPartner.id,
                        ownerId: activeOwnerId,
                        name: displayPartnerName,
                        phone: '',
                        createdAt: 0,
                        updatedAt: 0,
                      }
                    )
                  }
                  aria-label="Delete private buyer"
                  className="w-7 h-7 rounded-lg bg-[var(--tsm-error-container)] text-[var(--tsm-error)] flex items-center justify-center cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <CompactButton variant="teal" size="xs" onClick={() => void openReceiptFor('STATEMENT')}>
              <FileText className="w-3 h-3" />
              <span>Statement</span>
            </CompactButton>
          </div>
        </div>

        {/* Slim 3-Column Summary Strip (ZERO P&L, ZERO currency signs) */}
        <div className="grid grid-cols-3 gap-1.5 md:gap-3.5 text-center md:text-left">
          <div className="rounded-lg md:rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] py-1.5 px-1 md:p-4">
            <div className="text-[9px] md:text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">
              {selectedPartner.isReadOnlyBuyer ? 'Bought' : 'Supplied'}
            </div>
            <div className="tsm-font-display text-sm md:text-2xl font-bold leading-tight tabular-nums md:mt-1">{formatCompactAmount(totalSupplied)}</div>
          </div>
          <div className="rounded-lg md:rounded-2xl bg-[var(--tsm-b2b-tint)] border border-[var(--tsm-b2b-border)] py-1.5 px-1 md:p-4">
            <div className="text-[9px] md:text-[10px] font-bold uppercase text-[var(--tsm-b2b-teal)]">Paid</div>
            <div className="tsm-font-display text-sm md:text-2xl font-bold leading-tight text-[var(--tsm-b2b-teal)] tabular-nums md:mt-1">
              {formatCompactAmount(totalPaid)}
            </div>
          </div>
          <div
            className={`rounded-lg md:rounded-2xl border py-1.5 px-1 md:p-4 ${
              balanceDue > 0
                ? 'bg-[var(--tsm-error-container)] border-[var(--tsm-error)]/30 text-[var(--tsm-error)]'
                : 'bg-[var(--tsm-b2b-tint)] border-[var(--tsm-b2b-border)] text-[var(--tsm-b2b-teal)]'
            }`}
          >
            <div className="text-[9px] md:text-[10px] font-bold uppercase">
              {selectedPartner.isReadOnlyBuyer ? 'To Pay' : 'Balance Due'}
            </div>
            <div className="tsm-font-display text-sm md:text-2xl font-bold leading-tight tabular-nums md:mt-1">{formatCompactAmount(balanceDue)}</div>
          </div>
        </div>

        {/* Actions + Period Filter Row on md+ */}
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-2 md:gap-3">
          {!selectedPartner.isReadOnlyBuyer && canAdd && (
            <div className="grid grid-cols-2 md:flex md:items-center gap-2">
              <CompactButton
                variant="teal"
                size="md"
                onClick={() => {
                  setEditingEntry(null);
                  setSItems([]);
                  setSPayMode('PENDING');
                  setSPaid('');
                  setSNote('');
                  setSDate(new Date().toISOString().slice(0, 10));
                  setSupplyOpen(true);
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Supply</span>
              </CompactButton>
              <CompactButton
                variant="outlined"
                size="md"
                className="border-[var(--tsm-b2b-teal)]/50 text-[var(--tsm-b2b-teal)]"
                onClick={() => {
                  setEditingEntry(null);
                  setPAmt('');
                  setPNote('');
                  setPDate(new Date().toISOString().slice(0, 10));
                  setPayOpen(true);
                }}
              >
                Payment
              </CompactButton>
            </div>
          )}

          {/* Period Filter Chips */}
          <div className="flex items-center gap-1 overflow-x-auto pb-0.5">
            {([
              ['ALL', 'All'],
              ['WEEKLY', 'Weekly'],
              ['MONTHLY', 'Monthly'],
              ['RANGE', period === 'RANGE' && rangeStart && rangeEnd ? `${fmtDayMonth(new Date(rangeStart).getTime())} - ${fmtDayMonth(new Date(rangeEnd).getTime())}` : 'Date Range'],
            ] as Array<[PeriodFilter, string]>).map(([k, lbl]) => (
              <FilterPill24 key={k} active={period === k} label={lbl} tone="teal" onClick={() => setPeriod(k)} />
            ))}
          </div>
        </div>

        {period === 'RANGE' && (
          <div className="grid grid-cols-2 md:max-w-sm gap-1.5">
            <input
              type="date"
              value={rangeStart}
              onChange={(e) => setRangeStart(e.target.value)}
              className="h-8 px-2 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs"
            />
            <input
              type="date"
              value={rangeEnd}
              onChange={(e) => setRangeEnd(e.target.value)}
              className="h-8 px-2 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs"
            />
          </div>
        )}

        <div className="text-[11px] font-bold text-[var(--tsm-on-surface-variant)]">
          History ({filtered.length}) • {bounds.label}
        </div>

        {/* Tight Narrow History Cards with Inline Receipt */}
        {filtered.length === 0 ? (
          <EmptyState
            icon={<Handshake className="w-5 h-5" />}
            title="No Entries"
            subtitle={
              period === 'ALL'
                ? selectedPartner.isReadOnlyBuyer
                  ? 'No bills recorded from this supplier yet.'
                  : 'No entries yet. Tap Add Supply to start.'
                : `No entries found in ${bounds.label}.`
            }
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 md:gap-2.5">
            {filtered.map((entry) => {
              const badgeCls =
                entry.paymentStatus === 'FULL' || entry.paymentStatus === 'PAYMENT'
                  ? 'bg-[var(--tsm-b2b-tint)] text-[var(--tsm-b2b-teal)]'
                  : entry.paymentStatus === 'PARTIAL'
                  ? 'bg-[var(--tsm-amber-tint)] text-[var(--tsm-pending-amber)]'
                  : 'bg-[var(--tsm-error-container)] text-[var(--tsm-error)]';
              const runBal = runningMap[entry.id] ?? 0;

              return (
                <div
                  key={entry.id}
                  className="rounded-xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] px-2.5 py-2 space-y-1"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${badgeCls}`}>
                          {entry.paymentStatus}
                        </span>
                        <span className="text-[10px] text-[var(--tsm-on-surface-variant)]">
                          {fmtShortDate(entry.createdAt)}
                        </span>
                      </div>
                      <div className="text-[11px] font-semibold mt-0.5 leading-snug" dir="auto">
                        {getB2bSummaryText(entry)}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <div className="text-xs font-bold">
                        {entry.entryType === 'PAYMENT'
                          ? formatCompactAmount(entry.paidAmount)
                          : formatCompactAmount(entry.totalAmount)}
                      </div>
                      {entry.entryType === 'ORDER' && entry.paidAmount > 0 && (
                        <div className="text-[9px] font-semibold text-[var(--tsm-b2b-teal)]">
                          Paid: {formatCompactAmount(entry.paidAmount)}
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[var(--tsm-outline-variant)]/60">
                    <span className="text-[9px] text-[var(--tsm-on-surface-variant)] truncate">
                      By {entry.createdByName || 'Owner'} • Bal: {formatCompactAmount(Math.max(0, runBal))}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void openReceiptFor('SINGLE', entry)}
                        className="h-5 px-1.5 rounded bg-[var(--tsm-b2b-tint)] text-[var(--tsm-b2b-teal)] text-[10px] font-bold inline-flex items-center gap-0.5 cursor-pointer"
                      >
                        <Receipt className="w-2.5 h-2.5" />
                        <span>Receipt</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          const txt =
                            entry.entryType === 'PAYMENT'
                              ? `B2B Payment • ${fmtShortDate(entry.createdAt)}\nFrom: ${entry.sellerName}\nTo: ${entry.buyerName}\nPaid: ${formatCompactAmount(entry.paidAmount)}`
                              : `B2B Bill • ${fmtShortDate(entry.createdAt)}\n${getB2bSummaryText(entry)}\nTotal: ${formatCompactAmount(entry.totalAmount)} | Paid: ${formatCompactAmount(entry.paidAmount)}`;
                          void shareText('B2B Bill', txt).then(() => showToast('Shared / copied'));
                        }}
                        className="w-5 h-5 rounded bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
                      >
                        <Share2 className="w-2.5 h-2.5" />
                      </button>
                      {!selectedPartner.isReadOnlyBuyer && canEdit && (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingEntry(entry);
                              if (entry.entryType === 'PAYMENT') {
                                setPAmt(String(entry.paidAmount));
                                setPNote(entry.note || '');
                                setPDate(new Date(entry.createdAt).toISOString().slice(0, 10));
                                setPayOpen(true);
                              } else {
                                setSItems(entry.items || []);
                                setSPayMode(entry.paymentStatus === 'FULL' ? 'FULL' : entry.paymentStatus === 'PARTIAL' ? 'PARTIAL' : 'PENDING');
                                setSPaid(String(entry.paidAmount || ''));
                                setSNote(entry.note || '');
                                setSDate(new Date(entry.createdAt).toISOString().slice(0, 10));
                                setSupplyOpen(true);
                              }
                            }}
                            className="w-5 h-5 rounded bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-2.5 h-2.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDelEntry(entry)}
                            className="w-5 h-5 rounded bg-[var(--tsm-error-container)] text-[var(--tsm-error)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-2.5 h-2.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* New / Edit B2B Supply Entry Modal (ZERO P&L shown!) */}
        <ModalSheet
          open={supplyOpen}
          onClose={() => !sBusy && setSupplyOpen(false)}
          title={editingEntry ? 'Edit B2B Supply Entry' : 'New B2B Supply Entry'}
          subtitle={selectedPartner.name}
          maxWidth="max-w-md"
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setSupplyOpen(false)} disabled={sBusy}>
                Cancel
              </CompactButton>
              <CompactButton
                variant="teal"
                disabled={sItems.length === 0 || sBusy}
                onClick={async () => {
                  setSBusy(true);
                  try {
                    await saveB2bOrderEntry({
                      existingEntry: editingEntry,
                      sellerId: activeOwnerId,
                      sellerName: ownerShopName,
                      buyerId: selectedPartner.id,
                      buyerName: displayPartnerName,
                      items: sItems,
                      paidAmount: effectiveSupplyPaid,
                      note: sNote,
                      createdAt: sDate ? new Date(sDate).getTime() : Date.now(),
                      createdByUid: user?.uid || activeOwnerId,
                      createdByName: ownerDisplayName || user?.displayName || 'Owner',
                      isSubUser,
                      b2bPermission,
                      inventoryItems: inventory,
                    });
                    showToast(editingEntry ? 'Bill updated' : 'Supply bill saved');
                    setSupplyOpen(false);
                  } catch (e) {
                    showToast(e instanceof Error ? e.message : 'Failed to save bill');
                  } finally {
                    setSBusy(false);
                  }
                }}
              >
                {sBusy ? 'Saving...' : 'Save Bill'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-2.5">
            {/* Quick Add Catalog Chips */}
            {b2bCatalog.length > 0 && (
              <div>
                <div className="text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)] mb-1">
                  Quick Add Item
                </div>
                <div className="flex flex-wrap gap-1">
                  {b2bCatalog.map((ci) => (
                    <button
                      key={ci.id}
                      type="button"
                      onClick={() =>
                        setSItems((prev) => [
                          ...prev,
                          { name: ci.name, quantity: 1, unitPrice: ci.defaultPrice, total: ci.defaultPrice },
                        ])
                      }
                      className="h-6 px-2 rounded-full bg-[var(--tsm-b2b-tint)] text-[var(--tsm-b2b-teal)] border border-[var(--tsm-b2b-border)] text-[10px] font-semibold cursor-pointer"
                    >
                      + {ci.name} ({ci.defaultPrice})
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* From Inventory Stock Chip */}
            <button
              type="button"
              onClick={() => setShowInvPicker((v) => !v)}
              className="h-7 px-2.5 rounded-full border border-[var(--tsm-tertiary)]/40 bg-[var(--tsm-tertiary-container)]/50 text-[var(--tsm-tertiary)] text-[10px] font-bold inline-flex items-center gap-1 cursor-pointer"
            >
              <Package className="w-3 h-3" />
              <span>From Inventory Stock</span>
            </button>

            {showInvPicker && (
              <div className="rounded-xl border border-[var(--tsm-outline-variant)] bg-[var(--tsm-bg)] p-2 space-y-1 max-h-36 overflow-y-auto">
                {inventory.map((inv) => (
                  <button
                    key={inv.id}
                    type="button"
                    onClick={() => {
                      setSItems((prev) => [
                        ...prev,
                        {
                          name: inv.name,
                          quantity: 1,
                          unitPrice: inv.sellingPrice,
                          total: inv.sellingPrice,
                          inventoryItemId: inv.id,
                          costPrice: inv.purchasePrice,
                        },
                      ]);
                      setShowInvPicker(false);
                    }}
                    className="w-full text-left rounded-lg bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] px-2.5 py-1.5 flex items-center justify-between text-xs cursor-pointer"
                  >
                    <span className="font-semibold truncate">{inv.name}</span>
                    <span className="text-[10px] text-[var(--tsm-on-surface-variant)]">
                      Stock: {inv.stockQuantity} • {inv.sellingPrice}
                    </span>
                  </button>
                ))}
              </div>
            )}

            {/* Add Custom Item */}
            <div className="rounded-xl bg-[var(--tsm-bg)] border border-[var(--tsm-outline-variant)] p-2 space-y-1.5">
              <div className="grid grid-cols-3 gap-1.5">
                <div className="col-span-2">
                  <CompactInput placeholder="Custom item name" value={sCustomName} onChange={(e) => setSCustomName(e.target.value)} />
                </div>
                <CompactInput type="number" placeholder="Rate" value={sCustomPrice} onChange={(e) => setSCustomPrice(e.target.value)} />
              </div>
              <div className="flex items-center justify-between">
                <label className="inline-flex items-center gap-1.5 text-[10px] font-semibold cursor-pointer">
                  <input type="checkbox" checked={sCustomSave} onChange={(e) => setSCustomSave(e.target.checked)} className="accent-[var(--tsm-b2b-teal)]" />
                  <span>Save to list</span>
                </label>
                <CompactButton
                  variant="teal"
                  size="xs"
                  onClick={async () => {
                    if (!sCustomName.trim()) return;
                    const price = Math.max(0, Number(sCustomPrice) || 0);
                    setSItems((prev) => [
                      ...prev,
                      { name: sCustomName.trim(), quantity: 1, unitPrice: price, total: price },
                    ]);
                    if (sCustomSave && canEdit) {
                      await saveB2bCatalogItem(activeOwnerId, { name: sCustomName.trim(), defaultPrice: price });
                    }
                    setSCustomName('');
                    setSCustomPrice('');
                    setSCustomSave(false);
                  }}
                >
                  Add Item
                </CompactButton>
              </div>
            </div>

            {/* Line Items */}
            {sItems.length > 0 && (
              <div className="space-y-1.5">
                {sItems.map((line, i) => (
                  <div key={i} className="rounded-lg border border-[var(--tsm-outline-variant)] p-2 flex items-center gap-1.5 text-xs">
                    <span className="flex-1 font-semibold truncate">{line.name}</span>
                    <input
                      type="number"
                      step="0.5"
                      min="0.1"
                      value={line.quantity}
                      onChange={(e) => {
                        const q = Math.max(0.1, Number(e.target.value) || 1);
                        setSItems((prev) =>
                          prev.map((l, idx) => (idx === i ? { ...l, quantity: q, total: q * l.unitPrice } : l))
                        );
                      }}
                      className="w-12 h-7 px-1 rounded border border-[var(--tsm-outline)] text-center text-xs"
                    />
                    <span>×</span>
                    <input
                      type="number"
                      value={line.unitPrice}
                      onChange={(e) => {
                        const p = Math.max(0, Number(e.target.value) || 0);
                        setSItems((prev) =>
                          prev.map((l, idx) => (idx === i ? { ...l, unitPrice: p, total: l.quantity * p } : l))
                        );
                      }}
                      className="w-16 h-7 px-1 rounded border border-[var(--tsm-outline)] text-right text-xs"
                    />
                    <button
                      type="button"
                      onClick={() => setSItems((prev) => prev.filter((_, idx) => idx !== i))}
                      className="text-[var(--tsm-error)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="grid grid-cols-3 gap-1">
              {([
                ['FULL', 'Full Paid'],
                ['PARTIAL', 'Partial'],
                ['PENDING', 'Pending'],
              ] as const).map(([k, lbl]) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => setSPayMode(k)}
                  className={`h-7 rounded-lg text-[10px] font-bold cursor-pointer ${
                    sPayMode === k ? 'tsm-grad-teal' : 'bg-[var(--tsm-surface-variant)]'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            {sPayMode === 'PARTIAL' && (
              <CompactInput label="Amount Paid Now" type="number" value={sPaid} onChange={(e) => setSPaid(e.target.value)} />
            )}

            <div className="grid grid-cols-2 gap-2">
              <CompactInput label="Date" type="date" value={sDate} onChange={(e) => setSDate(e.target.value)} />
              <CompactInput label="Note (optional)" value={sNote} onChange={(e) => setSNote(e.target.value)} />
            </div>

            <div className="rounded-lg bg-[var(--tsm-b2b-tint)] border border-[var(--tsm-b2b-border)] px-3 py-2 flex items-center justify-between text-xs font-bold text-[var(--tsm-b2b-teal)]">
              <span>Bill Total ({formatPlainQty(sItems.length)} lines)</span>
              <span>{formatCompactAmount(supplyTotal)}</span>
            </div>
          </div>
        </ModalSheet>

        {/* B2B Payment Modal */}
        <ModalSheet
          open={payOpen}
          onClose={() => !pBusy && setPayOpen(false)}
          title={editingEntry ? 'Edit B2B Payment' : 'Record B2B Payment'}
          subtitle={selectedPartner.name}
          maxWidth="max-w-sm"
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setPayOpen(false)} disabled={pBusy}>
                Cancel
              </CompactButton>
              <CompactButton
                variant="teal"
                disabled={pBusy}
                onClick={async () => {
                  setPBusy(true);
                  try {
                    await saveB2bPaymentEntry({
                      existingEntry: editingEntry,
                      sellerId: activeOwnerId,
                      sellerName: ownerShopName,
                      buyerId: selectedPartner.id,
                      buyerName: displayPartnerName,
                      amount: Number(pAmt) || 0,
                      note: pNote,
                      createdAt: pDate ? new Date(pDate).getTime() : Date.now(),
                      createdByUid: user?.uid || activeOwnerId,
                      createdByName: ownerDisplayName || user?.displayName || 'Owner',
                      isSubUser,
                      b2bPermission,
                    });
                    showToast('Payment saved');
                    setPayOpen(false);
                  } catch (e) {
                    showToast(e instanceof Error ? e.message : 'Failed to save payment');
                  } finally {
                    setPBusy(false);
                  }
                }}
              >
                {pBusy ? 'Saving...' : 'Save Payment'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-3">
            <CompactInput label="Amount" type="number" value={pAmt} onChange={(e) => setPAmt(e.target.value)} />
            <CompactInput label="Date" type="date" value={pDate} onChange={(e) => setPDate(e.target.value)} />
            <CompactInput label="Note (optional)" value={pNote} onChange={(e) => setPNote(e.target.value)} />
          </div>
        </ModalSheet>

        <ConfirmDialog
          open={Boolean(delEntry)}
          title="Delete B2B Entry"
          message="Permanently delete this entry? Linked inventory stock will be restored."
          confirmLabel="Delete"
          busy={delBusy}
          onCancel={() => setDelEntry(null)}
          onConfirm={async () => {
            if (!delEntry) return;
            setDelBusy(true);
            try {
              await deleteB2bEntry({
                entry: delEntry,
                isSubUser,
                b2bPermission,
                inventoryItems: inventory,
              });
              showToast('B2B entry deleted');
              setDelEntry(null);
            } finally {
              setDelBusy(false);
            }
          }}
        />

        <ReceiptModal open={Boolean(receipt)} onClose={() => setReceipt(null)} payload={receipt} onToast={showToast} />
        {renderBuyerModals()}
      </div>
    );
  }

  // ==================== B2B TOP-LEVEL TABS ====================
  const sellerSummarySupplied = sellerEntries.filter((e) => e.entryType === 'ORDER').reduce((s, e) => s + e.totalAmount, 0);
  const sellerSummaryPaid = sellerEntries.reduce((s, e) => s + e.paidAmount, 0);
  const sellerSummaryDue = Math.max(0, sellerEntries.reduce((s, e) => s + e.balanceDelta, 0));

  return (
    <div className="space-y-2.5 md:space-y-4 animate-tsm-in">
      {/* Teal Banner + Tabs Row */}
      <div className="rounded-xl md:rounded-2xl tsm-grad-teal p-3 md:px-5 md:py-4 text-white flex flex-col md:flex-row md:items-center md:justify-between gap-2.5">
        <div className="flex items-center justify-between gap-3">
          <div>
            <div className="tsm-font-display text-base md:text-xl font-bold">B2B Material Ledger</div>
            <div className="text-[10px] md:text-xs opacity-90">
              {isSubUser
                ? 'Helper Access • Private buyers & linked partners'
                : profile?.b2bEnabled
                ? 'Private buyers & linked B2B partners'
                : 'Seller Mode OFF • Tap Add Buyer or turn ON'}
            </div>
          </div>
          {!isSubUser && (
            <button
              type="button"
              onClick={() =>
                void setB2bEnabled(activeOwnerId, !profile?.b2bEnabled, isSubUser)
                  .then(() => showToast(!profile?.b2bEnabled ? 'Seller Mode ON' : 'Seller Mode OFF'))
                  .catch((e) => showToast(e instanceof Error ? e.message : 'Unable to update Seller Mode'))
              }
              aria-label="Toggle Seller Mode"
              className={`md:hidden h-7 px-2.5 rounded-full text-[10px] font-bold cursor-pointer border border-white/30 ${
                profile?.b2bEnabled ? 'bg-white text-[var(--tsm-b2b-teal)]' : 'bg-white/15 text-white'
              }`}
            >
              {profile?.b2bEnabled ? 'ON' : 'OFF'}
            </button>
          )}
        </div>
        <div className="hidden md:flex items-center gap-1.5 shrink-0">
          {!isSubUser && (
            <button
              type="button"
              onClick={() =>
                void setB2bEnabled(activeOwnerId, !profile?.b2bEnabled, isSubUser)
                  .then(() => showToast(!profile?.b2bEnabled ? 'Seller Mode ON' : 'Seller Mode OFF'))
                  .catch((e) => showToast(e instanceof Error ? e.message : 'Unable to update Seller Mode'))
              }
              className={`h-8 px-3 rounded-lg text-[11px] font-bold cursor-pointer border border-white/25 mr-1 ${
                profile?.b2bEnabled ? 'bg-emerald-200/25 text-white' : 'bg-black/20 text-white/90'
              }`}
            >
              Seller Mode: {profile?.b2bEnabled ? 'ON' : 'OFF'}
            </button>
          )}
          <button
            type="button"
            onClick={() => setTab('partners')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
              tab === 'partners' ? 'bg-white text-[var(--tsm-b2b-teal)] shadow-sm' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Partners ({mergedPartners.length})
          </button>
          <button
            type="button"
            onClick={() => setTab('items')}
            className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
              tab === 'items' ? 'bg-white text-[var(--tsm-b2b-teal)] shadow-sm' : 'bg-white/15 text-white hover:bg-white/25'
            }`}
          >
            Items ({b2bCatalog.length})
          </button>
          {!isSubUser && (
            <button
              type="button"
              onClick={() => setTab('purchases')}
              className={`h-8 px-3 rounded-lg text-xs font-semibold cursor-pointer transition whitespace-nowrap ${
                tab === 'purchases' ? 'bg-white text-[var(--tsm-b2b-teal)] shadow-sm' : 'bg-white/15 text-white hover:bg-white/25'
              }`}
            >
              Purchases ({buyerGroups.length})
            </button>
          )}
        </div>
      </div>

      {/* Mobile-only Tabs */}
      <div className="md:hidden flex items-center gap-1.5 overflow-x-auto">
        <FilterPill24 active={tab === 'partners'} tone="teal" label={`Partners (${mergedPartners.length})`} onClick={() => setTab('partners')} />
        <FilterPill24 active={tab === 'items'} tone="teal" label={`Items (${b2bCatalog.length})`} onClick={() => setTab('items')} />
        {!isSubUser && (
          <FilterPill24 active={tab === 'purchases'} tone="teal" label={`Purchases (${buyerGroups.length})`} onClick={() => setTab('purchases')} />
        )}
      </div>

      {tab === 'partners' && (
        <div className="space-y-2 md:space-y-4">
          <div className="grid grid-cols-3 gap-1.5 md:gap-3.5 text-center md:text-left">
            <div className="rounded-lg md:rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] py-1.5 md:p-4">
              <div className="text-[9px] md:text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Supplied</div>
              <div className="tsm-font-display text-sm md:text-2xl font-bold tabular-nums md:mt-1">{formatCompactAmount(sellerSummarySupplied)}</div>
            </div>
            <div className="rounded-lg md:rounded-2xl bg-[var(--tsm-b2b-tint)] border border-[var(--tsm-b2b-border)] py-1.5 md:p-4 text-[var(--tsm-b2b-teal)]">
              <div className="text-[9px] md:text-[10px] font-bold uppercase">Collected</div>
              <div className="tsm-font-display text-sm md:text-2xl font-bold tabular-nums md:mt-1">{formatCompactAmount(sellerSummaryPaid)}</div>
            </div>
            <div className="rounded-lg md:rounded-2xl bg-[var(--tsm-error-container)] border border-[var(--tsm-error)]/25 py-1.5 md:p-4 text-[var(--tsm-error)]">
              <div className="text-[9px] md:text-[10px] font-bold uppercase">Due</div>
              <div className="tsm-font-display text-sm md:text-2xl font-bold tabular-nums md:mt-1">{formatCompactAmount(sellerSummaryDue)}</div>
            </div>
          </div>

          {pendingSentInvites.length > 0 && (
            <div className="space-y-1.5">
              <div className="text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">
                Pending Requests
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2">
                {pendingSentInvites.map((inv) => (
                  <div
                    key={inv.id}
                    className="rounded-xl bg-[var(--tsm-amber-tint)] border border-[var(--tsm-pending-amber)]/30 px-3 py-2 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate">{inv.targetName}</div>
                      <div className="text-[10px] text-[var(--tsm-pending-amber)]">Pending in Chat</div>
                    </div>
                    <CompactButton
                      variant="crimson"
                      size="xs"
                      onClick={() => void cancelB2bInvite(inv).then(() => showToast('Request cancelled'))}
                    >
                      Cancel
                    </CompactButton>
                  </div>
                ))}
              </div>
            </div>
          )}

          {(!isSubUser || canAdd) && (
            <div className="flex items-center justify-between gap-2 pt-1">
              <span className="text-[11px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">
                Buyers &amp; Partners
              </span>
              <CompactButton variant="teal" size="sm" onClick={openAddBuyer}>
                <UserPlus className="w-3.5 h-3.5" />
                <span>Add Buyer</span>
              </CompactButton>
            </div>
          )}

          {mergedPartners.length === 0 ? (
            <EmptyState
              icon={<Handshake className="w-5 h-5" />}
              title="No B2B Partners Linked"
              subtitle={
                isSubUser
                  ? 'Partners linked or added by the shop owner appear here once available.'
                  : 'Add a private buyer (name & phone only, no invite needed) or Request B2B in Chat to link a partner.'
              }
              action={
                !isSubUser || canAdd ? (
                  <CompactButton variant="teal" size="sm" onClick={openAddBuyer}>
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Private Buyer</span>
                  </CompactButton>
                ) : undefined
              }
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 md:gap-3">
              {mergedPartners.map((partner) => {
                const pEntries = sellerEntries.filter((e) => e.buyerId === partner.id);
                const pSupplied = pEntries
                  .filter((e) => e.entryType === 'ORDER')
                  .reduce((s, e) => s + e.totalAmount, 0);
                const due = Math.max(0, pEntries.reduce((s, e) => s + e.balanceDelta, 0));
                return (
                  <div
                    key={partner.id}
                    onClick={() => setSelectedPartner({ id: partner.id, name: partner.name, isReadOnlyBuyer: false })}
                    className="rounded-xl md:rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] px-3 md:p-4 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:border-[var(--tsm-b2b-teal)] transition"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs md:text-sm font-bold truncate">{partner.name}</span>
                        <span className="px-1.5 py-0.5 rounded bg-[var(--tsm-b2b-tint)] text-[var(--tsm-b2b-teal)] text-[9px] font-bold">
                          B2B
                        </span>
                        {partner.isCustom && (
                          <span className="px-1.5 py-0.5 rounded bg-[var(--tsm-secondary-container)] text-[var(--tsm-on-surface)] text-[9px] font-bold">
                            Private
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] md:text-[11px] text-[var(--tsm-on-surface-variant)] truncate tabular-nums">
                        {partner.phone ? `${partner.phone} • ` : ''}
                        {pEntries.length} entries • {formatCompactAmount(pSupplied)}
                      </div>
                    </div>
                    <span
                      className={`px-2.5 py-1 rounded-full text-[10px] font-bold tabular-nums shrink-0 ${
                        due > 0
                          ? 'bg-[var(--tsm-error-container)] text-[var(--tsm-error)]'
                          : 'bg-[var(--tsm-b2b-tint)] text-[var(--tsm-b2b-teal)]'
                      }`}
                    >
                      {due > 0 ? `Due: ${formatCompactAmount(due)}` : 'Settled'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {tab === 'items' && (
        <div className="space-y-2 md:space-y-3">
          {canEdit && (
            <div className="flex items-center gap-2">
              <CompactButton
                variant="teal"
                size="sm"
                onClick={() => {
                  setCatName('');
                  setCatPrice('');
                  setCatModal({ open: true, editing: null });
                }}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add Item</span>
              </CompactButton>
              {b2bCatalog.length === 0 && (
                <CompactButton
                  variant="outlined"
                  size="sm"
                  onClick={() => void loadStarterCatalogItems(activeOwnerId).then(() => showToast('Starter items added'))}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Load Starter List</span>
                </CompactButton>
              )}
            </div>
          )}

          {b2bCatalog.length === 0 ? (
            <EmptyState
              icon={<Package className="w-5 h-5" />}
              title="No B2B Items Yet"
              subtitle="No items yet. Add Bain (40), Collar (100), Thread Reel (20) for quick counting."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-1.5 md:gap-3">
              {b2bCatalog.map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl md:rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] px-3 md:p-3.5 py-2 flex items-center justify-between gap-2"
                >
                  <div>
                    <div className="text-xs md:text-sm font-bold">{item.name}</div>
                    <div className="text-[10px] md:text-[11px] text-[var(--tsm-b2b-teal)] font-semibold tabular-nums">
                      Default: {formatCompactAmount(item.defaultPrice)}
                    </div>
                  </div>
                  {canEdit && (
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          setCatName(item.name);
                          setCatPrice(String(item.defaultPrice));
                          setCatModal({ open: true, editing: item });
                        }}
                        className="w-7 h-7 rounded-lg bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void deleteB2bCatalogItem(activeOwnerId, item.id).then(() => showToast('Item deleted'))}
                        className="w-7 h-7 rounded-lg bg-[var(--tsm-error-container)] text-[var(--tsm-error)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'purchases' && !isSubUser && (
        <div className="space-y-2">
          {buyerGroups.length === 0 ? (
            <EmptyState
              icon={<Handshake className="w-5 h-5" />}
              title="No Purchases Recorded"
              subtitle="No purchases recorded yet. Bills added by your linked B2B suppliers appear here read-only."
            />
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 md:gap-3">
              {buyerGroups.map((grp) => {
                const due = Math.max(0, grp.entries.reduce((s, e) => s + e.balanceDelta, 0));
                return (
                  <div
                    key={grp.sellerId}
                    onClick={() => setSelectedPartner({ id: grp.sellerId, name: grp.sellerName, isReadOnlyBuyer: true })}
                    className="rounded-xl md:rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] px-3 md:p-4 py-2.5 flex items-center justify-between gap-2 cursor-pointer hover:border-[var(--tsm-b2b-teal)] transition"
                  >
                    <div>
                      <div className="text-xs md:text-sm font-bold">{grp.sellerName}</div>
                      <div className="text-[10px] md:text-[11px] text-[var(--tsm-on-surface-variant)] tabular-nums">
                        {grp.entries.length} bill{grp.entries.length === 1 ? '' : 's'} • Read-Only
                      </div>
                    </div>
                    <span className={`px-2.5 py-1 rounded-full text-[10px] font-bold tabular-nums ${due > 0 ? 'bg-[var(--tsm-error-container)] text-[var(--tsm-error)]' : 'bg-[var(--tsm-b2b-tint)] text-[var(--tsm-b2b-teal)]'}`}>
                      {due > 0 ? `To Pay: ${formatCompactAmount(due)}` : 'Settled'}
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Add/Edit Catalog Item Modal */}
      <ModalSheet
        open={catModal.open}
        onClose={() => !catBusy && setCatModal({ open: false, editing: null })}
        title={catModal.editing ? 'Edit B2B Item' : 'Add B2B Item'}
        maxWidth="max-w-xs"
        footer={
          <>
            <CompactButton variant="outlined" onClick={() => setCatModal({ open: false, editing: null })} disabled={catBusy}>
              Cancel
            </CompactButton>
            <CompactButton
              variant="teal"
              disabled={!catName.trim() || catBusy}
              onClick={async () => {
                setCatBusy(true);
                try {
                  await saveB2bCatalogItem(activeOwnerId, {
                    id: catModal.editing?.id,
                    name: catName,
                    defaultPrice: Number(catPrice) || 0,
                  });
                  showToast('Catalog item saved');
                  setCatModal({ open: false, editing: null });
                } finally {
                  setCatBusy(false);
                }
              }}
            >
              {catBusy ? 'Saving...' : 'Save'}
            </CompactButton>
          </>
        }
      >
        <div className="space-y-3">
          <CompactInput label="Item Name" value={catName} onChange={(e) => setCatName(e.target.value)} placeholder="e.g., Bain" />
          <CompactInput label="Default Price" type="number" value={catPrice} onChange={(e) => setCatPrice(e.target.value)} />
        </div>
      </ModalSheet>
      {renderBuyerModals()}
    </div>
  );
};
