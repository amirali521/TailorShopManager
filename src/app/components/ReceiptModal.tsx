import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toBlob, toPng } from 'html-to-image';
import { Copy, Share2, Printer, Check, Ruler, Wrench, Loader2, X } from 'lucide-react';
import {
  copyToClipboard,
  fmtDateTime,
  fmtFullDate,
  fmtShortDate,
  fmtSlashDateTime,
  formatFixed2,
  formatPlainAmount,
  formatPlainQty,
  resolveSavedFieldValue,
  shareText,
} from '../firebase/format';
import { useApp } from '../context/AppContext';
import type {
  B2bLedgerEntry,
  B2bPartnerProfile,
  Customer,
  CustomerMeasurement,
  Employee,
  MeasurementValue,
  OrderRecord,
  PaymentRecord,
} from '../types/models';
import { getB2bSummaryText, GLOBAL_NOTES_FIELD_ID } from '../types/models';
import type { StaffLedgerRow } from '../services/staffService';

export type ReceiptPayload =
  | {
      kind: 'SIZING_TICKET';
      shopName: string;
      shopPhone: string;
      shopAddress: string;
      proprietorName?: string;
      customer: Customer;
      measurement: CustomerMeasurement;
      values: MeasurementValue[];
    }
  | {
      kind: 'CUSTOMER_STATEMENT';
      shopName: string;
      shopPhone: string;
      shopAddress: string;
      proprietorName?: string;
      customer: Customer;
      periodLabel: string;
      totalBills: number;
      totalPaid: number;
      pendingDebt: number;
      orders: OrderRecord[];
      payments: PaymentRecord[];
      txRef: string;
    }
  | {
      kind: 'SINGLE_ORDER';
      shopName: string;
      shopPhone: string;
      shopAddress: string;
      proprietorName?: string;
      customer: Customer;
      order: OrderRecord;
      paidAmount?: number;
    }
  | {
      kind: 'SINGLE_PAYMENT';
      shopName: string;
      shopPhone: string;
      shopAddress: string;
      proprietorName?: string;
      customer: Customer;
      payment: PaymentRecord;
      remainingDebt: number;
    }
  | {
      kind: 'STAFF_STATEMENT';
      shopName: string;
      shopPhone?: string;
      shopAddress?: string;
      proprietorName?: string;
      employee: Employee;
      periodLabel: string;
      totalEarned: number;
      totalPaid: number;
      totalAdvance: number;
      netBalance: number;
      rows: StaffLedgerRow[];
    }
  | {
      kind: 'B2B_STATEMENT';
      sellerProfile: B2bPartnerProfile;
      buyerProfile: B2bPartnerProfile;
      isBuyerView: boolean;
      periodLabel: string;
      entries: B2bLedgerEntry[];
      totalSupplied: number;
      totalPaid: number;
      balanceDue: number;
    }
  | {
      kind: 'B2B_SINGLE';
      sellerProfile: B2bPartnerProfile;
      buyerProfile: B2bPartnerProfile;
      entry: B2bLedgerEntry;
    };

function buildCopyText(p: ReceiptPayload, proprietorFallback: string): string {
  switch (p.kind) {
    case 'SIZING_TICKET': {
      const prop = (p.proprietorName || proprietorFallback || '').trim();
      const lines: string[] = [(p.shopName || 'TAILOR SHOP').toUpperCase(), 'SIZING MASTER RECORD'];
      if (prop) lines.push(`Proprietor: ${prop}`);
      if (p.shopAddress) lines.push(`Address: ${p.shopAddress}`);
      if (p.shopPhone) lines.push(`Phone: ${p.shopPhone}`);
      lines.push('--------------------------------');
      lines.push(`Name: ${p.customer.name}`);
      if (p.customer.phone) lines.push(`Phone: ${p.customer.phone}`);
      if (p.customer.address) lines.push(`Address: ${p.customer.address}`);
      if (p.measurement.title) lines.push(`Card: ${p.measurement.title}`);
      if (p.measurement.templateName) lines.push(`Template: ${p.measurement.templateName}`);
      lines.push(`Date: ${fmtSlashDateTime(p.measurement.date)}`);
      lines.push('--------------------------------');
      const liveVals = p.values.filter((v) => !v.isDeleted && v.fieldId !== GLOBAL_NOTES_FIELD_ID);
      const meas = liveVals.filter((v) => !v.isDemand).sort((a, b) => a.displayOrder - b.displayOrder);
      const demands = liveVals.filter((v) => v.isDemand).sort((a, b) => a.displayOrder - b.displayOrder);
      if (meas.length > 0) {
        lines.push('MEASUREMENTS:');
        meas.forEach((v) => {
          const val = resolveSavedFieldValue(v.value, v.subValue, v.note);
          if (val) lines.push(`• ${v.fieldLabel}: ${val}`);
        });
      }
      if (demands.length > 0) {
        lines.push('STYLE DEMANDS:');
        demands.forEach((v) => {
          const val = resolveSavedFieldValue(v.value, v.subValue, v.note);
          if (val) lines.push(`• ${v.fieldLabel}: ${val}`);
        });
      }
      const globalNote = p.values.find((v) => !v.isDeleted && v.fieldId === GLOBAL_NOTES_FIELD_ID)?.value?.trim();
      if (globalNote) lines.push(`Additional Notes: ${globalNote}`);
      return lines.join('\n');
    }
    case 'SINGLE_ORDER': {
      const ref = `ORD-${p.order.id.slice(0, 6).toUpperCase()}`;
      const lineTot = p.order.price * p.order.quantity;
      const paid = Math.max(0, p.paidAmount ?? (p.order.isCompleted ? lineTot : 0));
      const due = Math.max(0, lineTot - paid);
      const statusStr = due <= 0 ? 'ALL PAID' : paid > 0 ? 'PARTIAL PAYMENT' : 'PENDING';
      const lines = [
        (p.shopName || 'TAILOR SHOP').toUpperCase(),
        `ORDER RECEIPT • ${ref}`,
        `Customer: ${p.customer.name}`,
      ];
      if (p.customer.phone) lines.push(`Phone: ${p.customer.phone}`);
      lines.push(`Date: ${fmtDateTime(p.order.orderDate)}`);
      lines.push('--------------------------------');
      lines.push(`${p.order.itemName}  x${p.order.quantity}  @ ${formatFixed2(p.order.price)}  = ${formatFixed2(lineTot)}`);
      lines.push('--------------------------------');
      lines.push(`Order Total : ${formatFixed2(lineTot)}`);
      if (paid > 0) lines.push(`Paid        : ${formatFixed2(paid)}`);
      lines.push(`Balance Due : ${formatFixed2(due)} (${statusStr})`);
      return lines.join('\n');
    }
    case 'SINGLE_PAYMENT': {
      const ref = `PAY-${p.payment.id.slice(0, 6).toUpperCase()}`;
      const lines = [
        (p.shopName || 'TAILOR SHOP').toUpperCase(),
        `PAYMENT RECEIPT • ${ref}`,
        `Customer: ${p.customer.name}`,
      ];
      if (p.customer.phone) lines.push(`Phone: ${p.customer.phone}`);
      lines.push(`Date: ${fmtDateTime(p.payment.paymentDate)}`);
      lines.push(`Amount Received: ${formatFixed2(p.payment.amountPaid)}`);
      if (p.payment.note) lines.push(`Note: ${p.payment.note}`);
      lines.push(`Remaining Balance: ${formatFixed2(Math.max(0, p.remainingDebt))}`);
      return lines.join('\n');
    }
    case 'CUSTOMER_STATEMENT': {
      const due = Math.max(0, p.pendingDebt);
      const lines = [
        (p.shopName || 'TAILOR SHOP').toUpperCase(),
        `LEDGER & BILLING STATEMENT • ${p.txRef} (${p.periodLabel})`,
        `Customer: ${p.customer.name}`,
      ];
      if (p.customer.phone) lines.push(`Phone: ${p.customer.phone}`);
      lines.push('--------------------------------');
      p.orders.forEach((o) => {
        lines.push(`${fmtShortDate(o.orderDate)} | ${o.itemName} x${o.quantity} | ${formatFixed2(o.price * o.quantity)}`);
      });
      p.payments.forEach((pay) => {
        lines.push(`${fmtShortDate(pay.paymentDate)} | Credit: ${pay.note || 'Payment'} | -${formatFixed2(pay.amountPaid)}`);
      });
      lines.push('--------------------------------');
      lines.push(`Period Charges: ${formatFixed2(p.totalBills)}`);
      lines.push(`Period Credits: -${formatFixed2(p.totalPaid)}`);
      lines.push(`Total Due: ${formatFixed2(due)} (${due <= 0 ? 'ALL PAID' : 'DEBT OUTSTANDING'})`);
      return lines.join('\n');
    }
    case 'STAFF_STATEMENT': {
      const lines = [
        `=== ${p.shopName} ===`,
        `STAFF WAGE STATEMENT (${p.periodLabel})`,
        `Staff: ${p.employee.name} (${p.employee.role})`,
        '------------------------------',
        `Earned: ${formatPlainAmount(p.totalEarned)}`,
        `Paid: ${formatPlainAmount(p.totalPaid)}`,
        `Advance: ${formatPlainAmount(p.totalAdvance)}`,
        `${p.netBalance >= 0 ? 'Wage Due' : 'Adv. Debt'}: ${formatPlainAmount(Math.abs(p.netBalance))}`,
        '------------------------------',
      ];
      p.rows.forEach((r) => {
        const sign = r.kind === 'WORK' ? '+' : '-';
        lines.push(`${fmtShortDate(r.date)} | ${r.title} | ${sign}${formatPlainAmount(r.amount)} (Bal: ${formatPlainAmount(r.runningBalance)})`);
      });
      return lines.join('\n');
    }
    case 'B2B_STATEMENT': {
      const partner = p.isBuyerView ? p.sellerProfile : p.buyerProfile;
      const myShop = p.isBuyerView ? p.buyerProfile : p.sellerProfile;
      const lines = [
        `=== ${myShop.shopName} ===`,
        `B2B MATERIAL STATEMENT (${p.periodLabel})`,
        `${p.isBuyerView ? 'Supplier' : 'Partner'}: ${partner.shopName}`,
      ];
      if (partner.proprietorName) lines.push(`Prop: ${partner.proprietorName}`);
      if (partner.phone) lines.push(`Phone: ${partner.phone}`);
      if (partner.address) lines.push(`Address: ${partner.address}`);
      lines.push('------------------------------');
      lines.push(`${p.isBuyerView ? 'Purchased' : 'Total Supplied'}: ${formatPlainAmount(p.totalSupplied)}`);
      lines.push(`Total Paid: ${formatPlainAmount(p.totalPaid)}`);
      lines.push(`${p.isBuyerView ? 'To Pay' : 'Balance Due'}: ${p.balanceDue > 0 ? formatPlainAmount(p.balanceDue) : 'Settled'}`);
      lines.push('------------------------------');
      p.entries.forEach((e) => {
        const amtText =
          e.entryType === 'PAYMENT'
            ? `Paid ${formatPlainAmount(e.paidAmount)}`
            : `Bill ${formatPlainAmount(e.totalAmount)} / Paid ${formatPlainAmount(e.paidAmount)}`;
        lines.push(`${fmtShortDate(e.createdAt)} | ${getB2bSummaryText(e)} | ${amtText}`);
      });
      return lines.join('\n');
    }
    case 'B2B_SINGLE': {
      const lines = [
        p.entry.entryType === 'PAYMENT' ? 'B2B Payment Receipt' : 'B2B Supply Receipt',
        `From: ${p.sellerProfile.shopName || p.entry.sellerName || 'Supplier Shop'}`,
        `To: ${p.buyerProfile.shopName || p.entry.buyerName || 'Partner Shop'}`,
        `Date: ${fmtShortDate(p.entry.createdAt)}`,
        '-------------------------',
      ];
      if (p.entry.entryType === 'PAYMENT') {
        lines.push(`Cash Payment Received: ${formatPlainAmount(p.entry.paidAmount)}`);
      } else {
        (p.entry.items || []).forEach((line) => {
          lines.push(`• ${line.name}: ${formatPlainQty(line.quantity)} × ${formatPlainAmount(line.unitPrice)} = ${formatPlainAmount(line.total)}`);
        });
        lines.push('-------------------------');
        lines.push(`Order Total: ${formatPlainAmount(p.entry.totalAmount)}`);
        lines.push(`Paid: ${formatPlainAmount(p.entry.paidAmount)}`);
        lines.push(`Order Due: ${formatPlainAmount(Math.max(0, p.entry.totalAmount - p.entry.paidAmount))}`);
      }
      if (p.entry.note) lines.push(`Note: ${p.entry.note}`);
      return lines.join('\n');
    }
  }
}

function getReceiptFileName(p: ReceiptPayload): string {
  const clean = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'receipt';
  switch (p.kind) {
    case 'SIZING_TICKET':
      return `sizing-ticket-${clean(p.customer.name)}.png`;
    case 'CUSTOMER_STATEMENT':
      return `ledger-statement-${clean(p.customer.name)}.png`;
    case 'SINGLE_ORDER':
      return `order-receipt-${clean(p.customer.name)}.png`;
    case 'SINGLE_PAYMENT':
      return `payment-receipt-${clean(p.customer.name)}.png`;
    case 'STAFF_STATEMENT':
      return `wage-statement-${clean(p.employee.name)}.png`;
    case 'B2B_STATEMENT':
      return `b2b-statement-${clean(p.buyerProfile.shopName || 'partner')}.png`;
    case 'B2B_SINGLE':
      return `b2b-receipt-${clean(p.buyerProfile.shopName || 'partner')}.png`;
  }
}

function computeB2bEntriesWithBalance(entries: B2bLedgerEntry[]) {
  // Sort chronologically to compute running balance, matching Android B2bLedgerScreen
  const asc = [...entries].sort((a, b) => (a.createdAt || 0) - (b.createdAt || 0));
  let bal = 0;
  return asc.map((e) => {
    if (e.entryType === 'PAYMENT') {
      bal -= e.paidAmount || 0;
    } else {
      bal += (e.totalAmount || 0) - (e.paidAmount || 0);
    }
    return { entry: e, runningBalance: bal };
  });
}

export const ReceiptModal: React.FC<{
  open: boolean;
  onClose: () => void;
  payload: ReceiptPayload | null;
  onToast?: (msg: string) => void;
}> = ({ open, onClose, payload, onToast }) => {
  const { ownerDisplayName, ownerPhone, ownerAddress } = useApp();
  const [copied, setCopied] = useState(false);
  const [sharingImage, setSharingImage] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [printImgUrl, setPrintImgUrl] = useState<string | null>(null);
  const captureRef = useRef<HTMLDivElement>(null);
  const printCardRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setPrintImgUrl(null);
  }, [payload, open]);

  if (!payload || !open) return null;

  const isB2b = payload.kind === 'B2B_STATEMENT' || payload.kind === 'B2B_SINGLE';
  const modalTitle =
    payload.kind === 'B2B_STATEMENT'
      ? 'B2B Statement Receipt'
      : payload.kind === 'B2B_SINGLE'
      ? payload.entry.entryType === 'PAYMENT'
        ? 'B2B Payment Receipt'
        : 'B2B Supply Receipt'
      : payload.kind === 'SIZING_TICKET'
      ? 'Sizing Ticket Receipt'
      : payload.kind === 'STAFF_STATEMENT'
      ? 'Staff Wage Statement'
      : payload.kind === 'CUSTOMER_STATEMENT'
      ? 'Receipt & Ledger Statement'
      : payload.kind === 'SINGLE_ORDER'
      ? 'Order Receipt'
      : 'Payment Receipt';
  const copyTxt = buildCopyText(payload, ownerDisplayName);

  const handleCopy = async () => {
    const ok = await copyToClipboard(copyTxt);
    if (ok) {
      setCopied(true);
      onToast?.('Receipt copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleShareImage = async () => {
    if (sharingImage) return;
    setSharingImage(true);
    try {
      const node = captureRef.current;
      if (!node) throw new Error('Receipt preview not ready');

      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready;
      }

      const blob = await toBlob(node, {
        pixelRatio: 2,
        backgroundColor: isB2b ? '#F4F7F6' : '#F5F0E4',
        cacheBust: false,
      });

      if (!blob) throw new Error('Could not generate receipt image');

      const fileName = getReceiptFileName(payload);
      const file = new File([blob], fileName, { type: 'image/png' });

      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({ files: [file], title: modalTitle });
        onToast?.('Receipt image shared');
        return;
      }

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onToast?.('Receipt image downloaded');
    } catch (err) {
      if (err instanceof Error && err.name === 'AbortError') return;
      const res = await shareText(modalTitle, copyTxt);
      onToast?.(res === 'shared' ? 'Shared receipt text' : 'Image share unavailable — receipt text copied');
    } finally {
      setSharingImage(false);
    }
  };

  const handlePrint = async () => {
    if (printing) return;
    setPrinting(true);
    try {
      const node = printCardRef.current;
      if (node) {
        if (typeof document !== 'undefined' && document.fonts?.ready) {
          await document.fonts.ready;
        }
        const dataUrl = await toPng(node, {
          pixelRatio: 2.5,
          backgroundColor: '#FFFFFF',
          cacheBust: false,
        });
        setPrintImgUrl(dataUrl);
        const img = new Image();
        img.src = dataUrl;
        if (typeof img.decode === 'function') {
          await img.decode().catch(() => undefined);
        } else {
          await new Promise<void>((resolve) => {
            img.onload = () => resolve();
            img.onerror = () => resolve();
          });
        }
        await new Promise<void>((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      } else {
        setPrintImgUrl(null);
      }
    } catch {
      setPrintImgUrl(null);
    } finally {
      setPrinting(false);
    }
    window.print();
  };

  const renderBronzeHeader = (opts: {
    shopName: string;
    badge: string;
    proprietorName?: string;
    shopAddress?: string;
    shopPhone?: string;
    badgeTone?: 'gold' | 'green';
  }) => {
    const prop = (opts.proprietorName || ownerDisplayName || '').trim();
    const showProp = prop && prop.toLowerCase() !== (opts.shopName || '').trim().toLowerCase();
    const isGreen = opts.badgeTone === 'green';
    return (
      <div className="text-center border-b-2 border-[#B39252] pb-3 mb-3">
        <div className="tsm-font-display text-[22px] leading-tight font-extrabold tracking-wide uppercase text-[#7A592B]">
          {opts.shopName || 'TAILOR WORKSPACE'}
        </div>
        <div className="mt-1.5 mb-2 flex justify-center">
          <span
            className={`inline-block px-3.5 py-0.5 text-[10px] font-bold uppercase tracking-widest rounded-full border ${
              isGreen
                ? 'bg-[#E8F5E9] border-[#81C784] text-[#15803D]'
                : 'bg-[#EFE5CF] border-[#C5A467] text-[#6D5029]'
            }`}
          >
            {opts.badge}
          </span>
        </div>
        <div className="space-y-0.5 text-[11px] text-[#4E473D] leading-snug">
          {showProp && (
            <div>
              Proprietor: <span className="font-semibold uppercase text-[#1B1A18]">{prop}</span>
            </div>
          )}
          {opts.shopAddress && <div dir="auto">Address: {opts.shopAddress}</div>}
          {opts.shopPhone && <div>Phone: {opts.shopPhone}</div>}
        </div>
      </div>
    );
  };

  const renderB2bHeader = (opts: {
    shopName: string;
    proprietorName?: string;
    shopPhone?: string;
    shopAddress?: string;
    pillText: string;
    pillTone?: 'teal' | 'amber' | 'red';
  }) => {
    const prop = (opts.proprietorName || '').trim();
    const metaParts = [
      prop ? `Prop: ${prop}` : '',
      opts.shopPhone || '',
    ].filter(Boolean);
    const pillClass =
      opts.pillTone === 'red'
        ? 'bg-[#FEEBEE] border-[#EF9A9A] text-[#C62828]'
        : opts.pillTone === 'amber'
        ? 'bg-[#FFF3DC] border-[#E6B86A] text-[#B26A00]'
        : 'bg-[#E6F2F0] border-[#BFD8D4] text-[#00695C]';
    return (
      <div className="text-center pb-3 mb-3 border-b border-[#DCE8E6]">
        <div className="tsm-font-display text-[21px] leading-tight font-extrabold tracking-wide text-[#00695C]">
          {opts.shopName || 'Tailor Workspace'}
        </div>
        {(metaParts.length > 0 || opts.shopAddress) && (
          <div className="text-[10.5px] text-[#4E5B59] mt-1 leading-snug">
            {metaParts.length > 0 && <div>{metaParts.join(' • ')}</div>}
            {opts.shopAddress && <div dir="auto">{opts.shopAddress}</div>}
          </div>
        )}
        <div className="mt-2 flex justify-center">
          <span className={`inline-block px-4 py-1 text-[10px] font-extrabold uppercase tracking-wider rounded-full border ${pillClass}`}>
            {opts.pillText}
          </span>
        </div>
      </div>
    );
  };

  const renderMetricRow = (v: MeasurementValue, wide: boolean) => {
    const val = resolveSavedFieldValue(v.value, v.subValue, v.note);
    return (
      <div
        key={v.id}
        className={`flex items-baseline gap-1.5 min-w-0 ${
          wide
            ? 'text-[10.5px] py-[2.5px] border-b border-[#EAE1CC]/60 last:border-b-0'
            : 'text-[10.5px] py-[3px] border-b border-[#E5DAC2]/70 last:border-b-0'
        }`}
      >
        <span
          className={`font-medium text-[#3D372F] leading-tight ${
            wide ? 'min-w-0 max-w-[72%] break-words' : 'min-w-0 truncate'
          }`}
          dir="auto"
        >
          {v.fieldLabel}
        </span>
        <span
          className={`flex-1 border-b border-dotted border-[#B8A57E] self-end mb-[4px] ${
            wide ? 'min-w-[16px]' : 'min-w-[8px]'
          }`}
        />
        <span className="font-extrabold text-[#181512] whitespace-nowrap shrink-0 tabular-nums" dir="auto">
          {val}
        </span>
      </div>
    );
  };

  const renderReceiptCard = (wide = false) => {
    const bronzeCard = wide
      ? 'print-receipt-only box-border rounded-xl border border-[#C8B183] border-t-[4px] border-t-[#8B6B3F] bg-[#FFFEFA] text-[#1B1A18] px-5 py-4'
      : 'print-receipt-only box-border rounded-xl border-2 border-[#C8B183] border-t-[6px] border-t-[#8B6B3F] bg-[#FFFEFA] text-[#1B1A18] p-4 sm:p-5';
    const b2bCard = wide
      ? 'print-receipt-only box-border rounded-xl border border-[#BFD8D4] border-t-[4px] border-t-[#00695C] bg-white text-[#18201F] px-5 py-4'
      : 'print-receipt-only box-border rounded-xl border border-[#BFD8D4] border-t-[6px] border-t-[#00695C] bg-white text-[#18201F] p-4 sm:p-5';

    // ===== 1. SIZING MASTER RECORD =====
    if (payload.kind === 'SIZING_TICKET') {
      const liveVals = payload.values.filter((v) => !v.isDeleted && v.fieldId !== GLOBAL_NOTES_FIELD_ID);
      const meas = liveVals
        .filter((v) => !v.isDemand)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .filter((v) => resolveSavedFieldValue(v.value, v.subValue, v.note));
      const demands = liveVals
        .filter((v) => v.isDemand)
        .sort((a, b) => a.displayOrder - b.displayOrder)
        .filter((v) => resolveSavedFieldValue(v.value, v.subValue, v.note));
      const globalNote = payload.values.find((v) => !v.isDeleted && v.fieldId === GLOBAL_NOTES_FIELD_ID)?.value?.trim();

      return (
        <div className={bronzeCard}>
          {renderBronzeHeader({
            shopName: payload.shopName,
            badge: 'SIZING MASTER RECORD',
            proprietorName: payload.proprietorName,
            shopAddress: payload.shopAddress,
            shopPhone: payload.shopPhone,
          })}

          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2.5 mb-3 grid grid-cols-12 gap-2 text-[11px] leading-snug">
            <div className="col-span-6 space-y-0.5 min-w-0">
              <div className="break-words" dir="auto">
                <span className="text-[#8B6B3F] font-semibold">Name: </span>
                <span className="font-extrabold uppercase text-[#1B1A18]">{payload.customer.name}</span>
              </div>
              {payload.customer.phone && (
                <div>
                  <span className="text-[#8B6B3F] font-semibold">Phone: </span>
                  <span className="font-medium">{payload.customer.phone}</span>
                </div>
              )}
              {payload.customer.address && (
                <div className="break-words" dir="auto">
                  <span className="text-[#8B6B3F] font-semibold">Address: </span>
                  <span className="font-semibold uppercase text-[#2A2520]">{payload.customer.address}</span>
                </div>
              )}
            </div>
            <div className="col-span-6 text-right space-y-0.5 min-w-0">
              <div className="break-words" dir="auto">
                <span className="text-[#8B6B3F] font-semibold">Card: </span>
                <span className="font-bold text-[#7A592B]">{payload.measurement.title || payload.measurement.templateName}</span>
              </div>
              {payload.measurement.templateName && (
                <div className="break-words" dir="auto">
                  <span className="text-[#8B6B3F] font-semibold">Template: </span>
                  <span className="font-bold text-[#2A2520]">{payload.measurement.templateName}</span>
                </div>
              )}
              <div>
                <span className="text-[#8B6B3F] font-semibold">Date: </span>
                <span className="font-bold text-[#1B1A18]">{fmtSlashDateTime(payload.measurement.date)}</span>
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-[#F7F3E8] border border-[#DDD1B6] p-3 mb-3 grid grid-cols-2 gap-0">
            <div className="pr-3 border-r border-[#D6C8A8] min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#7A592B] border-b border-[#C5A467] pb-1.5 mb-2">
                <Ruler className="w-3 h-3 shrink-0" />
                <span>Measurements</span>
              </div>
              {meas.length === 0 ? (
                <div className="text-[10px] text-[#777] italic">None</div>
              ) : (
                <div>{meas.map((v) => renderMetricRow(v, wide))}</div>
              )}
            </div>
            <div className="pl-3 min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#7A592B] border-b border-[#C5A467] pb-1.5 mb-2">
                <Wrench className="w-3 h-3 shrink-0" />
                <span>Style Demands</span>
              </div>
              {demands.length === 0 ? (
                <div className="text-[10px] text-[#777] italic">None</div>
              ) : (
                <div>{demands.map((v) => renderMetricRow(v, wide))}</div>
              )}
            </div>
          </div>

          {globalNote && (
            <div className="rounded-lg bg-[#F7F3E8] border border-[#DDD1B6] px-3 py-2 mb-3">
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#7A592B]">Additional Notes</div>
              <div className="text-[11.5px] mt-0.5 text-[#1B1A18] whitespace-pre-wrap" dir="auto">{globalNote}</div>
            </div>
          )}

          <div className="flex items-end justify-between gap-4 pt-2.5 border-t border-dashed border-[#C5A467] text-[9.5px] text-[#5A534A]">
            <div className="max-w-[65%]">
              <div className="font-extrabold uppercase tracking-wider text-[#7A592B]">Ticket Policy &amp; Disclaimer</div>
              <div>These master specs are registered under tailor custody. For subsequent altering, refer to the original copy.</div>
            </div>
            <div className="text-right shrink-0">
              <div className="h-6 border-b border-[#7A592B] w-28 mb-0.5" />
              <div className="font-bold text-[#4E473D]">Master Signature</div>
            </div>
          </div>
        </div>
      );
    }

    // ===== 2. SINGLE ORDER RECEIPT =====
    if (payload.kind === 'SINGLE_ORDER') {
      const ref = `ORD-${payload.order.id.slice(0, 6).toUpperCase()}`;
      const lineTot = payload.order.price * payload.order.quantity;
      const paid = Math.max(0, payload.paidAmount ?? (payload.order.isCompleted ? lineTot : 0));
      const due = Math.max(0, lineTot - paid);
      const isPaid = due <= 0;
      return (
        <div className={bronzeCard}>
          {renderBronzeHeader({
            shopName: payload.shopName,
            badge: 'ORDER RECEIPT',
            proprietorName: payload.proprietorName,
            shopAddress: payload.shopAddress,
            shopPhone: payload.shopPhone,
          })}

          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2.5 mb-3 grid grid-cols-12 gap-2 text-[11px] leading-snug">
            <div className="col-span-6 space-y-0.5 min-w-0">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#8B6B3F] mb-0.5">Billed To</div>
              <div className="break-words" dir="auto">
                <span className="text-[#8B6B3F] font-semibold">Name: </span>
                <span className="font-extrabold uppercase">{payload.customer.name}</span>
              </div>
              {payload.customer.phone && (
                <div><span className="text-[#8B6B3F] font-semibold">Phone: </span>{payload.customer.phone}</div>
              )}
              {payload.customer.address && (
                <div className="break-words" dir="auto">
                  <span className="text-[#8B6B3F] font-semibold">Address: </span>
                  <span className="uppercase">{payload.customer.address}</span>
                </div>
              )}
            </div>
            <div className="col-span-6 text-right space-y-0.5 min-w-0">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#8B6B3F] mb-0.5">Order Info</div>
              <div><span className="text-[#8B6B3F] font-semibold">Ref: </span><strong>{ref}</strong></div>
              <div><span className="text-[#8B6B3F] font-semibold">Date: </span><strong>{fmtDateTime(payload.order.orderDate)}</strong></div>
              <div className="pt-1">
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider border ${
                  isPaid
                    ? 'bg-[#E8F5E9] border-[#81C784] text-[#15803D]'
                    : 'bg-[#FEEBEE] border-[#EF9A9A] text-[#C62828]'
                }`}>
                  {isPaid ? 'ALL PAID' : 'PENDING DUE'}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#E0D4B8] overflow-hidden mb-3">
            <div className="grid grid-cols-12 bg-[#8B6B3F] text-white text-[9.5px] font-bold uppercase tracking-wider px-2.5 py-1.5">
              <div className="col-span-5">Description</div>
              <div className="col-span-2 text-center">Qty</div>
              <div className="col-span-2 text-right">Price</div>
              <div className="col-span-3 text-right">Total</div>
            </div>
            <div className="grid grid-cols-12 px-2.5 py-2.5 text-[11px] items-center bg-white">
              <div className="col-span-5 font-semibold pr-1 break-words" dir="auto">{payload.order.itemName}</div>
              <div className="col-span-2 text-center tabular-nums">{payload.order.quantity}</div>
              <div className="col-span-2 text-right tabular-nums">{formatFixed2(payload.order.price)}</div>
              <div className="col-span-3 text-right font-extrabold tabular-nums">{formatFixed2(lineTot)}</div>
            </div>
          </div>

          <div className="rounded-lg bg-[#F7F3E8] border border-[#DDD1B6] px-3 py-2 mb-3 text-[11px] space-y-1">
            <div className="flex items-center justify-between text-[#4E473D]">
              <span>Order Total:</span>
              <span className="font-semibold tabular-nums text-[#1B1A18]">{formatFixed2(lineTot)}</span>
            </div>
            <div className="flex items-center justify-between text-[#15803D]">
              <span>Amount Paid:</span>
              <span className="font-semibold tabular-nums">-{formatFixed2(paid)}</span>
            </div>
            <div className="flex items-center justify-between pt-1 border-t border-[#D6C8A8] font-extrabold text-[#1B1A18]">
              <span>Remaining Due:</span>
              <span className="tabular-nums">{formatFixed2(due)}</span>
            </div>
          </div>

          <div className={`rounded-lg px-3.5 py-2.5 text-white flex items-center justify-between gap-3 ${isPaid ? 'bg-[#1D6F51]' : 'bg-[#7A592B]'}`}>
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider">Order Terms</div>
              <div className="text-[9.5px] opacity-90">Official bespoke tailoring order receipt.</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[9px] font-bold uppercase tracking-wider opacity-90">{isPaid ? 'STATUS' : 'TOTAL DUE'}</div>
              <div className="text-[17px] font-extrabold leading-tight tabular-nums">{isPaid ? 'PAID' : formatFixed2(due)}</div>
            </div>
          </div>
        </div>
      );
    }

    // ===== 3. SINGLE PAYMENT RECEIPT =====
    if (payload.kind === 'SINGLE_PAYMENT') {
      const ref = `PAY-${payload.payment.id.slice(0, 6).toUpperCase()}`;
      return (
        <div className={bronzeCard}>
          {renderBronzeHeader({
            shopName: payload.shopName,
            badge: 'PAYMENT RECEIPT',
            proprietorName: payload.proprietorName,
            shopAddress: payload.shopAddress,
            shopPhone: payload.shopPhone,
            badgeTone: 'green',
          })}

          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2.5 mb-3 grid grid-cols-12 gap-2 text-[11px] leading-snug">
            <div className="col-span-6 space-y-0.5 min-w-0">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#8B6B3F] mb-0.5">Received From</div>
              <div className="break-words" dir="auto">
                <span className="text-[#8B6B3F] font-semibold">Name: </span>
                <span className="font-extrabold uppercase">{payload.customer.name}</span>
              </div>
              {payload.customer.phone && (
                <div><span className="text-[#8B6B3F] font-semibold">Phone: </span>{payload.customer.phone}</div>
              )}
              {payload.customer.address && (
                <div className="break-words" dir="auto">
                  <span className="text-[#8B6B3F] font-semibold">Address: </span>
                  <span className="uppercase">{payload.customer.address}</span>
                </div>
              )}
            </div>
            <div className="col-span-6 text-right space-y-0.5 min-w-0">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#8B6B3F] mb-0.5">Payment Info</div>
              <div><span className="text-[#8B6B3F] font-semibold">Ref: </span><strong>{ref}</strong></div>
              <div><span className="text-[#8B6B3F] font-semibold">Date: </span><strong>{fmtDateTime(payload.payment.paymentDate)}</strong></div>
              <div className="pt-1">
                <span className="inline-block px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider border bg-[#E8F5E9] border-[#81C784] text-[#15803D]">
                  RECEIVED
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg bg-[#E8F5E9] border border-[#A5D6A7] px-3.5 py-3 mb-3 text-center">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#15803D]">Amount Received</div>
            <div className="tsm-font-display text-2xl font-extrabold text-[#15803D] tabular-nums mt-0.5">
              {formatFixed2(payload.payment.amountPaid)}
            </div>
            {payload.payment.note && (
              <div className="text-[11px] text-[#2E5E3E] mt-1" dir="auto">Note: {payload.payment.note}</div>
            )}
          </div>

          <div className="rounded-lg bg-[#F7F3E8] border border-[#DDD1B6] px-3 py-2 mb-3 flex items-center justify-between text-[11px]">
            <span className="font-semibold text-[#4E473D]">Remaining Account Balance:</span>
            <span className="font-extrabold text-[#1B1A18] tabular-nums">{formatFixed2(Math.max(0, payload.remainingDebt))}</span>
          </div>

          <div className="rounded-lg bg-[#1D6F51] px-3.5 py-2.5 text-white flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider">Payment Confirmation</div>
              <div className="text-[9.5px] opacity-90">Thank you for your payment. Official receipt record.</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[9px] font-bold uppercase tracking-wider opacity-90">CREDITED</div>
              <div className="text-[17px] font-extrabold leading-tight tabular-nums">{formatFixed2(payload.payment.amountPaid)}</div>
            </div>
          </div>
        </div>
      );
    }

    // ===== 4. CUSTOMER LEDGER & BILLING STATEMENT =====
    if (payload.kind === 'CUSTOMER_STATEMENT') {
      const due = Math.max(0, payload.pendingDebt);
      const isDebt = due > 0;
      const netSelected = payload.totalBills - payload.totalPaid;
      return (
        <div className={bronzeCard}>
          {renderBronzeHeader({
            shopName: payload.shopName,
            badge: 'LEDGER & BILLING STATEMENT',
            proprietorName: payload.proprietorName,
            shopAddress: payload.shopAddress,
            shopPhone: payload.shopPhone,
          })}

          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2.5 mb-3 grid grid-cols-12 gap-2 text-[11px] leading-snug">
            <div className="col-span-6 space-y-0.5 min-w-0">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#8B6B3F] mb-0.5">Billed To</div>
              <div className="break-words" dir="auto">
                <span className="text-[#8B6B3F] font-semibold">Name: </span>
                <span className="font-extrabold uppercase">{payload.customer.name}</span>
              </div>
              {payload.customer.phone && (
                <div><span className="text-[#8B6B3F] font-semibold">Phone: </span>{payload.customer.phone}</div>
              )}
              {payload.customer.address && (
                <div className="break-words" dir="auto">
                  <span className="text-[#8B6B3F] font-semibold">Address: </span>
                  <span className="uppercase">{payload.customer.address}</span>
                </div>
              )}
            </div>
            <div className="col-span-6 text-right space-y-0.5 min-w-0">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#8B6B3F] mb-0.5">Statement Info</div>
              <div><span className="text-[#8B6B3F] font-semibold">Ref: </span><strong>{payload.txRef}</strong></div>
              <div><span className="text-[#8B6B3F] font-semibold">Date: </span><strong>{fmtFullDate(Date.now())}</strong></div>
              <div><span className="text-[#8B6B3F] font-semibold">Period: </span><strong>{payload.periodLabel}</strong></div>
              <div className="pt-1">
                <span className={`inline-block px-2.5 py-0.5 rounded-full text-[9px] font-extrabold uppercase tracking-wider border ${
                  isDebt
                    ? 'bg-[#FEEBEE] border-[#EF9A9A] text-[#C62828]'
                    : 'bg-[#E8F5E9] border-[#81C784] text-[#15803D]'
                }`}>
                  {isDebt ? 'DEBT OUTSTANDING' : 'ALL PAID'}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-lg border border-[#E0D4B8] overflow-hidden mb-3">
            <div className="grid grid-cols-12 bg-[#8B6B3F] text-white text-[9.5px] font-bold uppercase tracking-wider px-2.5 py-1.5">
              <div className="col-span-5">Description</div>
              <div className="col-span-2 text-center">Qty</div>
              <div className="col-span-2 text-right">Price</div>
              <div className="col-span-3 text-right">Total</div>
            </div>
            {payload.orders.length === 0 && payload.payments.length === 0 ? (
              <div className="py-5 text-center text-[10.5px] text-[#726B5F] bg-white">
                No ledger records in selected range.
              </div>
            ) : (
              <div className="divide-y divide-[#E5DAC2] text-[10.5px] bg-white">
                {payload.orders.map((o, idx) => (
                  <div key={o.id} className={`grid grid-cols-12 px-2.5 py-1.5 items-start ${idx % 2 === 1 ? 'bg-[#FAF7F0]' : ''}`}>
                    <div className="col-span-5 pr-1 break-words" dir="auto">
                      <div className="font-medium text-[#1B1A18]">{o.itemName || 'Order Item'}</div>
                      <div className="text-[9px] text-[#726B5F]">{fmtShortDate(o.orderDate)}</div>
                    </div>
                    <div className="col-span-2 text-center tabular-nums">{o.quantity}</div>
                    <div className="col-span-2 text-right tabular-nums">{formatFixed2(o.price)}</div>
                    <div className="col-span-3 text-right font-bold tabular-nums">{formatFixed2(o.price * o.quantity)}</div>
                  </div>
                ))}
                {payload.payments.map((pay, idx) => (
                  <div key={pay.id} className={`grid grid-cols-12 px-2.5 py-1.5 items-start text-[#15803D] ${(payload.orders.length + idx) % 2 === 1 ? 'bg-[#FAF7F0]' : ''}`}>
                    <div className="col-span-5 pr-1 break-words" dir="auto">
                      <div className="font-medium">{pay.note?.trim() ? `Credit: ${pay.note}` : 'Payment Credit'}</div>
                      <div className="text-[9px] opacity-80">{fmtShortDate(pay.paymentDate)}</div>
                    </div>
                    <div className="col-span-2 text-center tabular-nums">1</div>
                    <div className="col-span-2 text-right tabular-nums">-{formatFixed2(pay.amountPaid)}</div>
                    <div className="col-span-3 text-right font-bold tabular-nums">-{formatFixed2(pay.amountPaid)}</div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="rounded-lg bg-[#F7F3E8] border border-[#DDD1B6] px-3 py-2.5 mb-3 text-[11px] space-y-1.5">
            <div className="flex items-center justify-between text-[#4E473D]">
              <span>Selected Period Charges Total:</span>
              <span className="font-semibold tabular-nums text-[#1B1A18]">{formatFixed2(payload.totalBills)}</span>
            </div>
            <div className="flex items-center justify-between text-[#15803D]">
              <span>Selected Period Credits Applied:</span>
              <span className="font-semibold tabular-nums">-{formatFixed2(payload.totalPaid)}</span>
            </div>
            <div className="flex items-center justify-between pt-1.5 border-t border-[#D6C8A8] font-extrabold text-[#1B1A18]">
              <span>Selected Period Net Balance Due:</span>
              <span className="tabular-nums">{formatFixed2(netSelected)}</span>
            </div>
          </div>

          <div className="rounded-lg bg-[#7A592B] px-3.5 py-2.5 text-white flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[10px] font-extrabold uppercase tracking-wider">Ledger Summary Terms</div>
              <div className="text-[9.5px] opacity-90">Official transaction balance record ledger statement.</div>
            </div>
            <div className="text-right shrink-0">
              <div className="text-[9px] font-bold uppercase tracking-wider opacity-90">TOTAL DUE</div>
              <div className="text-[18px] font-extrabold leading-tight tabular-nums">{formatFixed2(due)}</div>
            </div>
          </div>
        </div>
      );
    }

    // ===== 5. STAFF / HELPER WAGE STATEMENT =====
    if (payload.kind === 'STAFF_STATEMENT') {
      const shortId = payload.employee.id ? payload.employee.id.slice(0, 6).toUpperCase() : '-';
      const headerPhone = payload.shopPhone ?? ownerPhone;
      const headerAddress = payload.shopAddress ?? ownerAddress;
      const netColor =
        payload.netBalance > 0
          ? 'text-[#7A592B]'
          : payload.netBalance < 0
          ? 'text-[#C62828]'
          : 'text-[#2E7D32]';
      return (
        <div className={bronzeCard}>
          {renderBronzeHeader({
            shopName: payload.shopName,
            badge: `STAFF WAGE STATEMENT • ${payload.periodLabel.toUpperCase()}`,
            proprietorName: payload.proprietorName,
            shopAddress: headerAddress,
            shopPhone: headerPhone,
          })}

          {/* Staff Info Box */}
          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2.5 mb-3 grid grid-cols-12 gap-2 text-[11px]">
            <div className="col-span-7 space-y-0.5 min-w-0">
              <div className="font-extrabold text-[#1B1A18] break-words" dir="auto">
                STAFF: <span className="uppercase">{payload.employee.name}</span>
              </div>
              <div className="text-[10.5px] text-[#4E473D]">ID: {shortId}</div>
            </div>
            <div className="col-span-5 text-right space-y-0.5 min-w-0">
              <div className="text-[10.5px] font-semibold text-[#4E473D] truncate">
                ROLE: {payload.employee.role || 'Staff'}
              </div>
              <div className="text-[9.5px] text-[#6B6254]">Date: {fmtDateTime(Date.now())}</div>
            </div>
          </div>

          {/* 4-Column Summary Box (#EFE5CF) matching Android Staff Statement */}
          <div className="rounded-lg bg-[#EFE5CF] border border-[#D8C7A0] p-2.5 mb-3 grid grid-cols-4 gap-1.5 text-center">
            <div>
              <div className="text-[9px] font-extrabold uppercase text-[#7A592B]">EARNED</div>
              <div className="text-[13px] font-extrabold text-[#1B1A18] tabular-nums">{formatPlainAmount(payload.totalEarned)}</div>
            </div>
            <div>
              <div className="text-[9px] font-extrabold uppercase text-[#7A592B]">PAID</div>
              <div className="text-[13px] font-extrabold text-[#2E7D32] tabular-nums">{formatPlainAmount(payload.totalPaid)}</div>
            </div>
            <div>
              <div className="text-[9px] font-extrabold uppercase text-[#7A592B]">ADVANCE</div>
              <div className="text-[13px] font-extrabold text-[#C62828] tabular-nums">{formatPlainAmount(payload.totalAdvance)}</div>
            </div>
            <div>
              <div className="text-[9px] font-extrabold uppercase text-[#7A592B]">
                {payload.netBalance >= 0 ? 'WAGE DUE' : 'ADV. DEBT'}
              </div>
              <div className={`text-[13px] font-extrabold tabular-nums ${netColor}`}>
                {formatPlainAmount(Math.abs(payload.netBalance))}
              </div>
            </div>
          </div>

          {/* Statement Table with Solid Bronze Header */}
          <div className="rounded-lg border border-[#E0D4B8] overflow-hidden mb-3">
            <div className="grid grid-cols-12 bg-[#8B6B3F] text-white text-[9px] font-bold uppercase tracking-wider px-2.5 py-1.5">
              <div className="col-span-3">Date</div>
              <div className="col-span-4">Details</div>
              <div className="col-span-2 text-right">Amount</div>
              <div className="col-span-3 text-right">Balance</div>
            </div>
            {payload.rows.length === 0 ? (
              <div className="py-5 text-center text-[10.5px] text-[#726B5F] bg-white">
                No transactions recorded in this statement.
              </div>
            ) : (
              <div className="divide-y divide-[#E3D9C4] text-[10px] bg-white">
                {payload.rows.map((r, idx) => {
                  const isWork = r.kind === 'WORK';
                  const balLabel =
                    r.runningBalance > 0
                      ? `Due ${formatPlainAmount(r.runningBalance)}`
                      : r.runningBalance < 0
                      ? `Debt ${formatPlainAmount(Math.abs(r.runningBalance))}`
                      : '0';
                  const balColor =
                    r.runningBalance > 0
                      ? 'text-[#7A592B]'
                      : r.runningBalance < 0
                      ? 'text-[#C62828]'
                      : 'text-[#2E7D32]';
                  return (
                    <div
                      key={r.id}
                      className={`grid grid-cols-12 px-2.5 py-1.5 items-start ${idx % 2 === 1 ? 'bg-[#F7F2E8]' : ''}`}
                    >
                      <div className="col-span-3 text-[#4E473D] pr-1">{fmtShortDate(r.date)}</div>
                      <div className="col-span-4 pr-1 min-w-0 break-words" dir="auto">
                        <div className="font-semibold text-[#1B1A18]">{r.title}</div>
                        {r.subtitle && <div className="text-[9px] text-[#6B6254]">{r.subtitle}</div>}
                      </div>
                      <div className={`col-span-2 text-right font-extrabold tabular-nums whitespace-nowrap ${isWork ? 'text-[#2E7D32]' : 'text-[#C62828]'}`}>
                        {isWork ? '+' : '-'}{formatPlainAmount(r.amount)}
                      </div>
                      <div className={`col-span-3 text-right font-bold tabular-nums whitespace-nowrap ${balColor}`}>
                        {balLabel}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="text-center text-[9.5px] text-[#8A7E6E] font-medium pt-1">
            Generated with Tailor Workspace
          </div>
        </div>
      );
    }

    // ===== 6. B2B MATERIAL STATEMENT =====
    if (payload.kind === 'B2B_STATEMENT') {
      const headerShop = payload.isBuyerView ? payload.buyerProfile : payload.sellerProfile;
      const partner = payload.isBuyerView ? payload.sellerProfile : payload.buyerProfile;
      const rowsWithBal = computeB2bEntriesWithBalance(payload.entries);
      return (
        <div className={b2bCard}>
          {renderB2bHeader({
            shopName: headerShop.shopName || 'Tailor Workspace',
            proprietorName: headerShop.proprietorName,
            shopPhone: headerShop.phone,
            shopAddress: headerShop.address,
            pillText: `B2B MATERIAL STATEMENT • ${payload.periodLabel.toUpperCase()}`,
          })}

          {/* Partner Info Box */}
          <div className="rounded-lg bg-[#F8FBFA] border border-[#BFD8D4] px-3 py-2.5 mb-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#00695C]">
                  {payload.isBuyerView ? 'Supplier Shop' : 'B2B Partner / Buyer Shop'}
                </div>
                <div className="text-[13px] font-extrabold text-[#18201F] break-words mt-0.5" dir="auto">
                  {partner.shopName || 'Partner Shop'}
                </div>
                {(partner.proprietorName || partner.phone) && (
                  <div className="text-[10px] text-[#4E5B59]">
                    {[partner.proprietorName && `Prop: ${partner.proprietorName}`, partner.phone].filter(Boolean).join(' • ')}
                  </div>
                )}
                {partner.address && (
                  <div className="text-[10px] text-[#4E5B59] break-words" dir="auto">{partner.address}</div>
                )}
              </div>
              <div className="text-right text-[9.5px] text-[#60706E] shrink-0">
                <div>Issued: {fmtDateTime(Date.now())}</div>
                <div className="mt-0.5 font-semibold text-[#00695C]">{payload.entries.length} records</div>
              </div>
            </div>
          </div>

          {/* 3-Column Summary Strip (tinted borders, no currency signs) */}
          <div className="grid grid-cols-3 gap-2 text-center mb-3">
            <div className="rounded-lg bg-[#7A592B]/[0.08] border border-[#7A592B]/30 py-2 px-1">
              <div className="text-[8.5px] font-extrabold uppercase tracking-wider text-[#60706E]">
                {payload.isBuyerView ? 'PURCHASED' : 'TOTAL SUPPLIED'}
              </div>
              <div className="text-[14px] font-extrabold text-[#7A592B] tabular-nums mt-0.5">
                {formatPlainAmount(payload.totalSupplied)}
              </div>
            </div>
            <div className="rounded-lg bg-[#00695C]/[0.08] border border-[#00695C]/30 py-2 px-1">
              <div className="text-[8.5px] font-extrabold uppercase tracking-wider text-[#60706E]">
                TOTAL PAID
              </div>
              <div className="text-[14px] font-extrabold text-[#00695C] tabular-nums mt-0.5">
                {formatPlainAmount(payload.totalPaid)}
              </div>
            </div>
            <div
              className={`rounded-lg border py-2 px-1 ${
                payload.balanceDue > 0
                  ? 'bg-[#B26A00]/[0.09] border-[#B26A00]/35'
                  : 'bg-[#00695C]/[0.08] border-[#00695C]/30'
              }`}
            >
              <div className="text-[8.5px] font-extrabold uppercase tracking-wider text-[#60706E]">
                {payload.isBuyerView ? 'TO PAY' : 'BALANCE DUE'}
              </div>
              <div className={`text-[14px] font-extrabold tabular-nums mt-0.5 ${payload.balanceDue > 0 ? 'text-[#B26A00]' : 'text-[#00695C]'}`}>
                {payload.balanceDue > 0 ? formatPlainAmount(payload.balanceDue) : 'Settled'}
              </div>
            </div>
          </div>

          {/* Solid Teal Table Header with DATE | ITEMS / PAYMENT | BILL | PAID | BAL */}
          <div className="rounded-lg border border-[#BFD8D4] overflow-hidden mb-3">
            <div className="grid grid-cols-12 bg-[#00695C] text-white text-[9px] font-bold uppercase tracking-wider px-2 py-1.5">
              <div className="col-span-2">Date</div>
              <div className="col-span-4">Items / Pay</div>
              <div className="col-span-2 text-right">Bill</div>
              <div className="col-span-2 text-right">Paid</div>
              <div className="col-span-2 text-right">Bal</div>
            </div>
            {rowsWithBal.length === 0 ? (
              <div className="py-5 text-center text-[10.5px] text-[#60706E] bg-white">
                No B2B entries found for this period.
              </div>
            ) : (
              <div className="divide-y divide-[#E3ECEA] text-[10px] bg-white">
                {rowsWithBal.map(({ entry: e, runningBalance }, idx) => {
                  const isPay = e.entryType === 'PAYMENT';
                  const balColor =
                    runningBalance > 0
                      ? 'text-[#B26A00]'
                      : runningBalance < 0
                      ? 'text-[#C62828]'
                      : 'text-[#00695C]';
                  return (
                    <div
                      key={e.id}
                      className={`grid grid-cols-12 px-2 py-1.5 items-start ${idx % 2 === 1 ? 'bg-[#FAFDFC]' : ''}`}
                    >
                      <div className="col-span-2 text-[9px] text-[#60706E] pr-1 leading-tight">{fmtShortDate(e.createdAt)}</div>
                      <div className="col-span-4 pr-1 font-medium text-[#18201F] break-words leading-tight" dir="auto">
                        <div>{getB2bSummaryText(e) || (isPay ? 'Cash Payment' : 'Supply Entry')}</div>
                        {e.note && !getB2bSummaryText(e).includes(e.note) && (
                          <div className="text-[8.5px] text-[#60706E] mt-0.5">Note: {e.note}</div>
                        )}
                      </div>
                      <div className="col-span-2 text-right tabular-nums whitespace-nowrap">
                        {isPay ? '—' : formatPlainAmount(e.totalAmount)}
                      </div>
                      <div className={`col-span-2 text-right font-bold tabular-nums whitespace-nowrap ${e.paidAmount > 0 ? 'text-[#00695C]' : 'text-[#90A09E]'}`}>
                        {formatPlainAmount(e.paidAmount)}
                      </div>
                      <div className={`col-span-2 text-right font-bold tabular-nums whitespace-nowrap ${balColor}`}>
                        {runningBalance > 0 ? formatPlainAmount(runningBalance) : runningBalance < 0 ? formatPlainAmount(runningBalance) : '0'}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="text-center text-[9.5px] text-[#60706E] font-medium pt-0.5">
            Generated with Tailor Workspace • B2B Material Ledger
          </div>
        </div>
      );
    }

    // ===== 7. B2B SINGLE ORDER / PAYMENT RECEIPT =====
    const entry = payload.entry;
    const isPayment = entry.entryType === 'PAYMENT';
    const due = Math.max(0, entry.totalAmount - entry.paidAmount);
    const statusLabel =
      entry.paymentStatus === 'FULL'
        ? 'FULL PAID'
        : entry.paymentStatus === 'PAYMENT'
        ? 'PAYMENT'
        : entry.paymentStatus === 'PARTIAL'
        ? 'PARTIAL'
        : 'PENDING';
    const pillTone: 'teal' | 'amber' | 'red' =
      entry.paymentStatus === 'FULL' || entry.paymentStatus === 'PAYMENT'
        ? 'teal'
        : entry.paymentStatus === 'PARTIAL'
        ? 'amber'
        : 'red';
    const badgeTitle = isPayment ? 'B2B PAYMENT RECEIPT' : 'B2B SUPPLY RECEIPT';

    return (
      <div className={b2bCard}>
        {renderB2bHeader({
          shopName: payload.sellerProfile.shopName || entry.sellerName || 'Tailor Workspace',
          proprietorName: payload.sellerProfile.proprietorName,
          shopPhone: payload.sellerProfile.phone,
          shopAddress: payload.sellerProfile.address,
          pillText: `${badgeTitle} • ${statusLabel}`,
          pillTone,
        })}

        <div className="rounded-lg bg-[#F8FBFA] border border-[#BFD8D4] px-3 py-2.5 mb-3 flex items-start justify-between gap-2 text-[10.5px]">
          <div className="min-w-0">
            <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#00695C]">B2B Partner / Buyer</div>
            <div className="font-extrabold text-[12.5px] text-[#18201F] break-words mt-0.5" dir="auto">
              {payload.buyerProfile.shopName || entry.buyerName || 'Partner Shop'}
            </div>
            {(payload.buyerProfile.proprietorName || payload.buyerProfile.phone) && (
              <div className="text-[10px] text-[#4E5B59]">
                {[payload.buyerProfile.proprietorName && `Prop: ${payload.buyerProfile.proprietorName}`, payload.buyerProfile.phone]
                  .filter(Boolean)
                  .join(' • ')}
              </div>
            )}
            {payload.buyerProfile.address && (
              <div className="text-[10px] text-[#4E5B59] break-words" dir="auto">{payload.buyerProfile.address}</div>
            )}
          </div>
          <div className="text-right text-[10px] text-[#60706E] shrink-0">
            <div>Date: {fmtFullDate(entry.createdAt)}</div>
          </div>
        </div>

        {isPayment ? (
          <div className="rounded-lg bg-[#E6F2F0] border border-[#BFD8D4] px-3 py-4 text-center mb-3">
            <div className="text-[10px] font-extrabold uppercase tracking-wider text-[#00695C]">Cash Payment Received</div>
            <div className="tsm-font-display text-2xl font-extrabold text-[#00695C] tabular-nums mt-1">
              {formatPlainAmount(entry.paidAmount)}
            </div>
          </div>
        ) : (
          <>
            <div className="rounded-lg border border-[#BFD8D4] overflow-hidden mb-3">
              <div className="grid grid-cols-12 bg-[#00695C] text-white text-[9px] font-bold uppercase tracking-wider px-2.5 py-1.5">
                <div className="col-span-5">Item</div>
                <div className="col-span-2 text-right">Qty</div>
                <div className="col-span-2 text-right">Rate</div>
                <div className="col-span-3 text-right">Amount</div>
              </div>
              <div className="divide-y divide-[#E3ECEA] text-[10.5px] bg-white">
                {(entry.items || []).map((line, i) => (
                  <div key={i} className={`grid grid-cols-12 px-2.5 py-1.5 items-start ${i % 2 === 1 ? 'bg-[#FAFDFC]' : ''}`}>
                    <div className="col-span-5 font-medium pr-1 break-words" dir="auto">{line.name}</div>
                    <div className="col-span-2 text-right tabular-nums whitespace-nowrap">{formatPlainQty(line.quantity)}</div>
                    <div className="col-span-2 text-right tabular-nums whitespace-nowrap">{formatPlainAmount(line.unitPrice)}</div>
                    <div className="col-span-3 text-right font-bold tabular-nums whitespace-nowrap">{formatPlainAmount(line.total)}</div>
                  </div>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center mb-3">
              <div className="rounded-lg bg-[#7A592B]/[0.08] border border-[#7A592B]/30 py-2">
                <div className="text-[8.5px] font-extrabold uppercase text-[#60706E]">ORDER TOTAL</div>
                <div className="text-[13.5px] font-extrabold text-[#7A592B] tabular-nums">{formatPlainAmount(entry.totalAmount)}</div>
              </div>
              <div className="rounded-lg bg-[#00695C]/[0.08] border border-[#00695C]/30 py-2">
                <div className="text-[8.5px] font-extrabold uppercase text-[#60706E]">PAID</div>
                <div className="text-[13.5px] font-extrabold text-[#00695C] tabular-nums">{formatPlainAmount(entry.paidAmount)}</div>
              </div>
              <div className={`rounded-lg border py-2 ${due > 0 ? 'bg-[#B26A00]/[0.09] border-[#B26A00]/35' : 'bg-[#00695C]/[0.08] border-[#00695C]/30'}`}>
                <div className="text-[8.5px] font-extrabold uppercase text-[#60706E]">ORDER DUE</div>
                <div className={`text-[13.5px] font-extrabold tabular-nums ${due > 0 ? 'text-[#B26A00]' : 'text-[#00695C]'}`}>
                  {due > 0 ? formatPlainAmount(due) : '0'}
                </div>
              </div>
            </div>
          </>
        )}

        <div className="rounded-lg bg-[#F1F6F5] px-3 py-1.5 mb-2.5 flex items-center justify-between text-[10px]">
          <span className="text-[#60706E]">{entry.createdByName ? `Added by: ${entry.createdByName}` : 'B2B Account Record'}</span>
          <span className={`font-extrabold tabular-nums ${due > 0 ? 'text-[#B26A00]' : 'text-[#00695C]'}`}>
            Entry Bal: {due > 0 ? formatPlainAmount(due) : '0'}
          </span>
        </div>

        {entry.note && (
          <div className="text-[10px] text-[#4E5B59] px-1 mb-2" dir="auto">Note: {entry.note}</div>
        )}

        <div className="text-center text-[9.5px] text-[#60706E] font-medium pt-0.5">
          Tailor Workspace • B2B Receipt
        </div>
      </div>
    );
  };

  const titleColorClass = isB2b ? 'text-[#00695C]' : 'text-[#9B6B16]';
  const copyBtnClass = isB2b
    ? 'bg-gradient-to-br from-[#00796B] to-[#004D40]'
    : 'bg-gradient-to-br from-[#A67419] to-[#7A540E]';
  const shareBtnClass = isB2b
    ? 'border-[#A7CCC6] text-[#00695C]'
    : 'border-[#D4BF92] text-[#8A6116]';
  const closeLinkClass = isB2b ? 'text-[#00695C]' : 'text-[#8A6116]';

  return (
    <>
      <div
        className="no-print fixed inset-0 z-[120] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4 animate-tsm-in"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className={`w-full max-w-lg max-h-[92vh] rounded-3xl ${isB2b ? 'bg-[#F4F7F6] border-[#BFD8D4]' : 'bg-[#FCFAF4] border-[#DECFAF]'} text-[#181512] border shadow-2xl flex flex-col overflow-hidden`}>
          <div className={`px-4 py-3 flex items-center justify-between gap-2 border-b ${isB2b ? 'border-[#D4E6E3]' : 'border-[#E7DEC8]'} shrink-0`}>
            <h3 className={`tsm-font-display text-lg font-bold truncate ${titleColorClass}`}>
              {modalTitle}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 rounded-full hover:bg-black/5 flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5 text-[#181512]" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto px-3.5 py-3">
            {renderReceiptCard(false)}
          </div>

          <div className={`px-4 pt-2.5 pb-3 border-t ${isB2b ? 'border-[#D4E6E3] bg-[#F4F7F6]' : 'border-[#E7DEC8] bg-[#FCFAF4]'} shrink-0 space-y-2`}>
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className={`h-10 rounded-xl ${copyBtnClass} text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer`}
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                disabled={sharingImage}
                onClick={() => void handleShareImage()}
                className={`h-10 rounded-xl bg-white border ${shareBtnClass} text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer disabled:opacity-60`}
              >
                {sharingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span>{sharingImage ? 'Sharing...' : 'Share'}</span>
              </button>
              <button
                type="button"
                disabled={printing}
                onClick={() => void handlePrint()}
                className="h-10 rounded-xl bg-gradient-to-br from-[#2B4354] to-[#1D303D] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
              >
                {printing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                <span>{printing ? 'Preparing...' : 'Print'}</span>
              </button>
            </div>
            <div className="text-center">
              <button
                type="button"
                onClick={onClose}
                className={`text-xs font-semibold hover:underline bg-transparent border-0 p-1 cursor-pointer ${closeLinkClass}`}
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Off-screen wide desktop canvas (780px) matching Android print & PNG share proportions */}
      <div
        className="no-print fixed left-[-9999px] top-0 w-[780px] pointer-events-none"
        aria-hidden="true"
      >
        <div ref={captureRef} className={isB2b ? 'bg-[#F4F7F6] p-3' : 'bg-[#F5F0E4] p-3'}>
          <div ref={printCardRef} className="bg-white rounded-xl">
            {renderReceiptCard(true)}
          </div>
        </div>
      </div>

      {/* Dedicated Single-Page Print Portal (renders exact Android-style image when ready) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="tsm-print-portal">
            {printImgUrl ? (
              <img src={printImgUrl} alt={modalTitle} className="tsm-print-img" />
            ) : (
              renderReceiptCard(true)
            )}
          </div>,
          document.body
        )}
    </>
  );
};
