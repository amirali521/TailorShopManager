import { collection, doc, getDoc, getDocs, query, setDoc, where, writeBatch } from 'firebase/firestore';
import { db } from '../firebase/config';
import { newId } from '../firebase/format';
import { runGuarded } from '../firebase/guards';
import type {
  AccessPermission,
  AllowedHelper,
  HelperInvite,
  HelperLink,
} from '../types/models';
import { getPairId, permissionLabel } from '../types/models';
import { isUserInActiveB2bLink } from './b2bService';
import { sendNotification } from './notificationService';

export async function sendHelperInvite(params: {
  ownerId: string;
  ownerName: string;
  ownerEmail: string;
  ownerShopName: string;
  helperUid: string;
  helperEmail: string;
  helperName: string;
  wagePermission: AccessPermission;
  b2bPermission: AccessPermission;
  isSubUser: boolean;
}): Promise<void> {
  if (params.isSubUser) throw new Error('Helpers cannot invite other helpers.');
  if (params.ownerId === params.helperUid) throw new Error('You cannot invite yourself.');
  await runGuarded(`helper_invite_send_${params.helperUid}`, async () => {
    const ownerB2b = await isUserInActiveB2bLink(params.ownerId);
    if (ownerB2b) {
      // Check if specifically linked with helperUid or helperUid has active B2B link
      const q = query(collection(db, 'b2b_links'), where('participants', 'array-contains', params.helperUid));
      const snap = await getDocs(q);
      if (!snap.empty) {
        throw new Error('This user is an active B2B partner and cannot be added as a Helper.');
      }
    } else {
      const targetB2b = await isUserInActiveB2bLink(params.helperUid);
      if (targetB2b) {
        throw new Error('This user is an active B2B partner and cannot be added as a Helper.');
      }
    }

    const now = Date.now();
    const inviteId = `${params.ownerId}_${params.helperUid}`;
    const chatId = getPairId(params.ownerId, params.helperUid);
    const messageId = newId();

    const invite: HelperInvite = {
      id: inviteId,
      ownerId: params.ownerId,
      ownerName: params.ownerName,
      ownerEmail: params.ownerEmail,
      ownerShopName: params.ownerShopName,
      helperUid: params.helperUid,
      helperEmail: params.helperEmail,
      helperName: params.helperName,
      wagePermission: params.wagePermission,
      b2bPermission: params.b2bPermission,
      status: 'PENDING',
      chatId,
      chatMessageId: messageId,
      createdAt: now,
      updatedAt: now,
    };

    const combinedSummary = `Wages: ${permissionLabel(params.wagePermission)} • B2B: ${permissionLabel(params.b2bPermission)}`;
    const batch = writeBatch(db);
    batch.set(doc(db, 'helper_invites', inviteId), invite);
    batch.set(doc(db, 'chats', chatId, 'messages', messageId), {
      id: messageId,
      senderId: params.ownerId,
      senderName: params.ownerShopName || params.ownerName,
      receiverId: params.helperUid,
      content: `Helper Request (${combinedSummary})`,
      timestamp: now,
      type: 'helper_request',
      shareStatus: 'pending',
      wagePermission: params.wagePermission,
      b2bPermission: params.b2bPermission,
      helperInviteId: inviteId,
    });
    await batch.commit();

    const ownerShopDisplay = params.ownerShopName || params.ownerName || 'Shop Owner';
    await sendNotification({
      targetUid: params.helperUid,
      senderId: params.ownerId,
      senderName: ownerShopDisplay,
      title: `Helper Request from ${ownerShopDisplay}`,
      message: `Open Chat to accept or decline (${combinedSummary}).`,
    });
  });
}

export async function acceptHelperInvite(params: {
  invite: HelperInvite;
  helperUid: string;
  helperEmail: string;
  helperName: string;
  previousOwnerId?: string;
}): Promise<void> {
  if (params.invite.helperUid !== params.helperUid) throw new Error('Only the invited user can accept.');
  await runGuarded(`helper_accept_${params.invite.id}`, async () => {
    const inB2b = await isUserInActiveB2bLink(params.helperUid);
    if (inB2b) {
      throw new Error('Remove your active B2B links before accepting a Helper request.');
    }

    const now = Date.now();
    const allowed: AllowedHelper = {
      helperUid: params.helperUid,
      helperEmail: params.helperEmail || params.invite.helperEmail,
      helperName: params.helperName || params.invite.helperName,
      ownerId: params.invite.ownerId,
      wagePermission: params.invite.wagePermission,
      b2bPermission: params.invite.b2bPermission,
      linkedAt: now,
    };

    const link: HelperLink = {
      helperUid: params.helperUid,
      helperEmail: params.helperEmail || params.invite.helperEmail,
      helperName: params.helperName || params.invite.helperName,
      ownerId: params.invite.ownerId,
      ownerName: params.invite.ownerName,
      ownerShopName: params.invite.ownerShopName,
      wagePermission: params.invite.wagePermission,
      b2bPermission: params.invite.b2bPermission,
      updatedAt: now,
    };

    // NOTE: Never delete or move helper's own users/{helperUid}/... data!
    const batch = writeBatch(db);

    // If switching from another shop owner, cleanly disconnect the previous owner link first
    const prevOwnerId = params.previousOwnerId?.trim();
    if (prevOwnerId && prevOwnerId !== params.invite.ownerId) {
      const prevInviteId = `${prevOwnerId}_${params.helperUid}`;
      const prevInviteRef = doc(db, 'helper_invites', prevInviteId);
      const prevInviteSnap = await getDoc(prevInviteRef);
      if (prevInviteSnap.exists()) {
        const prevData = prevInviteSnap.data() as Partial<HelperInvite>;
        batch.set(prevInviteRef, { status: 'REMOVED', updatedAt: now }, { merge: true });
        if (prevData.chatId && prevData.chatMessageId) {
          batch.set(
            doc(db, 'chats', prevData.chatId, 'messages', prevData.chatMessageId),
            { shareStatus: 'removed' },
            { merge: true }
          );
        }
      }
      batch.delete(doc(db, 'users', prevOwnerId, 'allowed_helpers', params.helperUid));
    }

    batch.set(doc(db, 'users', params.invite.ownerId, 'allowed_helpers', params.helperUid), allowed);
    batch.set(doc(db, 'helper_links', params.helperUid), link);
    batch.set(
      doc(db, 'helper_invites', params.invite.id),
      { status: 'ACCEPTED', updatedAt: now },
      { merge: true }
    );
    if (params.invite.chatId && params.invite.chatMessageId) {
      batch.set(
        doc(db, 'chats', params.invite.chatId, 'messages', params.invite.chatMessageId),
        { shareStatus: 'accepted' },
        { merge: true }
      );
    }
    await batch.commit();
  });
}

export async function declineHelperInvite(invite: HelperInvite): Promise<void> {
  await runGuarded(`helper_decline_${invite.id}`, async () => {
    const now = Date.now();
    const batch = writeBatch(db);
    batch.set(doc(db, 'helper_invites', invite.id), { status: 'DECLINED', updatedAt: now }, { merge: true });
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

export async function cancelHelperInvite(invite: HelperInvite): Promise<void> {
  await runGuarded(`helper_cancel_${invite.id}`, async () => {
    const batch = writeBatch(db);
    batch.delete(doc(db, 'helper_invites', invite.id));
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

export async function updateHelperPermissions(params: {
  ownerId: string;
  helperUid: string;
  wagePermission: AccessPermission;
  b2bPermission: AccessPermission;
}): Promise<void> {
  await runGuarded(`helper_perm_${params.helperUid}`, async () => {
    const now = Date.now();
    const batch = writeBatch(db);
    batch.set(
      doc(db, 'users', params.ownerId, 'allowed_helpers', params.helperUid),
      { wagePermission: params.wagePermission, b2bPermission: params.b2bPermission },
      { merge: true }
    );
    batch.set(
      doc(db, 'helper_links', params.helperUid),
      { wagePermission: params.wagePermission, b2bPermission: params.b2bPermission, updatedAt: now },
      { merge: true }
    );
    await batch.commit();
  });
}

export async function removeHelper(params: {
  ownerId: string;
  helperUid: string;
  invite?: HelperInvite;
}): Promise<void> {
  await runGuarded(`helper_remove_${params.helperUid}`, async () => {
    const now = Date.now();
    const batch = writeBatch(db);
    batch.delete(doc(db, 'users', params.ownerId, 'allowed_helpers', params.helperUid));
    batch.delete(doc(db, 'helper_links', params.helperUid));
    const inviteId = `${params.ownerId}_${params.helperUid}`;
    batch.set(doc(db, 'helper_invites', inviteId), { status: 'REMOVED', updatedAt: now }, { merge: true });
    if (params.invite?.chatId && params.invite?.chatMessageId) {
      batch.set(
        doc(db, 'chats', params.invite.chatId, 'messages', params.invite.chatMessageId),
        { shareStatus: 'removed' },
        { merge: true }
      );
    }
    await batch.commit();
  });
}

export async function leaveHelperMode(ownerId: string, helperUid: string): Promise<void> {
  await removeHelper({ ownerId, helperUid });
}

export async function setHelperLinkDoc(helperUid: string, link: HelperLink): Promise<void> {
  await setDoc(doc(db, 'helper_links', helperUid), link, { merge: true });
}
