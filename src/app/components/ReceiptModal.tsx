import React, { useState } from 'react';
import { Copy, Share2, Printer, MessageCircle, Check } from 'lucide-react';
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
  openWhatsAppShare,
  resolveSavedFieldValue,
  shareText,
} from '../firebase/format';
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
import { CompactButton, ModalSheet } from './CompactUI';

export type ReceiptPayload =
  | {
      kind: 'SIZING_TICKET';
      shopName: string;
      shopPhone: string;
      shopAddress: string;
      customer: Customer;
      measurement: CustomerMeasurement;
      values: MeasurementValue[];
    }
  | {
      kind: 'CUSTOMER_STATEMENT';
      shopName: string;
      shopPhone: string;
      shopAddress: string;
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
      customer: Customer;
      order: OrderRecord;
      paidAmount?: number;
    }
  | {
      kind: 'SINGLE_PAYMENT';
      shopName: string;
      shopPhone: string;
      shopAddress: string;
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

function buildCopyText(p: ReceiptPayload): string {
  switch (p.kind) {
    case 'SIZING_TICKET': {
      const lines: string[] = [
        (p.shopName || 'TAILOR SHOP').toUpperCase(),
        `SIZING TICKET • ${p.measurement.title || p.measurement.templateName}`,
        `Customer: ${p.customer.name}`,
      ];
      if (p.customer.phone) lines.push(`Phone: ${p.customer.phone}`);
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
        `LEDGER STATEMENT • ${p.txRef} (${p.periodLabel})`,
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

export const ReceiptModal: React.FC<{
  open: boolean;
  onClose: () => void;
  payload: ReceiptPayload | null;
  onToast?: (msg: string) => void;
}> = ({ open, onClose, payload, onToast }) => {
  const [copied, setCopied] = useState(false);

  if (!payload || !open) return null;

  const isB2b = payload.kind === 'B2B_STATEMENT' || payload.kind === 'B2B_SINGLE';
  const copyTxt = buildCopyText(payload);

  const handleCopy = async () => {
    const ok = await copyToClipboard(copyTxt);
    if (ok) {
      setCopied(true);
      onToast?.('Receipt copied to clipboard');
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const handleShare = async () => {
    const res = await shareText('Receipt', copyTxt);
    onToast?.(res === 'shared' ? 'Shared successfully' : 'Receipt text copied to share');
  };

  const handlePrint = () => {
    window.print();
  };

  const renderContent = () => {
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
        <div className="print-receipt-only rounded-xl border border-[#C5A467] bg-[#FCFAF2] text-[#1B1A18] p-4 shadow-inner">
          <div className="text-center border-b border-dashed border-[#C5A467] pb-2.5 mb-3">
            <div className="tsm-font-display text-lg font-bold tracking-wide uppercase text-[#1B1A18]">
              {payload.shopName || 'TAILOR SHOP'}
            </div>
            {(payload.shopPhone || payload.shopAddress) && (
              <div className="text-[10px] text-[#5A534A] mt-0.5">
                {[payload.shopPhone, payload.shopAddress].filter(Boolean).join(' • ')}
              </div>
            )}
            <span className="inline-block mt-1.5 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider rounded-full bg-[#EFE4CC] border border-[#C5A467] text-[#7A592B]">
              Sizing Ticket • {payload.measurement.templateName || payload.measurement.title}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2 text-[11px] mb-3 bg-[#F5F0E4] rounded-lg px-2.5 py-2 border border-[#E7E0D4]">
            <div>
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#8B6B3F]">Bill to Customer:</div>
              <div className="font-bold text-xs" dir="auto">{payload.customer.name}</div>
              {payload.customer.phone && <div className="text-[10px] text-[#5A534A]">Ph: {payload.customer.phone}</div>}
              {payload.customer.address && <div className="text-[10px] text-[#5A534A]" dir="auto">{payload.customer.address}</div>}
            </div>
            <div className="text-right shrink-0">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#8B6B3F]">Recorded</div>
              <div className="text-[10px] font-medium">{fmtSlashDateTime(payload.measurement.date)}</div>
            </div>
          </div>

          {/* 2-Column Measurement / Style Demand Grid */}
          <div className="grid grid-cols-2 gap-3 mb-3">
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A592B] border-b border-[#C5A467] pb-1 mb-1.5">
                Measurements
              </div>
              {meas.length === 0 ? (
                <div className="text-[10px] text-[#777] italic">None</div>
              ) : (
                <div className="space-y-1">
                  {meas.map((v) => (
                    <div key={v.id} className="flex items-baseline justify-between gap-1 text-[11px] border-b border-dotted border-[#C5A467]/60 pb-0.5">
                      <span className="font-medium text-[#5A534A] truncate" dir="auto">{v.fieldLabel}</span>
                      <span className="font-bold text-[#1B1A18] text-right shrink-0" dir="auto">
                        {resolveSavedFieldValue(v.value, v.subValue, v.note)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div>
              <div className="text-[10px] font-bold uppercase tracking-wider text-[#7A592B] border-b border-[#C5A467] pb-1 mb-1.5">
                Style Demands
              </div>
              {demands.length === 0 ? (
                <div className="text-[10px] text-[#777] italic">None</div>
              ) : (
                <div className="space-y-1">
                  {demands.map((v) => (
                    <div key={v.id} className="flex items-baseline justify-between gap-1 text-[11px] border-b border-dotted border-[#C5A467]/60 pb-0.5">
                      <span className="font-medium text-[#5A534A] truncate" dir="auto">{v.fieldLabel}</span>
                      <span className="font-bold text-[#1B1A18] text-right shrink-0" dir="auto">
                        {resolveSavedFieldValue(v.value, v.subValue, v.note)}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {globalNote && (
            <div className="rounded-lg bg-[#F5F0E4] border border-[#E7E0D4] px-2.5 py-2 mb-3">
              <div className="text-[9px] font-bold uppercase tracking-wider text-[#8B6B3F]">Additional Notes:</div>
              <div className="text-[11px] mt-0.5" dir="auto">{globalNote}</div>
            </div>
          )}

          <div className="flex items-end justify-between gap-2 pt-2 border-t border-dashed border-[#C5A467] text-[9px] text-[#5A534A]">
            <div>
              <div className="font-bold uppercase tracking-wider text-[#7A592B]">Ticket Policy & Disclaimer</div>
              <div>Verify measurements before cutting. Bespoke garments altered per docket.</div>
            </div>
            <div className="text-right shrink-0">
              <div className="h-5 border-b border-[#7A592B] w-24 mb-0.5" />
              <div className="font-semibold uppercase tracking-wider">Master Signature</div>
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
        <div className="print-receipt-only rounded-xl border border-[#C5A467] bg-[#FCFAF2] text-[#1B1A18] p-4">
          <div className="flex items-center justify-between border-b border-dashed border-[#C5A467] pb-2 mb-3">
            <div>
              <div className="tsm-font-display text-base font-bold uppercase">{payload.shopName}</div>
              <div className="text-[10px] text-[#5A534A]">ORDER RECEIPT • {ref}</div>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${due <= 0 ? 'bg-[#D5F2E4] text-[#15803D]' : 'bg-[#FDE8E6] text-[#C62828]'}`}>
              {due <= 0 ? 'ALL PAID' : 'PENDING'}
            </span>
          </div>
          <div className="text-[11px] space-y-0.5 mb-3">
            <div><strong>Customer:</strong> <span dir="auto">{payload.customer.name}</span></div>
            {payload.customer.phone && <div><strong>Phone:</strong> {payload.customer.phone}</div>}
            <div><strong>Date:</strong> {fmtDateTime(payload.order.orderDate)}</div>
          </div>
          <div className="grid grid-cols-12 text-[10px] font-bold uppercase text-[#7A592B] border-y border-[#C5A467] py-1 mb-1">
            <div className="col-span-6">Description</div>
            <div className="col-span-2 text-right">Qty</div>
            <div className="col-span-2 text-right">Price</div>
            <div className="col-span-2 text-right">Total</div>
          </div>
          <div className="grid grid-cols-12 text-[11px] py-1.5 border-b border-dotted border-[#C5A467]">
            <div className="col-span-6 font-medium" dir="auto">{payload.order.itemName}</div>
            <div className="col-span-2 text-right">{payload.order.quantity}</div>
            <div className="col-span-2 text-right">{formatFixed2(payload.order.price)}</div>
            <div className="col-span-2 text-right font-bold">{formatFixed2(lineTot)}</div>
          </div>
          <div className="mt-3 rounded-lg bg-[#8B6B3F] text-white px-3 py-2 flex items-center justify-between text-xs font-bold">
            <span>TOTAL DUE</span>
            <span>{formatFixed2(due)}</span>
          </div>
        </div>
      );
    }

    if (payload.kind === 'SINGLE_PAYMENT') {
      const ref = `PAY-${payload.payment.id.slice(0, 6).toUpperCase()}`;
      return (
        <div className="print-receipt-only rounded-xl border border-[#C5A467] bg-[#FCFAF2] text-[#1B1A18] p-4">
          <div className="flex items-center justify-between border-b border-dashed border-[#C5A467] pb-2 mb-3">
            <div>
              <div className="tsm-font-display text-base font-bold uppercase">{payload.shopName}</div>
              <div className="text-[10px] text-[#5A534A]">PAYMENT RECEIPT • {ref}</div>
            </div>
            <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-[#D5F2E4] text-[#15803D]">
              RECEIVED
            </span>
          </div>
          <div className="text-[11px] space-y-1 mb-3">
            <div><strong>Customer:</strong> <span dir="auto">{payload.customer.name}</span></div>
            {payload.customer.phone && <div><strong>Phone:</strong> {payload.customer.phone}</div>}
            <div><strong>Date:</strong> {fmtDateTime(payload.payment.paymentDate)}</div>
            {payload.payment.note && <div><strong>Note:</strong> <span dir="auto">{payload.payment.note}</span></div>}
          </div>
          <div className="rounded-lg bg-[#1D6F51] text-white px-3 py-2 flex items-center justify-between text-xs font-bold mb-1.5">
            <span>AMOUNT RECEIVED</span>
            <span>{formatFixed2(payload.payment.amountPaid)}</span>
          </div>
          <div className="flex items-center justify-between text-[11px] px-1 text-[#5A534A]">
            <span>Remaining Balance</span>
            <span className="font-bold text-[#1B1A18]">{formatFixed2(Math.max(0, payload.remainingDebt))}</span>
          </div>
        </div>
      );
    }

    if (payload.kind === 'CUSTOMER_STATEMENT') {
      const due = Math.max(0, payload.pendingDebt);
      return (
        <div className="print-receipt-only rounded-xl border border-[#C5A467] bg-[#FCFAF2] text-[#1B1A18] p-4">
          <div className="flex items-start justify-between border-b border-dashed border-[#C5A467] pb-2.5 mb-2.5">
            <div>
              <div className="tsm-font-display text-base font-bold uppercase">{payload.shopName}</div>
              <div className="text-[10px] text-[#5A534A]">{payload.txRef} • {payload.periodLabel}</div>
            </div>
            <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${due <= 0 ? 'bg-[#D5F2E4] text-[#15803D]' : 'bg-[#FDE8E6] text-[#C62828]'}`}>
              {due <= 0 ? 'ALL PAID' : 'DEBT'}
            </span>
          </div>
          <div className="text-[11px] bg-[#F5F0E4] rounded-lg px-2.5 py-2 mb-3">
            <div className="font-bold" dir="auto">{payload.customer.name}</div>
            <div className="text-[10px] text-[#5A534A]">
              {[payload.customer.phone, payload.customer.address].filter(Boolean).join(' • ') || 'No contact info'}
            </div>
          </div>
          <div className="grid grid-cols-12 text-[9px] font-bold uppercase text-[#7A592B] border-y border-[#C5A467] py-1">
            <div className="col-span-5">Description</div>
            <div className="col-span-2 text-right">Qty</div>
            <div className="col-span-2 text-right">Price</div>
            <div className="col-span-3 text-right">Total</div>
          </div>
          <div className="divide-y divide-dotted divide-[#C5A467]/60 text-[10px]">
            {payload.orders.map((o) => (
              <div key={o.id} className="grid grid-cols-12 py-1">
                <div className="col-span-5 pr-1" dir="auto">
                  <div className="font-medium truncate">{o.itemName}</div>
                  <div className="text-[9px] text-[#777]">{fmtShortDate(o.orderDate)}</div>
                </div>
                <div className="col-span-2 text-right">{o.quantity}</div>
                <div className="col-span-2 text-right">{formatCompactAmount(o.price)}</div>
                <div className="col-span-3 text-right font-semibold">{formatCompactAmount(o.price * o.quantity)}</div>
              </div>
            ))}
            {payload.payments.map((pay) => (
              <div key={pay.id} className="grid grid-cols-12 py-1 text-[#15803D]">
                <div className="col-span-9 pr-1" dir="auto">
                  Payment • {pay.note || 'Cash'} ({fmtShortDate(pay.paymentDate)})
                </div>
                <div className="col-span-3 text-right font-semibold">-{formatCompactAmount(pay.amountPaid)}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-3 gap-2 text-center mt-3 mb-2 text-[10px]">
            <div className="rounded bg-[#F5F0E4] py-1.5">
              <div className="text-[#5A534A]">Billed</div>
              <div className="font-bold">{formatCompactAmount(payload.totalBills)}</div>
            </div>
            <div className="rounded bg-[#D5F2E4] py-1.5 text-[#15803D]">
              <div>Paid</div>
              <div className="font-bold">{formatCompactAmount(payload.totalPaid)}</div>
            </div>
            <div className={`rounded py-1.5 ${due > 0 ? 'bg-[#FDE8E6] text-[#C62828]' : 'bg-[#D5F2E4] text-[#15803D]'}`}>
              <div>Due</div>
              <div className="font-bold">{formatCompactAmount(due)}</div>
            </div>
          </div>
          <div className="rounded-lg bg-[#7A592B] text-white px-3 py-2 flex items-center justify-between text-xs font-bold">
            <span>LEDGER SUMMARY / TOTAL DUE</span>
            <span>{formatCompactAmount(due)}</span>
          </div>
        </div>
      );
    }

    if (payload.kind === 'STAFF_STATEMENT') {
      return (
        <div className="print-receipt-only rounded-xl border border-[#C5A467] bg-[#FCFAF2] text-[#1B1A18] p-4">
          <div className="text-center border-b border-dashed border-[#C5A467] pb-2 mb-2.5">
            <div className="tsm-font-display text-base font-bold uppercase">{payload.shopName}</div>
            <div className="text-[10px] font-bold uppercase text-[#8B6B3F]">
              Staff Statement • {payload.periodLabel}
            </div>
            <div className="text-xs font-semibold mt-1">{payload.employee.name} ({payload.employee.role})</div>
          </div>
          <div className="grid grid-cols-4 gap-1.5 text-center text-[10px] mb-3">
            <div className="rounded bg-[#F5F0E4] p-1.5">
              <div className="text-[9px] text-[#5A534A]">EARNED</div>
              <div className="font-bold">{formatCompactAmount(payload.totalEarned)}</div>
            </div>
            <div className="rounded bg-[#D5F2E4] p-1.5 text-[#15803D]">
              <div className="text-[9px]">PAID</div>
              <div className="font-bold">{formatCompactAmount(payload.totalPaid)}</div>
            </div>
            <div className="rounded bg-[#FFF3DC] p-1.5 text-[#B26A00]">
              <div className="text-[9px]">ADVANCE</div>
              <div className="font-bold">{formatCompactAmount(payload.totalAdvance)}</div>
            </div>
            <div className={`rounded p-1.5 ${payload.netBalance >= 0 ? 'bg-[#EFE4CC] text-[#7A592B]' : 'bg-[#FDE8E6] text-[#C62828]'}`}>
              <div className="text-[9px]">WAGE DUE</div>
              <div className="font-bold">{formatCompactAmount(payload.netBalance)}</div>
            </div>
          </div>
          <div className="divide-y divide-dotted divide-[#C5A467]/60 text-[10px]">
            {payload.rows.map((r) => (
              <div key={r.id} className="flex items-center justify-between gap-2 py-1">
                <div className="min-w-0">
                  <div className="font-semibold truncate">{r.title}</div>
                  <div className="text-[9px] text-[#5A534A]">
                    {fmtShortDate(r.date)}{r.subtitle ? ` • ${r.subtitle}` : ''}
                  </div>
                </div>
                <div className="text-right shrink-0">
                  <div className={`font-bold ${r.kind === 'WORK' ? 'text-[#1B1A18]' : 'text-[#15803D]'}`}>
                    {r.kind === 'WORK' ? '+' : '-'}{formatCompactAmount(r.amount)}
                  </div>
                  <div className="text-[9px] text-[#5A534A]">Bal: {formatCompactAmount(r.runningBalance)}</div>
                </div>
              </div>
            ))}
          </div>
        </div>
      );
    }

    if (payload.kind === 'B2B_STATEMENT') {
      return (
        <div className="print-receipt-only rounded-xl border border-[#BFD8D4] bg-[#F4F7F6] text-[#181512] p-4">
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
              <div className="font-bold text-xs">{formatPlainAmount(payload.totalSupplied)}</div>
            </div>
            <div className="rounded-lg bg-[#E6F2F0] border border-[#BFD8D4] py-1.5 text-[#00695C]">
              <div className="text-[9px] uppercase">Paid</div>
              <div className="font-bold text-xs">{formatPlainAmount(payload.totalPaid)}</div>
            </div>
            <div className={`rounded-lg border py-1.5 ${payload.balanceDue > 0 ? 'bg-[#FDE8E6] border-[#F5C2C0] text-[#C62828]' : 'bg-[#E6F2F0] border-[#BFD8D4] text-[#00695C]'}`}>
              <div className="text-[9px] uppercase">{payload.isBuyerView ? 'To Pay' : 'Balance Due'}</div>
              <div className="font-bold text-xs">{formatPlainAmount(payload.balanceDue)}</div>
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
                  <div className="col-span-2 text-right font-semibold">
                    {e.entryType === 'PAYMENT' ? '-' : formatPlainAmount(e.totalAmount)}
                  </div>
                  <div className="col-span-2 text-right font-semibold text-[#00695C]">
                    {formatPlainAmount(e.paidAmount)}
                  </div>
                </div>
              ))}
            </div>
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
      <div className="print-receipt-only rounded-xl border border-[#BFD8D4] bg-[#F4F7F6] text-[#181512] p-4">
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
                  <div className="col-span-2 text-right">{formatPlainQty(line.quantity)}</div>
                  <div className="col-span-2 text-right">{formatPlainAmount(line.unitPrice)}</div>
                  <div className="col-span-2 text-right font-semibold">{formatPlainAmount(line.total)}</div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="bg-[#E6F2F0] rounded-lg border border-[#BFD8D4] p-3 text-center mb-3">
            <div className="text-[10px] font-bold uppercase text-[#00695C]">Cash Payment Received</div>
            <div className="tsm-font-display text-xl font-bold text-[#00695C]">{formatPlainAmount(entry.paidAmount)}</div>
          </div>
        )}

        <div className="grid grid-cols-3 gap-1.5 text-center text-[10px]">
          <div className="rounded bg-white border border-[#BFD8D4] py-1.5">
            <div className="text-[9px] text-[#5A534A]">TOTAL</div>
            <div className="font-bold">{formatPlainAmount(entry.totalAmount)}</div>
          </div>
          <div className="rounded bg-[#E6F2F0] border border-[#BFD8D4] py-1.5 text-[#00695C]">
            <div className="text-[9px]">PAID</div>
            <div className="font-bold">{formatPlainAmount(entry.paidAmount)}</div>
          </div>
          <div className={`rounded border py-1.5 ${due > 0 ? 'bg-[#FDE8E6] border-[#F5C2C0] text-[#C62828]' : 'bg-[#E6F2F0] border-[#BFD8D4] text-[#00695C]'}`}>
            <div className="text-[9px]">DUE</div>
            <div className="font-bold">{formatPlainAmount(due)}</div>
          </div>
        </div>
        {entry.note && (
          <div className="mt-2 text-[10px] text-[#5A534A] px-1">Note: {entry.note}</div>
        )}
      </div>
    );
  };

  return (
    <ModalSheet
      open={open}
      onClose={onClose}
      title={isB2b ? 'B2B Receipt & Statement' : payload.kind === 'SIZING_TICKET' ? 'Sizing Ticket' : 'Receipt & Statement'}
      maxWidth="max-w-lg"
      footer={
        <div className="no-print flex flex-wrap items-center justify-end gap-1.5 w-full">
          <CompactButton variant="outlined" size="xs" onClick={onClose}>
            Close Window
          </CompactButton>
          <CompactButton variant="gold" size="xs" onClick={() => void handleCopy()}>
            {copied ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
            <span>{copied ? 'Copied' : 'Copy'}</span>
          </CompactButton>
          <CompactButton variant="outlined" size="xs" onClick={() => void handleShare()}>
            <Share2 className="w-3 h-3" />
            <span>Share</span>
          </CompactButton>
          <CompactButton variant="emerald" size="xs" onClick={() => openWhatsAppShare(copyTxt)}>
            <MessageCircle className="w-3 h-3" />
            <span>WhatsApp</span>
          </CompactButton>
          <CompactButton variant="slate" size="xs" onClick={handlePrint}>
            <Printer className="w-3 h-3" />
            <span>Print</span>
          </CompactButton>
        </div>
      }
    >
      {renderContent()}
    </ModalSheet>
  );
};
