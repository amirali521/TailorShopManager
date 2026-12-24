import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { newId } from '../firebase/format';
import { runGuarded } from '../firebase/guards';
import type {
  CreateOrderLine,
  InventoryItem,
  LedgerRecord,
  OrderRecord,
  OrderStatus,
  PaymentRecord,
} from '../types/models';

export async function saveInventoryItem(
  ownerId: string,
  item: {
    id?: string;
    name: string;
    unitType: 'Meters' | 'Suits';
    purchasePrice: number;
    sellingPrice: number;
    stockQuantity: number;
  },
  options?: { isSubUser?: boolean }
): Promise<string | null> {
  if (options?.isSubUser) {
    throw new Error('Helpers cannot modify inventory items.');
  }
  return runGuarded(`save_inv_${item.id || 'new'}`, async () => {
    const id = item.id || newId();
    const payload: InventoryItem = {
      id,
      userId: ownerId,
      name: item.name.trim(),
      unitType: item.unitType,
      purchasePrice: Math.max(0, Number(item.purchasePrice) || 0),
      sellingPrice: Math.max(0, Number(item.sellingPrice) || 0),
      stockQuantity: Math.max(0, Math.round(Number(item.stockQuantity) || 0)),
      updatedAt: Date.now(),
      isSynced: true,
      isDeleted: false,
    };
    await setDoc(doc(db, 'users', ownerId, 'inventory_items', id), payload, { merge: true });
    return id;
  });
}

export async function softDeleteInventoryItem(
  ownerId: string,
  itemId: string,
  options?: { isSubUser?: boolean }
): Promise<void> {
  if (options?.isSubUser) {
    throw new Error('Helpers cannot delete inventory items.');
  }
  await runGuarded(`del_inv_${itemId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'inventory_items', itemId),
      { isDeleted: true, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
  });
}

export async function getOrCreateLedgerId(
  existingLedgers: LedgerRecord[],
  ownerId: string,
  customerId: string
): Promise<LedgerRecord> {
  const matches = existingLedgers
    .filter((l) => !l.isDeleted && l.customerId === customerId && l.userId === ownerId)
    .sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0));
  if (matches.length > 0) return matches[0];
  const fresh: LedgerRecord = {
    id: newId(),
    userId: ownerId,
    customerId,
    totalValue: 0,
    amountPaid: 0,
    pendingDebt: 0,
    updatedAt: Date.now(),
    isSynced: true,
    isDeleted: false,
  };
  await setDoc(doc(db, 'users', ownerId, 'ledger_records', fresh.id), fresh, { merge: true });
  return fresh;
}

/**
 * Exact Android TailorViewModel.recalculateCustomerLedger:
 * NOTE: pendingDebt is NOT clamped here — may be negative if overpaid.
 */
export async function recalculateCustomerLedger(
  ownerId: string,
  customerId: string,
  ledger: LedgerRecord,
  allOrders: OrderRecord[],
  allPayments: PaymentRecord[]
): Promise<void> {
  const liveOrders = allOrders.filter((o) => !o.isDeleted && o.customerId === customerId);
  const livePayments = allPayments.filter((p) => !p.isDeleted && p.customerId === customerId);
  const newTotal = liveOrders.reduce((s, o) => s + Math.max(0, o.price * o.quantity), 0);
  const newPaid = livePayments.reduce((s, p) => s + Math.max(0, p.amountPaid), 0);
  const pendingDebt = newTotal - newPaid;
  await setDoc(
    doc(db, 'users', ownerId, 'ledger_records', ledger.id),
    {
      totalValue: newTotal,
      amountPaid: newPaid,
      pendingDebt,
      updatedAt: Date.now(),
      isSynced: true,
    },
    { merge: true }
  );
}

export async function createMultiItemOrder(params: {
  ownerId: string;
  isSubUser: boolean;
  customerId: string;
  lines: CreateOrderLine[];
  paymentAmount: number;
  note: string;
  existingLedgers: LedgerRecord[];
  inventoryItems: InventoryItem[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot create customer orders.');
  if (params.lines.length === 0) throw new Error('Add at least one item to the order.');
  await runGuarded(`create_order_${params.customerId}`, async () => {
    const ledger = await getOrCreateLedgerId(params.existingLedgers, params.ownerId, params.customerId);
    const now = Date.now();
    const grandTotal = params.lines.reduce((s, l) => s + Math.max(0, l.lineTotal), 0);
    const effectivePaid = Math.max(0, Number(params.paymentAmount) || 0);
    const isFullyPaid = grandTotal > 0 && effectivePaid >= grandTotal;
    const status: OrderStatus = isFullyPaid ? 'COMPLETED' : 'PENDING';

    const batch = writeBatch(db);
    const stockDelta = new Map<string, number>();

    params.lines.forEach((line, idx) => {
      const id = newId();
      const qty = Math.max(1, Number(line.qty) || 1);
      const unitPrice = qty > 0 ? line.lineTotal / qty : line.unitPrice;
      const rawLabel = (line.label || '').trim();
      const itemName =
        line.isStitching && !rawLabel.toLowerCase().startsWith('stitching')
          ? `Stitching: ${rawLabel || 'Suit'}`
          : rawLabel || 'Order Item';
      const order: OrderRecord = {
        id,
        userId: params.ownerId,
        customerId: params.customerId,
        ledgerId: ledger.id,
        itemName,
        price: unitPrice,
        quantity: qty,
        orderDate: now + idx,
        isCompleted: isFullyPaid,
        status,
        updatedAt: now + idx,
        isSynced: true,
        isDeleted: false,
      };
      batch.set(doc(db, 'users', params.ownerId, 'order_records', id), order, { merge: true });

      if (line.associatedInventoryItemId) {
        stockDelta.set(
          line.associatedInventoryItemId,
          (stockDelta.get(line.associatedInventoryItemId) || 0) + qty
        );
      }
    });

    // Decrement inventory stock for linked stock lines
    stockDelta.forEach((qtyUsed, invId) => {
      const item = params.inventoryItems.find((i) => i.id === invId);
      if (item) {
        const nextQty = Math.max(0, item.stockQuantity - Math.round(qtyUsed));
        batch.set(
          doc(db, 'users', params.ownerId, 'inventory_items', invId),
          { stockQuantity: nextQty, updatedAt: now, isSynced: true },
          { merge: true }
        );
      }
    });

    if (effectivePaid > 0) {
      const payId = newId();
      const pay: PaymentRecord = {
        id: payId,
        userId: params.ownerId,
        customerId: params.customerId,
        ledgerId: ledger.id,
        amountPaid: effectivePaid,
        paymentDate: now,
        note: params.note.trim() || (isFullyPaid ? 'Full payment' : 'Advance/Partial payment'),
        updatedAt: now,
        isSynced: true,
        isDeleted: false,
      };
      batch.set(doc(db, 'users', params.ownerId, 'payment_records', payId), pay, { merge: true });
    }

    const nextTotal = (ledger.totalValue || 0) + grandTotal;
    const nextPaid = (ledger.amountPaid || 0) + effectivePaid;
    batch.set(
      doc(db, 'users', params.ownerId, 'ledger_records', ledger.id),
      {
        totalValue: nextTotal,
        amountPaid: nextPaid,
        pendingDebt: nextTotal - nextPaid,
        updatedAt: now,
        isSynced: true,
      },
      { merge: true }
    );

    await batch.commit();
  });
}

/**
 * Exact Android rule: updating order status (including RETURNED) does NOT alter ledger balance.
 */
export async function updateOrderStatus(
  ownerId: string,
  isSubUser: boolean,
  orderId: string,
  newStatus: OrderStatus
): Promise<void> {
  if (isSubUser) throw new Error('Helpers cannot update order status.');
  await runGuarded(`order_status_${orderId}`, async () => {
    await setDoc(
      doc(db, 'users', ownerId, 'order_records', orderId),
      {
        status: newStatus,
        isCompleted: newStatus === 'COMPLETED',
        updatedAt: Date.now(),
        isSynced: true,
      },
      { merge: true }
    );
  });
}

export async function updateOrderRecord(params: {
  ownerId: string;
  isSubUser: boolean;
  order: OrderRecord;
  itemName: string;
  quantity: number;
  unitPrice: number;
  existingLedgers: LedgerRecord[];
  allOrders: OrderRecord[];
  allPayments: PaymentRecord[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot edit orders.');
  await runGuarded(`upd_order_${params.order.id}`, async () => {
    const updatedOrder: OrderRecord = {
      ...params.order,
      itemName: params.itemName.trim() || params.order.itemName,
      quantity: Math.max(1, Number(params.quantity) || 1),
      price: Math.max(0, Number(params.unitPrice) || 0),
      updatedAt: Date.now(),
      isSynced: true,
    };
    await setDoc(doc(db, 'users', params.ownerId, 'order_records', updatedOrder.id), updatedOrder, { merge: true });
    const ledger = await getOrCreateLedgerId(params.existingLedgers, params.ownerId, params.order.customerId);
    const nextOrders = params.allOrders.map((o) => (o.id === updatedOrder.id ? updatedOrder : o));
    await recalculateCustomerLedger(params.ownerId, params.order.customerId, ledger, nextOrders, params.allPayments);
  });
}

export async function deleteOrderRecord(params: {
  ownerId: string;
  isSubUser: boolean;
  order: OrderRecord;
  existingLedgers: LedgerRecord[];
  allOrders: OrderRecord[];
  allPayments: PaymentRecord[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot delete orders.');
  await runGuarded(`del_order_${params.order.id}`, async () => {
    const now = Date.now();
    await setDoc(
      doc(db, 'users', params.ownerId, 'order_records', params.order.id),
      { isDeleted: true, updatedAt: now, isSynced: true },
      { merge: true }
    );
    const ledger = await getOrCreateLedgerId(params.existingLedgers, params.ownerId, params.order.customerId);
    const nextOrders = params.allOrders.map((o) => (o.id === params.order.id ? { ...o, isDeleted: true } : o));
    await recalculateCustomerLedger(params.ownerId, params.order.customerId, ledger, nextOrders, params.allPayments);
  });
}

export async function addCustomerPayment(params: {
  ownerId: string;
  isSubUser?: boolean;
  customerId: string;
  amount: number;
  note: string;
  existingLedgers: LedgerRecord[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot add customer payments.');
  const amt = Math.max(0, Number(params.amount) || 0);
  if (amt <= 0) throw new Error('Payment amount must be greater than zero.');
  await runGuarded(`add_pay_${params.customerId}`, async () => {
    const ledger = await getOrCreateLedgerId(params.existingLedgers, params.ownerId, params.customerId);
    const now = Date.now();
    const id = newId();
    const pay: PaymentRecord = {
      id,
      userId: params.ownerId,
      customerId: params.customerId,
      ledgerId: ledger.id,
      amountPaid: amt,
      paymentDate: now,
      note: params.note.trim() || 'Partial Payment',
      updatedAt: now,
      isSynced: true,
      isDeleted: false,
    };
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', params.ownerId, 'payment_records', id), pay, { merge: true });
    const nextPaid = (ledger.amountPaid || 0) + amt;
    batch.set(
      doc(db, 'users', params.ownerId, 'ledger_records', ledger.id),
      {
        amountPaid: nextPaid,
        pendingDebt: (ledger.totalValue || 0) - nextPaid,
        updatedAt: now,
        isSynced: true,
      },
      { merge: true }
    );
    await batch.commit();
  });
}

export async function updatePaymentRecord(params: {
  ownerId: string;
  isSubUser: boolean;
  payment: PaymentRecord;
  amount: number;
  note: string;
  existingLedgers: LedgerRecord[];
  allOrders: OrderRecord[];
  allPayments: PaymentRecord[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot edit payment records.');
  await runGuarded(`upd_pay_${params.payment.id}`, async () => {
    const updated: PaymentRecord = {
      ...params.payment,
      amountPaid: Math.max(0, Number(params.amount) || 0),
      note: params.note.trim(),
      updatedAt: Date.now(),
      isSynced: true,
    };
    await setDoc(doc(db, 'users', params.ownerId, 'payment_records', updated.id), updated, { merge: true });
    const ledger = await getOrCreateLedgerId(params.existingLedgers, params.ownerId, params.payment.customerId);
    const nextPayments = params.allPayments.map((p) => (p.id === updated.id ? updated : p));
    await recalculateCustomerLedger(params.ownerId, params.payment.customerId, ledger, params.allOrders, nextPayments);
  });
}

export async function deletePaymentRecord(params: {
  ownerId: string;
  isSubUser: boolean;
  payment: PaymentRecord;
  existingLedgers: LedgerRecord[];
  allOrders: OrderRecord[];
  allPayments: PaymentRecord[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot delete payment records.');
  await runGuarded(`del_pay_${params.payment.id}`, async () => {
    await setDoc(
      doc(db, 'users', params.ownerId, 'payment_records', params.payment.id),
      { isDeleted: true, updatedAt: Date.now(), isSynced: true },
      { merge: true }
    );
    const ledger = await getOrCreateLedgerId(params.existingLedgers, params.ownerId, params.payment.customerId);
    const nextPayments = params.allPayments.map((p) => (p.id === params.payment.id ? { ...p, isDeleted: true } : p));
    await recalculateCustomerLedger(params.ownerId, params.payment.customerId, ledger, params.allOrders, nextPayments);
  });
}

export async function updateLedgerTotalsDirect(
  ownerId: string,
  isSubUser: boolean,
  existingLedgers: LedgerRecord[],
  customerId: string,
  totalValue: number,
  amountPaid: number
): Promise<void> {
  if (isSubUser) throw new Error('Helpers cannot modify ledger totals.');
  await runGuarded(`upd_ledger_${customerId}`, async () => {
    const ledger = await getOrCreateLedgerId(existingLedgers, ownerId, customerId);
    const t = Math.max(0, Number(totalValue) || 0);
    const p = Math.max(0, Number(amountPaid) || 0);
    await setDoc(
      doc(db, 'users', ownerId, 'ledger_records', ledger.id),
      {
        totalValue: t,
        amountPaid: p,
        pendingDebt: t - p,
        updatedAt: Date.now(),
        isSynced: true,
      },
      { merge: true }
    );
  });
}
