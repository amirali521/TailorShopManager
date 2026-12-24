import React, { useEffect, useMemo, useState } from 'react';
import {
  Search,
  Plus,
  Pencil,
  Trash2,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  Receipt,
  Scissors,
  Package,
  Users,
  Wallet,
  FileText,
  Minus,
  CheckCircle2,
  AlertCircle,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  fmtDateTime,
  fmtShortDate,
  formatCompactAmount,
  formatFixed2,
  getInitials,
  getPeriodBounds,
  type PeriodFilter,
} from '../firebase/format';
import {
  deduplicateFields,
  saveCustomer,
  saveCustomerMeasurement,
  softDeleteCustomer,
  softDeleteCustomerMeasurement,
} from '../services/shopService';
import {
  addCustomerPayment,
  createMultiItemOrder,
  deleteOrderRecord,
  deletePaymentRecord,
  updateLedgerTotalsDirect,
  updateOrderRecord,
  updateOrderStatus,
  updatePaymentRecord,
} from '../services/ledgerService';
import {
  GLOBAL_NOTES_FIELD_ID,
  type CreateOrderLine,
  type Customer,
  type CustomerMeasurement,
  type LedgerRecord,
  type MeasurementField,
  type OrderRecord,
  type OrderStatus,
  type PaymentRecord,
} from '../types/models';
import {
  CompactButton,
  CompactInput,
  CompactTextarea,
  ConfirmDialog,
  EmptyState,
  FilterPill24,
  ModalSheet,
} from '../components/CompactUI';
import { ReceiptModal, type ReceiptPayload } from '../components/ReceiptModal';

const STITCH_RATE_KEY = 'tsm_default_stitch_rate';

export const CustomersPage: React.FC = () => {
  const {
    activeOwnerId,
    isSubUser,
    ownerShopName,
    ownerPhone,
    ownerAddress,
    customers,
    templates,
    fields,
    customerMeasurements,
    measurementValues,
    inventory,
    ledgers,
    orders,
    payments,
    pendingOpenCustomerLedger,
    setPendingOpenCustomerLedger,
    showToast,
  } = useApp();

  type CustomerSortOption = 'NAME_AZ' | 'NAME_ZA' | 'PENDING_DEBT' | 'DATE_NEWEST' | 'DATE_OLDEST';
  const [search, setSearch] = useState('');
  const [sortMode, setSortMode] = useState<CustomerSortOption>(() => {
    try {
      const saved = localStorage.getItem('customer_sort_option_v2') as CustomerSortOption | null;
      if (saved && ['NAME_AZ', 'NAME_ZA', 'PENDING_DEBT', 'DATE_NEWEST', 'DATE_OLDEST'].includes(saved)) {
        return saved;
      }
    } catch {
      // ignore
    }
    return 'NAME_AZ';
  });
  const [showSortMenu, setShowSortMenu] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [showLedger, setShowLedger] = useState(false);

  // Honor cross-tab deep-link from Inventory -> Record
  useEffect(() => {
    if (pendingOpenCustomerLedger) {
      setSelectedId(pendingOpenCustomerLedger);
      setShowLedger(true);
      setPendingOpenCustomerLedger(null);
    }
  }, [pendingOpenCustomerLedger, setPendingOpenCustomerLedger]);

  // Add/Edit Customer modal
  const [custModal, setCustModal] = useState<{ open: boolean; editing: Customer | null }>({ open: false, editing: null });
  const [cName, setCName] = useState('');
  const [cPhone, setCPhone] = useState('');
  const [cAddress, setCAddress] = useState('');
  const [cBusy, setCBusy] = useState(false);

  // Delete confirms
  const [delCust, setDelCust] = useState<Customer | null>(null);
  const [delMeas, setDelMeas] = useState<CustomerMeasurement | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  // Add/Edit Measurement modal
  const [measModal, setMeasModal] = useState<{
    open: boolean;
    editing: CustomerMeasurement | null;
    templateId: string;
  }>({ open: false, editing: null, templateId: '' });
  const [mTitle, setMTitle] = useState('');
  const [mValues, setMValues] = useState<Record<string, { value: string; subValue: string; note: string; existingId?: string }>>({});
  const [mGlobalNote, setMGlobalNote] = useState('');
  const [mBusy, setMBusy] = useState(false);

  // Receipt modal
  const [receipt, setReceipt] = useState<ReceiptPayload | null>(null);

  // Ledger modals
  const [createOrderOpen, setCreateOrderOpen] = useState(false);
  const [orderLines, setOrderLines] = useState<CreateOrderLine[]>([]);
  const [payMode, setPayMode] = useState<'PENDING' | 'PARTIAL' | 'FULL'>('PARTIAL');
  const [partialPaid, setPartialPaid] = useState('');
  const [orderNote, setOrderNote] = useState('');
  const [showStockPicker, setShowStockPicker] = useState(false);
  const [customLineLabel, setCustomLineLabel] = useState('');
  const [customLinePrice, setCustomLinePrice] = useState('');
  const [showCustomAdder, setShowCustomAdder] = useState(false);
  const [orderBusy, setOrderBusy] = useState(false);

  // Default stitching rate stored locally
  const [defaultStitchRate, setDefaultStitchRate] = useState<number>(() => {
    try {
      const saved = Number(localStorage.getItem(STITCH_RATE_KEY));
      return saved > 0 ? saved : 1000;
    } catch {
      return 1000;
    }
  });

  // Payment modal
  const [payModalOpen, setPayModalOpen] = useState(false);
  const [payAmt, setPayAmt] = useState('');
  const [payNote, setPayNote] = useState('');
  const [payBusy, setPayBusy] = useState(false);

  // Update Bill modal
  const [billModalOpen, setBillModalOpen] = useState(false);
  const [billTotal, setBillTotal] = useState('');
  const [billPaid, setBillPaid] = useState('');
  const [billBusy, setBillBusy] = useState(false);

  // Edit Order / Edit Payment modals
  const [editingOrder, setEditingOrder] = useState<OrderRecord | null>(null);
  const [eoName, setEoName] = useState('');
  const [eoQty, setEoQty] = useState('1');
  const [eoPrice, setEoPrice] = useState('');
  const [eoBusy, setEoBusy] = useState(false);

  const [editingPay, setEditingPay] = useState<PaymentRecord | null>(null);
  const [epAmt, setEpAmt] = useState('');
  const [epNote, setEpNote] = useState('');
  const [epBusy, setEpBusy] = useState(false);

  // Ledger statement filter
  const [ledgerPeriod, setLedgerPeriod] = useState<PeriodFilter>('ALL');

  const activeCustomerIds = useMemo(
    () => new Set(customers.filter((c) => !c.isDeleted).map((c) => c.id)),
    [customers]
  );

  const latestLedgerByCustomerId = useMemo(() => {
    const latest = new Map<string, LedgerRecord>();
    ledgers.forEach((l) => {
      if (l.isDeleted || !activeCustomerIds.has(l.customerId)) return;
      const prev = latest.get(l.customerId);
      if (!prev || (l.updatedAt || 0) >= (prev.updatedAt || 0)) {
        latest.set(l.customerId, l);
      }
    });
    return latest;
  }, [ledgers, activeCustomerIds]);

  const debtByCustomerId = useMemo(() => {
    const map = new Map<string, number>();
    latestLedgerByCustomerId.forEach((l, cid) => map.set(cid, l.pendingDebt || 0));
    return map;
  }, [latestLedgerByCustomerId]);

  const filteredCustomers = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = customers.filter((c) => {
      if (!q) return true;
      return `${c.name} ${c.phone} ${c.address}`.toLowerCase().includes(q);
    });
    switch (sortMode) {
      case 'NAME_AZ':
        return [...list].sort((a, b) => a.name.trim().toLowerCase().localeCompare(b.name.trim().toLowerCase()));
      case 'NAME_ZA':
        return [...list].sort((a, b) => b.name.trim().toLowerCase().localeCompare(a.name.trim().toLowerCase()));
      case 'PENDING_DEBT':
        if (isSubUser) {
          return [...list].sort((a, b) => a.name.trim().toLowerCase().localeCompare(b.name.trim().toLowerCase()));
        }
        return list
          .filter((c) => (debtByCustomerId.get(c.id) || 0) > 0.01)
          .sort((a, b) => (debtByCustomerId.get(b.id) || 0) - (debtByCustomerId.get(a.id) || 0));
      case 'DATE_OLDEST':
        return [...list].sort((a, b) => (a.updatedAt || 0) - (b.updatedAt || 0));
      case 'DATE_NEWEST':
      default:
        return [...list].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
    }
  }, [customers, search, sortMode, debtByCustomerId, isSubUser]);

  const selectedCustomer = useMemo(
    () => customers.find((c) => c.id === selectedId) || null,
    [customers, selectedId]
  );

  const selectedLedger = useMemo(() => {
    if (!selectedCustomer) return null;
    return latestLedgerByCustomerId.get(selectedCustomer.id) || null;
  }, [latestLedgerByCustomerId, selectedCustomer]);

  const selectedMeasurements = useMemo(() => {
    if (!selectedCustomer) return [];
    return customerMeasurements
      .filter((m) => !m.isDeleted && m.customerId === selectedCustomer.id)
      .sort((a, b) => (b.date || 0) - (a.date || 0));
  }, [customerMeasurements, selectedCustomer]);

  const selectedOrders = useMemo(() => {
    if (!selectedCustomer) return [];
    return orders
      .filter((o) => !o.isDeleted && o.customerId === selectedCustomer.id)
      .sort((a, b) => (b.orderDate || 0) - (a.orderDate || 0));
  }, [orders, selectedCustomer]);

  const selectedPayments = useMemo(() => {
    if (!selectedCustomer) return [];
    return payments
      .filter((p) => !p.isDeleted && p.customerId === selectedCustomer.id)
      .sort((a, b) => (b.paymentDate || 0) - (a.paymentDate || 0));
  }, [payments, selectedCustomer]);

  const openAddCustomer = () => {
    setCName('');
    setCPhone('');
    setCAddress('');
    setCustModal({ open: true, editing: null });
  };

  const openEditCustomer = (c: Customer) => {
    if (isSubUser) return;
    setCName(c.name);
    setCPhone(c.phone);
    setCAddress(c.address);
    setCustModal({ open: true, editing: c });
  };

  const handleSaveCustomer = async () => {
    if (!cName.trim() || cBusy) return;
    if (isSubUser && custModal.editing) {
      showToast('Helpers cannot edit existing customer records.');
      return;
    }
    setCBusy(true);
    try {
      const id = await saveCustomer(
        activeOwnerId,
        {
          id: custModal.editing?.id,
          name: cName,
          phone: cPhone,
          address: cAddress,
        },
        { isSubUser }
      );
      if (id) {
        showToast(custModal.editing ? 'Customer updated' : 'Customer added');
        setCustModal({ open: false, editing: null });
      }
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save customer');
    } finally {
      setCBusy(false);
    }
  };

  const openAddMeasurement = () => {
    const defaultTpl = templates[0];
    setMTitle(defaultTpl?.name || 'Measurements');
    setMValues({});
    setMGlobalNote('');
    setMeasModal({ open: true, editing: null, templateId: defaultTpl?.id || '' });
  };

  const openEditMeasurement = (m: CustomerMeasurement) => {
    if (isSubUser) return;
    const vals = measurementValues.filter((v) => !v.isDeleted && v.measurementId === m.id);
    const map: Record<string, { value: string; subValue: string; note: string; existingId?: string }> = {};
    let gNote = '';
    vals.forEach((v) => {
      if (v.fieldId === GLOBAL_NOTES_FIELD_ID) {
        gNote = v.value || '';
      } else {
        map[v.fieldId] = {
          value: v.value || '',
          subValue: v.subValue || '',
          note: v.note || '',
          existingId: v.id,
        };
      }
    });
    setMTitle(m.title || m.templateName);
    setMValues(map);
    setMGlobalNote(gNote);
    setMeasModal({ open: true, editing: m, templateId: m.templateId });
  };

  const activeTemplateFields: MeasurementField[] = useMemo(() => {
    if (!measModal.templateId) return [];
    return deduplicateFields(fields.filter((f) => f.templateId === measModal.templateId));
  }, [fields, measModal.templateId]);

  const handleSaveMeasurement = async () => {
    if (!selectedCustomer || mBusy) return;
    setMBusy(true);
    try {
      const tpl = templates.find((t) => t.id === measModal.templateId);
      const snapshotValues = activeTemplateFields.map((f) => {
        const entry = mValues[f.id] || { value: '', subValue: '', note: '' };
        return {
          id: entry.existingId,
          fieldId: f.id,
          value: f.type === 'CHECKBOX' ? (entry.value === 'Yes' ? 'Yes' : 'No') : entry.value,
          subValue: entry.subValue,
          note: entry.note,
          fieldLabel: f.label,
          fieldType: f.type,
          fieldOptions: f.options,
          displayOrder: f.displayOrder,
          isDemand: f.isDemand,
          hasSubInput: f.hasSubInput,
          subInputType: f.subInputType,
          subInputLabel: f.subInputLabel,
          subInputOptions: f.subInputOptions,
          subInputTargetOption: f.subInputTargetOption,
          hasNoteInput: f.hasNoteInput,
        };
      });

      const existingGlobal = measModal.editing
        ? measurementValues.find(
            (v) => !v.isDeleted && v.measurementId === measModal.editing?.id && v.fieldId === GLOBAL_NOTES_FIELD_ID
          )
        : undefined;

      if (mGlobalNote.trim() || existingGlobal) {
        snapshotValues.push({
          id: existingGlobal?.id,
          fieldId: GLOBAL_NOTES_FIELD_ID,
          value: mGlobalNote.trim(),
          subValue: '',
          note: '',
          fieldLabel: 'Additional Notes',
          fieldType: 'TEXT',
          fieldOptions: '',
          displayOrder: 9999,
          isDemand: false,
          hasSubInput: false,
          subInputType: 'TEXT',
          subInputLabel: '',
          subInputOptions: '',
          subInputTargetOption: '',
          hasNoteInput: false,
        });
      }

      await saveCustomerMeasurement(
        activeOwnerId,
        {
          id: measModal.editing?.id,
          customerId: selectedCustomer.id,
          templateId: measModal.templateId,
          templateName: tpl?.name || measModal.editing?.templateName || 'Custom',
          title: mTitle || tpl?.name || 'Measurements',
          date: measModal.editing?.date,
          values: snapshotValues,
        },
        { isSubUser }
      );
      showToast(measModal.editing ? 'Measurements updated' : 'Measurements saved');
      setMeasModal({ open: false, editing: null, templateId: '' });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save measurements');
    } finally {
      setMBusy(false);
    }
  };

  // Order builder math
  const grandTotal = orderLines.reduce((s, l) => s + Math.max(0, l.lineTotal), 0);
  const effectivePaidNow =
    payMode === 'FULL'
      ? grandTotal
      : payMode === 'PENDING'
      ? 0
      : Math.max(0, Number(partialPaid) || 0);
  const createOrderStatusLabel =
    grandTotal <= 0
      ? 'Paid in Full'
      : effectivePaidNow >= grandTotal
      ? 'Paid in Full'
      : effectivePaidNow > 0
      ? 'Partial Payment'
      : 'Pending';

  const handleSaveOrder = async () => {
    if (!selectedCustomer || orderLines.length === 0 || orderBusy) return;
    setOrderBusy(true);
    try {
      await createMultiItemOrder({
        ownerId: activeOwnerId,
        isSubUser,
        customerId: selectedCustomer.id,
        lines: orderLines,
        paymentAmount: effectivePaidNow,
        note: orderNote,
        existingLedgers: ledgers,
        inventoryItems: inventory,
      });
      showToast('Order saved to ledger');
      setCreateOrderOpen(false);
      setOrderLines([]);
      setPartialPaid('');
      setOrderNote('');
      setPayMode('PARTIAL');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save order');
    } finally {
      setOrderBusy(false);
    }
  };

  const handleAddPayment = async () => {
    if (!selectedCustomer || payBusy) return;
    const amt = Number(payAmt) || 0;
    if (amt <= 0) return showToast('Enter a valid payment amount');
    setPayBusy(true);
    try {
      await addCustomerPayment({
        ownerId: activeOwnerId,
        isSubUser,
        customerId: selectedCustomer.id,
        amount: amt,
        note: payNote,
        existingLedgers: ledgers,
      });
      showToast('Payment recorded');
      setPayModalOpen(false);
      setPayAmt('');
      setPayNote('');
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Payment failed');
    } finally {
      setPayBusy(false);
    }
  };

  const handleUpdateBill = async () => {
    if (!selectedCustomer || billBusy) return;
    setBillBusy(true);
    try {
      await updateLedgerTotalsDirect(
        activeOwnerId,
        isSubUser,
        ledgers,
        selectedCustomer.id,
        Number(billTotal) || 0,
        Number(billPaid) || 0
      );
      showToast('Ledger bill updated');
      setBillModalOpen(false);
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to update bill');
    } finally {
      setBillBusy(false);
    }
  };

  const openStatement = () => {
    if (!selectedCustomer) return;
    const bounds = getPeriodBounds(ledgerPeriod);
    const fOrders = selectedOrders.filter((o) => {
      if (bounds.start !== null && o.orderDate < bounds.start) return false;
      if (bounds.end !== null && o.orderDate > bounds.end) return false;
      return true;
    });
    const fPayments = selectedPayments.filter((p) => {
      if (bounds.start !== null && p.paymentDate < bounds.start) return false;
      if (bounds.end !== null && p.paymentDate > bounds.end) return false;
      return true;
    });
    const totalBills =
      ledgerPeriod === 'ALL' && selectedLedger
        ? selectedLedger.totalValue
        : fOrders.reduce((s, o) => s + o.price * o.quantity, 0);
    const totalPaid =
      ledgerPeriod === 'ALL' && selectedLedger
        ? selectedLedger.amountPaid
        : fPayments.reduce((s, p) => s + p.amountPaid, 0);
    const pendingDebt =
      ledgerPeriod === 'ALL' && selectedLedger
        ? selectedLedger.pendingDebt
        : totalBills - totalPaid;

    setReceipt({
      kind: 'CUSTOMER_STATEMENT',
      shopName: ownerShopName,
      shopPhone: ownerPhone,
      shopAddress: ownerAddress,
      customer: selectedCustomer,
      periodLabel: bounds.label,
      totalBills,
      totalPaid,
      pendingDebt,
      orders: fOrders,
      payments: fPayments,
      txRef: `TX-${selectedCustomer.id.slice(0, 6).toUpperCase()}`,
    });
  };

  const ledgerTotalBilled = selectedLedger?.totalValue || 0;
  const ledgerTotalPaid = selectedLedger?.amountPaid || 0;
  const ledgerDebt = selectedLedger?.pendingDebt || 0;

  // Render field editor inside measurement modal
  const renderFieldInput = (f: MeasurementField) => {
    const cur = mValues[f.id] || { value: f.type === 'CHECKBOX' ? 'No' : '', subValue: '', note: '' };
    const setField = (patch: Partial<{ value: string; subValue: string; note: string }>) => {
      setMValues((prev) => ({
        ...prev,
        [f.id]: { ...cur, ...patch },
      }));
    };

    const opts = (f.options || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const subOpts = (f.subInputOptions || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const subTriggered =
      f.hasSubInput &&
      (!f.subInputTargetOption?.trim() ||
        cur.value.trim().toLowerCase() === f.subInputTargetOption.trim().toLowerCase());

    return (
      <div
        key={f.id}
        className="rounded-xl border border-[var(--tsm-outline-variant)] bg-[var(--tsm-surface)] p-2.5 space-y-2"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--tsm-on-surface)]" dir="auto">
            {f.label}
          </span>
          <span className="text-[9px] uppercase font-bold text-[var(--tsm-on-surface-variant)] bg-[var(--tsm-surface-variant)] px-1.5 py-0.5 rounded">
            {f.type}
          </span>
        </div>

        {f.type === 'CHECKBOX' ? (
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-medium">
            <input
              type="checkbox"
              checked={cur.value === 'Yes'}
              onChange={(e) => setField({ value: e.target.checked ? 'Yes' : 'No' })}
              className="w-4 h-4 accent-[var(--tsm-primary)]"
            />
            <span>Yes</span>
          </label>
        ) : f.type === 'RADIO' && opts.length > 0 ? (
          <div className="flex flex-wrap gap-1.5">
            {opts.map((opt) => {
              const active = cur.value === opt;
              return (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setField({ value: active ? '' : opt })}
                  dir="auto"
                  className={`h-7 px-2.5 rounded-full text-[11px] font-semibold border transition cursor-pointer ${
                    active
                      ? 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]'
                      : 'bg-[var(--tsm-bg)] text-[var(--tsm-on-surface)] border-[var(--tsm-outline)]'
                  }`}
                >
                  {opt}
                </button>
              );
            })}
          </div>
        ) : (
          <input
            type={f.type === 'NUMBER' ? 'text' : 'text'}
            inputMode={f.type === 'NUMBER' ? 'decimal' : 'text'}
            dir="auto"
            value={cur.value}
            onChange={(e) => setField({ value: e.target.value })}
            placeholder={f.type === 'NUMBER' ? '0' : 'Enter value...'}
            className="w-full h-8 px-2.5 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-bg)] text-xs focus:outline-none focus:border-[var(--tsm-primary)]"
          />
        )}

        {subTriggered && (
          <div className="ml-2 pl-2.5 border-l-2 border-[var(--tsm-tertiary)] rounded-r-lg bg-[var(--tsm-tertiary-container)]/30 py-2 pr-2 space-y-1.5">
            <div className="text-[11px] font-semibold text-[var(--tsm-tertiary)]" dir="auto">
              ↳ {f.subInputLabel || 'Details'}
            </div>
            {f.subInputType === 'CHECKBOX' ? (
              <label className="inline-flex items-center gap-2 text-xs">
                <input
                  type="checkbox"
                  checked={cur.subValue === 'Yes'}
                  onChange={(e) => setField({ subValue: e.target.checked ? 'Yes' : 'No' })}
                  className="w-3.5 h-3.5 accent-[var(--tsm-tertiary)]"
                />
                <span>Yes</span>
              </label>
            ) : f.subInputType === 'RADIO' && subOpts.length > 0 ? (
              <div className="flex flex-wrap gap-1">
                {subOpts.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setField({ subValue: cur.subValue === opt ? '' : opt })}
                    dir="auto"
                    className={`h-6 px-2 rounded-full text-[10px] font-semibold border cursor-pointer ${
                      cur.subValue === opt
                        ? 'bg-[var(--tsm-tertiary)] text-white border-[var(--tsm-tertiary)]'
                        : 'bg-[var(--tsm-surface)] border-[var(--tsm-outline)]'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            ) : (
              <input
                type="text"
                inputMode={f.subInputType === 'NUMBER' ? 'decimal' : 'text'}
                dir="auto"
                value={cur.subValue}
                onChange={(e) => setField({ subValue: e.target.value })}
                placeholder={f.subInputLabel || 'Sub value...'}
                className="w-full h-7 px-2 rounded-lg border border-[var(--tsm-tertiary)]/40 bg-[var(--tsm-surface)] text-xs"
              />
            )}
          </div>
        )}

        {f.hasNoteInput && (
          <input
            type="text"
            dir="auto"
            value={cur.note}
            onChange={(e) => setField({ note: e.target.value })}
            placeholder="Optional note for this field..."
            className="w-full h-7 px-2 rounded-lg border border-dashed border-[var(--tsm-outline)] bg-transparent text-[11px]"
          />
        )}
      </div>
    );
  };

  // ==================== LEDGER SUB-VIEW ====================
  if (selectedCustomer && showLedger && !isSubUser) {
    const historyItems = [
      ...selectedOrders.map((o) => ({ kind: 'ORDER' as const, ts: o.orderDate, id: o.id, order: o })),
      ...selectedPayments.map((p) => ({ kind: 'PAYMENT' as const, ts: p.paymentDate, id: p.id, payment: p })),
    ].sort((a, b) => b.ts - a.ts);

    return (
      <div className="space-y-3 animate-tsm-in">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setShowLedger(false)}
              className="w-8 h-8 rounded-full bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] flex items-center justify-center cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="min-w-0">
              <h2 className="tsm-font-display text-lg font-bold truncate" dir="auto">
                {selectedCustomer.name}&apos;s Ledger
              </h2>
              <p className="text-[10px] text-[var(--tsm-on-surface-variant)]">
                Financial Book & Order History
              </p>
            </div>
          </div>
          <span className="h-6 px-2.5 rounded-full bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] text-[10px] font-bold inline-flex items-center">
            Guide
          </span>
        </div>

        {/* 2-col mobile / 3-col md+ Totals */}
        <div className="grid grid-cols-2 md:grid-cols-3 gap-2 md:gap-3.5">
          <div className="rounded-xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-3 md:p-4">
            <div className="text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Total Bills</div>
            <div className="tsm-font-display text-xl md:text-2xl font-bold mt-0.5 tabular-nums">
              {formatCompactAmount(ledgerTotalBilled)}
            </div>
          </div>
          <div className="rounded-xl bg-[var(--tsm-tertiary-container)]/70 border border-[var(--tsm-tertiary)]/30 p-3 md:p-4">
            <div className="text-[10px] font-bold uppercase text-[var(--tsm-tertiary)]">Total Paid</div>
            <div className="tsm-font-display text-xl md:text-2xl font-bold text-[var(--tsm-tertiary)] mt-0.5 tabular-nums">
              {formatCompactAmount(ledgerTotalPaid)}
            </div>
          </div>
          <div
            className={`hidden md:block rounded-xl border p-4 ${
              ledgerDebt > 0
                ? 'bg-[var(--tsm-error-container)] border-[var(--tsm-error)]/30 text-[var(--tsm-error)]'
                : 'bg-[var(--tsm-tertiary-container)] border-[var(--tsm-tertiary)]/30 text-[var(--tsm-tertiary)]'
            }`}
          >
            <div className="text-[10px] font-bold uppercase">
              {ledgerDebt > 0 ? 'Balance Due' : 'Balance Settled'}
            </div>
            <div className="tsm-font-display text-2xl font-bold mt-0.5 tabular-nums">
              {formatCompactAmount(Math.max(0, ledgerDebt))}
            </div>
          </div>
        </div>

        {/* Mobile-only Balance Status Banner */}
        <div
          className={`md:hidden rounded-xl px-3.5 py-2.5 flex items-center justify-between border ${
            ledgerDebt > 0
              ? 'bg-[var(--tsm-error-container)] border-[var(--tsm-error)]/30 text-[var(--tsm-error)]'
              : 'bg-[var(--tsm-tertiary-container)] border-[var(--tsm-tertiary)]/30 text-[var(--tsm-tertiary)]'
          }`}
        >
          <div className="flex items-center gap-2 text-xs font-bold">
            {ledgerDebt > 0 ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
            <span>{ledgerDebt > 0 ? 'Balance Due' : 'Balance Settled'}</span>
          </div>
          <span className="tsm-font-display text-lg font-bold tabular-nums">
            {formatCompactAmount(Math.max(0, ledgerDebt))}
          </span>
        </div>

        {/* 2x2 mobile / 4-col md+ Action Buttons */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2 md:gap-2.5">
          <CompactButton
            variant="gold"
            size="md"
            disabled={isSubUser}
            onClick={() => {
              setOrderLines([]);
              setPayMode('PARTIAL');
              setPartialPaid('');
              setOrderNote('');
              setCreateOrderOpen(true);
            }}
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Create Order</span>
          </CompactButton>
          <CompactButton
            variant="emerald"
            size="md"
            onClick={() => {
              setPayAmt('');
              setPayNote('');
              setPayModalOpen(true);
            }}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Receive Cash</span>
          </CompactButton>
          <CompactButton
            variant="outlined"
            size="md"
            disabled={isSubUser}
            onClick={() => {
              setBillTotal(String(ledgerTotalBilled));
              setBillPaid(String(ledgerTotalPaid));
              setBillModalOpen(true);
            }}
          >
            <Pencil className="w-3.5 h-3.5" />
            <span>Edit Bill</span>
          </CompactButton>
          <CompactButton variant="slate" size="md" onClick={openStatement}>
            <FileText className="w-3.5 h-3.5" />
            <span>Statement</span>
          </CompactButton>
        </div>

        {/* Statement Filter Pills */}
        <div className="flex items-center justify-between gap-2 pt-1">
          <h3 className="tsm-font-display text-base font-bold">History ({historyItems.length})</h3>
          <div className="flex items-center gap-1 overflow-x-auto">
            {([
              ['ALL', 'All Time'],
              ['WEEKLY', '7 Days'],
              ['MONTHLY', '30 Days'],
            ] as Array<[PeriodFilter, string]>).map(([k, lbl]) => (
              <FilterPill24 key={k} active={ledgerPeriod === k} label={lbl} onClick={() => setLedgerPeriod(k)} />
            ))}
          </div>
        </div>

        {historyItems.length === 0 ? (
          <EmptyState
            icon={<BookOpen className="w-5 h-5" />}
            title="No Ledger History Yet"
            subtitle="Create an order or receive cash above to start tracking this customer's balance."
          />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-1.5 md:gap-2.5">
            {historyItems.map((row) => {
              if (row.kind === 'ORDER') {
                const o = row.order;
                const lineTot = o.price * o.quantity;
                const statusTone =
                  o.status === 'COMPLETED'
                    ? 'bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)]'
                    : o.status === 'RETURNED'
                    ? 'bg-[var(--tsm-secondary-container)] text-[var(--tsm-secondary)]'
                    : 'bg-[var(--tsm-amber-tint)] text-[var(--tsm-pending-amber)]';
                return (
                  <div
                    key={`o_${o.id}`}
                    className="rounded-xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] px-3 py-2 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="text-xs font-bold truncate" dir="auto">{o.itemName}</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold ${statusTone}`}>
                          {o.status === 'COMPLETED' ? 'Completed' : o.status === 'RETURNED' ? 'Returned' : 'Pending'}
                        </span>
                      </div>
                      <div className="text-[10px] text-[var(--tsm-on-surface-variant)] mt-0.5">
                        Qty: {o.quantity} × {formatCompactAmount(o.price)} • {fmtDateTime(o.orderDate)}
                      </div>
                      {!isSubUser && (
                        <div className="flex items-center gap-1 mt-1.5">
                          {(['PENDING', 'COMPLETED', 'RETURNED'] as OrderStatus[]).map((st) => (
                            <button
                              key={st}
                              type="button"
                              onClick={() =>
                                void updateOrderStatus(activeOwnerId, isSubUser, o.id, st).then(() =>
                                  showToast(`Order marked ${st.toLowerCase()}`)
                                )
                              }
                              className={`h-5 px-1.5 rounded text-[9px] font-semibold border cursor-pointer ${
                                o.status === st
                                  ? 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]'
                                  : 'border-[var(--tsm-outline-variant)] text-[var(--tsm-on-surface-variant)]'
                              }`}
                            >
                              {st}
                            </button>
                          ))}
                        </div>
                      )}
                    </div>
                    <div className="text-right shrink-0 flex flex-col items-end gap-1">
                      <span className="text-xs font-bold">{formatCompactAmount(lineTot)}</span>
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() =>
                            setReceipt({
                              kind: 'SINGLE_ORDER',
                              shopName: ownerShopName,
                              shopPhone: ownerPhone,
                              shopAddress: ownerAddress,
                              customer: selectedCustomer,
                              order: o,
                            })
                          }
                          className="h-6 px-2 rounded-md border border-[var(--tsm-primary)]/40 text-[var(--tsm-primary)] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Receipt className="w-3 h-3" />
                          <span>Receipt</span>
                        </button>
                        {!isSubUser && (
                          <button
                            type="button"
                            onClick={() => {
                              setEditingOrder(o);
                              setEoName(o.itemName);
                              setEoQty(String(o.quantity));
                              setEoPrice(String(o.price));
                            }}
                            className="w-6 h-6 rounded-md bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
                          >
                            <Pencil className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                );
              }
              const p = row.payment;
              return (
                <div
                  key={`p_${p.id}`}
                  className="rounded-xl bg-[var(--tsm-tertiary-container)]/35 border border-[var(--tsm-tertiary)]/25 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="text-xs font-bold text-[var(--tsm-tertiary)]">
                      Cash Received
                    </div>
                    <div className="text-[10px] text-[var(--tsm-on-surface-variant)] truncate" dir="auto">
                      {p.note || 'Payment'} • {fmtDateTime(p.paymentDate)}
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-bold text-[var(--tsm-tertiary)]">
                      -{formatCompactAmount(p.amountPaid)}
                    </span>
                    <button
                      type="button"
                      onClick={() =>
                        setReceipt({
                          kind: 'SINGLE_PAYMENT',
                          shopName: ownerShopName,
                          shopPhone: ownerPhone,
                          shopAddress: ownerAddress,
                          customer: selectedCustomer,
                          payment: p,
                          remainingDebt: ledgerDebt,
                        })
                      }
                      className="h-6 px-2 rounded-md border border-[var(--tsm-tertiary)]/40 text-[var(--tsm-tertiary)] text-[10px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Receipt className="w-3 h-3" />
                      <span>Receipt</span>
                    </button>
                    {!isSubUser && (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPay(p);
                          setEpAmt(String(p.amountPaid));
                          setEpNote(p.note || '');
                        }}
                        className="w-6 h-6 rounded-md bg-[var(--tsm-surface)] flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* ===== CREATE ORDER MODAL (1:1 with uploaded screenshot) ===== */}
        <ModalSheet
          open={createOrderOpen}
          onClose={() => !orderBusy && setCreateOrderOpen(false)}
          title="Create Order"
          subtitle={selectedCustomer.name}
          maxWidth="max-w-sm"
          footer={
            <>
              <CompactButton variant="ghost" onClick={() => setCreateOrderOpen(false)} disabled={orderBusy}>
                Cancel
              </CompactButton>
              <CompactButton
                variant="gold"
                disabled={orderLines.length === 0 || orderBusy}
                onClick={() => void handleSaveOrder()}
              >
                {orderBusy ? 'Saving...' : 'Save Order'}
              </CompactButton>
            </>
          }
        >
          {/* Source Pills: Stock / Stitch / + Custom */}
          <div className="flex items-center gap-2 mb-3">
            <button
              type="button"
              onClick={() => setShowStockPicker((v) => !v)}
              className="flex-1 h-9 rounded-full bg-[var(--tsm-tertiary-container)]/60 text-[var(--tsm-on-surface)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-[var(--tsm-tertiary)]/25 hover:brightness-95 cursor-pointer"
            >
              <Package className="w-3.5 h-3.5" />
              <span>Stock</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setOrderLines((prev) => [
                  ...prev,
                  {
                    label: 'Stitching Suit',
                    qty: 1,
                    unitPrice: defaultStitchRate,
                    lineTotal: defaultStitchRate,
                    isStitching: true,
                  },
                ]);
              }}
              className="flex-1 h-9 rounded-full bg-[var(--tsm-secondary-container)] text-[var(--tsm-on-surface)] text-xs font-semibold inline-flex items-center justify-center gap-1.5 border border-[var(--tsm-secondary)]/20 hover:brightness-95 cursor-pointer"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span>Stitch</span>
            </button>
            <button
              type="button"
              onClick={() => setShowCustomAdder((v) => !v)}
              className="flex-1 h-9 rounded-full bg-[var(--tsm-surface)] text-[var(--tsm-primary)] text-xs font-semibold inline-flex items-center justify-center gap-1 border border-[var(--tsm-primary)]/40 hover:bg-[var(--tsm-primary-container)]/40 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Custom</span>
            </button>
          </div>

          {showStockPicker && (
            <div className="mb-3 rounded-xl border border-[var(--tsm-outline-variant)] bg-[var(--tsm-bg)] p-2 space-y-1.5 max-h-40 overflow-y-auto">
              <div className="text-[10px] font-bold uppercase text-[var(--tsm-on-surface-variant)] px-1">
                Add Stock Item
              </div>
              {inventory.length === 0 ? (
                <div className="text-[11px] text-[var(--tsm-on-surface-variant)] px-1 py-2">
                  No inventory stock items yet.
                </div>
              ) : (
                inventory.map((inv) => {
                  const prof = inv.sellingPrice - inv.purchasePrice;
                  return (
                    <button
                      key={inv.id}
                      type="button"
                      onClick={() => {
                        setOrderLines((prev) => [
                          ...prev,
                          {
                            label: inv.name,
                            qty: 1,
                            unitPrice: inv.sellingPrice,
                            lineTotal: inv.sellingPrice,
                            associatedInventoryItemId: inv.id,
                          },
                        ]);
                        setShowStockPicker(false);
                      }}
                      className="w-full text-left rounded-lg bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] px-2.5 py-1.5 hover:border-[var(--tsm-primary)] cursor-pointer"
                    >
                      <div className="text-xs font-bold truncate" dir="auto">{inv.name}</div>
                      <div className="text-[10px] text-[var(--tsm-on-surface-variant)]">
                        Stock: {inv.stockQuantity} {inv.unitType} • Price: {formatFixed2(inv.sellingPrice)}
                      </div>
                      <div className="text-[10px] font-semibold text-[var(--tsm-tertiary)]">
                        Profit/unit: {prof >= 0 ? '+' : ''}{formatFixed2(prof)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          )}

          {showCustomAdder && (
            <div className="mb-3 rounded-xl border border-[var(--tsm-primary)]/40 bg-[var(--tsm-bg)] p-2.5 space-y-2">
              <div className="grid grid-cols-3 gap-1.5">
                <div className="col-span-2">
                  <CompactInput
                    placeholder="Custom item name"
                    value={customLineLabel}
                    onChange={(e) => setCustomLineLabel(e.target.value)}
                  />
                </div>
                <CompactInput
                  type="number"
                  placeholder="Price"
                  value={customLinePrice}
                  onChange={(e) => setCustomLinePrice(e.target.value)}
                />
              </div>
              <CompactButton
                variant="gold"
                size="xs"
                onClick={() => {
                  const p = Math.max(0, Number(customLinePrice) || 0);
                  if (!customLineLabel.trim()) return;
                  setOrderLines((prev) => [
                    ...prev,
                    { label: customLineLabel.trim(), qty: 1, unitPrice: p, lineTotal: p },
                  ]);
                  setCustomLineLabel('');
                  setCustomLinePrice('');
                  setShowCustomAdder(false);
                }}
              >
                Add Custom Line
              </CompactButton>
            </div>
          )}

          {orderLines.length === 0 ? (
            <div className="rounded-xl bg-[var(--tsm-surface-variant)]/60 px-3.5 py-3 text-xs text-[var(--tsm-on-surface-variant)] leading-relaxed mb-3">
              Add stock suits, stitching charges, or custom items above to build the bill.
            </div>
          ) : (
            <div className="space-y-2 mb-3">
              {orderLines.map((line, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-[var(--tsm-outline-variant)] bg-[var(--tsm-bg)] p-2.5 space-y-2"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-xs font-bold truncate" dir="auto">{line.label}</span>
                      {line.isStitching && (
                        <span className="px-1.5 py-0.5 rounded bg-[var(--tsm-secondary-container)] text-[var(--tsm-secondary)] text-[9px] font-bold">
                          Stitching
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => setOrderLines((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-[var(--tsm-error)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="inline-flex items-center rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)]">
                      <button
                        type="button"
                        onClick={() =>
                          setOrderLines((prev) =>
                            prev.map((l, i) =>
                              i === idx
                                ? { ...l, qty: Math.max(1, l.qty - 1), lineTotal: Math.max(1, l.qty - 1) * l.unitPrice }
                                : l
                            )
                          )
                        }
                        className="w-7 h-7 flex items-center justify-center cursor-pointer"
                      >
                        <Minus className="w-3 h-3" />
                      </button>
                      <span className="w-7 text-center text-xs font-bold">{line.qty}</span>
                      <button
                        type="button"
                        onClick={() =>
                          setOrderLines((prev) =>
                            prev.map((l, i) =>
                              i === idx ? { ...l, qty: l.qty + 1, lineTotal: (l.qty + 1) * l.unitPrice } : l
                            )
                          )
                        }
                        className="w-7 h-7 flex items-center justify-center cursor-pointer"
                      >
                        <Plus className="w-3 h-3" />
                      </button>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="number"
                        value={line.unitPrice}
                        onChange={(e) => {
                          const rate = Math.max(0, Number(e.target.value) || 0);
                          setOrderLines((prev) =>
                            prev.map((l, i) => (i === idx ? { ...l, unitPrice: rate, lineTotal: l.qty * rate } : l))
                          );
                        }}
                        aria-label={line.isStitching ? 'Rate / Suit' : 'Unit price'}
                        className="w-20 h-7 px-2 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs text-right font-semibold"
                      />
                      {line.isStitching && (
                        <button
                          type="button"
                          onClick={() => {
                            setDefaultStitchRate(line.unitPrice);
                            try {
                              localStorage.setItem(STITCH_RATE_KEY, String(line.unitPrice));
                            } catch {
                              // ignore
                            }
                            showToast('Default stitching rate saved');
                          }}
                          className="text-[10px] font-bold text-[var(--tsm-primary)] underline cursor-pointer whitespace-nowrap"
                        >
                          Set Default
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Payment 3-Way Toggle */}
          <div className="mb-3">
            <div className="text-[11px] font-semibold text-[var(--tsm-on-surface)] mb-1.5">Payment</div>
            <div className="grid grid-cols-3 gap-1.5">
              {([
                ['PENDING', 'Pending'],
                ['PARTIAL', 'Partial'],
                ['FULL', 'Full Paid'],
              ] as const).map(([key, label]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setPayMode(key)}
                  className={`h-8 rounded-lg text-xs font-semibold transition cursor-pointer ${
                    payMode === key
                      ? 'tsm-grad-gold shadow-sm'
                      : 'bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface-variant)]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {payMode === 'PARTIAL' && (
            <div className="mb-3">
              <CompactInput
                type="number"
                placeholder="Advance / Partial Paid"
                value={partialPaid}
                onChange={(e) => setPartialPaid(e.target.value)}
              />
            </div>
          )}

          {/* Green Summary Box */}
          <div className="rounded-xl bg-[var(--tsm-tertiary-container)]/75 border border-[var(--tsm-tertiary)]/30 p-3 space-y-1.5 text-xs mb-3">
            <div className="flex items-center justify-between text-[var(--tsm-on-surface)]">
              <span>Grand Total</span>
              <span className="font-bold">{formatFixed2(grandTotal)}</span>
            </div>
            <div className="flex items-center justify-between text-[var(--tsm-tertiary)]">
              <span>Paid Now</span>
              <span className="font-bold">- {formatFixed2(effectivePaidNow)}</span>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-[var(--tsm-tertiary)]/25 text-[var(--tsm-tertiary)] font-bold">
              <span>Status</span>
              <span>{createOrderStatusLabel}</span>
            </div>
          </div>

          <CompactInput
            placeholder="Note (optional)"
            value={orderNote}
            onChange={(e) => setOrderNote(e.target.value)}
          />
        </ModalSheet>

        {/* Receive Payment Modal */}
        <ModalSheet
          open={payModalOpen}
          onClose={() => !payBusy && setPayModalOpen(false)}
          title="Add Receipt / Partial Payment"
          subtitle={selectedCustomer.name}
          maxWidth="max-w-sm"
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setPayModalOpen(false)} disabled={payBusy}>
                Cancel
              </CompactButton>
              <CompactButton variant="emerald" onClick={() => void handleAddPayment()} disabled={payBusy}>
                {payBusy ? 'Saving...' : 'Post Payment'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-3">
            <CompactInput
              label="Payment/Receipt Amount"
              type="number"
              placeholder="0"
              value={payAmt}
              onChange={(e) => setPayAmt(e.target.value)}
            />
            <CompactInput
              label="Note / Description"
              placeholder="e.g., Cash received"
              value={payNote}
              onChange={(e) => setPayNote(e.target.value)}
            />
          </div>
        </ModalSheet>

        {/* Update Bill Modal */}
        <ModalSheet
          open={billModalOpen}
          onClose={() => !billBusy && setBillModalOpen(false)}
          title="Update Bill"
          subtitle={selectedCustomer.name}
          maxWidth="max-w-sm"
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setBillModalOpen(false)} disabled={billBusy}>
                Cancel
              </CompactButton>
              <CompactButton variant="gold" onClick={() => void handleUpdateBill()} disabled={billBusy}>
                {billBusy ? 'Saving...' : 'Modify Bill'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-3">
            <CompactInput
              label="Total Bill Value"
              type="number"
              value={billTotal}
              onChange={(e) => setBillTotal(e.target.value)}
            />
            <CompactInput
              label="Amount Paid"
              type="number"
              value={billPaid}
              onChange={(e) => setBillPaid(e.target.value)}
            />
            <p className="text-[11px] text-[var(--tsm-on-surface-variant)]">
              Tip: Editing these totals updates the customer summary card directly.
            </p>
          </div>
        </ModalSheet>

        {/* Edit Order Modal */}
        <ModalSheet
          open={Boolean(editingOrder)}
          onClose={() => !eoBusy && setEditingOrder(null)}
          title="Edit Order"
          maxWidth="max-w-sm"
          headerRight={
            editingOrder && (
              <button
                type="button"
                disabled={eoBusy}
                onClick={async () => {
                  if (!editingOrder) return;
                  setEoBusy(true);
                  try {
                    await deleteOrderRecord({
                      ownerId: activeOwnerId,
                      isSubUser,
                      order: editingOrder,
                      existingLedgers: ledgers,
                      allOrders: orders,
                      allPayments: payments,
                    });
                    showToast('Order deleted');
                    setEditingOrder(null);
                  } finally {
                    setEoBusy(false);
                  }
                }}
                className="w-7 h-7 rounded-full text-[var(--tsm-error)] hover:bg-[var(--tsm-error-container)] flex items-center justify-center cursor-pointer"
                aria-label="Delete Order"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          }
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setEditingOrder(null)} disabled={eoBusy}>
                Cancel
              </CompactButton>
              <CompactButton
                variant="gold"
                disabled={eoBusy}
                onClick={async () => {
                  if (!editingOrder) return;
                  setEoBusy(true);
                  try {
                    await updateOrderRecord({
                      ownerId: activeOwnerId,
                      isSubUser,
                      order: editingOrder,
                      itemName: eoName,
                      quantity: Number(eoQty) || 1,
                      unitPrice: Number(eoPrice) || 0,
                      existingLedgers: ledgers,
                      allOrders: orders,
                      allPayments: payments,
                    });
                    showToast('Order updated');
                    setEditingOrder(null);
                  } finally {
                    setEoBusy(false);
                  }
                }}
              >
                {eoBusy ? 'Saving...' : 'Save Changes'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-3">
            <CompactInput label="Item Name" value={eoName} onChange={(e) => setEoName(e.target.value)} />
            <div className="grid grid-cols-2 gap-2">
              <CompactInput label="Quantity" type="number" value={eoQty} onChange={(e) => setEoQty(e.target.value)} />
              <CompactInput label="Unit Price" type="number" value={eoPrice} onChange={(e) => setEoPrice(e.target.value)} />
            </div>
            <div className="rounded-lg bg-[var(--tsm-surface-variant)] px-3 py-2 flex items-center justify-between text-xs font-bold">
              <span>Updated Order Total</span>
              <span>{formatFixed2((Number(eoQty) || 1) * (Number(eoPrice) || 0))}</span>
            </div>
          </div>
        </ModalSheet>

        {/* Edit Payment Modal */}
        <ModalSheet
          open={Boolean(editingPay)}
          onClose={() => !epBusy && setEditingPay(null)}
          title="Edit Payment"
          maxWidth="max-w-sm"
          headerRight={
            editingPay && (
              <button
                type="button"
                disabled={epBusy}
                onClick={async () => {
                  if (!editingPay) return;
                  setEpBusy(true);
                  try {
                    await deletePaymentRecord({
                      ownerId: activeOwnerId,
                      isSubUser,
                      payment: editingPay,
                      existingLedgers: ledgers,
                      allOrders: orders,
                      allPayments: payments,
                    });
                    showToast('Payment deleted');
                    setEditingPay(null);
                  } finally {
                    setEpBusy(false);
                  }
                }}
                className="w-7 h-7 rounded-full text-[var(--tsm-error)] hover:bg-[var(--tsm-error-container)] flex items-center justify-center cursor-pointer"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            )
          }
          footer={
            <>
              <CompactButton variant="outlined" onClick={() => setEditingPay(null)} disabled={epBusy}>
                Cancel
              </CompactButton>
              <CompactButton
                variant="emerald"
                disabled={epBusy}
                onClick={async () => {
                  if (!editingPay) return;
                  setEpBusy(true);
                  try {
                    await updatePaymentRecord({
                      ownerId: activeOwnerId,
                      isSubUser,
                      payment: editingPay,
                      amount: Number(epAmt) || 0,
                      note: epNote,
                      existingLedgers: ledgers,
                      allOrders: orders,
                      allPayments: payments,
                    });
                    showToast('Payment updated');
                    setEditingPay(null);
                  } finally {
                    setEpBusy(false);
                  }
                }}
              >
                {epBusy ? 'Saving...' : 'Save Changes'}
              </CompactButton>
            </>
          }
        >
          <div className="space-y-3">
            <CompactInput label="Amount" type="number" value={epAmt} onChange={(e) => setEpAmt(e.target.value)} />
            <CompactInput label="Note" value={epNote} onChange={(e) => setEpNote(e.target.value)} />
          </div>
        </ModalSheet>

        <ReceiptModal open={Boolean(receipt)} onClose={() => setReceipt(null)} payload={receipt} onToast={showToast} />
      </div>
    );
  }

  // ==================== CUSTOMER WORKSPACE DETAILS ====================
  const renderDetails = (c: Customer) => (
    <div className="space-y-3 md:space-y-4 animate-tsm-in">
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => setSelectedId(null)}
          className="md:hidden w-8 h-8 rounded-full bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] flex items-center justify-center cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
        <h2 className="tsm-font-display text-lg md:text-xl font-bold truncate" dir="auto">
          {c.name}&apos;s Workspace Details
        </h2>
      </div>

      {/* Top Profile Card */}
      <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-3 flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-11 h-11 rounded-2xl tsm-grad-gold flex items-center justify-center text-white font-bold text-sm shrink-0">
            {getInitials(c.name)}
          </div>
          <div className="min-w-0">
            <div className="font-bold text-sm truncate" dir="auto">{c.name}</div>
            <div className="text-[11px] text-[var(--tsm-on-surface-variant)] truncate">
              {c.phone || 'No phone'}
            </div>
            {c.address && (
              <div className="text-[11px] text-[var(--tsm-on-surface-variant)] truncate" dir="auto">
                {c.address}
              </div>
            )}
          </div>
        </div>
        {!isSubUser && (
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => openEditCustomer(c)}
              className="w-8 h-8 rounded-full bg-[var(--tsm-surface-variant)] flex items-center justify-center cursor-pointer"
              aria-label="Edit customer"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setDelCust(c)}
              className="w-8 h-8 rounded-full bg-[var(--tsm-error-container)] text-[var(--tsm-error)] flex items-center justify-center cursor-pointer"
              aria-label="Delete customer"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* FINANCIAL LEDGER BOOK Card (Owner only — hidden for helpers matching Android) */}
      {!isSubUser && (
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-3 space-y-2.5">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-primary)]">
            Financial Ledger Book
          </div>
          <div className="grid grid-cols-3 gap-2 text-center">
            <div
              className={`rounded-xl py-2 px-1 ${
                ledgerDebt > 0
                  ? 'bg-[var(--tsm-error-container)] text-[var(--tsm-error)]'
                  : 'bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)]'
              }`}
            >
              <div className="text-[9px] font-bold uppercase">Debt Due</div>
              <div className="tsm-font-display text-base font-bold">{formatCompactAmount(Math.max(0, ledgerDebt))}</div>
            </div>
            <div className="rounded-xl py-2 px-1 bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)]">
              <div className="text-[9px] font-bold uppercase">Paid</div>
              <div className="tsm-font-display text-base font-bold">{formatCompactAmount(ledgerTotalPaid)}</div>
            </div>
            <div className="rounded-xl py-2 px-1 bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface)]">
              <div className="text-[9px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Billed</div>
              <div className="tsm-font-display text-base font-bold">{formatCompactAmount(ledgerTotalBilled)}</div>
            </div>
          </div>
          <CompactButton variant="gold" size="md" className="w-full" onClick={() => setShowLedger(true)}>
            <BookOpen className="w-3.5 h-3.5" />
            <span>Open Ledger Book</span>
          </CompactButton>
        </div>
      )}

      {/* Saved Measurements */}
      <div className="flex items-center justify-between gap-2 pt-1">
        <h3 className="tsm-font-display text-base font-bold">
          Saved Measurements ({selectedMeasurements.length})
        </h3>
        <CompactButton variant="outlined" size="xs" onClick={openAddMeasurement}>
          <Plus className="w-3 h-3" />
          <span>Add Measurements</span>
        </CompactButton>
      </div>

      {selectedMeasurements.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--tsm-outline)] p-5 text-center text-xs text-[var(--tsm-on-surface-variant)]">
          No measurement cards saved yet for this customer.
        </div>
      ) : (
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-2 md:gap-2.5">
          {selectedMeasurements.map((m) => {
            const vals = measurementValues.filter((v) => !v.isDeleted && v.measurementId === m.id);
            return (
              <div
                key={m.id}
                className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] hover:border-[var(--tsm-primary)]/40 transition p-3 flex items-center justify-between gap-2"
              >
                <div className="min-w-0">
                  <div className="text-xs font-bold truncate" dir="auto">
                    {m.title || m.templateName}
                  </div>
                  <div className="text-[10px] text-[var(--tsm-on-surface-variant)] mt-0.5">
                    {m.templateName} • {fmtShortDate(m.date)}
                  </div>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <CompactButton
                    variant="outlined"
                    size="xs"
                    onClick={() =>
                      setReceipt({
                        kind: 'SIZING_TICKET',
                        shopName: ownerShopName,
                        shopPhone: ownerPhone,
                        shopAddress: ownerAddress,
                        customer: c,
                        measurement: m,
                        values: vals,
                      })
                    }
                  >
                    <Receipt className="w-3 h-3" />
                    <span>Receipt</span>
                  </CompactButton>
                  {!isSubUser && (
                    <>
                      <CompactButton variant="outlined" size="xs" onClick={() => openEditMeasurement(m)}>
                        Edit
                      </CompactButton>
                      <button
                        type="button"
                        onClick={() => setDelMeas(m)}
                        aria-label="Delete Measurement"
                        className="w-6 h-6 rounded-full bg-[var(--tsm-error-container)] text-[var(--tsm-error)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  // Mobile: full-screen details
  const mobileShowingDetails = Boolean(selectedCustomer);

  // Desktop overview metrics shown when no customer is selected
  const totalMeasCards = customerMeasurements.filter(
    (m) => !m.isDeleted && activeCustomerIds.has(m.customerId)
  ).length;
  const activeLedgers: LedgerRecord[] = Array.from(latestLedgerByCustomerId.values());
  const totalClientsDue = activeLedgers
    .filter((l) => l.pendingDebt > 0.01)
    .reduce((s, l) => s + l.pendingDebt, 0);
  const totalClientsPaid = activeLedgers.reduce((s, l) => s + (l.amountPaid || 0), 0);

  return (
    <div className="space-y-3">
      <div className="md:grid md:grid-cols-12 md:gap-5 items-start">
        {/* Left List Column */}
        <div
          className={`md:col-span-5 xl:col-span-4 space-y-2.5 md:sticky md:top-[76px] md:max-h-[calc(100vh-108px)] md:flex md:flex-col ${
            mobileShowingDetails ? 'hidden md:flex' : 'block md:flex'
          }`}
        >
          <div className="flex items-center gap-2 shrink-0">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[var(--tsm-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search customer name or contact..."
                className="w-full h-9 pl-9 pr-3 rounded-xl border border-[var(--tsm-outline-variant)] bg-[var(--tsm-surface)] text-xs focus:outline-none focus:border-[var(--tsm-primary)]"
              />
            </div>
            <div className="hidden md:block shrink-0">
              <CompactButton variant="gold" size="md" onClick={openAddCustomer}>
                <Plus className="w-4 h-4" />
                <span>Customer</span>
              </CompactButton>
            </div>
          </div>

          <div className="flex items-center justify-between gap-2 shrink-0 relative">
            <h2 className="tsm-font-display text-lg font-bold">Client Directory</h2>
            <div className="relative">
              <button
                type="button"
                onClick={() => setShowSortMenu((v) => !v)}
                className="h-6 px-2.5 rounded-full bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] text-[10px] font-bold cursor-pointer tabular-nums"
              >
                {!search.trim() && sortMode !== 'PENDING_DEBT'
                  ? `${customers.length} Clients`
                  : `${filteredCustomers.length}/${customers.length}`}{' '}
                |{' '}
                {sortMode === 'NAME_AZ'
                  ? 'A–Z ▾'
                  : sortMode === 'NAME_ZA'
                  ? 'Z–A ▾'
                  : sortMode === 'PENDING_DEBT'
                  ? 'Due ▾'
                  : sortMode === 'DATE_OLDEST'
                  ? 'Old ▾'
                  : 'New ▾'}
              </button>
              {showSortMenu && (
                <>
                  <div className="fixed inset-0 z-20" onClick={() => setShowSortMenu(false)} />
                  <div className="absolute right-0 mt-1 w-44 rounded-xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] shadow-xl z-30 py-1 text-xs">
                    {([
                      ['NAME_AZ', 'Name: A to Z'],
                      ['NAME_ZA', 'Name: Z to A'],
                      ...(!isSubUser ? [['PENDING_DEBT', 'Pending Debt'] as [CustomerSortOption, string]] : []),
                      ['DATE_NEWEST', 'Date: Newest First'],
                      ['DATE_OLDEST', 'Date: Oldest First'],
                    ] as Array<[CustomerSortOption, string]>).map(([opt, label]) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => {
                          setSortMode(opt);
                          try {
                            localStorage.setItem('customer_sort_option_v2', opt);
                          } catch {
                            // ignore
                          }
                          setShowSortMenu(false);
                        }}
                        className={`w-full px-3 py-1.5 text-left flex items-center justify-between cursor-pointer hover:bg-[var(--tsm-primary-container)]/40 ${
                          sortMode === opt
                            ? 'font-bold text-[var(--tsm-primary)]'
                            : opt === 'PENDING_DEBT'
                            ? 'text-[var(--tsm-error)] font-medium'
                            : 'text-[var(--tsm-on-surface)]'
                        }`}
                      >
                        <span>{label}</span>
                        {sortMode === opt && <span>✓</span>}
                      </button>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="md:flex-1 md:overflow-y-auto md:pr-1 space-y-2">
            {filteredCustomers.length === 0 ? (
              sortMode === 'PENDING_DEBT' && !search.trim() ? (
                <EmptyState
                  icon={<Users className="w-5 h-5" />}
                  title="No Pending Debt"
                  subtitle="All customers have cleared their pending balances."
                />
              ) : (
                <EmptyState
                  icon={<Users className="w-5 h-5" />}
                  title="No Tailoring Customers"
                  subtitle="Tap '+ Customer' to create customer profiles, ledger accounts, and bespoke measurement cards."
                  action={
                    <CompactButton variant="gold" onClick={openAddCustomer}>
                      <Plus className="w-3.5 h-3.5" />
                      <span>Customer</span>
                    </CompactButton>
                  }
                />
              )
            ) : (
              filteredCustomers.map((c) => {
                const active = selectedId === c.id;
                const cDue = debtByCustomerId.get(c.id) || 0;
                const hasPendingDebt = cDue > 0.01;
                return (
                  <div
                    key={c.id}
                    onClick={() => setSelectedId(c.id)}
                    className={`rounded-2xl bg-[var(--tsm-surface)] border p-2.5 flex items-center justify-between gap-2.5 cursor-pointer transition ${
                      active
                        ? 'border-[var(--tsm-primary)] bg-[var(--tsm-primary-container)]/30'
                        : 'border-[var(--tsm-outline-variant)] hover:border-[var(--tsm-primary)]/45'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative shrink-0">
                        <div className={`w-10 h-10 rounded-xl font-bold text-xs flex items-center justify-center ${active ? 'tsm-grad-gold text-white' : 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)]'}`}>
                          {getInitials(c.name)}
                        </div>
                        {!isSubUser && hasPendingDebt && (
                          <span
                            title="Pending balance due"
                            className="md:hidden absolute -top-0.5 -right-0.5 w-1.5 h-1.5 rounded-full bg-[var(--tsm-error)] ring-1 ring-[var(--tsm-surface)]"
                          />
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" dir="auto">{c.name}</div>
                        <div className="text-[10px] text-[var(--tsm-on-surface-variant)] truncate">
                          {c.phone || 'No phone'}
                        </div>
                        {c.address && (
                          <div className="text-[10px] text-[var(--tsm-on-surface-variant)]/80 truncate" dir="auto">
                            {c.address}
                          </div>
                        )}
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5">
                      {!isSubUser && cDue > 0 && (
                        <span className="hidden md:inline-flex h-6 px-2 rounded-full bg-[var(--tsm-error-container)] text-[var(--tsm-error)] text-[10px] font-bold items-center tabular-nums">
                          Due {formatCompactAmount(cDue)}
                        </span>
                      )}
                      <span className="md:hidden h-7 px-2.5 rounded-lg tsm-grad-gold text-[10px] font-bold inline-flex items-center gap-1 shrink-0">
                        <span>Details</span>
                        <ArrowRight className="w-3 h-3" />
                      </span>
                      <ArrowRight className={`hidden md:block w-4 h-4 ${active ? 'text-[var(--tsm-primary)]' : 'text-[var(--tsm-outline)]'}`} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right Detail Column (Tablet/Desktop split or mobile full-screen) */}
        <div className={`md:col-span-7 xl:col-span-8 ${mobileShowingDetails ? 'block' : 'hidden md:block'}`}>
          {selectedCustomer ? (
            renderDetails(selectedCustomer)
          ) : (
            <div className="hidden md:block space-y-4 animate-tsm-in">
              <div className={`grid gap-3.5 ${isSubUser ? 'grid-cols-2' : 'grid-cols-2 xl:grid-cols-3'}`}>
                <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-on-surface-variant)]">Total Clients</div>
                  <div className="tsm-font-display text-2xl font-bold mt-1.5 tabular-nums">{customers.length}</div>
                </div>
                <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-primary)]">Saved Size Cards</div>
                  <div className="tsm-font-display text-2xl font-bold mt-1.5 tabular-nums text-[var(--tsm-primary)]">{totalMeasCards}</div>
                </div>
                {!isSubUser && (
                  <div className="rounded-2xl bg-[var(--tsm-error-container)]/70 border border-[var(--tsm-error)]/25 p-4 col-span-2 xl:col-span-1">
                    <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-error)]">Pending Balance Due</div>
                    <div className="tsm-font-display text-2xl font-bold mt-1.5 tabular-nums text-[var(--tsm-error)]">{formatCompactAmount(totalClientsDue)}</div>
                    <div className="text-[10px] text-[var(--tsm-on-surface-variant)] mt-0.5 tabular-nums">
                      Collected: {formatCompactAmount(totalClientsPaid)}
                    </div>
                  </div>
                )}
              </div>

              <div className="rounded-2xl border border-dashed border-[var(--tsm-outline)] bg-[var(--tsm-surface)]/60 p-10 text-center flex flex-col items-center justify-center gap-2.5">
                <div className="w-12 h-12 rounded-2xl bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] flex items-center justify-center">
                  <Users className="w-6 h-6" />
                </div>
                <h3 className="tsm-font-display text-lg font-bold">Select a Client</h3>
                <p className="text-xs text-[var(--tsm-on-surface-variant)] max-w-sm leading-relaxed">
                  Choose a customer from the directory on the left to inspect saved sizing tickets, edit details, print receipts, or manage their ledger book.
                </p>
                <CompactButton variant="gold" size="md" onClick={openAddCustomer} className="mt-1">
                  <Plus className="w-4 h-4" />
                  <span>Add New Customer</span>
                </CompactButton>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile-only Gold FAB "+ Customer" */}
      {!mobileShowingDetails && (
        <button
          type="button"
          onClick={openAddCustomer}
          className="md:hidden fixed bottom-20 right-4 z-30 h-11 px-4 rounded-2xl tsm-grad-gold shadow-lg flex items-center gap-1.5 text-xs font-bold cursor-pointer hover:brightness-105 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Customer</span>
        </button>
      )}

      {/* Add/Edit Customer Modal */}
      <ModalSheet
        open={custModal.open}
        onClose={() => !cBusy && setCustModal({ open: false, editing: null })}
        title={custModal.editing ? 'Edit Customer' : 'Add Customer'}
        maxWidth="max-w-sm"
        footer={
          <>
            <CompactButton variant="outlined" onClick={() => setCustModal({ open: false, editing: null })} disabled={cBusy}>
              Cancel
            </CompactButton>
            <CompactButton variant="gold" onClick={() => void handleSaveCustomer()} disabled={!cName.trim() || cBusy}>
              {cBusy ? 'Saving...' : custModal.editing ? 'Save Changes' : 'Create Customer'}
            </CompactButton>
          </>
        }
      >
        <div className="space-y-3">
          <CompactInput label="Customer Name" value={cName} onChange={(e) => setCName(e.target.value)} placeholder="Full name" />
          <CompactInput label="Phone Number" value={cPhone} onChange={(e) => setCPhone(e.target.value)} placeholder="03..." />
          <CompactInput label="Address" value={cAddress} onChange={(e) => setCAddress(e.target.value)} placeholder="Area / City" />
        </div>
      </ModalSheet>

      {/* Add/Edit Measurements Modal */}
      <ModalSheet
        open={measModal.open}
        onClose={() => !mBusy && setMeasModal({ open: false, editing: null, templateId: '' })}
        title={measModal.editing ? 'Edit Measurements' : 'Add Measurements'}
        subtitle={selectedCustomer?.name}
        maxWidth="max-w-md"
        footer={
          <>
            <CompactButton variant="outlined" onClick={() => setMeasModal({ open: false, editing: null, templateId: '' })} disabled={mBusy}>
              Cancel
            </CompactButton>
            <CompactButton variant="gold" onClick={() => void handleSaveMeasurement()} disabled={mBusy}>
              {mBusy ? 'Saving...' : 'Save Measurements'}
            </CompactButton>
          </>
        }
      >
        <div className="space-y-3">
          {!measModal.editing && templates.length > 0 && (
            <label className="block">
              <span className="block text-[11px] font-semibold text-[var(--tsm-on-surface-variant)] mb-1">
                Sizing Template
              </span>
              <select
                value={measModal.templateId}
                onChange={(e) => {
                  const tpl = templates.find((t) => t.id === e.target.value);
                  setMeasModal((prev) => ({ ...prev, templateId: e.target.value }));
                  if (tpl) setMTitle(tpl.name);
                }}
                className="w-full h-9 px-2.5 rounded-lg border border-[var(--tsm-outline)] bg-[var(--tsm-surface)] text-xs"
              >
                {templates.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                  </option>
                ))}
              </select>
            </label>
          )}

          <CompactInput label="Card Title" value={mTitle} onChange={(e) => setMTitle(e.target.value)} />

          {activeTemplateFields.filter((f) => !f.isDemand).length > 0 && (
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-primary)]">
                Measurements
              </div>
              {activeTemplateFields.filter((f) => !f.isDemand).map(renderFieldInput)}
            </div>
          )}

          {activeTemplateFields.filter((f) => f.isDemand).length > 0 && (
            <div className="space-y-2">
              <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-tertiary)]">
                Style Demands
              </div>
              {activeTemplateFields.filter((f) => f.isDemand).map(renderFieldInput)}
            </div>
          )}

          <CompactTextarea
            label="Additional Notes"
            rows={2}
            value={mGlobalNote}
            onChange={(e) => setMGlobalNote(e.target.value)}
            placeholder="Extra cutting or stitching instructions..."
          />
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(delCust) && !isSubUser}
        title="Delete Customer"
        message={`Remove "${delCust?.name}" from your client directory?`}
        confirmLabel="Delete"
        busy={delBusy}
        onCancel={() => setDelCust(null)}
        onConfirm={async () => {
          if (!delCust) return;
          setDelBusy(true);
          try {
            await softDeleteCustomer(activeOwnerId, delCust.id, { isSubUser });
            showToast('Customer deleted');
            if (selectedId === delCust.id) setSelectedId(null);
            setDelCust(null);
          } catch (e) {
            showToast(e instanceof Error ? e.message : 'Failed to delete customer');
          } finally {
            setDelBusy(false);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(delMeas) && !isSubUser}
        title="Delete Measurement Card"
        message={`Remove "${delMeas?.title}" from this customer's measurements?`}
        confirmLabel="Delete"
        busy={delBusy}
        onCancel={() => setDelMeas(null)}
        onConfirm={async () => {
          if (!delMeas) return;
          setDelBusy(true);
          try {
            const relIds = measurementValues.filter((v) => v.measurementId === delMeas.id).map((v) => v.id);
            await softDeleteCustomerMeasurement(activeOwnerId, delMeas.id, relIds, { isSubUser });
            showToast('Measurement deleted');
            setDelMeas(null);
          } catch (e) {
            showToast(e instanceof Error ? e.message : 'Failed to delete measurement');
          } finally {
            setDelBusy(false);
          }
        }}
      />

      <ReceiptModal open={Boolean(receipt)} onClose={() => setReceipt(null)} payload={receipt} onToast={showToast} />
    </div>
  );
};
