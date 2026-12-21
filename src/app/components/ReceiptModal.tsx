import React, { useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { toBlob } from 'html-to-image';
import { Copy, Share2, Printer, Check, Ruler, Wrench, Loader2, X } from 'lucide-react';
import {
  copyToClipboard,
  fmtDateTime,
  fmtFullDate,
  fmtShortDate,
  fmtSlashDateTime,
  formatCompactAmount,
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
      const statusStr = due <= 0 ? 'PAID IN FULL' : paid > 0 ? 'PARTIAL PAYMENT' : 'PENDING';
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
        lines.push(`${fmtShortDate(pay.paymentDate)} | Payment (${pay.note || 'Cash'}) | -${formatFixed2(pay.amountPaid)}`);
      });
      lines.push('--------------------------------');
      lines.push(`Total Bills: ${formatFixed2(p.totalBills)}`);
      lines.push(`Total Paid : ${formatFixed2(p.totalPaid)}`);
      lines.push(`Balance Due: ${formatFixed2(due)} (${due <= 0 ? 'ALL PAID' : 'DEBT'})`);
      return lines.join('\n');
    }
    case 'STAFF_STATEMENT': {
      const lines = [
        `=== ${p.shopName} ===`,
        `STAFF WAGE STATEMENT (${p.periodLabel})`,
        `Employee: ${p.employee.name} (${p.employee.role})`,
        '------------------------------',
        `Earned: ${formatCompactAmount(p.totalEarned)}`,
        `Paid: ${formatCompactAmount(p.totalPaid)}`,
        `Advance: ${formatCompactAmount(p.totalAdvance)}`,
        `Wage Due: ${formatCompactAmount(p.netBalance)}`,
        '------------------------------',
      ];
      p.rows.forEach((r) => {
        const sign = r.kind === 'WORK' ? '+' : '-';
        lines.push(`${fmtShortDate(r.date)} | ${r.title} | ${sign}${formatCompactAmount(r.amount)} (Bal: ${formatCompactAmount(r.runningBalance)})`);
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
      lines.push(`${p.isBuyerView ? 'Purchased' : 'Supplied'}: ${formatCompactAmount(p.totalSupplied)}`);
      lines.push(`Paid: ${formatCompactAmount(p.totalPaid)}`);
      lines.push(`${p.isBuyerView ? 'To Pay' : 'Balance Due'}: ${p.balanceDue > 0 ? formatCompactAmount(p.balanceDue) : 'Settled'}`);
      lines.push('------------------------------');
      p.entries.forEach((e) => {
        const amtText =
          e.entryType === 'PAYMENT'
            ? `Paid ${formatCompactAmount(e.paidAmount)}`
            : `Bill ${formatCompactAmount(e.totalAmount)} / Paid ${formatCompactAmount(e.paidAmount)}`;
        lines.push(`${fmtShortDate(e.createdAt)} | ${getB2bSummaryText(e)} | ${amtText}`);
      });
      return lines.join('\n');
    }
    case 'B2B_SINGLE': {
      const lines = [
        'B2B Material Supply Bill',
        `From: ${p.sellerProfile.shopName || p.entry.sellerName || 'Supplier Shop'}`,
        `To: ${p.buyerProfile.shopName || p.entry.buyerName || 'Partner Shop'}`,
        `Date: ${fmtShortDate(p.entry.createdAt)}`,
        '-------------------------',
      ];
      if (p.entry.entryType === 'PAYMENT') {
        lines.push(`Cash Received: ${formatCompactAmount(p.entry.paidAmount)}`);
      } else {
        (p.entry.items || []).forEach((line) => {
          lines.push(`• ${line.name}: ${formatPlainQty(line.quantity)} × ${formatCompactAmount(line.unitPrice)} = ${formatCompactAmount(line.total)}`);
        });
      }
      lines.push('-------------------------');
      lines.push(`Total: ${formatCompactAmount(p.entry.totalAmount)}`);
      lines.push(`Paid: ${formatCompactAmount(p.entry.paidAmount)}`);
      lines.push(`Balance Due: ${formatCompactAmount(Math.max(0, p.entry.totalAmount - p.entry.paidAmount))}`);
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
      return `b2b-bill-${clean(p.buyerProfile.shopName || 'partner')}.png`;
  }
}

export const ReceiptModal: React.FC<{
  open: boolean;
  onClose: () => void;
  payload: ReceiptPayload | null;
  onToast?: (msg: string) => void;
}> = ({ open, onClose, payload, onToast }) => {
  const { ownerDisplayName } = useApp();
  const [copied, setCopied] = useState(false);
  const [sharingImage, setSharingImage] = useState(false);
  const captureRef = useRef<HTMLDivElement>(null);

  if (!payload || !open) return null;

  const isB2b = payload.kind === 'B2B_STATEMENT' || payload.kind === 'B2B_SINGLE';
  const modalTitle = isB2b
    ? 'B2B Receipt & Statement'
    : payload.kind === 'SIZING_TICKET'
    ? 'Sizing Ticket Receipt'
    : payload.kind === 'CUSTOMER_STATEMENT'
    ? 'Ledger & Billing Statement'
    : 'Receipt & Statement';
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

      // Wait for web fonts (Playfair Display / Plus Jakarta Sans / Noto Naskh Arabic)
      if (typeof document !== 'undefined' && document.fonts?.ready) {
        await document.fonts.ready;
      }

      const blob = await toBlob(node, {
        pixelRatio: 2,
        backgroundColor: isB2b ? '#F4F7F6' : '#FCFAF4',
        cacheBust: false,
      });

      if (!blob) throw new Error('Could not generate receipt image');

      const fileName = getReceiptFileName(payload);
      const file = new File([blob], fileName, { type: 'image/png' });

      // Prefer native image file sharing (posts directly as PNG to WhatsApp / Android apps!)
      if (
        typeof navigator !== 'undefined' &&
        typeof navigator.share === 'function' &&
        typeof navigator.canShare === 'function' &&
        navigator.canShare({ files: [file] })
      ) {
        await navigator.share({
          files: [file],
          title: modalTitle,
        });
        onToast?.('Receipt image shared');
        return;
      }

      // Desktop / unsupported browser fallback: save PNG file directly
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
      // Silently ignore user canceling the native share dialog
      if (err instanceof Error && err.name === 'AbortError') return;
      // Fallback to text share only if image export genuinely fails
      const res = await shareText(modalTitle, copyTxt);
      onToast?.(res === 'shared' ? 'Shared receipt text' : 'Image share unavailable — receipt text copied');
    } finally {
      setSharingImage(false);
    }
  };

  const handlePrint = () => {
    window.print();
  };

  const renderAndroidHeader = (opts: {
    shopName: string;
    badge: string;
    proprietorName?: string;
    shopAddress?: string;
    shopPhone?: string;
  }) => {
    const prop = (opts.proprietorName || ownerDisplayName || '').trim();
    const showProp = prop && prop.toLowerCase() !== (opts.shopName || '').trim().toLowerCase();
    return (
      <div className="text-center border-b-2 border-[#B39252] pb-3 mb-3">
        <div className="tsm-font-display text-[22px] leading-tight font-extrabold tracking-wide uppercase text-[#7A5922]">
          {opts.shopName || 'TAILOR SHOP'}
        </div>
        <div className="mt-1.5 mb-2 flex justify-center">
          <span className="inline-block px-3.5 py-0.5 text-[10px] font-bold uppercase tracking-widest rounded-full bg-[#EFE5CF] border border-[#C5A467] text-[#6E5120]">
            {opts.badge}
          </span>
        </div>
        <div className="space-y-0.5 text-[11px] text-[#4A433A] leading-snug">
          {showProp && (
            <div>
              Proprietor: <span className="font-semibold uppercase text-[#2A2520]">{prop}</span>
            </div>
          )}
          {opts.shopAddress && <div dir="auto">Address: {opts.shopAddress}</div>}
          {opts.shopPhone && <div>Phone: {opts.shopPhone}</div>}
        </div>
      </div>
    );
  };

  const renderMetricRow = (v: MeasurementValue, wide: boolean) => {
    const val = resolveSavedFieldValue(v.value, v.subValue, v.note);
    return (
      <div
        key={v.id}
        className={`flex items-baseline gap-1.5 min-w-0 py-[3px] border-b border-[#E5DAC2]/70 last:border-b-0 ${
          wide ? 'text-[11px]' : 'text-[10.5px]'
        }`}
      >
        <span
          className="font-medium text-[#3D372F] min-w-0 truncate"
          dir="auto"
        >
          {v.fieldLabel}
        </span>
        <span className="flex-1 min-w-[8px] border-b border-dotted border-[#B8A57E] self-end mb-[4px]" />
        <span
          className="font-extrabold text-[#181512] whitespace-nowrap shrink-0 tabular-nums"
          dir="auto"
        >
          {val}
        </span>
      </div>
    );
  };

  const renderReceiptCard = (wide = false) => {
    const cardWrapClass = isB2b
      ? 'print-receipt-only rounded-xl border border-[#BFD8D4] bg-[#F4F7F6] text-[#181512] p-4'
      : 'print-receipt-only rounded-xl border-2 border-[#C8B183] border-t-[5px] border-t-[#8B6B3F] bg-[#FCFAF4] text-[#181512] p-4 sm:p-5';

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
        <div className={cardWrapClass}>
          {renderAndroidHeader({
            shopName: payload.shopName,
            badge: 'SIZING MASTER RECORD',
            proprietorName: payload.proprietorName,
            shopAddress: payload.shopAddress,
            shopPhone: payload.shopPhone,
          })}

          {/* 2-Column Metadata Card matching Android */}
          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2.5 mb-3 grid grid-cols-12 gap-2 text-[11px] leading-snug">
            <div className="col-span-6 space-y-0.5 min-w-0">
              <div className="break-words" dir="auto">
                <span className="text-[#5A534A]">Name: </span>
                <span className="font-extrabold uppercase text-[#181512]">{payload.customer.name}</span>
              </div>
              {payload.customer.phone && (
                <div>
                  <span className="text-[#5A534A]">Phone: </span>
                  <span className="font-medium">{payload.customer.phone}</span>
                </div>
              )}
              {payload.customer.address && (
                <div className="break-words" dir="auto">
                  <span className="text-[#5A534A]">Address: </span>
                  <span className="font-semibold uppercase text-[#2A2520]">{payload.customer.address}</span>
                </div>
              )}
            </div>
            <div className="col-span-6 text-right space-y-0.5 min-w-0">
              <div className="break-words" dir="auto">
                <span className="text-[#5A534A]">Card: </span>
                <span className="font-bold text-[#7A5922]">{payload.measurement.title || payload.measurement.templateName}</span>
              </div>
              {payload.measurement.templateName && (
                <div className="break-words" dir="auto">
                  <span className="text-[#5A534A]">Template: </span>
                  <span className="font-bold text-[#2A2520]">{payload.measurement.templateName}</span>
                </div>
              )}
              <div>
                <span className="text-[#5A534A]">Date: </span>
                <span className="font-bold text-[#181512]">{fmtSlashDateTime(payload.measurement.date)}</span>
              </div>
            </div>
          </div>

          {/* 2-Column Measurement / Style Demand Box with Hairline Vertical Divider */}
          <div className="rounded-lg bg-[#F7F3E8] border border-[#DDD1B6] p-3 mb-3 grid grid-cols-2 gap-0">
            <div className="pr-3 border-r border-[#D6C8A8] min-w-0">
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#7A5922] border-b border-[#C5A467] pb-1.5 mb-2">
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
              <div className="flex items-center gap-1.5 text-[10px] font-extrabold uppercase tracking-wider text-[#7A5922] border-b border-[#C5A467] pb-1.5 mb-2">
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
              <div className="text-[9.5px] font-extrabold uppercase tracking-wider text-[#7A5922]">Additional Notes</div>
              <div className="text-[11.5px] mt-0.5 text-[#181512] whitespace-pre-wrap" dir="auto">{globalNote}</div>
            </div>
          )}

          <div className="flex items-end justify-between gap-4 pt-2.5 border-t border-dashed border-[#C5A467] text-[9.5px] text-[#5A534A]">
            <div className="max-w-[65%]">
              <div className="font-extrabold uppercase tracking-wider text-[#7A5922]">Ticket Policy &amp; Disclaimer</div>
              <div>These master specs are registered under tailor custody. For subsequent altering, refer to the original copy.</div>
            </div>
            <div className="text-right shrink-0">
              <div className="h-6 border-b border-[#7A5922] w-28 mb-0.5" />
              <div className="font-semibold text-[#4A433A]">Master Signature</div>
            </div>
          </div>
        </div>
      );
    }

    if (payload.kind === 'SINGLE_ORDER') {
      const ref = `ORD-${payload.order.id.slice(0, 6).toUpperCase()}`;
      const lineTot = payload.order.price * payload.order.quantity;
      const paid = Math.max(0, payload.paidAmount ?? (payload.order.isCompleted ? lineTot : 0));
      const due = Math.max(0, lineTot - paid);
      return (
        <div className={cardWrapClass}>
          {renderAndroidHeader({
            shopName: payload.shopName,
            badge: 'ORDER RECEIPT',
            proprietorName: payload.proprietorName,
            shopAddress: payload.shopAddress,
            shopPhone: payload.shopPhone,
          })}
          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2 mb-3 flex items-start justify-between gap-2 text-[11px]">
            <div className="space-y-0.5">
              <div><span className="text-[#5A534A]">Name: </span><strong className="uppercase" dir="auto">{payload.customer.name}</strong></div>
              {payload.customer.phone && <div><span className="text-[#5A534A]">Phone: </span>{payload.customer.phone}</div>}
            </div>
            <div className="text-right space-y-0.5 shrink-0">
              <div><span className="text-[#5A534A]">Ref: </span><strong>{ref}</strong></div>
              <div><span className="text-[#5A534A]">Date: </span><strong>{fmtDateTime(payload.order.orderDate)}</strong></div>
              <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold ${due <= 0 ? 'bg-[#D5F2E4] text-[#15803D]' : 'bg-[#FDE8E6] text-[#C62828]'}`}>
                {due <= 0 ? 'ALL PAID' : 'PENDING'}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-12 text-[10px] font-bold uppercase text-[#7A5922] border-y border-[#C5A467] py-1.5 mb-1">
            <div className="col-span-6">Description</div>
            <div className="col-span-2 text-right">Qty</div>
            <div className="col-span-2 text-right">Price</div>
            <div className="col-span-2 text-right">Total</div>
          </div>
          <div className="grid grid-cols-12 text-[11.5px] py-2 border-b border-dotted border-[#C5A467]">
            <div className="col-span-6 font-medium" dir="auto">{payload.order.itemName}</div>
            <div className="col-span-2 text-right tabular-nums">{payload.order.quantity}</div>
            <div className="col-span-2 text-right tabular-nums">{formatFixed2(payload.order.price)}</div>
            <div className="col-span-2 text-right font-bold tabular-nums">{formatFixed2(lineTot)}</div>
          </div>
          {paid > 0 && (
            <div className="flex items-center justify-between text-[11px] px-1 pt-2 text-[#15803D]">
              <span>Paid</span>
              <span className="font-bold tabular-nums">{formatFixed2(paid)}</span>
            </div>
          )}
          <div className="mt-2.5 rounded-lg bg-[#8B6B3F] text-white px-3 py-2 flex items-center justify-between text-xs font-bold">
            <span>TOTAL DUE</span>
            <span className="tabular-nums">{formatFixed2(due)}</span>
          </div>
        </div>
      );
    }

    if (payload.kind === 'SINGLE_PAYMENT') {
      const ref = `PAY-${payload.payment.id.slice(0, 6).toUpperCase()}`;
      return (
        <div className={cardWrapClass}>
          {renderAndroidHeader({
            shopName: payload.shopName,
            badge: 'PAYMENT RECEIPT',
            proprietorName: payload.proprietorName,
            shopAddress: payload.shopAddress,
            shopPhone: payload.shopPhone,
          })}
          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2 mb-3 flex items-start justify-between gap-2 text-[11px]">
            <div className="space-y-0.5">
              <div><span className="text-[#5A534A]">Name: </span><strong className="uppercase" dir="auto">{payload.customer.name}</strong></div>
              {payload.customer.phone && <div><span className="text-[#5A534A]">Phone: </span>{payload.customer.phone}</div>}
              {payload.payment.note && <div><span className="text-[#5A534A]">Note: </span><span dir="auto">{payload.payment.note}</span></div>}
            </div>
            <div className="text-right space-y-0.5 shrink-0">
              <div><span className="text-[#5A534A]">Ref: </span><strong>{ref}</strong></div>
              <div><span className="text-[#5A534A]">Date: </span><strong>{fmtDateTime(payload.payment.paymentDate)}</strong></div>
              <span className="inline-block mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold bg-[#D5F2E4] text-[#15803D]">
                RECEIVED
              </span>
            </div>
          </div>
          <div className="rounded-lg bg-[#1D6F51] text-white px-3 py-2.5 flex items-center justify-between text-xs font-bold mb-2">
            <span>AMOUNT RECEIVED</span>
            <span className="tabular-nums">{formatFixed2(payload.payment.amountPaid)}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] px-1 text-[#5A534A]">
            <span>Remaining Balance</span>
            <span className="font-bold text-[#181512] tabular-nums">{formatFixed2(Math.max(0, payload.remainingDebt))}</span>
          </div>
        </div>
      );
    }

    if (payload.kind === 'CUSTOMER_STATEMENT') {
      const due = Math.max(0, payload.pendingDebt);
      return (
        <div className={cardWrapClass}>
          {renderAndroidHeader({
            shopName: payload.shopName,
            badge: 'LEDGER & BILLING STATEMENT',
            proprietorName: payload.proprietorName,
            shopAddress: payload.shopAddress,
            shopPhone: payload.shopPhone,
          })}
          <div className="rounded-lg bg-[#F5F0E3] border border-[#E0D4B8] px-3 py-2.5 mb-3 grid grid-cols-12 gap-2 text-[11px]">
            <div className="col-span-6 space-y-0.5">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#7A5922]">Billed To</div>
              <div><span className="text-[#5A534A]">Name: </span><strong className="uppercase" dir="auto">{payload.customer.name}</strong></div>
              {payload.customer.phone && <div><span className="text-[#5A534A]">Phone: </span>{payload.customer.phone}</div>}
              {payload.customer.address && <div dir="auto"><span className="text-[#5A534A]">Address: </span><span className="uppercase">{payload.customer.address}</span></div>}
            </div>
            <div className="col-span-6 text-right space-y-0.5">
              <div className="text-[9px] font-extrabold uppercase tracking-wider text-[#7A5922]">Statement Info</div>
              <div><span className="text-[#5A534A]">Ref: </span><strong>{payload.txRef}</strong></div>
              <div><span className="text-[#5A534A]">Date: </span><strong>{fmtFullDate(Date.now())}</strong></div>
              <div><span className="text-[#5A534A]">Period: </span><strong>{payload.periodLabel}</strong></div>
              <span className={`inline-block mt-0.5 px-2 py-0.5 rounded-full text-[9px] font-bold ${due <= 0 ? 'bg-[#D5F2E4] text-[#15803D]' : 'bg-[#FDE8E6] text-[#C62828]'}`}>
                {due <= 0 ? 'ALL PAID' : 'BALANCE DUE'}
              </span>
            </div>
          </div>
          <div className="grid grid-cols-12 text-[9.5px] font-bold uppercase text-[#7A5922] border-y border-[#C5A467] py-1.5">
            <div className="col-span-5">Description</div>
            <div className="col-span-2 text-right">Qty</div>
            <div className="col-span-2 text-right">Price</div>
            <div className="col-span-3 text-right">Total</div>
          </div>
          <div className="divide-y divide-dotted divide-[#C5A467]/60 text-[10.5px]">
            {payload.orders.map((o) => (
              <div key={o.id} className="grid grid-cols-12 py-1.5">
                <div className="col-span-5 pr-1" dir="auto">
                  <div className="font-medium break-words">{o.itemName}</div>
                  <div className="text-[9px] text-[#777]">{fmtShortDate(o.orderDate)}</div>
                </div>
                <div className="col-span-2 text-right tabular-nums">{o.quantity}</div>
                <div className="col-span-2 text-right tabular-nums">{formatCompactAmount(o.price)}</div>
                <div className="col-span-3 text-right font-semibold tabular-nums">{formatCompactAmount(o.price * o.quantity)}</div>
              </div>
            ))}
            {payload.payments.map((pay) => (
              <div key={pay.id} className="grid grid-cols-12 py-1.5 text-[#15803D]">
                <div className="col-span-9 pr-1" dir="auto">
                  Payment • {pay.note || 'Cash'} ({fmtShortDate(pay.paymentDate)})
                </div>
                <div className="col-span-3 text-right font-semibold tabular-nums">-{formatCompactAmount(pay.amountPaid)}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center mt-3 mb-2 text-[10.5px]">
            <div className="rounded bg-[#F5F0E3] border border-[#E0D4B8] py-1.5">
              <div className="text-[#5A534A]">Billed</div>
              <div className="font-bold tabular-nums">{formatCompactAmount(payload.totalBills)}</div>
            </div>
            <div className="rounded bg-[#D5F2E4] py-1.5 text-[#15803D]">
              <div>Paid</div>
              <div className="font-bold tabular-nums">{formatCompactAmount(payload.totalPaid)}</div>
            </div>
            <div className={`rounded py-1.5 ${due > 0 ? 'bg-[#FDE8E6] text-[#C62828]' : 'bg-[#D5F2E4] text-[#15803D]'}`}>
              <div>Due</div>
              <div className="font-bold tabular-nums">{formatCompactAmount(due)}</div>
            </div>
          </div>
          <div className="rounded-lg bg-[#7A5922] text-white px-3 py-2 flex items-center justify-between text-xs font-bold">
            <span>LEDGER SUMMARY / TOTAL DUE</span>
            <span className="tabular-nums">{formatCompactAmount(due)}</span>
          </div>
        </div>
      );
    }

    if (payload.kind === 'STAFF_STATEMENT') {
      return (
        <div className={cardWrapClass}>
          {renderAndroidHeader({
            shopName: payload.shopName,
            badge: `STAFF WAGE STATEMENT • ${payload.periodLabel}`,
          })}
          <div className="text-center text-xs font-bold text-[#181512] mb-3">
            {payload.employee.name} ({payload.employee.role})
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] mb-3">
            <div className="rounded bg-[#F5F0E3] border border-[#E0D4B8] p-1.5">
              <div className="text-[9px] text-[#5A534A]">EARNED</div>
              <div className="font-bold tabular-nums">{formatCompactAmount(payload.totalEarned)}</div>
            </div>
            <div className="rounded bg-[#D5F2E4] p-1.5 text-[#15803D]">
              <div className="text-[9px]">PAID</div>
              <div className="font-bold tabular-nums">{formatCompactAmount(payload.totalPaid)}</div>
            </div>
            <div className="rounded bg-[#FFF3DC] p-1.5 text-[#B26A00]">
              <div className="text-[9px]">ADVANCE</div>
              <div className="font-bold tabular-nums">{formatCompactAmount(payload.totalAdvance)}</div>
            </div>
            <div className={`rounded p-1.5 ${payload.netBalance >= 0 ? 'bg-[#EFE4CC] text-[#7A5922]' : 'bg-[#FDE8E6] text-[#C62828]'}`}>
              <div className="text-[9px]">WAGE DUE</div>
              <div className="font-bold tabular-nums">{formatCompactAmount(payload.netBalance)}</div>
            </div>
          </div>
          <div className="divide-y divide-dotted divide-[#C5A467]/60 text-[10.5px]">
            {payload.rows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 py-1.5">
                <div className="min-w-0">
                  <div className="font-semibold break-words">{r.title}</div>
                  <div className="text-[9.5px] text-[#5A534A]">
                    {fmtShortDate(r.date)}{r.subtitle ? ` • ${r.subtitle}` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`font-bold tabular-nums ${r.kind === 'WORK' ? 'text-[#181512]' : 'text-[#15803D]'}`}>
                    {r.kind === 'WORK' ? '+' : '-'}{formatCompactAmount(r.amount)}
                  </div>
                  <div className="text-[9px] text-[#5A534A] tabular-nums">Bal: {formatCompactAmount(r.runningBalance)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (payload.kind === 'B2B_STATEMENT') {
      return (
        <div className={cardWrapClass}>
          <div className="bg-[#00695C] text-white rounded-lg p-3 mb-3">
            <div className="text-[10px] uppercase tracking-wider opacity-85 font-semibold">
              B2B Material Statement • {payload.periodLabel}
            </div>
            <div className="tsm-font-display text-base font-bold mt-0.5">
              {payload.sellerProfile.shopName || 'Supplier Shop'}
            </div>
            <div className="text-[10px] opacity-90">
              {[payload.sellerProfile.proprietorName && `Prop: ${payload.sellerProfile.proprietorName}`, payload.sellerProfile.phone, payload.sellerProfile.address]
                .filter(Boolean)
                .join(' • ')}
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2 text-[10px] bg-white rounded-lg border border-[#BFD8D4] p-2.5 mb-3">
            <div>
              <div className="font-bold uppercase text-[#00695C] text-[9px]">Buyer / Partner</div>
              <div className="font-bold text-xs">{payload.buyerProfile.shopName}</div>
              {payload.buyerProfile.proprietorName && <div>Prop: {payload.buyerProfile.proprietorName}</div>}
              {payload.buyerProfile.phone && <div>Ph: {payload.buyerProfile.phone}</div>}
              {payload.buyerProfile.address && <div>{payload.buyerProfile.address}</div>}
            </div>
            <div className="text-right">
              <div className="font-bold uppercase text-[#00695C] text-[9px]">Issued</div>
              <div>{fmtFullDate(Date.now())}</div>
              <div className="mt-1 text-[9px] text-[#5A534A]">{payload.entries.length} records</div>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-1.5 text-center text-[10px] mb-3">
            <div className="rounded-lg bg-white border border-[#BFD8D4] py-1.5">
              <div className="text-[9px] text-[#5A534A] uppercase">{payload.isBuyerView ? 'Purchased' : 'Supplied'}</div>
              <div className="font-bold text-xs tabular-nums">{formatPlainAmount(payload.totalSupplied)}</div>
            </div>
            <div className="rounded-lg bg-[#E6F2F0] border border-[#BFD8D4] py-1.5 text-[#00695C]">
              <div className="text-[9px] uppercase">Paid</div>
              <div className="font-bold text-xs tabular-nums">{formatPlainAmount(payload.totalPaid)}</div>
            </div>
            <div className={`rounded-lg border py-1.5 ${payload.balanceDue > 0 ? 'bg-[#FDE8E6] border-[#F5C2C0] text-[#C62828]' : 'bg-[#E6F2F0] border-[#BFD8D4] text-[#00695C]'}`}>
              <div className="text-[9px] uppercase">{payload.isBuyerView ? 'To Pay' : 'Balance Due'}</div>
              <div className="font-bold text-xs tabular-nums">{formatPlainAmount(payload.balanceDue)}</div>
            </div>
          </div>

          <div className="bg-white rounded-lg border border-[#BFD8D4] overflow-hidden">
            <div className="grid grid-cols-12 bg-[#E6F2F0] text-[#00695C] text-[9px] font-bold uppercase px-2 py-1.5">
              <div className="col-span-3">Date</div>
              <div className="col-span-5">Details</div>
              <div className="col-span-2 text-right">Bill</div>
              <div className="col-span-2 text-right">Paid</div>
            </div>
            <div className="divide-y divide-[#E7ECEB] text-[10px]">
              {payload.entries.map((e) => (
                <div key={e.id} className="grid grid-cols-12 px-2 py-1.5 items-start">
                  <div className="col-span-3 text-[#5A534A]">{fmtShortDate(e.createdAt)}</div>
                  <div className="col-span-5 pr-1 font-medium" dir="auto">{getB2bSummaryText(e)}</div>
                  <div className="col-span-2 text-right font-semibold tabular-nums">
                    {e.entryType === 'PAYMENT' ? '-' : formatPlainAmount(e.totalAmount)}
                  </div>
                  <div className="col-span-2 text-right font-semibold text-[#00695C] tabular-nums">
                    {formatPlainAmount(e.paidAmount)}
                  </div>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2.5 text-center text-[9.5px] text-[#5A534A]">
            TailorShopManager • B2B Material Ledger
          </div>
        </div>
      );
    }

    // B2B_SINGLE
    const entry = payload.entry;
    const due = Math.max(0, entry.totalAmount - entry.paidAmount);
    const badgeLabel =
      entry.paymentStatus === 'FULL'
        ? 'FULL PAID'
        : entry.paymentStatus === 'PAYMENT'
        ? 'PAYMENT'
        : entry.paymentStatus === 'PARTIAL'
        ? 'PARTIAL'
        : 'PENDING';

    return (
      <div className={cardWrapClass}>
        <div className="bg-[#00695C] text-white rounded-lg p-3 mb-3 flex items-start justify-between gap-2">
          <div>
            <div className="text-[9px] uppercase tracking-wider opacity-85">B2B Supply Receipt</div>
            <div className="tsm-font-display text-base font-bold">{payload.sellerProfile.shopName || entry.sellerName}</div>
            <div className="text-[10px] opacity-90">
              {[payload.sellerProfile.proprietorName && `Prop: ${payload.sellerProfile.proprietorName}`, payload.sellerProfile.phone, payload.sellerProfile.address]
                .filter(Boolean)
                .join(' • ')}
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full bg-white/20 text-[9px] font-bold whitespace-nowrap">{badgeLabel}</span>
        </div>

        <div className="bg-white rounded-lg border border-[#BFD8D4] p-2.5 text-[10px] mb-3 flex justify-between">
          <div>
            <div className="font-bold text-[#00695C] uppercase text-[9px]">Buyer / Partner</div>
            <div className="font-bold">{payload.buyerProfile.shopName || entry.buyerName}</div>
            {payload.buyerProfile.proprietorName && <div>Prop: {payload.buyerProfile.proprietorName}</div>}
            {payload.buyerProfile.phone && <div>Ph: {payload.buyerProfile.phone}</div>}
            {payload.buyerProfile.address && <div>{payload.buyerProfile.address}</div>}
          </div>
          <div className="text-right">
            <div className="font-bold text-[#00695C] uppercase text-[9px]">Date</div>
            <div>{fmtFullDate(entry.createdAt)}</div>
          </div>
        </div>

        {entry.entryType === 'ORDER' ? (
          <div className="bg-white rounded-lg border border-[#BFD8D4] overflow-hidden mb-3">
            <div className="grid grid-cols-12 bg-[#E6F2F0] text-[#00695C] text-[9px] font-bold uppercase px-2 py-1">
              <div className="col-span-6">Item</div>
              <div className="col-span-2 text-right">Qty</div>
              <div className="col-span-2 text-right">Rate</div>
              <div className="col-span-2 text-right">Total</div>
            </div>
            <div className="divide-y divide-[#E7ECEB] text-[10px]">
              {(entry.items || []).map((line, i) => (
                <div key={i} className="grid grid-cols-12 px-2 py-1.5">
                  <div className="col-span-6 font-medium" dir="auto">{line.name}</div>
                  <div className="col-span-2 text-right tabular-nums">{formatPlainQty(line.quantity)}</div>
                  <div className="col-span-2 text-right tabular-nums">{formatPlainAmount(line.unitPrice)}</div>
                  <div className="col-span-2 text-right font-semibold tabular-nums">{formatPlainAmount(line.total)}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-[#E6F2F0] rounded-lg border border-[#BFD8D4] p-3 text-center mb-3">
            <div className="text-[10px] font-bold uppercase text-[#00695C]">Cash Payment Received</div>
            <div className="tsm-font-display text-xl font-bold text-[#00695C] tabular-nums">{formatPlainAmount(entry.paidAmount)}</div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
          <div className="rounded bg-white border border-[#BFD8D4] py-1.5">
            <div className="text-[9px] text-[#5A534A]">TOTAL</div>
            <div className="font-bold tabular-nums">{formatPlainAmount(entry.totalAmount)}</div>
          </div>
          <div className="rounded bg-[#E6F2F0] border border-[#BFD8D4] py-1.5 text-[#00695C]">
            <div className="text-[9px]">PAID</div>
            <div className="font-bold tabular-nums">{formatPlainAmount(entry.paidAmount)}</div>
          </div>
          <div className={`rounded border py-1.5 ${due > 0 ? 'bg-[#FDE8E6] border-[#F5C2C0] text-[#C62828]' : 'bg-[#E6F2F0] border-[#BFD8D4] text-[#00695C]'}`}>
            <div className="text-[9px]">DUE</div>
            <div className="font-bold tabular-nums">{formatPlainAmount(due)}</div>
          </div>
        </div>
        {entry.note && (
          <div className="mt-2 text-[10px] text-[#5A534A] px-1">Note: {entry.note}</div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Screen Modal matching Android 1:1 Layout */}
      <div
        className="no-print fixed inset-0 z-[120] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4 animate-tsm-in"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div className="w-full max-w-lg max-h-[92vh] rounded-3xl bg-[#FCFAF4] text-[#181512] border border-[#DECFAF] shadow-2xl flex flex-col overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 flex items-center justify-between gap-2 border-b border-[#E7DEC8] shrink-0">
            <h3 className="tsm-font-display text-lg font-bold text-[#9B6B16] truncate">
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

          {/* Scrollable Receipt Body */}
          <div className="flex-1 overflow-y-auto px-3.5 py-3">
            {renderReceiptCard(false)}
          </div>

          {/* Android-style 3-Button Action Bar + Close Window Link */}
          <div className="px-4 pt-2.5 pb-3 border-t border-[#E7DEC8] bg-[#FCFAF4] shrink-0 space-y-2">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                onClick={() => void handleCopy()}
                className="h-10 rounded-xl bg-gradient-to-br from-[#A67419] to-[#7A540E] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer"
              >
                {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                <span>{copied ? 'Copied' : 'Copy'}</span>
              </button>
              <button
                type="button"
                disabled={sharingImage}
                onClick={() => void handleShareImage()}
                className="h-10 rounded-xl bg-white border border-[#D4BF92] text-[#8A6116] text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
              >
                {sharingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span>{sharingImage ? 'Sharing...' : 'Share'}</span>
              </button>
              <button
                type="button"
                onClick={handlePrint}
                className="h-10 rounded-xl bg-gradient-to-br from-[#2B4354] to-[#1D303D] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer"
              >
                <Printer className="w-4 h-4" />
                <span>Print</span>
              </button>
            </div>
            <div className="text-center">
              <button
                type="button"
                onClick={onClose}
                className="text-xs font-semibold text-[#8A6116] hover:underline bg-transparent border-0 p-1 cursor-pointer"
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Off-screen high-resolution capture canvas for crisp PNG image sharing (never clips values or Urdu labels!) */}
      <div
        className="no-print fixed left-[-9999px] top-0 w-[600px] pointer-events-none"
        aria-hidden="true"
      >
        <div ref={captureRef} className={isB2b ? 'bg-[#F4F7F6] p-3' : 'bg-[#FCFAF4] p-3'}>
          {renderReceiptCard(true)}
        </div>
      </div>

      {/* Dedicated Single-Page Print Portal (only visible in @media print) */}
      {typeof document !== 'undefined' &&
        createPortal(
          <div className="tsm-print-portal">
            {renderReceiptCard(true)}
          </div>,
          document.body
        )}
    </>
  );
};
