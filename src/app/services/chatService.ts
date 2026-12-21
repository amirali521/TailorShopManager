import { doc, setDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { newId } from '../firebase/format';
import { runGuarded } from '../firebase/guards';
import type { ChatMessage, SharedCustomerBundle } from '../types/models';
import { getPairId } from '../types/models';
import { sendNotification } from './notificationService';

export async function sendChatTextMessage(params: {
  senderId: string;
  senderName: string;
  receiverId: string;
  content: string;
}): Promise<void> {
  const text = params.content.trim();
  if (!text) return;
  await runGuarded(`chat_send_${params.receiverId}`, async () => {
    const chatId = getPairId(params.senderId, params.receiverId);
    const id = newId();
    const msg: ChatMessage = {
      id,
      senderId: params.senderId,
      senderName: params.senderName,
      receiverId: params.receiverId,
      content: text,
      timestamp: Date.now(),
      type: 'text',
    };
    await setDoc(doc(db, 'chats', chatId, 'messages', id), msg);
    try {
      await sendNotification({
        targetUid: params.receiverId,
        senderId: params.senderId,
        senderName: params.senderName,
        title: `New message from ${params.senderName} 📥`,
        message: text,
      });
    } catch {
      // Never block chat delivery on notification permission error
    }
  });
}

function stripUndefined<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

export async function sendSharedCustomersMessage(params: {
  senderId: string;
  senderName: string;
  receiverId: string;
  bundles: SharedCustomerBundle[];
}): Promise<void> {
  if (params.bundles.length === 0) return;
  await runGuarded(`chat_share_${params.receiverId}`, async () => {
    const chatId = getPairId(params.senderId, params.receiverId);
    const id = newId();
    const cleanBundles = stripUndefined(params.bundles);
    const customerNames = cleanBundles.map((b) => b.customer.name);
    const msg: ChatMessage = {
      id,
      senderId: params.senderId,
      senderName: params.senderName,
      receiverId: params.receiverId,
      content: `Shared body measurement cards for: ${customerNames.join(', ')}`,
      timestamp: Date.now(),
      type: 'measurements',
      customerNames,
      sharedCustomers: cleanBundles,
      shareStatus: 'pending',
    };
    await setDoc(doc(db, 'chats', chatId, 'messages', id), msg);
    try {
      await sendNotification({
        targetUid: params.receiverId,
        senderId: params.senderId,
        senderName: params.senderName,
        title: 'New Sizing Cards Shared 📏',
        message: `Shared body measurement cards for: ${customerNames.join(', ')}`,
      });
    } catch {
      // Never fail sharing if notification write is rejected
    }
  });
}

/**
 * Exact Android rule: accepting shared measurements imports ONLY customer profiles,
 * measurement cards, and measurement values (NO ledger, orders, or payments).
 * Upserts by ORIGINAL Firestore doc ID with userId = receiverUid.
 */
export async function acceptSharedCustomers(params: {
  chatId: string;
  message: ChatMessage;
  receiverUid: string;
}): Promise<void> {
  const bundles = stripUndefined(params.message.sharedCustomers || []);
  await runGuarded(`accept_share_${params.message.id}`, async () => {
    const now = Date.now();
    const batch = writeBatch(db);
    for (const bundle of bundles) {
      if (bundle.customer?.id) {
        batch.set(
          doc(db, 'users', params.receiverUid, 'customers', bundle.customer.id),
          {
            ...bundle.customer,
            userId: params.receiverUid,
            updatedAt: now,
            isSynced: true,
            isDeleted: false,
          },
          { merge: false }
        );
      }
      for (const m of bundle.measurements || []) {
        if (!m?.id) continue;
        batch.set(
          doc(db, 'users', params.receiverUid, 'customer_measurements', m.id),
          {
            ...m,
            userId: params.receiverUid,
            updatedAt: now,
            isSynced: true,
            isDeleted: false,
          },
          { merge: false }
        );
      }
      for (const v of bundle.values || []) {
        if (!v?.id) continue;
        batch.set(
          doc(db, 'users', params.receiverUid, 'measurement_values', v.id),
          {
            ...v,
            userId: params.receiverUid,
            updatedAt: now,
            isSynced: true,
            isDeleted: false,
          },
          { merge: false }
        );
      }
    }
    batch.set(
      doc(db, 'chats', params.chatId, 'messages', params.message.id),
      { shareStatus: 'accepted' },
      { merge: true }
    );
    await batch.commit();
  });
}

export async function rejectSharedCustomers(chatId: string, messageId: string): Promise<void> {
  await runGuarded(`reject_share_${messageId}`, async () => {
    await setDoc(doc(db, 'chats', chatId, 'messages', messageId), { shareStatus: 'rejected' }, { merge: true });
  });
}

export async function blockUser(myUid: string, targetUid: string): Promise<void> {
  await runGuarded(`block_${targetUid}`, async () => {
    const now = Date.now();
    const batch = writeBatch(db);
    batch.set(doc(db, 'users', myUid, 'blocks', targetUid), { blocked: true, timestamp: now });
    batch.set(doc(db, 'users', targetUid, 'blocked_by', myUid), { blockedByMe: true, timestamp: now });
    await batch.commit();
  });
}

export async function unblockUser(myUid: string, targetUid: string): Promise<void> {
  await runGuarded(`unblock_${targetUid}`, async () => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', myUid, 'blocks', targetUid));
    batch.delete(doc(db, 'users', targetUid, 'blocked_by', myUid));
    await batch.commit();
  });
}

export async function submitUserReport(params: {
  reporterId: string;
  reporterName: string;
  reportedUserId: string;
  reportedUserName: string;
  reason: string;
  description: string;
  type: 'user' | 'message';
  messageId?: string;
  messageContent?: string;
}): Promise<void> {
  await runGuarded(`report_${params.reportedUserId}_${params.messageId || 'user'}`, async () => {
    const id = newId();
    const payload: Record<string, unknown> = {
      id,
      reporterId: params.reporterId,
      reporterName: params.reporterName,
      reportedUserId: params.reportedUserId,
      reportedUserName: params.reportedUserName,
      reason: params.reason.trim(),
      description: params.description.trim(),
      timestamp: Date.now(),
      type: params.type,
    };
    if (params.messageId) payload.messageId = params.messageId;
    if (params.messageContent) payload.messageContent = params.messageContent;
    await setDoc(doc(db, 'user_reports', id), payload);
  });
}
