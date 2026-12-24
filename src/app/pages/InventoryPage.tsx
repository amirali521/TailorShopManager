import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronRight,
  Package,
  Pencil,
  Plus,
  ReceiptText,
  Trash2,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { fmtDayMonth, formatCompactAmount, formatPlainQty } from '../firebase/format';
import { saveInventoryItem, softDeleteInventoryItem } from '../services/ledgerService';
import type { B2bLedgerEntry, Customer, InventoryItem, OrderRecord } from '../types/models';
import {
  CompactButton,
  CompactInput,
  ConfirmDialog,
  EmptyState,
  FilterPill24,
  ModalSheet,
} from '../components/CompactUI';

type SaleSource = 'CUSTOMER' | 'B2B';

interface InventorySaleRecord {
  id: string;
  source: SaleSource;
  itemName: string;
  partyId: string;
  partyName: string;
  quantity: number;
  unitPrice: number;
  totalSale: number;
  unitCost: number;
  totalCost: number;
  profit: number;
  timestamp: number;
}

function buildInventorySaleRecords(
  inventory: InventoryItem[],
  orders: OrderRecord[],
  customers: Customer[],
  b2bSellerEntries: B2bLedgerEntry[]
): InventorySaleRecord[] {
  const invById = new Map<string, InventoryItem>();
  const invByName = new Map<string, InventoryItem>();
  inventory.forEach((item) => {
    invById.set(item.id, item);
    if (!item.isDeleted) {
      invByName.set(item.name.trim().toLowerCase(), item);
    }
  });
  const customersById = new Map<string, Customer>();
  customers.forEach((c) => customersById.set(c.id, c));

  const records: InventorySaleRecord[] = [];

  // 1. B2B Partner sales linked to inventory
  b2bSellerEntries
    .filter((e) => e.entryType === 'ORDER')
    .forEach((entry) => {
      (entry.items || [])
        .filter((line) => Boolean((line.inventoryItemId || '').trim()))
        .forEach((line, idx) => {
          const lineName = (line.name || '').trim();
          const matchedInv =
            (line.inventoryItemId ? invById.get(line.inventoryItemId) : undefined) ||
            invByName.get(lineName.toLowerCase());
          const resolvedUnitCost =
            (line.costPrice || 0) > 0
              ? line.costPrice || 0
              : matchedInv
              ? matchedInv.purchasePrice
              : 0;
          const qty = Number(line.quantity) || 0;
          const totalSale = (line.total || 0) > 0 ? line.total : (line.unitPrice || 0) * qty;
          const totalCost = resolvedUnitCost * qty;
          records.push({
            id: `b2b_${entry.id}_${idx}_${line.inventoryItemId || ''}`,
            source: 'B2B',
            itemName: lineName || matchedInv?.name || 'Material',
            partyId: entry.buyerId,
            partyName: (entry.buyerName || '').trim() || 'B2B Partner',
            quantity: qty,
            unitPrice: (line.unitPrice || 0) > 0 ? line.unitPrice : qty > 0 ? totalSale / qty : 0,
            totalSale,
            unitCost: resolvedUnitCost,
            totalCost,
            profit: totalSale - totalCost,
            timestamp: entry.createdAt || 0,
          });
        });
    });

  // 2. Customer Ledger sales matching inventory items (or prefixed with "Inventory:")
  orders
    .filter((o) => !o.isDeleted && String(o.status || '').toUpperCase() !== 'RETURNED')
    .forEach((order) => {
      const rawName = (order.itemName || '').trim();
      const lowerRaw = rawName.toLowerCase();
      if (lowerRaw.startsWith('stitching:') || lowerRaw.startsWith('work:')) {
        return;
      }
      const hasInvPrefix = lowerRaw.startsWith('inventory:');
      const cleanName = hasInvPrefix ? rawName.slice(rawName.indexOf(':') + 1).trim() : rawName;
      const matchedInv = invByName.get(cleanName.toLowerCase());
      if (!matchedInv) return;

      const matchedCustomer = customersById.get(order.customerId);
      if (!matchedCustomer) return;

      const qty = Math.max(1, Number(order.quantity) || 1);
      const unitPrice = Number(order.price) || 0;
      const totalSale = unitPrice * qty;
      const unitCost = matchedInv.purchasePrice || 0;
      const totalCost = unitCost * qty;
      const customerName = (matchedCustomer.name || '').trim() || 'Customer';

      records.push({
        id: `cust_${order.id}`,
        source: 'CUSTOMER',
        itemName: cleanName || matchedInv.name,
        partyId: order.customerId,
        partyName: customerName,
        quantity: qty,
        unitPrice,
        totalSale,
        unitCost,
        totalCost,
        profit: totalSale - totalCost,
        timestamp: order.orderDate || 0,
      });
    });

  return records.sort((a, b) => b.timestamp - a.timestamp);
}

interface InventoryPageProps {
  onOpenCustomerLedger?: (customerId: string) => void;
  onOpenB2bPartnerLedger?: (partnerId: string, partnerName: string) => void;
}

export const InventoryPage: React.FC<InventoryPageProps> = ({
  onOpenCustomerLedger,
  onOpenB2bPartnerLedger,
}) => {
  const { activeOwnerId, isSubUser, inventory, sellerEntries, orders, customers, showToast } = useApp();

  const [subTab, setSubTab] = useState<'inventory' | 'record' | 'low'>('inventory');
  const [recordFilter, setRecordFilter] = useState<'ALL' | 'CUSTOMER' | 'B2B'>('ALL');

  const [modal, setModal] = useState<{ open: boolean; editing: InventoryItem | null }>({
    open: false,
    editing: null,
  });
  const [name, setName] = useState('');
  const [unitType, setUnitType] = useState<'Meters' | 'Suits'>('Meters');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [stockQty, setStockQty] = useState('');
  const [busy, setBusy] = useState(false);
  const [delItem, setDelItem] = useState<InventoryItem | null>(null);
  const [delBusy, setDelBusy] = useState(false);

  const saleRecords = useMemo(
    () => buildInventorySaleRecords(inventory, orders, customers, sellerEntries),
    [inventory, orders, customers, sellerEntries]
  );

  const lowStockItems = useMemo(
    () => inventory.filter((item) => item.stockQuantity <= 3),
    [inventory]
  );

  const filteredRecords = useMemo(() => {
    if (recordFilter === 'ALL') return saleRecords;
    return saleRecords.filter((r) => r.source === recordFilter);
  }, [saleRecords, recordFilter]);

  const customerRecordCount = useMemo(
    () => saleRecords.filter((r) => r.source === 'CUSTOMER').length,
    [saleRecords]
  );
  const b2bRecordCount = useMemo(
    () => saleRecords.filter((r) => r.source === 'B2B').length,
    [saleRecords]
  );

  // Real stock metrics matching Android CompactStockSummaryCard
  const summary = useMemo(() => {
    const stockPurchaseValue = inventory.reduce((s, i) => s + i.purchasePrice * i.stockQuantity, 0);
    const totalSales = saleRecords.reduce((s, r) => s + r.totalSale, 0);
    const totalSalesProfit = saleRecords.reduce((s, r) => s + r.profit, 0);
    const totalUnits = inventory.reduce((s, i) => s + i.stockQuantity, 0);
    return { stockPurchaseValue, totalSales, totalSalesProfit, totalUnits };
  }, [inventory, saleRecords]);

  const isLoss = summary.totalSalesProfit < 0;
  const profitLabel = isLoss ? 'Sales Loss' : 'Sales Profit';
  const profitDisplay =
    isLoss
      ? formatCompactAmount(summary.totalSalesProfit)
      : summary.totalSalesProfit > 0
      ? `+${formatCompactAmount(summary.totalSalesProfit)}`
      : '0';

  const openAdd = () => {
    setName('');
    setUnitType('Meters');
    setPurchasePrice('');
    setSellingPrice('');
    setStockQty('');
    setModal({ open: true, editing: null });
  };

  const openEdit = (item: InventoryItem) => {
    setName(item.name);
    setUnitType(item.unitType === 'Suits' ? 'Suits' : 'Meters');
    setPurchasePrice(String(item.purchasePrice));
    setSellingPrice(String(item.sellingPrice));
    setStockQty(String(item.stockQuantity));
    setModal({ open: true, editing: item });
  };

  const handleSave = async () => {
    if (isSubUser || !name.trim() || busy) return;
    setBusy(true);
    try {
      await saveInventoryItem(
        activeOwnerId,
        {
          id: modal.editing?.id,
          name,
          unitType,
          purchasePrice: Number(purchasePrice) || 0,
          sellingPrice: Number(sellingPrice) || 0,
          stockQuantity: Math.round(Number(stockQty) || 0),
        },
        { isSubUser }
      );
      showToast(modal.editing ? 'Supply item updated' : 'Supply item added');
      setModal({ open: false, editing: null });
    } catch (e) {
      showToast(e instanceof Error ? e.message : 'Failed to save item');
    } finally {
      setBusy(false);
    }
  };

  const renderItemCard = (item: InventoryItem) => {
    const isLowStock = item.stockQuantity <= 3;
    const totalItemValue = item.sellingPrice * item.stockQuantity;
    const unitProfit = item.sellingPrice - item.purchasePrice;
    return (
      <div
        key={item.id}
        className={`rounded-2xl bg-[var(--tsm-surface)] border transition p-3 md:p-4 flex flex-col gap-2 ${
          isLowStock
            ? 'border-[var(--tsm-error)]/35 hover:border-[var(--tsm-error)]/60'
            : 'border-[var(--tsm-outline-variant)] hover:border-[var(--tsm-tertiary)]/45'
        }`}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0 flex items-baseline gap-1.5 flex-wrap">
            <span className="text-xs md:text-sm font-bold truncate" dir="auto">{item.name}</span>
            {item.unitType && (
              <span className="text-[10px] md:text-[11px] text-[var(--tsm-on-surface-variant)]">
                • {item.unitType}
              </span>
            )}
          </div>
          <span
            className={`h-6 px-2.5 rounded-full text-white text-[10px] font-bold inline-flex items-center shrink-0 tabular-nums ${
              isLowStock ? 'tsm-grad-crimson' : 'tsm-grad-emerald'
            }`}
          >
            Stock: {item.stockQuantity}
          </span>
        </div>

        <div className="md:hidden text-[11px] text-[var(--tsm-on-surface-variant)]">
          Cost: <strong className="text-[var(--tsm-on-surface)]">{formatCompactAmount(item.purchasePrice)}</strong> • Sell:{' '}
          <strong className="text-[var(--tsm-on-surface)]">{formatCompactAmount(item.sellingPrice)}</strong>
        </div>

        <div className="hidden md:grid grid-cols-3 gap-2 rounded-xl bg-[var(--tsm-bg)] border border-[var(--tsm-outline-variant)]/70 p-2.5">
          <div>
            <div className="text-[9px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Cost</div>
            <div className="text-xs font-bold tabular-nums mt-0.5">{formatCompactAmount(item.purchasePrice)}</div>
          </div>
          <div>
            <div className="text-[9px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Sell</div>
            <div className="text-xs font-bold tabular-nums mt-0.5">{formatCompactAmount(item.sellingPrice)}</div>
          </div>
          <div className="text-right">
            <div className="text-[9px] font-bold uppercase text-[var(--tsm-on-surface-variant)]">Stock Val</div>
            <div className="text-xs font-bold tabular-nums mt-0.5">{formatCompactAmount(totalItemValue)}</div>
          </div>
        </div>

        <div className="flex items-center justify-between pt-2 border-t border-[var(--tsm-outline-variant)]">
          <span
            className={`text-[11px] font-bold tabular-nums ${
              unitProfit >= 0 ? 'text-[var(--tsm-tertiary)]' : 'text-[var(--tsm-error)]'
            }`}
          >
            Margin/Unit: {unitProfit >= 0 ? '+' : ''}
            {formatCompactAmount(unitProfit)}
          </span>
          {!isSubUser && (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => openEdit(item)}
                aria-label="Edit item"
                className="w-7 h-7 rounded-lg bg-[var(--tsm-primary-container)]/70 text-[var(--tsm-primary)] hover:brightness-95 flex items-center justify-center cursor-pointer transition"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setDelItem(item)}
                aria-label="Delete item"
                className="w-7 h-7 rounded-lg bg-[var(--tsm-error-container)] text-[var(--tsm-error)] hover:brightness-95 flex items-center justify-center cursor-pointer transition"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderSaleRecordCard = (rec: InventorySaleRecord) => {
    const isB2b = rec.source === 'B2B';
    const recIsLoss = rec.profit < 0;
    const profitText =
      recIsLoss
        ? formatCompactAmount(rec.profit)
        : rec.profit > 0
        ? `+${formatCompactAmount(rec.profit)}`
        : '0';

    return (
      <div
        key={rec.id}
        onClick={() => {
          if (rec.source === 'CUSTOMER') {
            const exists = customers.some((c) => c.id === rec.partyId);
            if (exists && onOpenCustomerLedger) onOpenCustomerLedger(rec.partyId);
            else showToast('Customer record not found');
          } else {
            if (rec.partyId && onOpenB2bPartnerLedger) onOpenB2bPartnerLedger(rec.partyId, rec.partyName);
            else showToast('B2B partner not found');
          }
        }}
        className="rounded-xl md:rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] hover:border-[var(--tsm-tertiary)]/50 transition p-3 flex items-center justify-between gap-2 cursor-pointer"
      >
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex items-center gap-1.5 min-w-0">
            <span className="text-xs md:text-sm font-bold truncate" dir="auto">{rec.itemName}</span>
            <span
              className={`px-1.5 py-0.5 rounded-full text-[9px] font-bold shrink-0 ${
                isB2b
                  ? 'bg-[var(--tsm-b2b-tint)] text-[var(--tsm-b2b-teal)]'
                  : 'bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)]'
              }`}
            >
              {isB2b ? 'B2B' : 'Customer'}
            </span>
            {rec.timestamp > 0 && (
              <span className="ml-auto text-[10px] text-[var(--tsm-on-surface-variant)] shrink-0 tabular-nums">
                {fmtDayMonth(rec.timestamp)}
              </span>
            )}
          </div>

          <div className="text-[11px] text-[var(--tsm-on-surface-variant)] truncate tabular-nums">
            {rec.partyName} • Qty {formatPlainQty(rec.quantity)} × {formatCompactAmount(rec.unitPrice)}
          </div>

          <div className="flex items-center justify-between gap-2 pt-0.5">
            <span className="text-[11px] font-medium text-[var(--tsm-on-surface)]/85 tabular-nums truncate">
              Sale: {formatCompactAmount(rec.totalSale)} • Cost: {formatCompactAmount(rec.totalCost)}
            </span>
            <span
              className={`px-1.5 py-0.5 rounded-md text-[10px] font-bold tabular-nums shrink-0 ${
                recIsLoss
                  ? 'bg-[var(--tsm-error-container)] text-[var(--tsm-error)]'
                  : 'bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)]'
              }`}
            >
              {profitText}
            </span>
          </div>
        </div>

        <ChevronRight className="w-4 h-4 text-[var(--tsm-on-surface-variant)]/70 shrink-0" />
      </div>
    );
  };

  return (
    <div className="space-y-3 md:space-y-4 animate-tsm-in">
      {/* Desktop / Tablet Page Header */}
      <div className="hidden md:flex items-center justify-between gap-3">
        <div>
          <h2 className="tsm-font-display text-2xl font-bold leading-tight">Inventory &amp; Supplies</h2>
          <p className="text-xs text-[var(--tsm-on-surface-variant)] mt-0.5">
            Track threads, cloth rolls, buttons, and sewing materials with real sales profit.
          </p>
        </div>
        {!isSubUser && (
          <CompactButton variant="emerald" size="md" onClick={openAdd}>
            <Plus className="w-4 h-4" />
            <span>Add Material</span>
          </CompactButton>
        )}
      </div>

      {inventory.length === 0 && saleRecords.length === 0 ? (
        <EmptyState
          icon={<Package className="w-5 h-5" />}
          title="Empty Tailor Supplies"
          subtitle="Track threads, cloth rolls, buttons, and sewing materials with real sales profit."
          action={
            !isSubUser ? (
              <CompactButton variant="emerald" onClick={openAdd}>
                <Plus className="w-3.5 h-3.5" />
                <span>Material</span>
              </CompactButton>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Compact Stock Summary Card (matches Android CompactStockSummaryCard) */}
          <div className="rounded-2xl tsm-grad-emerald px-3.5 py-3 md:px-5 md:py-4 shadow-md text-white space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[10px] font-bold uppercase tracking-wider opacity-85">
                Stock Summary
              </span>
              <span className="text-[10px] md:text-xs font-semibold opacity-85 tabular-nums">
                {inventory.length} {inventory.length === 1 ? 'item' : 'items'} • {summary.totalUnits} units
              </span>
            </div>

            <div className="grid grid-cols-3 divide-x divide-white/25 text-center md:text-left">
              <div className="pr-2 md:pr-4">
                <div className="text-[10px] opacity-80">Stock Value</div>
                <div className="tsm-font-display text-base md:text-2xl font-bold tabular-nums leading-tight mt-0.5">
                  {formatCompactAmount(summary.stockPurchaseValue)}
                </div>
              </div>
              <div className="px-2 md:px-4">
                <div className="text-[10px] opacity-80">Total Sales</div>
                <div className="tsm-font-display text-base md:text-2xl font-bold tabular-nums leading-tight mt-0.5">
                  {formatCompactAmount(summary.totalSales)}
                </div>
              </div>
              <div className="pl-2 md:pl-4">
                <div className="text-[10px] opacity-80">{profitLabel}</div>
                <div
                  className={`tsm-font-display text-base md:text-2xl font-bold tabular-nums leading-tight mt-0.5 ${
                    isLoss ? 'text-rose-200' : 'text-white'
                  }`}
                >
                  {profitDisplay}
                </div>
              </div>
            </div>
          </div>

          {/* 3-Tab Segmented Switcher: Inventory / Record / Low Stock */}
          <div className="grid grid-cols-3 gap-1 p-1 rounded-xl bg-[var(--tsm-surface-variant)]/70 border border-[var(--tsm-outline-variant)]">
            {([
              { id: 'inventory' as const, label: 'Inventory', count: inventory.length, alert: false },
              { id: 'record' as const, label: 'Record', count: saleRecords.length, alert: false },
              { id: 'low' as const, label: 'Low Stock', count: lowStockItems.length, alert: lowStockItems.length > 0 },
            ]).map((t) => {
              const selected = subTab === t.id;
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setSubTab(t.id)}
                  className={`h-8 md:h-9 px-2 rounded-lg text-[11px] md:text-xs flex items-center justify-center gap-1.5 cursor-pointer transition whitespace-nowrap ${
                    selected
                      ? 'bg-[var(--tsm-surface)] text-[var(--tsm-primary)] font-bold border border-[var(--tsm-outline-variant)] shadow-xs'
                      : 'text-[var(--tsm-on-surface-variant)] font-medium hover:text-[var(--tsm-on-surface)]'
                  }`}
                >
                  <span className="truncate">{t.label}</span>
                  {t.count > 0 && (
                    <span
                      className={`px-1.5 py-0.2 rounded-full text-[9px] font-bold tabular-nums ${
                        t.alert
                          ? 'bg-[var(--tsm-error-container)] text-[var(--tsm-error)]'
                          : selected
                          ? 'bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)]'
                          : 'bg-black/10 text-[var(--tsm-on-surface-variant)]'
                      }`}
                    >
                      {t.count}
                    </span>
                  )}
                </button>
              );
            })}
          </div>

          {/* Sub-Tab Content */}
          {subTab === 'inventory' &&
            (inventory.length === 0 ? (
              <EmptyState
                icon={<Package className="w-5 h-5" />}
                title="No Inventory Items"
                subtitle="Tap + Material to add fabrics, threads, or sewing supplies."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-4">
                {inventory.map(renderItemCard)}
              </div>
            ))}

          {subTab === 'record' && (
            <div className="space-y-2.5">
              {saleRecords.length > 0 && (
                <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
                  <FilterPill24
                    active={recordFilter === 'ALL'}
                    label={`All (${saleRecords.length})`}
                    onClick={() => setRecordFilter('ALL')}
                  />
                  <FilterPill24
                    active={recordFilter === 'CUSTOMER'}
                    label={`Customer (${customerRecordCount})`}
                    onClick={() => setRecordFilter('CUSTOMER')}
                  />
                  <FilterPill24
                    active={recordFilter === 'B2B'}
                    label={`B2B (${b2bRecordCount})`}
                    tone="teal"
                    onClick={() => setRecordFilter('B2B')}
                  />
                </div>
              )}

              {filteredRecords.length === 0 ? (
                <EmptyState
                  icon={<ReceiptText className="w-5 h-5" />}
                  title="No Sales Records Yet"
                  subtitle="Items sold through Customer Ledger or B2B Partner orders will appear here with actual profit."
                />
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2 md:gap-3">
                  {filteredRecords.map(renderSaleRecordCard)}
                </div>
              )}
            </div>
          )}

          {subTab === 'low' &&
            (lowStockItems.length === 0 ? (
              <EmptyState
                icon={<AlertTriangle className="w-5 h-5" />}
                title="All Stock Levels Healthy"
                subtitle="Items with 3 or fewer units left will appear here for quick restocking."
              />
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-4">
                {lowStockItems.map(renderItemCard)}
              </div>
            ))}
        </>
      )}

      {/* Mobile-only Emerald FAB "+ Material" */}
      {!isSubUser && (
        <button
          type="button"
          onClick={openAdd}
          className="md:hidden fixed bottom-20 right-4 z-30 h-11 px-4 rounded-2xl tsm-grad-emerald shadow-lg flex items-center gap-1.5 text-xs font-bold cursor-pointer hover:brightness-105 transition"
        >
          <Plus className="w-4 h-4" />
          <span>Material</span>
        </button>
      )}

      {/* Add / Edit Supply Item Modal */}
      <ModalSheet
        open={modal.open && !isSubUser}
        onClose={() => !busy && setModal({ open: false, editing: null })}
        title={modal.editing ? 'Edit Supply Item' : 'Add Supply Item'}
        maxWidth="max-w-sm"
        footer={
          <>
            <CompactButton variant="outlined" onClick={() => setModal({ open: false, editing: null })} disabled={busy}>
              Cancel
            </CompactButton>
            <CompactButton variant="emerald" onClick={() => void handleSave()} disabled={!name.trim() || busy}>
              {busy ? 'Saving...' : 'Save Item'}
            </CompactButton>
          </>
        }
      >
        <div className="space-y-3">
          <CompactInput label="Item Name" value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g., Cotton Wash & Wear" />
          <div>
            <span className="block text-[11px] font-semibold text-[var(--tsm-on-surface-variant)] mb-1">Unit Type</span>
            <div className="grid grid-cols-2 gap-2">
              {(['Suits', 'Meters'] as const).map((u) => (
                <button
                  key={u}
                  type="button"
                  onClick={() => setUnitType(u)}
                  className={`h-8 rounded-lg border text-xs font-semibold cursor-pointer ${
                    unitType === u
                      ? 'bg-[var(--tsm-tertiary)] text-white border-[var(--tsm-tertiary)]'
                      : 'bg-[var(--tsm-surface)] border-[var(--tsm-outline)]'
                  }`}
                >
                  {u}
                </button>
              ))}
            </div>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <CompactInput label="Purchase Price" type="number" value={purchasePrice} onChange={(e) => setPurchasePrice(e.target.value)} />
            <CompactInput label="Selling Price" type="number" value={sellingPrice} onChange={(e) => setSellingPrice(e.target.value)} />
          </div>
          <CompactInput label="Stock Quantity" type="number" value={stockQty} onChange={(e) => setStockQty(e.target.value)} />
        </div>
      </ModalSheet>

      <ConfirmDialog
        open={Boolean(delItem) && !isSubUser}
        title="Delete Supply Item"
        message={`Remove "${delItem?.name}" from inventory?`}
        confirmLabel="Delete"
        busy={delBusy}
        onCancel={() => setDelItem(null)}
        onConfirm={async () => {
          if (!delItem) return;
          setDelBusy(true);
          try {
            await softDeleteInventoryItem(activeOwnerId, delItem.id, { isSubUser });
            showToast('Item deleted');
            setDelItem(null);
          } catch (e) {
            showToast(e instanceof Error ? e.message : 'Failed to delete item');
          } finally {
            setDelBusy(false);
          }
        }}
      />
    </div>
  );
};
