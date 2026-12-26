import React, { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Image as ImageIcon, Share2, Printer, Download, ZoomIn, ZoomOut, Loader2, X } from 'lucide-react';
import {
  fmtDateTime,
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
import { canvasToBlob, renderReceiptToCanvas } from '../utils/receiptCanvas';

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

export const ReceiptModal: React.FC<{
  open: boolean;
  onClose: () => void;
  payload: ReceiptPayload | null;
  onToast?: (msg: string) => void;
}> = ({ open, onClose, payload, onToast }) => {
  const { ownerDisplayName, ownerPhone, ownerAddress } = useApp();
  const [imageViewerOpen, setImageViewerOpen] = useState(false);
  const [imageZoom, setImageZoom] = useState(1);
  const [sharingImage, setSharingImage] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!open || !payload) {
      setPreviewUrl(null);
      setRenderError(null);
      setImageViewerOpen(false);
      setImageZoom(1);
      canvasRef.current = null;
      return;
    }

    let cancelled = false;
    setPreviewUrl(null);
    setRenderError(null);

    void (async () => {
      try {
        const canvas = await renderReceiptToCanvas(payload, {
          proprietorName: ownerDisplayName,
          phone: ownerPhone,
          address: ownerAddress,
        });
        if (cancelled) return;
        canvasRef.current = canvas;
        setPreviewUrl(canvas.toDataURL('image/png'));
      } catch (err) {
        if (cancelled) return;
        setRenderError(err instanceof Error ? err.message : 'Unable to generate receipt preview');
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [open, payload, ownerDisplayName, ownerPhone, ownerAddress]);

  useEffect(() => {
    if (!imageViewerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setImageViewerOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [imageViewerOpen]);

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

  const ensureCanvas = async (): Promise<HTMLCanvasElement> => {
    if (canvasRef.current) return canvasRef.current;
    const canvas = await renderReceiptToCanvas(payload, {
      proprietorName: ownerDisplayName,
      phone: ownerPhone,
      address: ownerAddress,
    });
    canvasRef.current = canvas;
    if (!previewUrl) {
      setPreviewUrl(canvas.toDataURL('image/png'));
    }
    return canvas;
  };

  const handleOpenImage = async () => {
    try {
      const canvas = await ensureCanvas();
      if (!previewUrl) {
        setPreviewUrl(canvas.toDataURL('image/png'));
      }
      setImageZoom(1);
      setImageViewerOpen(true);
    } catch {
      onToast?.('Unable to open receipt image');
    }
  };

  const handleDownloadImage = async () => {
    try {
      const canvas = await ensureCanvas();
      const blob = await canvasToBlob(canvas);
      const fileName = getReceiptFileName(payload);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = fileName;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
      onToast?.('Receipt image saved');
    } catch {
      onToast?.('Unable to save receipt image');
    }
  };

  const handleShareImage = async () => {
    if (sharingImage) return;
    setSharingImage(true);
    try {
      const canvas = await ensureCanvas();
      const blob = await canvasToBlob(canvas);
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
      const canvas = await ensureCanvas();
      const dataUrl = canvas.toDataURL('image/png');
      setPreviewUrl(dataUrl);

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
      await new Promise<void>((resolve) =>
        requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
      );
    } catch {
      onToast?.('Unable to prepare receipt for printing');
      setPrinting(false);
      return;
    } finally {
      setPrinting(false);
    }
    window.print();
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
        className="no-print fixed inset-0 z-[120] bg-black/55 backdrop-blur-[2px] flex items-center justify-center p-2.5 sm:p-4 md:p-2 animate-tsm-in"
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <div
          className={`w-full max-w-2xl md:max-w-3xl xl:max-w-4xl max-h-[92vh] md:max-h-[96vh] rounded-3xl ${
            isB2b ? 'bg-[#F4F7F6] border-[#BFD8D4]' : 'bg-[#FCFAF4] border-[#DECFAF]'
          } text-[#181512] border shadow-2xl flex flex-col overflow-hidden`}
        >
          <div
            className={`px-4 py-3 md:py-2 flex items-center justify-between gap-2 border-b ${
              isB2b ? 'border-[#D4E6E3]' : 'border-[#E7DEC8]'
            } shrink-0`}
          >
            <h3 className={`tsm-font-display text-lg md:text-[17px] leading-tight font-bold truncate ${titleColorClass}`}>
              {modalTitle}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="w-8 h-8 md:w-7 md:h-7 rounded-full hover:bg-black/5 flex items-center justify-center cursor-pointer shrink-0"
              aria-label="Close"
            >
              <X className="w-5 h-5 md:w-4 md:h-4 text-[#181512]" />
            </button>
          </div>

          <div
            className={`flex-1 min-h-0 overflow-y-auto p-2.5 sm:p-3.5 md:p-2.5 flex items-start md:items-center justify-center ${
              isB2b ? 'bg-[#EAF1F0]' : 'bg-[#EFE9DC]'
            }`}
          >
            {previewUrl ? (
              <img
                src={previewUrl}
                alt={modalTitle}
                onClick={() => void handleOpenImage()}
                title="Tap to open full image"
                className="w-full h-auto md:w-auto md:max-w-full md:max-h-[calc(96vh-148px)] md:object-contain block rounded-xl shadow-md select-none cursor-zoom-in"
              />
            ) : renderError ? (
              <div className="py-12 px-4 text-center text-sm text-[#C62828] font-medium">
                {renderError}
              </div>
            ) : (
              <div className="py-16 flex flex-col items-center gap-2 text-[#6D5029]">
                <Loader2 className="w-7 h-7 animate-spin" />
                <span className="text-xs font-semibold">Generating receipt...</span>
              </div>
            )}
          </div>

          <div
            className={`px-4 pt-2.5 pb-3 md:pt-2 md:pb-2 border-t ${
              isB2b ? 'border-[#D4E6E3] bg-[#F4F7F6]' : 'border-[#E7DEC8] bg-[#FCFAF4]'
            } shrink-0 space-y-2 md:space-y-1`}
          >
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={!previewUrl}
                onClick={() => void handleOpenImage()}
                className={`h-10 md:h-9 rounded-xl ${copyBtnClass} text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer disabled:opacity-60`}
              >
                <ImageIcon className="w-4 h-4" />
                <span>Open Image</span>
              </button>
              <button
                type="button"
                disabled={sharingImage}
                onClick={() => void handleShareImage()}
                className={`h-10 md:h-9 rounded-xl bg-white border ${shareBtnClass} text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer disabled:opacity-60`}
              >
                {sharingImage ? <Loader2 className="w-4 h-4 animate-spin" /> : <Share2 className="w-4 h-4" />}
                <span>{sharingImage ? 'Sharing...' : 'Share'}</span>
              </button>
              <button
                type="button"
                disabled={printing}
                onClick={() => void handlePrint()}
                className="h-10 md:h-9 rounded-xl bg-gradient-to-br from-[#2B4354] to-[#1D303D] text-white text-xs font-bold flex items-center justify-center gap-1.5 shadow-sm active:scale-[0.98] transition cursor-pointer disabled:opacity-60"
              >
                {printing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Printer className="w-4 h-4" />}
                <span>{printing ? 'Preparing...' : 'Print'}</span>
              </button>
            </div>
            <div className="text-center">
              <button
                type="button"
                onClick={onClose}
                className={`text-xs font-semibold hover:underline bg-transparent border-0 p-1 md:py-0.5 cursor-pointer ${closeLinkClass}`}
              >
                Close Window
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Full-Screen Receipt Image Viewer Overlay */}
      {typeof document !== 'undefined' &&
        imageViewerOpen &&
        previewUrl &&
        createPortal(
          <div
            className="no-print fixed inset-0 z-[160] bg-black/90 flex flex-col animate-tsm-in"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setImageViewerOpen(false);
            }}
          >
            <div className="px-3 py-2.5 flex items-center justify-between gap-2 bg-black/60 border-b border-white/15 shrink-0">
              <span className="text-xs sm:text-sm font-bold text-white truncate">{modalTitle}</span>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.max(0.75, Math.round((z - 0.25) * 100) / 100))}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Zoom out"
                >
                  <ZoomOut className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => setImageZoom(1)}
                  className="h-8 px-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-[11px] font-bold tabular-nums cursor-pointer"
                  title="Reset zoom"
                >
                  {Math.round(imageZoom * 100)}%
                </button>
                <button
                  type="button"
                  onClick={() => setImageZoom((z) => Math.min(2.5, Math.round((z + 0.25) * 100) / 100))}
                  className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Zoom in"
                >
                  <ZoomIn className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => void handleDownloadImage()}
                  className="h-8 px-2.5 rounded-lg bg-white/15 hover:bg-white/25 text-white text-xs font-bold flex items-center gap-1 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  <span className="hidden sm:inline">Save</span>
                </button>
                <button
                  type="button"
                  onClick={() => setImageViewerOpen(false)}
                  className="w-8 h-8 rounded-lg bg-white/15 hover:bg-white/25 text-white flex items-center justify-center cursor-pointer"
                  aria-label="Close image viewer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div
              className="flex-1 min-h-0 overflow-auto p-3 sm:p-6 flex items-start justify-center"
              onMouseDown={(e) => {
                if (e.target === e.currentTarget) setImageViewerOpen(false);
              }}
            >
              <img
                src={previewUrl}
                alt={modalTitle}
                onClick={() => setImageZoom((z) => (z > 1 ? 1 : 1.5))}
                style={{
                  width: imageZoom === 1 ? 'auto' : `${Math.round(imageZoom * 100)}%`,
                  maxWidth: imageZoom === 1 ? '100%' : 'none',
                  maxHeight: imageZoom === 1 ? '100%' : 'none',
                }}
                className="rounded-lg shadow-2xl object-contain bg-white select-none cursor-zoom-in transition-all duration-150 my-auto"
              />
            </div>
          </div>,
          document.body
        )}

      {/* Dedicated Single-Page Print Portal (exact Android-matching receipt image) */}
      {typeof document !== 'undefined' &&
        previewUrl &&
        createPortal(
          <div className="tsm-print-portal">
            <img src={previewUrl} alt={modalTitle} className="tsm-print-img" />
          </div>,
          document.body
        )}
    </>
  );
};
