import React, { useMemo, useState } from 'react';
import { Package, Pencil, Plus, Trash2 } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { formatCompactAmount } from '../firebase/format';
import { saveInventoryItem, softDeleteInventoryItem } from '../services/ledgerService';
import type { InventoryItem } from '../types/models';
import {
  CompactButton,
  CompactInput,
  ConfirmDialog,
  EmptyState,
  ModalSheet,
} from '../components/CompactUI';

export const InventoryPage: React.FC = () => {
  const { activeOwnerId, isSubUser, inventory, sellerEntries, showToast } = useApp();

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

  // Stock stats
  const stockStats = useMemo(() => {
    let totalCost = 0;
    let totalIncome = 0;
    let potentialProfit = 0;
    inventory.forEach((i) => {
      totalCost += i.purchasePrice * i.stockQuantity;
      totalIncome += i.sellingPrice * i.stockQuantity;
      potentialProfit += (i.sellingPrice - i.purchasePrice) * i.stockQuantity;
    });
    return { totalCost, totalIncome, potentialProfit };
  }, [inventory]);

  // STRICT RULE: B2B Stock Profit & Loss is ONLY calculated & displayed on the Inventory Page!
  const b2bStockPnl = useMemo(() => {
    let revenue = 0;
    let cost = 0;
    let qty = 0;
    sellerEntries
      .filter((e) => e.entryType === 'ORDER')
      .forEach((e) => {
        (e.items || []).forEach((line) => {
          if (line.inventoryItemId) {
            revenue += line.total || 0;
            cost += (line.costPrice || 0) * (line.quantity || 0);
            qty += line.quantity || 0;
          }
        });
      });
    return { revenue, cost, qty, profit: revenue - cost };
  }, [sellerEntries]);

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

  return (
    <div className="space-y-3 md:space-y-5 animate-tsm-in">
      {/* Desktop / Tablet Page Header */}
      <div className="hidden md:flex items-center justify-between gap-3">
        <div>
          <h2 className="tsm-font-display text-2xl font-bold leading-tight">Inventory &amp; Supplies</h2>
          <p className="text-xs text-[var(--tsm-on-surface-variant)] mt-0.5">
            Track fabrics, materials, stock counts, and live profit metrics ({inventory.length} {inventory.length === 1 ? 'item' : 'items'}).
          </p>
        </div>
        {!isSubUser && (
          <CompactButton variant="emerald" size="md" onClick={openAdd}>
            <Plus className="w-4 h-4" />
            <span>Add Material</span>
          </CompactButton>
        )}
      </div>

      {/* Mobile-only Emerald Stock Statistics Summary Card */}
      <div className="md:hidden rounded-2xl tsm-grad-emerald p-4 shadow-md text-white space-y-3">
        <div>
          <div className="text-[10px] font-bold uppercase tracking-wider opacity-85">
            Stock Statistics Summary
          </div>
          <div className="tsm-font-display text-2xl font-bold mt-0.5">
            Potential Profit: {formatCompactAmount(stockStats.potentialProfit)}
          </div>
          <div className="text-[11px] opacity-90 mt-0.5">
            Cost: {formatCompactAmount(stockStats.totalCost)} • Income: {formatCompactAmount(stockStats.totalIncome)}
          </div>
        </div>

        <div className="rounded-xl bg-black/20 border border-white/15 px-3 py-2.5">
          <div className="text-xs font-bold">
            B2B Stock Profit: {b2bStockPnl.profit >= 0 ? '+' : ''}
            {formatCompactAmount(b2bStockPnl.profit)}
          </div>
          <div className="text-[11px] opacity-90 mt-0.5">
            Rev: {formatCompactAmount(b2bStockPnl.revenue)} • Cost: {formatCompactAmount(b2bStockPnl.cost)} • Qty:{' '}
            {Number.isInteger(b2bStockPnl.qty) ? b2bStockPnl.qty : b2bStockPnl.qty.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Tablet / Desktop 4-Column KPI Summary Strip (Sole place B2B Stock P&L appears!) */}
      <div className="hidden md:grid md:grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl tsm-grad-emerald p-4 text-white shadow-sm flex flex-col justify-between">
          <div className="text-[10px] font-bold uppercase tracking-wider opacity-85">
            Potential Profit
          </div>
          <div className="tsm-font-display text-2xl font-bold mt-2 tabular-nums leading-tight">
            {formatCompactAmount(stockStats.potentialProfit)}
          </div>
          <div className="text-[11px] opacity-85 mt-1">
            Estimated margin across current stock
          </div>
        </div>
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4 flex flex-col justify-between">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-on-surface-variant)]">
            Total Stock Cost
          </div>
          <div className="tsm-font-display text-2xl font-bold mt-2 tabular-nums leading-tight">
            {formatCompactAmount(stockStats.totalCost)}
          </div>
          <div className="text-[11px] text-[var(--tsm-on-surface-variant)] mt-1 tabular-nums">
            {inventory.reduce((s, i) => s + i.stockQuantity, 0)} total units on hand
          </div>
        </div>
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] p-4 flex flex-col justify-between">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-tertiary)]">
            Total Projected Income
          </div>
          <div className="tsm-font-display text-2xl font-bold mt-2 tabular-nums text-[var(--tsm-tertiary)] leading-tight">
            {formatCompactAmount(stockStats.totalIncome)}
          </div>
          <div className="text-[11px] text-[var(--tsm-on-surface-variant)] mt-1">
            At current selling rates
          </div>
        </div>
        <div className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-b2b-border)] p-4 flex flex-col justify-between">
          <div className="text-[10px] font-bold uppercase tracking-wider text-[var(--tsm-b2b-teal)]">
            B2B Stock Profit
          </div>
          <div className={`tsm-font-display text-2xl font-bold mt-2 tabular-nums leading-tight ${b2bStockPnl.profit >= 0 ? 'text-[var(--tsm-b2b-teal)]' : 'text-[var(--tsm-error)]'}`}>
            {b2bStockPnl.profit >= 0 ? '+' : ''}
            {formatCompactAmount(b2bStockPnl.profit)}
          </div>
          <div className="text-[11px] text-[var(--tsm-on-surface-variant)] mt-1 tabular-nums truncate">
            Rev: {formatCompactAmount(b2bStockPnl.revenue)} • Cost: {formatCompactAmount(b2bStockPnl.cost)} • Qty: {Number.isInteger(b2bStockPnl.qty) ? b2bStockPnl.qty : b2bStockPnl.qty.toFixed(1)}
          </div>
        </div>
      </div>

      {/* Item Cards */}
      {inventory.length === 0 && b2bStockPnl.qty === 0 ? (
        <EmptyState
          icon={<Package className="w-5 h-5" />}
          title="Empty Tailor Supplies"
          subtitle="Track threads, cloth rolls, buttons, and sewing materials to compute live profit sheets."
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
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-2.5 md:gap-4">
          {inventory.map((item) => {
            const unitProfit = item.sellingPrice - item.purchasePrice;
            const totalItemValue = item.sellingPrice * item.stockQuantity;
            return (
              <div
                key={item.id}
                className="rounded-2xl bg-[var(--tsm-surface)] border border-[var(--tsm-outline-variant)] hover:border-[var(--tsm-tertiary)]/45 transition p-3 md:p-4 flex flex-col gap-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="text-xs md:text-sm font-bold truncate" dir="auto">{item.name}</div>
                    <div className="text-[10px] md:text-[11px] text-[var(--tsm-on-surface-variant)]">
                      Unit: {item.unitType}
                    </div>
                  </div>
                  <span className="h-6 px-2.5 rounded-full bg-[var(--tsm-tertiary-container)] text-[var(--tsm-tertiary)] text-[10px] font-bold inline-flex items-center shrink-0 tabular-nums">
                    Stock: {item.stockQuantity}
                  </span>
                </div>

                {/* Mobile inline stats */}
                <div className="md:hidden text-[11px] text-[var(--tsm-on-surface-variant)]">
                  Cost: <strong className="text-[var(--tsm-on-surface)]">{formatCompactAmount(item.purchasePrice)}</strong> • Sell:{' '}
                  <strong className="text-[var(--tsm-on-surface)]">{formatCompactAmount(item.sellingPrice)}</strong>
                </div>

                {/* Tablet/Desktop structured pricing row */}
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
                    Profit/Unit: {unitProfit >= 0 ? '+' : ''}
                    {formatCompactAmount(unitProfit)}
                  </span>
                  {!isSubUser && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label="Edit item"
                        className="w-7 h-7 rounded-lg bg-[var(--tsm-surface-variant)] hover:bg-[var(--tsm-primary-container)] flex items-center justify-center cursor-pointer transition"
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
          })}
        </div>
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
