import { collection, doc, setDoc, updateDoc, deleteDoc, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { newId } from '../firebase/format';
import { runGuarded } from '../firebase/guards';
import type { AppNotification } from '../types/models';

export async function sendNotification(params: {
  targetUid: string;
  senderId: string;
  senderName: string;
  title: string;
  message: string;
}): Promise<void> {
  if (!params.targetUid || params.targetUid === params.senderId) return;
  const id = newId();
  const payload: AppNotification = {
    id,
    senderId: params.senderId,
    senderName: params.senderName,
    title: params.title,
    message: params.message,
    timestamp: Date.now(),
    isRead: false,
  };
  await setDoc(doc(db, 'users', params.targetUid, 'notifications', id), payload);
}

export async function markNotificationRead(uid: string, notificationId: string): Promise<void> {
  await runGuarded(`notif_read_${notificationId}`, async () => {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), { isRead: true });
  });
}

export async function markAllNotificationsRead(uid: string, notifications: AppNotification[]): Promise<void> {
  const unread = notifications.filter((n) => !n.isRead);
  if (unread.length === 0) return;
  await runGuarded(`notif_read_all_${uid}`, async () => {
    const batch = writeBatch(db);
    unread.forEach((n) => {
      batch.update(doc(db, 'users', uid, 'notifications', n.id), { isRead: true });
    });
    await batch.commit();
  });
}

export async function clearAllNotifications(uid: string, notifications: AppNotification[]): Promise<void> {
  if (notifications.length === 0) return;
  await runGuarded(`notif_clear_all_${uid}`, async () => {
    const batch = writeBatch(db);
    notifications.forEach((n) => {
      batch.delete(doc(db, 'users', uid, 'notifications', n.id));
    });
    await batch.commit();
  });
}

export async function deleteNotification(uid: string, notificationId: string): Promise<void> {
  await runGuarded(`notif_del_${notificationId}`, async () => {
    await deleteDoc(doc(collection(db, 'users', uid, 'notifications'), notificationId));
  });
}
