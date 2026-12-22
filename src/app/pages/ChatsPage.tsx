import React, { useEffect, useMemo, useState } from 'react';
import { collection, onSnapshot } from 'firebase/firestore';
import {
  Search,
  Send,
  Plus,
  X,
  UserPlus,
  Handshake,
  Ban,
  Flag,
  CheckCircle2,
  Store,
} from 'lucide-react';
import { db } from '../firebase/config';
import { useApp } from '../context/AppContext';
import { fmtTime, getInitials } from '../firebase/format';
import {
  acceptSharedCustomers,
  blockUser,
  rejectSharedCustomers,
  sendChatTextMessage,
  sendSharedCustomersMessage,
  submitUserReport,
  unblockUser,
} from '../services/chatService';
import {
  acceptB2bInvite,
  cancelB2bInvite,
  declineB2bInvite,
  sendB2bInvite,
} from '../services/b2bService';
import {
  acceptHelperInvite,
  cancelHelperInvite,
  declineHelperInvite,
  sendHelperInvite,
} from '../services/helperService';
import { fetchDirectoryOwner } from '../services/authService';
import type {
  AccessPermission,
  ChatMessage,
  MatchedContact,
} from '../types/models';
import { getPairId, permissionLabel } from '../types/models';
import {
  CompactButton,
  CompactInput,
  CompactTextarea,
  EmptyState,
  FilterPill24,
  ModalSheet,
} from '../components/CompactUI';
import { SelectMeasurementsModal } from '../components/SelectMeasurementsModal';

export const ChatsPage: React.FC = () => {
  const {
    user,
    isSubUser,
    helperLink,
    ownerShopName,
    ownerDisplayName,
    matchedContacts,
    customers,
    customerMeasurements,
    measurementValues,
    allowedHelpers,
    b2bLinks,
    b2bInvitesSent,
    b2bInvitesReceived,
    helperInvitesSent,
    helperInvitesReceived,
    blockedUids,
    showToast,
  } = useApp();

  const [filter, setFilter] = useState<'ALL' | 'HELPER' | 'B2B' | 'PARTNER'>('ALL');
  const [search, setSearch] = useState('');
  const [activePartner, setActivePartner] = useState<MatchedContact | null>(null);
  const [activePartnerEmail, setActivePartnerEmail] = useState('');
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);

  const [showShareModal, setShowShareModal] = useState(false);
  const [reportTarget, setReportTarget] = useState<{ open: boolean; msg?: ChatMessage }>({ open: false });
  const [reportReason, setReportReason] = useState('Spam or abuse');
  const [reportDesc, setReportDesc] = useState('');
  const [reportBusy, setReportBusy] = useState(false);

  // Helper invite dialog
  const [helperDialogOpen, setHelperDialogOpen] = useState(false);
  const [invWagePerm, setInvWagePerm] = useState<AccessPermission>('ADD_ONLY');
  const [invB2bPerm, setInvB2bPerm] = useState<AccessPermission>('NONE');
  const [invBusy, setInvBusy] = useState(false);

  const helperUidSet = useMemo(() => new Set(allowedHelpers.map((h) => h.helperUid)), [allowedHelpers]);
  const b2bUidSet = useMemo(() => {
    const s = new Set<string>();
    b2bLinks.forEach((l) => {
      if (l.partnerAId && l.partnerAId !== user?.uid) s.add(l.partnerAId);
      if (l.partnerBId && l.partnerBId !== user?.uid) s.add(l.partnerBId);
    });
    return s;
  }, [b2bLinks, user?.uid]);

  const partnerDisplayName = (c: MatchedContact) => {
    const savedName = (c.name || '').trim();
    const prop = (c.proprietorName || '').trim();
    if (savedName && prop) return `${savedName} (${prop})`;
    return savedName || prop || c.phone || 'Tailor Partner';
  };

  const counts = useMemo(() => {
    const all = matchedContacts.length;
    const h = matchedContacts.filter((c) => helperUidSet.has(c.appUserId)).length;
    const b = matchedContacts.filter((c) => b2bUidSet.has(c.appUserId)).length;
    return { all, h, b };
  }, [matchedContacts, helperUidSet, b2bUidSet]);

  const filteredContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    const rank = (c: MatchedContact) => {
      if (helperUidSet.has(c.appUserId)) return 0;
      if (b2bUidSet.has(c.appUserId)) return 1;
      return 2;
    };
    return matchedContacts
      .filter((c) => {
        if (filter === 'HELPER' && !helperUidSet.has(c.appUserId)) return false;
        if (filter === 'B2B' && !b2bUidSet.has(c.appUserId)) return false;
        if (filter === 'PARTNER' && (helperUidSet.has(c.appUserId) || b2bUidSet.has(c.appUserId))) return false;
        if (!q) return true;
        const hay = `${c.name || ''} ${c.proprietorName || ''} ${c.phone || ''} ${c.normalizedPhone || ''}`.toLowerCase();
        return hay.includes(q);
      })
      .sort((a, b) => {
        const ra = rank(a);
        const rb = rank(b);
        if (ra !== rb) return ra - rb;
        return partnerDisplayName(a).localeCompare(partnerDisplayName(b));
      });
  }, [matchedContacts, filter, search, helperUidSet, b2bUidSet]);

  // Clear active chat state on sign-out
  useEffect(() => {
    if (!user) {
      setActivePartner(null);
      setActivePartnerEmail('');
      setMessages([]);
    }
  }, [user]);

  // Single-doc lookup for active partner email (never scans the full directory)
  useEffect(() => {
    let cancelled = false;
    setActivePartnerEmail('');
    if (!user || !activePartner) return;
    void fetchDirectoryOwner(activePartner.appUserId).then((profile) => {
      if (!cancelled && profile?.email) {
        setActivePartnerEmail(profile.email);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [user, activePartner]);

  // Listen to active chat messages
  useEffect(() => {
    if (!user || !activePartner) {
      setMessages([]);
      return;
    }
    const chatId = getPairId(user.uid, activePartner.appUserId);
    const unsub = onSnapshot(collection(db, 'chats', chatId, 'messages'), (snap) => {
      const list: ChatMessage[] = [];
      snap.forEach((d) => list.push({ id: d.id, ...(d.data() as Omit<ChatMessage, 'id'>) }));
      list.sort((a, b) => (a.timestamp || 0) - (b.timestamp || 0));
      setMessages(list);
    }, () => {});
    return () => unsub();
  }, [user, activePartner]);

  const handleSendText = async () => {
    if (!user || !activePartner || !draft.trim() || sending) return;
    setSending(true);
    try {
      await sendChatTextMessage({
        senderId: user.uid,
        senderName: ownerShopName || ownerDisplayName || user.displayName || 'Tailor',
        receiverId: activePartner.appUserId,
        content: draft,
      });
      setDraft('');
    } finally {
      setSending(false);
    }
  };

  const isPartnerHelper = activePartner ? helperUidSet.has(activePartner.appUserId) : false;
  const isPartnerB2b = activePartner ? b2bUidSet.has(activePartner.appUserId) : false;
  const isPartnerBlocked = activePartner ? blockedUids.has(activePartner.appUserId) : false;

  const pendingB2bWithActive = activePartner
    ? [...b2bInvitesSent, ...b2bInvitesReceived].find(
        (i) =>
          i.status === 'PENDING' &&
          ((i.requesterId === user?.uid && i.targetId === activePartner.appUserId) ||
            (i.requesterId === activePartner.appUserId && i.targetId === user?.uid))
      )
    : undefined;

  const pendingHelperWithActive = activePartner
    ? [...helperInvitesSent, ...helperInvitesReceived].find(
        (i) =>
          i.status === 'PENDING' &&
          ((i.ownerId === user?.uid && i.helperUid === activePartner.appUserId) ||
            (i.ownerId === activePartner.appUserId && i.helperUid === user?.uid))
      )
    : undefined;

  const renderChatThread = (partner: MatchedContact, embedded: boolean) => {
    if (!user) return null;
    return (
      <div
        className={
          embedded
            ? 'h-full w-full rounded-2xl bg-[var(--tsm-bg)] border border-[var(--tsm-outline-variant)] flex flex-col overflow-hidden'
            : 'w-full max-w-md h-[86vh] max-h-[680px] rounded-3xl bg-[var(--tsm-bg)] border border-[var(--tsm-outline-variant)] shadow-2xl flex flex-col overflow-hidden'
        }
      >
        {/* Warm Champagne Header */}
        <div className="bg-[var(--tsm-primary-container)] px-3.5 py-2.5 flex items-center justify-between gap-2 border-b border-[var(--tsm-primary)]/20 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 md:w-10 md:h-10 rounded-full tsm-grad-gold text-white font-bold text-xs flex items-center justify-center shrink-0">
              {getInitials(partnerDisplayName(partner))}
            </div>
            <div className="min-w-0">
              <div className="text-sm font-bold text-[var(--tsm-on-primary-container)] truncate">
                {partnerDisplayName(partner)}
              </div>
              <div className="text-[11px] text-[var(--tsm-on-primary-container)]/75">
                Bespoke Partner Chat
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setActivePartner(null)}
            className={`w-8 h-8 rounded-full hover:bg-black/10 flex items-center justify-center cursor-pointer ${embedded ? 'md:hidden' : ''}`}
            aria-label="Close chat"
          >
            <X className="w-5 h-5 text-[var(--tsm-on-primary-container)]" />
          </button>
        </div>

        {/* Horizontally Scrollable Action Bar (Strict Helper ↔ B2B Mutual Exclusion) */}
        <div className="bg-[var(--tsm-primary-container)]/50 px-3 py-1.5 border-b border-[var(--tsm-outline-variant)] flex items-center gap-3 overflow-x-auto text-[11px] font-semibold shrink-0">
          <button
            type="button"
            disabled={isSubUser || isPartnerB2b || Boolean(pendingB2bWithActive) || isPartnerHelper}
            title={isPartnerB2b ? 'Active B2B partners cannot become Helpers' : ''}
            onClick={() => {
              setInvWagePerm('ADD_ONLY');
              setInvB2bPerm('NONE');
              setHelperDialogOpen(true);
            }}
            className="inline-flex items-center gap-1 whitespace-nowrap disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer text-[var(--tsm-on-surface)]"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>
              {isPartnerHelper ? 'Helper' : pendingHelperWithActive ? 'Helper Pending' : 'Request Helper'}
            </span>
          </button>

          <button
            type="button"
            disabled={isSubUser || isPartnerHelper || Boolean(pendingHelperWithActive) || isPartnerB2b || Boolean(pendingB2bWithActive)}
            title={isPartnerHelper ? 'Active Helpers cannot become B2B partners' : ''}
            onClick={async () => {
              if (invBusy) return;
              setInvBusy(true);
              try {
                await sendB2bInvite({
                  requesterId: user.uid,
                  requesterName: ownerDisplayName || user.displayName || 'Tailor',
                  requesterShopName: ownerShopName,
                  targetId: partner.appUserId,
                  targetName: partnerDisplayName(partner),
                  isSubUser,
                  activeHelperUids: Array.from(helperUidSet),
                });
                showToast('B2B Partner Request sent');
              } catch (e) {
                showToast(e instanceof Error ? e.message : 'Unable to send request');
              } finally {
                setInvBusy(false);
              }
            }}
            className={`inline-flex items-center gap-1 whitespace-nowrap disabled:cursor-not-allowed cursor-pointer ${
              isPartnerB2b
                ? 'text-[var(--tsm-b2b-teal)] font-bold'
                : isPartnerHelper
                ? 'opacity-40 text-[var(--tsm-on-surface)]'
                : 'text-[var(--tsm-b2b-teal)]'
            }`}
          >
            {isPartnerB2b ? <CheckCircle2 className="w-3.5 h-3.5" /> : <Handshake className="w-3.5 h-3.5" />}
            <span>{isPartnerB2b ? 'B2B' : pendingB2bWithActive ? 'B2B Pending' : 'Request B2B'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              if (isPartnerBlocked) void unblockUser(user.uid, partner.appUserId).then(() => showToast('Unblocked'));
              else void blockUser(user.uid, partner.appUserId).then(() => showToast('Blocked'));
            }}
            className="inline-flex items-center gap-1 whitespace-nowrap text-[var(--tsm-on-surface)] cursor-pointer"
          >
            <Ban className="w-3.5 h-3.5" />
            <span>{isPartnerBlocked ? 'Unblock' : 'Block'}</span>
          </button>

          <button
            type="button"
            onClick={() => setReportTarget({ open: true })}
            className="inline-flex items-center gap-1 whitespace-nowrap text-[var(--tsm-error)] cursor-pointer"
          >
            <Flag className="w-3.5 h-3.5" />
            <span>Report</span>
          </button>
        </div>

        {/* Messages Thread */}
        <div className="flex-1 overflow-y-auto p-3 md:p-4 space-y-2.5 bg-[var(--tsm-surface)]">
          {messages.length === 0 ? (
            <div className="text-center text-xs text-[var(--tsm-on-surface-variant)] py-12">
              Start the conversation or tap <strong>+</strong> to share customer sizing cards.
            </div>
          ) : (
            messages.map((msg) => {
              const mine = msg.senderId === user.uid;
              const chatId = getPairId(user.uid, partner.appUserId);

              if (msg.type === 'b2b_request') {
                const inv = [...b2bInvitesSent, ...b2bInvitesReceived].find(
                  (i) =>
                    i.id === msg.b2bInviteId ||
                    i.id === msg.helperInviteId ||
                    i.chatMessageId === msg.id
                );
                const fallbackInvite = inv || {
                  id: msg.b2bInviteId || msg.helperInviteId || `${msg.senderId}_${user.uid}`,
                  requesterId: msg.senderId,
                  requesterName: msg.senderName,
                  requesterShopName: msg.senderName,
                  targetId: msg.receiverId || user.uid,
                  targetName: ownerShopName || ownerDisplayName || 'Partner Shop',
                  status: 'PENDING' as const,
                  chatId,
                  chatMessageId: msg.id,
                  createdAt: msg.timestamp,
                  updatedAt: msg.timestamp,
                };
                return (
                  <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <span className="text-[10px] text-[var(--tsm-on-surface-variant)] mb-0.5 px-1">
                      {mine ? 'You' : msg.senderName}
                    </span>
                    <div className={`w-[84%] max-w-sm rounded-2xl p-3 shadow-sm ${mine ? 'tsm-grad-gold text-white' : 'bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface)]'}`}>
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <Store className="w-4 h-4" />
                        <span>B2B Partner Request</span>
                      </div>
                      <p className="text-[11px] opacity-90 mt-1">
                        {mine
                          ? `You invited ${partnerDisplayName(partner)} for B2B bills & payments.`
                          : `${msg.senderName} wants to link for B2B bills & payments.`}
                      </p>
                      <div className="mt-2.5 rounded-xl bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-between gap-2">
                        {msg.shareStatus === 'accepted' ? (
                          <span className="inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            <span>Accepted • B2B Linked</span>
                          </span>
                        ) : msg.shareStatus === 'rejected' ? (
                          <span>Declined</span>
                        ) : msg.shareStatus === 'cancelled' ? (
                          <span>Cancelled</span>
                        ) : mine ? (
                          <>
                            <span>Waiting for response</span>
                            <button
                              type="button"
                              onClick={() =>
                                void cancelB2bInvite(fallbackInvite)
                                  .then(() => showToast('Request cancelled'))
                                  .catch((e) => showToast(e instanceof Error ? e.message : 'Failed to cancel'))
                              }
                              className="underline text-[10px] cursor-pointer"
                            >
                              Cancel
                            </button>
                          </>
                        ) : (
                          <div className="flex items-center gap-1.5 w-full">
                            <CompactButton
                              variant="emerald"
                              size="xs"
                              className="flex-1"
                              onClick={() =>
                                void acceptB2bInvite({
                                  invite: fallbackInvite,
                                  currentUid: user.uid,
                                  currentDisplayName: ownerShopName || ownerDisplayName || 'Partner Shop',
                                  isSubUser,
                                  activeHelperUids: Array.from(helperUidSet),
                                })
                                  .then(() => showToast('B2B partner linked!'))
                                  .catch((e) => showToast(e instanceof Error ? e.message : 'Failed'))
                              }
                            >
                              Accept
                            </CompactButton>
                            <CompactButton
                              variant="outlined"
                              size="xs"
                              className="flex-1"
                              onClick={() =>
                                void declineB2bInvite(fallbackInvite)
                                  .then(() => showToast('Declined'))
                                  .catch((e) => showToast(e instanceof Error ? e.message : 'Failed'))
                              }
                            >
                              Decline
                            </CompactButton>
                          </div>
                        )}
                      </div>
                      <div className="text-right text-[10px] opacity-80 mt-1.5">{fmtTime(msg.timestamp)}</div>
                    </div>
                  </div>
                );
              }

              if (msg.type === 'helper_request') {
                const inv = [...helperInvitesSent, ...helperInvitesReceived].find(
                  (i) => i.id === msg.helperInviteId || i.chatMessageId === msg.id
                );
                return (
                  <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <span className="text-[10px] text-[var(--tsm-on-surface-variant)] mb-0.5 px-1">
                      {mine ? 'You' : msg.senderName}
                    </span>
                    <div className={`w-[84%] max-w-sm rounded-2xl p-3 shadow-sm ${mine ? 'tsm-grad-gold text-white' : 'bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface)]'}`}>
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <UserPlus className="w-4 h-4" />
                        <span>Helper Request</span>
                      </div>
                      <p className="text-[11px] opacity-90 mt-1">{msg.content}</p>
                      <div className="mt-2 rounded-xl bg-white/15 px-2.5 py-1.5 text-[11px] font-semibold flex items-center justify-between gap-2">
                        {msg.shareStatus === 'accepted' ? (
                          <span>Accepted • Helper Active</span>
                        ) : msg.shareStatus === 'rejected' ? (
                          <span>Declined</span>
                        ) : msg.shareStatus === 'cancelled' ? (
                          <span>Cancelled</span>
                        ) : msg.shareStatus === 'removed' ? (
                          <span>Removed</span>
                        ) : mine ? (
                          <>
                            <span>Waiting for response</span>
                            {inv && (
                              <button
                                type="button"
                                onClick={() => void cancelHelperInvite(inv).then(() => showToast('Cancelled'))}
                                className="underline text-[10px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}
                          </>
                        ) : (
                          <div className="flex items-center gap-1.5 w-full">
                            <CompactButton
                              variant="emerald"
                              size="xs"
                              className="flex-1"
                              onClick={() =>
                                inv &&
                                void acceptHelperInvite({
                                  invite: inv,
                                  helperUid: user.uid,
                                  helperEmail: user.email || '',
                                  helperName: ownerDisplayName || user.displayName || 'Helper',
                                  previousOwnerId: helperLink?.ownerId,
                                })
                                  .then(() => showToast('Helper mode activated'))
                                  .catch((e) => showToast(e instanceof Error ? e.message : 'Failed'))
                              }
                            >
                              Accept
                            </CompactButton>
                            <CompactButton
                              variant="outlined"
                              size="xs"
                              className="flex-1"
                              onClick={() => inv && void declineHelperInvite(inv).then(() => showToast('Declined'))}
                            >
                              Decline
                            </CompactButton>
                          </div>
                        )}
                      </div>
                      <div className="text-right text-[10px] opacity-80 mt-1.5">{fmtTime(msg.timestamp)}</div>
                    </div>
                  </div>
                );
              }

              if (msg.type === 'measurements') {
                return (
                  <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                    <span className="text-[10px] text-[var(--tsm-on-surface-variant)] mb-0.5 px-1">
                      {mine ? 'You' : msg.senderName}
                    </span>
                    <div className={`w-[84%] max-w-sm rounded-2xl p-3 shadow-sm ${mine ? 'tsm-grad-gold text-white' : 'bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface)]'}`}>
                      <div className="flex items-center gap-1.5 text-xs font-bold">
                        <CheckCircle2 className="w-4 h-4" />
                        <span>{mine ? 'Sent Sizing Cards 📏' : 'Received Sizing Cards 📏'}</span>
                      </div>
                      <p className="text-[11px] opacity-90 mt-1 leading-snug">{msg.content}</p>
                      <div className="mt-2 rounded-xl bg-white/15 px-2.5 py-1.5 text-[11px] italic">
                        {msg.shareStatus === 'accepted' ? (
                          <span>Accepted &amp; saved ✓</span>
                        ) : msg.shareStatus === 'rejected' ? (
                          <span>Declined</span>
                        ) : mine ? (
                          <span>Waiting for recipient to accept ⏳</span>
                        ) : (
                          <div className="flex items-center gap-1.5 not-italic">
                            <CompactButton
                              variant="emerald"
                              size="xs"
                              className="flex-1"
                              onClick={() =>
                                void acceptSharedCustomers({
                                  chatId,
                                  message: msg,
                                  receiverUid: user.uid,
                                })
                                  .then(() => showToast('Customer measurements saved! (No ledger imported)'))
                                  .catch((e) => showToast(e instanceof Error ? e.message : 'Failed to save measurements'))
                              }
                            >
                              Accept &amp; Save
                            </CompactButton>
                            <CompactButton
                              variant="outlined"
                              size="xs"
                              className="flex-1"
                              onClick={() =>
                                void rejectSharedCustomers(chatId, msg.id)
                                  .then(() => showToast('Declined'))
                                  .catch((e) => showToast(e instanceof Error ? e.message : 'Failed to decline'))
                              }
                            >
                              Decline
                            </CompactButton>
                          </div>
                        )}
                      </div>
                      <div className="text-right text-[10px] opacity-80 mt-1.5">{fmtTime(msg.timestamp)}</div>
                    </div>
                  </div>
                );
              }

              // Plain text message
              return (
                <div key={msg.id} className={`flex flex-col ${mine ? 'items-end' : 'items-start'}`}>
                  <div
                    dir="auto"
                    className={`max-w-[82%] md:max-w-[70%] rounded-2xl px-3 py-2 text-xs leading-relaxed ${
                      mine
                        ? 'tsm-grad-gold text-white rounded-br-sm'
                        : 'bg-[var(--tsm-surface-variant)] text-[var(--tsm-on-surface)] rounded-bl-sm'
                    }`}
                  >
                    <div>{msg.content}</div>
                    <div className="text-[9px] opacity-75 text-right mt-0.5">{fmtTime(msg.timestamp)}</div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Bottom Input Bar */}
        <div className="px-2.5 md:px-3.5 py-2 md:py-2.5 border-t border-[var(--tsm-outline-variant)] bg-[var(--tsm-surface)] flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowShareModal(true)}
            disabled={isPartnerBlocked}
            className="w-9 h-9 rounded-full bg-[var(--tsm-secondary-container)] text-[var(--tsm-secondary)] flex items-center justify-center shrink-0 cursor-pointer disabled:opacity-40"
            title="Share Customer Measurements"
          >
            <Plus className="w-4 h-4" />
          </button>
          <input
            type="text"
            dir="auto"
            value={draft}
            disabled={isPartnerBlocked}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') void handleSendText();
            }}
            placeholder={isPartnerBlocked ? 'Blocked' : 'Write message...'}
            className="flex-1 h-9 px-3.5 rounded-full border border-[var(--tsm-outline-variant)] bg-[var(--tsm-bg)] text-xs focus:outline-none focus:border-[var(--tsm-primary)]"
          />
          <button
            type="button"
            disabled={!draft.trim() || sending || isPartnerBlocked}
            onClick={() => void handleSendText()}
            className="w-9 h-9 rounded-full tsm-grad-gold text-white flex items-center justify-center shrink-0 disabled:opacity-40 cursor-pointer"
          >
            <Send className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-2.5 md:space-y-0 animate-tsm-in">
      <div className="md:grid md:grid-cols-[270px_1fr] lg:grid-cols-[310px_1fr] md:gap-4 md:h-[calc(100vh-175px)] md:min-h-[500px]">
        {/* Left Directory Pane */}
        <div className="space-y-2.5 md:flex md:flex-col md:h-full md:rounded-2xl md:bg-[var(--tsm-surface)] md:border md:border-[var(--tsm-outline-variant)] md:p-3 md:overflow-hidden">
          <div className="flex items-center justify-between gap-2 shrink-0">
            <h2 className="tsm-font-display text-base font-bold">Chat &amp; Sizing Partners</h2>
          </div>

          {/* Directory Search */}
          <div className="relative shrink-0">
            <Search className="w-3.5 h-3.5 text-[var(--tsm-on-surface-variant)] absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search saved contacts by name, shop or phone..."
              className="w-full h-9 pl-8 pr-3 rounded-xl border border-[var(--tsm-outline-variant)] bg-[var(--tsm-bg)] md:bg-[var(--tsm-bg)] text-xs focus:outline-none focus:border-[var(--tsm-primary)]"
            />
          </div>

          {/* Ultra-compact 24px Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5 shrink-0">
            <FilterPill24 active={filter === 'ALL'} label={`All (${counts.all})`} onClick={() => setFilter('ALL')} />
            <FilterPill24 active={filter === 'HELPER'} label={`Helpers (${counts.h})`} onClick={() => setFilter('HELPER')} />
            <FilterPill24 active={filter === 'B2B'} label={`B2B (${counts.b})`} tone="teal" onClick={() => setFilter('B2B')} />
            <FilterPill24 active={filter === 'PARTNER'} label="Partners" onClick={() => setFilter('PARTNER')} />
          </div>

          <div className="md:flex-1 md:overflow-y-auto md:pr-0.5 space-y-2">
            {matchedContacts.length === 0 ? (
              <EmptyState
                icon={<UserPlus className="w-5 h-5" />}
                title="No Synced Contacts"
                subtitle="No synced chat contacts yet. Open the Android app, go to Chats, and tap Scan to sync your saved contacts."
              />
            ) : filteredContacts.length === 0 ? (
              <EmptyState
                icon={<UserPlus className="w-5 h-5" />}
                title="No Partners Found"
                subtitle="No synced contacts match your current filter or search."
              />
            ) : (
              filteredContacts.map((c) => {
                const dName = partnerDisplayName(c);
                const isB2b = b2bUidSet.has(c.appUserId);
                const isHelper = helperUidSet.has(c.appUserId);
                const blocked = blockedUids.has(c.appUserId);
                const selected = activePartner?.appUserId === c.appUserId;
                return (
                  <div
                    key={c.appUserId}
                    onClick={() => setActivePartner(c)}
                    className={`rounded-xl border p-2.5 flex items-center justify-between gap-2 cursor-pointer transition ${
                      selected
                        ? 'border-[var(--tsm-primary)] bg-[var(--tsm-primary-container)]/35'
                        : 'bg-[var(--tsm-surface)] md:bg-[var(--tsm-bg)]/50 border-[var(--tsm-outline-variant)] hover:border-[var(--tsm-primary)]/45'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="w-9 h-9 rounded-full tsm-grad-gold text-white text-xs font-bold flex items-center justify-center shrink-0">
                        {getInitials(dName)}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-xs font-bold truncate">{dName}</span>
                          {isB2b && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[var(--tsm-b2b-tint)] text-[var(--tsm-b2b-teal)] text-[9px] font-bold">
                              B2B
                            </span>
                          )}
                          {isHelper && (
                            <span className="px-1.5 py-0.5 rounded-full bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] text-[9px] font-bold">
                              Helper
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] text-[var(--tsm-on-surface-variant)] truncate">
                          {c.phone || 'Synced Contact'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0 md:hidden" onClick={(e) => e.stopPropagation()}>
                      <CompactButton variant="gold" size="xs" onClick={() => setActivePartner(c)}>
                        Chat
                      </CompactButton>
                      <CompactButton
                        variant="outlined"
                        size="xs"
                        className="border-[var(--tsm-error)]/40 text-[var(--tsm-error)]"
                        onClick={() => {
                          if (!user) return;
                          if (blocked) void unblockUser(user.uid, c.appUserId).then(() => showToast('User unblocked'));
                          else void blockUser(user.uid, c.appUserId).then(() => showToast('User blocked'));
                        }}
                      >
                        {blocked ? 'Unblock' : 'Block'}
                      </CompactButton>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Tablet / Desktop Embedded Right Chat Pane */}
        <div className="hidden md:block h-full min-w-0">
          {activePartner && user ? (
            renderChatThread(activePartner, true)
          ) : (
            <div className="h-full rounded-2xl border border-dashed border-[var(--tsm-outline)] bg-[var(--tsm-surface)]/60 flex flex-col items-center justify-center p-8 text-center gap-2">
              <div className="w-12 h-12 rounded-2xl bg-[var(--tsm-primary-container)] text-[var(--tsm-primary)] flex items-center justify-center">
                <UserPlus className="w-6 h-6" />
              </div>
              <h3 className="tsm-font-display text-lg font-bold">Select a Partner</h3>
              <p className="text-xs text-[var(--tsm-on-surface-variant)] max-w-xs leading-relaxed">
                Pick a tailor from the directory to message, invite helpers, link B2B billing, or share customer measurement cards.
              </p>
            </div>
          )}
        </div>
      </div>

      {/* Mobile-only Bespoke Partner Chat Modal */}
      {activePartner && user && (
        <div
          className="md:hidden fixed inset-0 z-[130] bg-black/50 backdrop-blur-[2px] flex items-center justify-center p-2 sm:p-4 animate-tsm-in"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setActivePartner(null);
          }}
        >
          {renderChatThread(activePartner, false)}
        </div>
      )}

      {/* Select Customer Measurements Modal */}
      {activePartner && user && (
        <SelectMeasurementsModal
          open={showShareModal}
          onClose={() => setShowShareModal(false)}
          partnerName={partnerDisplayName(activePartner)}
          customers={customers}
          customerMeasurements={customerMeasurements}
          measurementValues={measurementValues}
          onSend={async (bundles) => {
            try {
              await sendSharedCustomersMessage({
                senderId: user.uid,
                senderName: ownerShopName || ownerDisplayName || user.displayName || 'Tailor',
                receiverId: activePartner.appUserId,
                bundles,
              });
              showToast(`${bundles.length} customer sizing card${bundles.length === 1 ? '' : 's'} sent!`);
            } catch (e) {
              showToast(e instanceof Error ? e.message : 'Failed to share sizing cards');
              throw e;
            }
          }}
        />
      )}

      {/* Send Helper Invite Modal */}
      <ModalSheet
        open={helperDialogOpen}
        onClose={() => !invBusy && setHelperDialogOpen(false)}
        title="Send Helper Request"
        subtitle={activePartner ? partnerDisplayName(activePartner) : ''}
        maxWidth="max-w-sm"
        zIndexClass="z-[150]"
        footer={
          <>
            <CompactButton variant="outlined" onClick={() => setHelperDialogOpen(false)} disabled={invBusy}>
              Cancel
            </CompactButton>
            <CompactButton
              variant="gold"
              disabled={invBusy}
              onClick={async () => {
                if (!user || !activePartner) return;
                setInvBusy(true);
                try {
                  await sendHelperInvite({
                    ownerId: user.uid,
                    ownerName: ownerDisplayName || user.displayName || 'Owner',
                    ownerEmail: user.email || '',
                    ownerShopName,
                    helperUid: activePartner.appUserId,
                    helperEmail: activePartnerEmail,
                    helperName: partnerDisplayName(activePartner),
                    wagePermission: invWagePerm,
                    b2bPermission: invB2bPerm,
                    isSubUser,
                    activeB2bUids: Array.from(b2bUidSet),
                  });
                  showToast('Helper request sent');
                  setHelperDialogOpen(false);
                } catch (e) {
                  showToast(e instanceof Error ? e.message : 'Unable to send helper request');
                } finally {
                  setInvBusy(false);
                }
              }}
            >
              {invBusy ? 'Saving...' : 'Send Request'}
            </CompactButton>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <div className="text-[11px] font-semibold mb-1">Wage Permission</div>
            <div className="grid grid-cols-3 gap-1">
              {(['NONE', 'ADD_ONLY', 'ADD_AND_EDIT'] as AccessPermission[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setInvWagePerm(p)}
                  className={`h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                    invWagePerm === p ? 'bg-[var(--tsm-primary)] text-white border-[var(--tsm-primary)]' : 'border-[var(--tsm-outline-variant)]'
                  }`}
                >
                  {permissionLabel(p)}
                </button>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[11px] font-semibold mb-1">B2B Ledger Permission</div>
            <div className="grid grid-cols-3 gap-1">
              {(['NONE', 'ADD_ONLY', 'ADD_AND_EDIT'] as AccessPermission[]).map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setInvB2bPerm(p)}
                  className={`h-7 rounded-lg text-[10px] font-bold border cursor-pointer ${
                    invB2bPerm === p ? 'bg-[var(--tsm-b2b-teal)] text-white border-[var(--tsm-b2b-teal)]' : 'border-[var(--tsm-outline-variant)]'
                  }`}
                >
                  {permissionLabel(p)}
                </button>
              ))}
            </div>
          </div>
        </div>
      </ModalSheet>

      {/* Report Modal */}
      <ModalSheet
        open={reportTarget.open}
        onClose={() => !reportBusy && setReportTarget({ open: false })}
        title="Report User"
        maxWidth="max-w-sm"
        zIndexClass="z-[150]"
        footer={
          <>
            <CompactButton variant="outlined" onClick={() => setReportTarget({ open: false })} disabled={reportBusy}>
              Cancel
            </CompactButton>
            <CompactButton
              variant="crimson"
              disabled={reportBusy}
              onClick={async () => {
                if (!user || !activePartner) return;
                setReportBusy(true);
                try {
                  await submitUserReport({
                    reporterId: user.uid,
                    reporterName: ownerDisplayName || user.displayName || 'User',
                    reportedUserId: activePartner.appUserId,
                    reportedUserName: partnerDisplayName(activePartner),
                    reason: reportReason,
                    description: reportDesc,
                    type: reportTarget.msg ? 'message' : 'user',
                    messageId: reportTarget.msg?.id,
                    messageContent: reportTarget.msg?.content,
                  });
                  showToast('Report submitted');
                  setReportDesc('');
                  setReportTarget({ open: false });
                } finally {
                  setReportBusy(false);
                }
              }}
            >
              {reportBusy ? 'Saving...' : 'Submit Report'}
            </CompactButton>
          </>
        }
      >
        <div className="space-y-3">
          <CompactInput label="Reason" value={reportReason} onChange={(e) => setReportReason(e.target.value)} />
          <CompactTextarea label="Details (optional)" rows={3} value={reportDesc} onChange={(e) => setReportDesc(e.target.value)} />
        </div>
      </ModalSheet>
    </div>
  );
};
