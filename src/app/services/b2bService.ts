import { collection, deleteDoc, doc, getDoc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { newId } from '../firebase/format';
import { runGuarded } from '../firebase/guards';
import type {
  AccessPermission,
  B2bCatalogItem,
  B2bCustomBuyer,
  B2bInvite,
  B2bLedgerEntry,
  B2bLineItem,
  B2bLink,
  B2bPaymentStatus,
  InventoryItem,
} from '../types/models';
import { B2B_CUSTOM_BUYER_PREFIX, getPairId, isCustomB2bBuyerId } from '../types/models';
import { sendNotification } from './notificationService';

export const STARTER_B2B_ITEMS: Array<{ name: string; defaultPrice: number }> = [
  { name: 'Bain', defaultPrice: 40 },
  { name: 'Collar', defaultPrice: 100 },
  { name: 'Thread Reel', defaultPrice: 20 },
  { name: 'Button Packet', defaultPrice: 50 },
  { name: 'Buckram (Strip)', defaultPrice: 30 },
];

export async function loadStarterCatalogItems(ownerId: string): Promise<void> {
  await runGuarded(`b2b_starter_${ownerId}`, async () => {
    const now = Date.now();
    const batch = writeBatch(db);
    STARTER_B2B_ITEMS.forEach((item) => {
      const id = newId();
      const docData: B2bCatalogItem = {
        id,
        ownerId,
        name: item.name,
        defaultPrice: item.defaultPrice,
        updatedAt: now,
      };
      batch.set(doc(db, 'users', ownerId, 'b2b_items', id), docData);
    });
    await batch.commit();
  });
}

export async function saveB2bCatalogItem(
  ownerId: string,
  item: { id?: string; name: string; defaultPrice: number }
): Promise<string | null> {
  return runGuarded(`b2b_item_${item.id || item.name}`, async () => {
    const id = item.id || newId();
    const payload: B2bCatalogItem = {
      id,
      ownerId,
      name: item.name.trim(),
      defaultPrice: Math.max(0, Number(item.defaultPrice) || 0),
      updatedAt: Date.now(),
    };
    await setDoc(doc(db, 'users', ownerId, 'b2b_items', id), payload, { merge: true });
    return id;
  });
}

/**
 * Hard-delete permitted for users/{ownerId}/b2b_items.
 */
export async function deleteB2bCatalogItem(ownerId: string, itemId: string): Promise<void> {
  await runGuarded(`b2b_item_del_${itemId}`, async () => {
    await deleteDoc(doc(db, 'users', ownerId, 'b2b_items', itemId));
  });
}

export async function saveCustomBuyer(params: {
  ownerId: string;
  name: string;
  phone: string;
  existing?: B2bCustomBuyer | null;
  isSubUser: boolean;
  b2bPermission?: AccessPermission;
  isB2bCurrentlyEnabled?: boolean;
}): Promise<B2bCustomBuyer | null> {
  if (params.isSubUser) {
    if (params.existing && params.b2bPermission !== 'ADD_AND_EDIT') {
      throw new Error('You do not have permission to edit buyers.');
    }
    if (!params.existing && params.b2bPermission !== 'ADD_ONLY' && params.b2bPermission !== 'ADD_AND_EDIT') {
      throw new Error('You do not have permission to add buyers.');
    }
  }
  const cleanName = params.name.trim();
  const cleanPhone = params.phone.trim();
  if (!cleanName) throw new Error('Enter buyer name.');
  const buyerId =
    params.existing?.id && isCustomB2bBuyerId(params.existing.id)
      ? params.existing.id
      : `${B2B_CUSTOM_BUYER_PREFIX}${newId().replace(/-/g, '').slice(0, 16)}`;

  return runGuarded(`save_custom_buyer_${buyerId}`, async () => {
    const now = Date.now();
    const payload: B2bCustomBuyer = {
      id: buyerId,
      ownerId: params.ownerId,
      name: cleanName,
      phone: cleanPhone,
      createdAt: params.existing?.createdAt || now,
      updatedAt: now,
    };
    await setDoc(doc(db, 'users', params.ownerId, 'b2b_custom_buyers', buyerId), payload, { merge: true });
    if (!params.isSubUser && !params.isB2bCurrentlyEnabled) {
      await setDoc(doc(db, 'users', params.ownerId), { b2bEnabled: true }, { merge: true });
    }
    return payload;
  });
}

export async function deleteCustomBuyer(params: {
  ownerId: string;
  buyerId: string;
  deleteEntries: boolean;
  isSubUser: boolean;
  b2bPermission?: AccessPermission;
  inventoryItems: InventoryItem[];
}): Promise<void> {
  if (params.isSubUser && params.b2bPermission !== 'ADD_AND_EDIT') {
    throw new Error('You do not have permission to delete buyers.');
  }
  const cleanId = params.buyerId.trim();
  if (!isCustomB2bBuyerId(cleanId)) {
    throw new Error('Only private buyers can be deleted here.');
  }
  await runGuarded(`del_custom_buyer_${cleanId}`, async () => {
    if (params.deleteEntries) {
      const q = query(
        collection(db, 'b2b_entries'),
        where('sellerId', '==', params.ownerId),
        where('buyerId', '==', cleanId)
      );
      const snap = await getDocs(q);
      const restore = new Map<string, number>();
      snap.forEach((docSnap) => {
        const d = docSnap.data() as B2bLedgerEntry;
        if (d.entryType === 'ORDER') {
          (d.items || []).forEach((line) => {
            if (line.inventoryItemId && line.quantity > 0) {
              restore.set(line.inventoryItemId, (restore.get(line.inventoryItemId) || 0) + line.quantity);
            }
          });
        }
      });
      const docs = snap.docs;
      for (let i = 0; i < docs.length; i += 400) {
        const batch = writeBatch(db);
        docs.slice(i, i + 400).forEach((d) => batch.delete(d.ref));
        await batch.commit();
      }
      if (restore.size > 0) {
        const now = Date.now();
        const stockBatch = writeBatch(db);
        restore.forEach((qtyBack, invId) => {
          const inv = params.inventoryItems.find((x) => x.id === invId);
          if (inv) {
            stockBatch.set(
              doc(db, 'users', params.ownerId, 'inventory_items', invId),
              { stockQuantity: Math.max(0, inv.stockQuantity + Math.round(qtyBack)), updatedAt: now, isSynced: true },
              { merge: true }
            );
          }
        });
        await stockBatch.commit();
      }
    }
    await deleteDoc(doc(db, 'users', params.ownerId, 'b2b_custom_buyers', cleanId));
  });
}

async function assertOwnNotHelper(myUid: string): Promise<void> {
  try {
    const snap = await getDoc(doc(db, 'helper_links', myUid));
    if (snap.exists()) {
      throw new Error('Your account is currently an active Helper and cannot join B2B until removed from Helper mode.');
    }
  } catch (e) {
    if (e instanceof Error && e.message.includes('active Helper')) throw e;
    // Ignore read errors if rule restricts helper_links lookup
  }
}

export async function sendB2bInvite(params: {
  requesterId: string;
  requesterName: string;
  requesterShopName: string;
  targetId: string;
  targetName: string;
  isSubUser: boolean;
  activeHelperUids?: string[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot send B2B partner requests.');
  if (params.requesterId === params.targetId) throw new Error('You cannot invite yourself.');
  if (params.activeHelperUids?.includes(params.targetId)) {
    throw new Error('Cannot add an active helper as a B2B partner. Remove helper role first.');
  }
  await runGuarded(`b2b_invite_send_${params.targetId}`, async () => {
    await assertOwnNotHelper(params.requesterId);

    const now = Date.now();
    const myDisplay = (params.requesterShopName || params.requesterName || 'Tailor Shop').trim();
    const inviteId = `${params.requesterId}_${params.targetId}`;
    const chatId = getPairId(params.requesterId, params.targetId);
    const messageId = newId();

    const invite: B2bInvite = {
      id: inviteId,
      requesterId: params.requesterId,
      requesterName: params.requesterName || myDisplay,
      requesterShopName: myDisplay,
      targetId: params.targetId,
      targetName: params.targetName?.trim() || 'Partner Shop',
      status: 'PENDING',
      chatId,
      chatMessageId: messageId,
      createdAt: now,
      updatedAt: now,
    };

    // Match Android B2bController.kt sequentially: write invite first, then chat card (with both helperInviteId & b2bInviteId for Web <-> Android interop)
    await setDoc(doc(db, 'b2b_invites', inviteId), invite);
    await setDoc(doc(db, 'chats', chatId, 'messages', messageId), {
      id: messageId,
      senderId: params.requesterId,
      senderName: myDisplay,
      receiverId: params.targetId,
      content: `B2B Ledger Request from ${myDisplay}`,
      timestamp: now,
      type: 'b2b_request',
      shareStatus: 'pending',
      helperInviteId: inviteId,
      b2bInviteId: inviteId,
    });

    try {
      await sendNotification({
        targetUid: params.targetId,
        senderId: params.requesterId,
        senderName: myDisplay,
        title: 'B2B Ledger Request',
        message: `${myDisplay} wants to link for B2B material records. Open Chat to accept or decline.`,
      });
    } catch {
      // Never fail invite if notification write is rejected
    }
  });
}

export async function acceptB2bInvite(params: {
  invite: B2bInvite;
  currentUid: string;
  currentDisplayName: string;
  isSubUser: boolean;
  activeHelperUids?: string[];
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot accept B2B partner requests.');
  const otherUid = params.invite.requesterId;
  if (!otherUid) throw new Error('Invalid B2B request.');
  if (params.invite.targetId && params.invite.targetId !== params.currentUid) {
    throw new Error('Only the invited user can accept.');
  }
  if (params.activeHelperUids?.includes(otherUid)) {
    throw new Error('Cannot link an active helper as a B2B partner. Remove helper role first.');
  }
  await runGuarded(`b2b_invite_accept_${params.invite.id}`, async () => {
    await assertOwnNotHelper(params.currentUid);

    const now = Date.now();
    const myUid = params.currentUid;
    const myDisplay = params.currentDisplayName?.trim() || params.invite.targetName || 'Partner Shop';
    const otherDisplay = (params.invite.requesterShopName || params.invite.requesterName || 'Partner Shop').trim();
    const linkId = getPairId(myUid, otherUid);
    const partnerAId = myUid < otherUid ? myUid : otherUid;
    const partnerBId = myUid < otherUid ? otherUid : myUid;
    const partnerAName = myUid < otherUid ? myDisplay : otherDisplay;
    const partnerBName = myUid < otherUid ? otherDisplay : myDisplay;
    const inviteId = params.invite.id || `${otherUid}_${myUid}`;

    const link: B2bLink = {
      id: linkId,
      partnerAId,
      partnerAName,
      partnerBId,
      partnerBName,
      participants: [partnerAId, partnerBId],
      linkedAt: now,
    };

    // Match Android B2bController.kt: NEVER write to the other user's users/{otherUid} doc
    await setDoc(doc(db, 'b2b_invites', inviteId), { status: 'ACCEPTED', updatedAt: now }, { merge: true });
    await setDoc(doc(db, 'b2b_links', linkId), link, { merge: true });

    const chatId = params.invite.chatId || linkId;
    if (params.invite.chatMessageId) {
      try {
        await setDoc(
          doc(db, 'chats', chatId, 'messages', params.invite.chatMessageId),
          { shareStatus: 'accepted' },
          { merge: true }
        );
      } catch {
        // Ignore chat status update hiccup
      }
    }
    try {
      await setDoc(doc(db, 'users', myUid), { b2bEnabled: true }, { merge: true });
    } catch {
      // Ignore profile toggle hiccup
    }
  });
}

export async function declineB2bInvite(invite: B2bInvite): Promise<void> {
  await runGuarded(`b2b_invite_decline_${invite.id}`, async () => {
    const now = Date.now();
    const batch = writeBatch(db);
    batch.set(doc(db, 'b2b_invites', invite.id), { status: 'DECLINED', updatedAt: now }, { merge: true });
    if (invite.chatId && invite.chatMessageId) {
      batch.set(
        doc(db, 'chats', invite.chatId, 'messages', invite.chatMessageId),
        { shareStatus: 'rejected' },
        { merge: true }
      );
    }
    await batch.commit();
  });
}

export async function cancelB2bInvite(invite: B2bInvite): Promise<void> {
  await runGuarded(`b2b_invite_cancel_${invite.id}`, async () => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'b2b_invites', invite.id));
    if (invite.chatId && invite.chatMessageId) {
      batch.set(
        doc(db, 'chats', invite.chatId, 'messages', invite.chatMessageId),
        { shareStatus: 'cancelled' },
        { merge: true }
      );
    }
    await batch.commit();
  });
}

export async function removeB2bLink(linkId: string, isSubUser: boolean): Promise<void> {
  if (isSubUser) throw new Error('Only shop owners can remove B2B partners.');
  await runGuarded(`b2b_link_del_${linkId}`, async () => {
    await deleteDoc(doc(db, 'b2b_links', linkId));
  });
}

/**
 * Save or update a B2B ORDER entry and atomically adjust linked Inventory stock deltas.
 */
export async function saveB2bOrderEntry(params: {
  existingEntry?: B2bLedgerEntry | null;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  items: B2bLineItem[];
  paidAmount: number;
  note: string;
  createdAt: number;
  createdByUid: string;
  createdByName: string;
  isSubUser: boolean;
  b2bPermission?: AccessPermission;
  inventoryItems: InventoryItem[];
}): Promise<string | null> {
  if (params.isSubUser) {
    if (params.b2bPermission === 'NONE') throw new Error('No B2B access.');
    if (params.existingEntry && params.b2bPermission !== 'ADD_AND_EDIT') {
      throw new Error('Only Add New B2B Entries is allowed.');
    }
  }
  return runGuarded(`b2b_save_order_${params.existingEntry?.id || params.buyerId}`, async () => {
    const now = Date.now();
    const id = params.existingEntry?.id || newId();
    const cleanItems: B2bLineItem[] = params.items.map((l) => {
      const qty = Math.max(0.1, Number(l.quantity) || 1);
      const unit = Math.max(0, Number(l.unitPrice) || 0);
      const line: B2bLineItem = {
        name: l.name.trim() || 'Material',
        quantity: qty,
        unitPrice: unit,
        total: qty * unit,
      };
      if (l.inventoryItemId) {
        line.inventoryItemId = l.inventoryItemId;
        line.costPrice = Math.max(0, Number(l.costPrice) || 0);
      }
      return line;
    });

    const total = cleanItems.reduce((s, l) => s + l.total, 0);
    const clampedPaid = Math.min(Math.max(0, Number(params.paidAmount) || 0), total);
    let paymentStatus: B2bPaymentStatus = 'PENDING';
    if (total > 0 && clampedPaid >= total) paymentStatus = 'FULL';
    else if (clampedPaid > 0) paymentStatus = 'PARTIAL';

    const entry: B2bLedgerEntry = {
      id,
      sellerId: params.sellerId,
      sellerName: params.sellerName,
      buyerId: params.buyerId,
      buyerName: params.buyerName,
      entryType: 'ORDER',
      items: cleanItems,
      totalAmount: total,
      paidAmount: clampedPaid,
      balanceDelta: total - clampedPaid,
      paymentStatus,
      note: params.note.trim(),
      createdAt: params.createdAt || params.existingEntry?.createdAt || now,
      updatedAt: now,
      createdByUid: params.existingEntry?.createdByUid || params.createdByUid,
      createdByName: params.existingEntry?.createdByName || params.createdByName,
    };

    // Compute exact stock deltas (new qty - old qty)
    const stockDeltas = new Map<string, number>();
    if (params.existingEntry?.entryType === 'ORDER') {
      (params.existingEntry.items || []).forEach((oldItem) => {
        if (oldItem.inventoryItemId) {
          stockDeltas.set(
            oldItem.inventoryItemId,
            (stockDeltas.get(oldItem.inventoryItemId) || 0) - oldItem.quantity
          );
        }
      });
    }
    cleanItems.forEach((newItem) => {
      if (newItem.inventoryItemId) {
        stockDeltas.set(
          newItem.inventoryItemId,
          (stockDeltas.get(newItem.inventoryItemId) || 0) + newItem.quantity
        );
      }
    });

    const batch = writeBatch(db);
    batch.set(doc(db, 'b2b_entries', id), entry);

    stockDeltas.forEach((delta, invId) => {
      if (Math.abs(delta) <= 0.0001) return;
      const inv = params.inventoryItems.find((i) => i.id === invId);
      if (inv) {
        const wholeDelta = Math.round(delta);
        const nextStock = Math.max(0, inv.stockQuantity - wholeDelta);
        batch.set(
          doc(db, 'users', params.sellerId, 'inventory_items', invId),
          { stockQuantity: nextStock, updatedAt: now, isSynced: true },
          { merge: true }
        );
      }
    });

    await batch.commit();
    return id;
  });
}

export async function saveB2bPaymentEntry(params: {
  existingEntry?: B2bLedgerEntry | null;
  sellerId: string;
  sellerName: string;
  buyerId: string;
  buyerName: string;
  amount: number;
  note: string;
  createdAt: number;
  createdByUid: string;
  createdByName: string;
  isSubUser: boolean;
  b2bPermission?: AccessPermission;
}): Promise<string | null> {
  if (params.isSubUser) {
    if (params.b2bPermission === 'NONE') throw new Error('No B2B access.');
    if (params.existingEntry && params.b2bPermission !== 'ADD_AND_EDIT') {
      throw new Error('Only Add New B2B Entries is allowed.');
    }
  }
  const amt = Math.max(0, Number(params.amount) || 0);
  if (amt <= 0) throw new Error('Payment amount must be greater than zero.');
  return runGuarded(`b2b_save_pay_${params.existingEntry?.id || params.buyerId}`, async () => {
    const now = Date.now();
    const id = params.existingEntry?.id || newId();
    const entry: B2bLedgerEntry = {
      id,
      sellerId: params.sellerId,
      sellerName: params.sellerName,
      buyerId: params.buyerId,
      buyerName: params.buyerName,
      entryType: 'PAYMENT',
      items: [],
      totalAmount: 0,
      paidAmount: amt,
      balanceDelta: -amt,
      paymentStatus: 'PAYMENT',
      note: params.note.trim(),
      createdAt: params.createdAt || params.existingEntry?.createdAt || now,
      updatedAt: now,
      createdByUid: params.existingEntry?.createdByUid || params.createdByUid,
      createdByName: params.existingEntry?.createdByName || params.createdByName,
    };
    await setDoc(doc(db, 'b2b_entries', id), entry);
    return id;
  });
}

/**
 * Hard-delete permitted for b2b_entries; restores Inventory stock for ORDER items.
 */
export async function deleteB2bEntry(params: {
  entry: B2bLedgerEntry;
  isSubUser: boolean;
  b2bPermission?: AccessPermission;
  inventoryItems: InventoryItem[];
}): Promise<void> {
  if (params.isSubUser && params.b2bPermission !== 'ADD_AND_EDIT') {
    throw new Error('You do not have permission to delete B2B entries.');
  }
  await runGuarded(`b2b_del_entry_${params.entry.id}`, async () => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'b2b_entries', params.entry.id));

    if (params.entry.entryType === 'ORDER') {
      const restore = new Map<string, number>();
      (params.entry.items || []).forEach((oldItem) => {
        if (oldItem.inventoryItemId) {
          restore.set(
            oldItem.inventoryItemId,
            (restore.get(oldItem.inventoryItemId) || 0) + oldItem.quantity
          );
        }
      });
      const now = Date.now();
      restore.forEach((qtyBack, invId) => {
        const inv = params.inventoryItems.find((i) => i.id === invId);
        if (inv) {
          batch.set(
            doc(db, 'users', params.entry.sellerId, 'inventory_items', invId),
            {
              stockQuantity: Math.max(0, inv.stockQuantity + Math.round(qtyBack)),
              updatedAt: now,
              isSynced: true,
            },
            { merge: true }
          );
        }
      });
    }

    await batch.commit();
  });
}

/**
 * Computes running balance over ALL entries for a partner (sorted createdAt asc, updatedAt asc).
 */
export function computeB2bRunningBalances(allPartnerEntries: B2bLedgerEntry[]): Record<string, number> {
  const sorted = [...allPartnerEntries].sort((a, b) =>
    a.createdAt !== b.createdAt ? a.createdAt - b.createdAt : a.updatedAt - b.updatedAt
  );
  const map: Record<string, number> = {};
  let bal = 0;
  for (const e of sorted) {
    bal += e.balanceDelta;
    map[e.id] = bal;
  }
  return map;
}

export async function isUserInActiveB2bLink(uid: string): Promise<boolean> {
  const q = query(collection(db, 'b2b_links'), where('participants', 'array-contains', uid));
  const snap = await getDocs(q);
  return !snap.empty;
}
