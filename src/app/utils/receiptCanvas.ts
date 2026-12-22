import {
  fmtDateTime,
  fmtFullDate,
  fmtShortDate,
  fmtSlashDateTime,
  formatFixed2,
  formatPlainAmount,
  formatPlainQty,
  resolveSavedFieldValue,
} from '../firebase/format';
import type { B2bLedgerEntry } from '../types/models';
import { getB2bSummaryText, GLOBAL_NOTES_FIELD_ID } from '../types/models';
import type { ReceiptPayload } from '../components/ReceiptModal';

const FONT_DISPLAY = '"Playfair Display", Georgia, "Times New Roman", serif';
const FONT_BODY = '"Plus Jakarta Sans", "Noto Naskh Arabic", Inter, system-ui, -apple-system, sans-serif';

function font(size: number, weight: '400' | '500' | '600' | '700' | '800' = '400', display = false): string {
  return `${weight} ${size}px ${display ? FONT_DISPLAY : FONT_BODY}`;
}

function drawRoundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill?: string,
  stroke?: string,
  lineWidth = 2
): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
  if (fill) {
    ctx.fillStyle = fill;
    ctx.fill();
  }
  if (stroke) {
    ctx.strokeStyle = stroke;
    ctx.lineWidth = lineWidth;
    ctx.stroke();
  }
}

function clipRoundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
  const rad = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rad, y);
  ctx.lineTo(x + w - rad, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + rad);
  ctx.lineTo(x + w, y + h - rad);
  ctx.quadraticCurveTo(x + w, y + h, x + w - rad, y + h);
  ctx.lineTo(x + rad, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - rad);
  ctx.lineTo(x, y + rad);
  ctx.quadraticCurveTo(x, y, x + rad, y);
  ctx.closePath();
  ctx.clip();
}

function wrapText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const paragraphs = (text || '').split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (!para.trim()) {
      lines.push('');
      continue;
    }
    const words = para.split(/\s+/);
    let current = '';
    for (const word of words) {
      const test = current ? `${current} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) {
        current = test;
      } else {
        if (current) lines.push(current);
        if (ctx.measureText(word).width <= maxWidth) {
          current = word;
        } else {
          // Break extremely long unbroken token
          let chunk = '';
          for (const ch of Array.from(word)) {
            const next = chunk + ch;
            if (chunk && ctx.measureText(next).width > maxWidth) {
              lines.push(chunk);
              chunk = ch;
            } else {
              chunk = next;
            }
          }
          current = chunk;
        }
      }
    }
    if (current) lines.push(current);
  }
  return lines.length > 0 ? lines : [''];
}

function measureLabelValue(
  ctx: CanvasRenderingContext2D,
  label: string,
  value: string,
  labelFont: string,
  valueFont: string,
  maxWidth: number
): Array<Array<{ text: string; isLabel: boolean }>> {
  const prefix = `${label}: `;
  ctx.font = labelFont;
  const prefixW = ctx.measureText(prefix).width;
  ctx.font = valueFont;
  const valFullW = ctx.measureText(value).width;

  if (prefixW + valFullW <= maxWidth) {
    return [
      [
        { text: prefix, isLabel: true },
        { text: value, isLabel: false },
      ],
    ];
  }

  // First line gets prefix + as many words of value as fit
  const words = value.split(/\s+/);
  const rows: Array<Array<{ text: string; isLabel: boolean }>> = [];
  let line1Val = '';
  let idx = 0;
  ctx.font = valueFont;
  while (idx < words.length) {
    const test = line1Val ? `${line1Val} ${words[idx]}` : words[idx];
    if (prefixW + ctx.measureText(test).width <= maxWidth) {
      line1Val = test;
      idx++;
    } else {
      break;
    }
  }
  if (line1Val) {
    rows.push([
      { text: prefix, isLabel: true },
      { text: line1Val, isLabel: false },
    ]);
  } else {
    rows.push([{ text: prefix.trimEnd(), isLabel: true }]);
  }

  const rest = words.slice(idx).join(' ');
  if (rest) {
    for (const ln of wrapText(ctx, rest, maxWidth)) {
      rows.push([{ text: ln, isLabel: false }]);
    }
  }
  return rows;
}

function drawLabelValueRows(
  ctx: CanvasRenderingContext2D,
  rows: Array<Array<{ text: string; isLabel: boolean }>>,
  x: number,
  y: number,
  lineHeight: number,
  labelFont: string,
  valueFont: string,
  labelColor: string,
  valueColor: string,
  align: 'left' | 'right' = 'left'
): number {
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';
  ctx.direction = 'ltr';
  let curY = y;
  for (const row of rows) {
    let totalW = 0;
    for (const seg of row) {
      ctx.font = seg.isLabel ? labelFont : valueFont;
      totalW += ctx.measureText(seg.text).width;
    }
    let drawX = align === 'right' ? x - totalW : x;
    for (const seg of row) {
      ctx.font = seg.isLabel ? labelFont : valueFont;
      ctx.fillStyle = seg.isLabel ? labelColor : valueColor;
      ctx.fillText(seg.text, drawX, curY + lineHeight * 0.78);
      drawX += ctx.measureText(seg.text).width;
    }
    curY += lineHeight;
  }
  return curY;
}

function drawPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  centerX: number,
  topY: number,
  textFont: string,
  bgColor: string,
  borderColor: string,
  textColor: string,
  padX = 28,
  height = 42,
  borderWidth = 2
): { width: number; height: number } {
  ctx.font = textFont;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  const px = centerX - pw / 2;
  drawRoundRect(ctx, px, topY, pw, height, height / 2, bgColor, borderColor, borderWidth);
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, centerX, topY + height / 2 + 1);
  return { width: pw, height };
}

function drawLeftPill(
  ctx: CanvasRenderingContext2D,
  text: string,
  rightX: number,
  topY: number,
  textFont: string,
  bgColor: string,
  borderColor: string,
  textColor: string,
  padX = 20,
  height = 36
): number {
  ctx.font = textFont;
  const tw = ctx.measureText(text).width;
  const pw = tw + padX * 2;
  const px = rightX - pw;
  drawRoundRect(ctx, px, topY, pw, height, height / 2, bgColor, borderColor, 1.8);
  ctx.fillStyle = textColor;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, px + pw / 2, topY + height / 2 + 1);
  return height;
}

function fitShopTitleSize(ctx: CanvasRenderingContext2D, title: string, maxWidth: number, startSize: number, minSize = 36): number {
  let size = startSize;
  while (size > minSize) {
    ctx.font = font(size, '700', true);
    if (ctx.measureText(title).width <= maxWidth) break;
    size -= 2;
  }
  return size;
}

function makeCanvas(width: number, height: number): { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D } {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = Math.max(200, Math.ceil(height));
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');
  ctx.direction = 'ltr';
  ctx.textBaseline = 'alphabetic';
  return { canvas, ctx };
}

function computeB2bEntriesWithBalance(entries: B2bLedgerEntry[]) {
  const asc = [...entries].sort((a, b) =>
    a.createdAt !== b.createdAt ? (a.createdAt || 0) - (b.createdAt || 0) : (a.updatedAt || 0) - (b.updatedAt || 0)
  );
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

// Shared Bronze Header Measurement + Rendering (matches ReceiptGenerator.kt)
interface BronzeHeaderLayout {
  shopTitle: string;
  titleSize: number;
  titleLines: string[];
  propLine: string;
  addrLines: string[];
  phoneLine: string;
  topRibbonH: number;
  scale: number;
  headerHeight: number;
}

function measureBronzeHeader(
  ctx: CanvasRenderingContext2D,
  contentWidth: number,
  shopName: string,
  proprietorName: string,
  shopAddress: string,
  shopPhone: string,
  showDefaultProp = true,
  scale = 1
): BronzeHeaderLayout {
  const s = scale;
  const topRibbonH = Math.round(18 * Math.min(s, 1.5));
  const titleStart = s === 1 ? 82 : Math.round(78 * s);
  const titleMin = s === 1 ? 42 : Math.round(42 * s);
  const infoPx = Math.round(29 * s);
  const infoLineH = Math.round(38 * s);
  const propLineH = Math.round(42 * s);
  const pillH = Math.round(54 * Math.min(s, 1.65));
  const pillGap = Math.round(22 * Math.min(s, 1.3));
  const padTop = Math.round(26 * Math.min(s, 1.25));
  const padBottom = Math.round(24 * Math.min(s, 1.25));

  const shopTitle = (shopName || 'TAILOR WORKSPACE').trim().toUpperCase();
  const titleSize = fitShopTitleSize(ctx, shopTitle, contentWidth - 30, titleStart, titleMin);
  ctx.font = font(titleSize, '700', true);
  const titleLines = wrapText(ctx, shopTitle, contentWidth - 20);

  const propRaw = (proprietorName || '').trim();
  const propLine =
    propRaw && propRaw.toLowerCase() !== shopTitle.toLowerCase()
      ? `Proprietor: ${propRaw.toUpperCase()}`
      : showDefaultProp && propRaw
      ? `Proprietor: ${propRaw.toUpperCase()}`
      : '';

  ctx.font = font(infoPx, '400');
  const addrLines = shopAddress.trim() ? wrapText(ctx, `Address: ${shopAddress.trim()}`, contentWidth - 36) : [];
  const phoneLine = shopPhone.trim() ? `Phone: ${shopPhone.trim()}` : '';

  let h = padTop;
  h += titleLines.length * (titleSize * 1.12) + Math.round(16 * Math.min(s, 1.3));
  h += pillH + pillGap;
  if (propLine) h += propLineH;
  if (addrLines.length > 0) h += addrLines.length * infoLineH + Math.round(6 * Math.min(s, 1.3));
  if (phoneLine) h += infoLineH;
  h += padBottom; // bottom padding before divider line
  return { shopTitle, titleSize, titleLines, propLine, addrLines, phoneLine, topRibbonH, scale: s, headerHeight: h };
}

function drawBronzeHeader(
  ctx: CanvasRenderingContext2D,
  width: number,
  contentMargin: number,
  cardMargin: number,
  layout: BronzeHeaderLayout,
  badgeText: string,
  badgeTone: 'gold' | 'green' = 'gold'
): number {
  const s = layout.scale;
  const topRibbonH = layout.topRibbonH;
  const propPx = Math.round(30 * s);
  const infoPx = Math.round(29 * s);
  const propLineH = Math.round(42 * s);
  const infoLineH = Math.round(38 * s);
  const pillPx = Math.round(27 * Math.min(s, 1.65));
  const pillH = Math.round(54 * Math.min(s, 1.65));
  const pillPadX = Math.round(34 * Math.min(s, 1.45));
  const pillGap = Math.round(22 * Math.min(s, 1.3));
  const padTop = Math.round(26 * Math.min(s, 1.25));

  ctx.fillStyle = '#F9F4E8';
  ctx.fillRect(cardMargin, cardMargin, width - cardMargin * 2, topRibbonH + layout.headerHeight);
  ctx.fillStyle = '#8B6B3F';
  ctx.fillRect(cardMargin, cardMargin, width - cardMargin * 2, topRibbonH);

  let y = cardMargin + topRibbonH + padTop;
  ctx.font = font(layout.titleSize, '700', true);
  ctx.fillStyle = '#7A592B';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  for (const ln of layout.titleLines) {
    ctx.fillText(ln, width / 2, y + layout.titleSize * 0.84);
    y += layout.titleSize * 1.12;
  }
  y += Math.round(14 * Math.min(s, 1.3));

  const isGreen = badgeTone === 'green';
  drawPill(
    ctx,
    badgeText,
    width / 2,
    y,
    font(pillPx, '800'),
    isGreen ? '#E8F5E9' : '#EFE4CC',
    isGreen ? '#81C784' : '#C5A467',
    isGreen ? '#15803D' : '#6D5029',
    pillPadX,
    pillH,
    2.5
  );
  y += pillH + pillGap;

  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  if (layout.propLine) {
    const colonIdx = layout.propLine.indexOf(':');
    const lbl = layout.propLine.slice(0, colonIdx + 1) + ' ';
    const val = layout.propLine.slice(colonIdx + 2);
    ctx.font = font(propPx, '400');
    const lw = ctx.measureText(lbl).width;
    ctx.font = font(propPx, '700');
    const vw = ctx.measureText(val).width;
    let sx = width / 2 - (lw + vw) / 2;
    ctx.textAlign = 'left';
    ctx.font = font(propPx, '400');
    ctx.fillStyle = '#4E473D';
    ctx.fillText(lbl, sx, y + Math.round(propPx * 0.92));
    sx += lw;
    ctx.font = font(propPx, '700');
    ctx.fillStyle = '#1B1A18';
    ctx.fillText(val, sx, y + Math.round(propPx * 0.92));
    y += propLineH;
  }
  if (layout.addrLines.length > 0) {
    ctx.textAlign = 'center';
    ctx.font = font(infoPx, '400');
    ctx.fillStyle = '#4E473D';
    for (const ln of layout.addrLines) {
      ctx.fillText(ln, width / 2, y + Math.round(infoPx * 0.94));
      y += infoLineH;
    }
    y += Math.round(6 * Math.min(s, 1.3));
  }
  if (layout.phoneLine) {
    ctx.textAlign = 'center';
    ctx.font = font(infoPx, '400');
    ctx.fillStyle = '#4E473D';
    ctx.fillText(layout.phoneLine, width / 2, y + Math.round(infoPx * 0.94));
    y += infoLineH;
  }
  y += Math.round(14 * Math.min(s, 1.25));

  ctx.strokeStyle = '#8B6B3F';
  ctx.lineWidth = s > 1 ? 5 : 4;
  ctx.beginPath();
  ctx.moveTo(contentMargin, y);
  ctx.lineTo(width - contentMargin, y);
  ctx.stroke();

  return y + Math.round(24 * Math.min(s, 1.1));
}

// =====================================================================
// 1. SIZING MASTER RECORD (1080px — exact match to Android Screenshot)
// =====================================================================
function renderSizingTicket(
  p: Extract<ReceiptPayload, { kind: 'SIZING_TICKET' }>,
  proprietorFallback: string
): HTMLCanvasElement {
  const width = 1600;
  const cardMargin = 16;
  const contentMargin = 28;
  const contentWidth = width - contentMargin * 2;
  const probe = makeCanvas(width, 200).ctx;

  const prop = (p.proprietorName || proprietorFallback || '').trim();
  const header = measureBronzeHeader(probe, contentWidth, p.shopName, prop, p.shopAddress, p.shopPhone, false, 1.75);

  // Meta Box (Left: Name, Phone, Address; Right: Card, Template, Date)
  // Auto-sizes columns & font uniformly so labels stay with values on single crisp lines
  const metaPadH = 26;
  const metaPadV = 22;
  const metaGap = 36;
  const metaInnerW = contentWidth - metaPadH * 2;
  const metaAvailW = metaInnerW - metaGap;

  interface MetaItem {
    label: string;
    value: string;
    lPx: number;
    vPx: number;
    vWeight: '400' | '500' | '600' | '700' | '800';
    vColor: string;
  }
  const leftItems: MetaItem[] = [
    {
      label: 'Name',
      value: (p.customer.name || 'GENERAL CUSTOMER').toUpperCase(),
      lPx: 46,
      vPx: 50,
      vWeight: '800',
      vColor: '#1B1A18',
    },
  ];
  if (p.customer.phone?.trim()) {
    leftItems.push({ label: 'Phone', value: p.customer.phone.trim(), lPx: 46, vPx: 46, vWeight: '500', vColor: '#1B1A18' });
  }
  if (p.customer.address?.trim()) {
    leftItems.push({
      label: 'Address',
      value: p.customer.address.trim().toUpperCase(),
      lPx: 46,
      vPx: 46,
      vWeight: '700',
      vColor: '#1B1A18',
    });
  }

  const cardLabel = (p.measurement.title || p.measurement.templateName || 'PRIMARY').trim();
  const rightItems: MetaItem[] = [
    { label: 'Card', value: cardLabel, lPx: 46, vPx: 46, vWeight: '700', vColor: '#7A592B' },
  ];
  if (p.measurement.templateName?.trim()) {
    rightItems.push({
      label: 'Template',
      value: p.measurement.templateName.trim(),
      lPx: 46,
      vPx: 46,
      vWeight: '700',
      vColor: '#1B1A18',
    });
  }
  rightItems.push({
    label: 'Date',
    value: fmtSlashDateTime(p.measurement.date),
    lPx: 44,
    vPx: 42,
    vWeight: '700',
    vColor: '#1B1A18',
  });

  const measureItemsWidth = (items: MetaItem[], scale: number): number => {
    let maxW = 0;
    for (const it of items) {
      probe.font = font(Math.round(it.lPx * scale), '700');
      const lw = probe.measureText(`${it.label}: `).width;
      probe.font = font(Math.round(it.vPx * scale), it.vWeight);
      const vw = probe.measureText(it.value).width;
      maxW = Math.max(maxW, lw + vw + 4);
    }
    return maxW;
  };

  let metaScale = 1;
  let natLeft = measureItemsWidth(leftItems, 1);
  let natRight = measureItemsWidth(rightItems, 1);
  if (natLeft + natRight > metaAvailW) {
    metaScale = Math.max(0.72, metaAvailW / (natLeft + natRight));
    natLeft = measureItemsWidth(leftItems, metaScale);
    natRight = measureItemsWidth(rightItems, metaScale);
  }

  const metaLeftW =
    natLeft + natRight <= metaAvailW
      ? Math.ceil(natLeft + (metaAvailW - natLeft - natRight) * 0.5)
      : Math.floor((natLeft / Math.max(1, natLeft + natRight)) * metaAvailW);
  const metaRightW = metaAvailW - metaLeftW;
  const metaLineH = Math.round(64 * metaScale);

  const buildMetaBlocks = (items: MetaItem[], maxW: number) =>
    items.map((it) => {
      const lFont = font(Math.round(it.lPx * metaScale), '700');
      const vFont = font(Math.round(it.vPx * metaScale), it.vWeight);
      return {
        rows: measureLabelValue(probe, it.label, it.value, lFont, vFont, maxW),
        lFont,
        vFont,
        vColor: it.vColor,
      };
    });

  const leftBlocks = buildMetaBlocks(leftItems, metaLeftW);
  const rightBlocks = buildMetaBlocks(rightItems, metaRightW);

  const leftH = leftBlocks.reduce((s, b) => s + b.rows.length * metaLineH, 0) + Math.max(0, leftBlocks.length - 1) * 8;
  const rightH = rightBlocks.reduce((s, b) => s + b.rows.length * metaLineH, 0) + Math.max(0, rightBlocks.length - 1) * 8;
  const metaBoxH = metaPadV * 2 + Math.max(leftH, rightH);

  // Measurements & Style Demands (reduced 1x from 2x for balanced proportion)
  const liveVals = p.values.filter((v) => !v.isDeleted && v.fieldId !== GLOBAL_NOTES_FIELD_ID);
  const meas = liveVals
    .filter((v) => !v.isDemand)
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((v) => ({ label: v.fieldLabel, value: resolveSavedFieldValue(v.value, v.subValue, v.note) }))
    .filter((r) => r.value);
  const demands = liveVals
    .filter((v) => v.isDemand)
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((v) => ({ label: v.fieldLabel, value: resolveSavedFieldValue(v.value, v.subValue, v.note) }))
    .filter((r) => r.value);

  const twoCols = meas.length > 0 && demands.length > 0;
  const gridPadH = 22;
  const gridPadV = 22;
  const colGap = 36;
  const colInnerW = twoCols ? Math.floor((contentWidth - gridPadH * 2 - colGap) / 2) : contentWidth - gridPadH * 2;
  const rowLabelPx = 48;
  const rowValPx = 52;
  const rowFont = font(rowLabelPx, '600');
  const rowValFont = font(rowValPx, '800');
  const rowHeight = 86;
  const colHeaderH = 76;

  const rowCountMax = twoCols ? Math.max(meas.length, demands.length) : Math.max(1, meas.length + demands.length);
  const gridH = gridPadV * 2 + colHeaderH + rowCountMax * rowHeight;

  // Additional Notes
  const globalNote = p.values.find((v) => !v.isDeleted && v.fieldId === GLOBAL_NOTES_FIELD_ID)?.value?.trim() || '';
  probe.font = font(44, '500');
  const noteLines = globalNote ? wrapText(probe, globalNote, contentWidth - 52) : [];
  const noteBoxH = globalNote ? 20 + 36 + 10 + noteLines.length * 54 + 18 : 0;

  // Footer
  const footerLeftW = Math.floor(contentWidth * 0.64);
  probe.font = font(28, '400');
  const disclaimerLines = wrapText(
    probe,
    'These master specs are registered under tailor custody. For subsequent altering, refer to the original copy.',
    footerLeftW
  );
  const footerH = Math.max(104, 34 + disclaimerLines.length * 36 + 10);

  const totalH =
    cardMargin +
    header.topRibbonH +
    header.headerHeight +
    20 +
    metaBoxH +
    20 +
    gridH +
    (noteBoxH > 0 ? 18 + noteBoxH : 0) +
    22 +
    footerH +
    24 +
    cardMargin;

  const { canvas, ctx } = makeCanvas(width, totalH);
  // Outer parchment
  ctx.fillStyle = '#F5F0E4';
  ctx.fillRect(0, 0, width, canvas.height);

  // Card fill
  const cardX = cardMargin;
  const cardY = cardMargin;
  const cardW = width - cardMargin * 2;
  const cardH = canvas.height - cardMargin * 2;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 28, '#FFFEFA');

  ctx.save();
  clipRoundRect(ctx, cardX, cardY, cardW, cardH, 28);
  let y = drawBronzeHeader(ctx, width, contentMargin, cardMargin, header, 'SIZING MASTER RECORD', 'gold');

  // Meta Box
  drawRoundRect(ctx, contentMargin, y, contentWidth, metaBoxH, 18, '#FAF6EC', '#E3D8C2', 2.5);
  let ly = y + metaPadV;
  for (const b of leftBlocks) {
    ly = drawLabelValueRows(ctx, b.rows, contentMargin + metaPadH, ly, metaLineH, b.lFont, b.vFont, '#8B6B3F', b.vColor, 'left');
    ly += 8;
  }
  let ry = y + metaPadV;
  const rightEdge = width - contentMargin - metaPadH;
  for (const b of rightBlocks) {
    ry = drawLabelValueRows(ctx, b.rows, rightEdge, ry, metaLineH, b.lFont, b.vFont, '#8B6B3F', b.vColor, 'right');
    ry += 8;
  }
  y += metaBoxH + 20;

  // Merged Sizing Card
  drawRoundRect(ctx, contentMargin, y, contentWidth, gridH, 18, '#F5F0E3', '#DFD5C0', 2.5);
  ctx.save();
  clipRoundRect(ctx, contentMargin, y, contentWidth, gridH, 18);
  ctx.fillStyle = '#8B6B3F';
  ctx.fillRect(contentMargin, y, contentWidth, 6);
  ctx.restore();

  const drawMetricColumn = (
    startX: number,
    topY: number,
    colW: number,
    title: string,
    iconKind: 'ruler' | 'wrench',
    rows: Array<{ label: string; value: string }>,
    accentHex: string
  ) => {
    // Scaled geometric icon + header
    let hx = startX;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 2.8;
    if (iconKind === 'ruler') {
      ctx.strokeRect(hx, topY + 10, 26, 17);
      ctx.beginPath();
      ctx.moveTo(hx + 8, topY + 10);
      ctx.lineTo(hx + 8, topY + 19);
      ctx.moveTo(hx + 17, topY + 10);
      ctx.lineTo(hx + 17, topY + 19);
      ctx.stroke();
      hx += 36;
    } else {
      ctx.beginPath();
      ctx.moveTo(hx + 3, topY + 26);
      ctx.lineTo(hx + 22, topY + 7);
      ctx.moveTo(hx + 7, topY + 7);
      ctx.lineTo(hx + 22, topY + 22);
      ctx.stroke();
      hx += 35;
    }

    ctx.font = font(38, '800');
    ctx.fillStyle = accentHex;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.fillText(title, hx, topY + 32);

    const lineY = topY + 54;
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(startX, lineY);
    ctx.lineTo(startX + colW, lineY);
    ctx.stroke();

    // Measure dot width once and anchor values compactly (keeping halved dotted gap)
    ctx.font = font(36, '400');
    const oneDotW = Math.max(3, ctx.measureText('.').width);

    const compactGap = 48;
    let maxValW = 0;
    let maxLblW = 0;
    for (const row of rows) {
      ctx.font = rowValFont;
      maxValW = Math.max(maxValW, ctx.measureText(row.value).width);
      ctx.font = rowFont;
      maxLblW = Math.max(maxLblW, ctx.measureText(row.label).width);
    }
    const maxAllowedVal = colW * 0.40;
    const clampedMaxVal = Math.min(maxValW, maxAllowedVal);
    const maxAllowedLabel = Math.max(120, colW - clampedMaxVal - compactGap);
    const clampedMaxLbl = Math.min(maxLblW, maxAllowedLabel);
    const rowSpanW = twoCols
      ? Math.min(colW, Math.max(clampedMaxLbl + compactGap + clampedMaxVal, colW * 0.68))
      : Math.min(colW, Math.max(clampedMaxLbl + compactGap + clampedMaxVal, colW * 0.50));
    const valRightX = startX + rowSpanW;

    let cy = topY + colHeaderH;
    rows.forEach((row, idx) => {
      const baseY = cy + 58;

      // Auto-fit value font only if extraordinarily wide
      let vPx = rowValPx;
      ctx.font = font(vPx, '800');
      while (vPx > 32 && ctx.measureText(row.value).width > maxAllowedVal) {
        vPx -= 2;
        ctx.font = font(vPx, '800');
      }
      ctx.fillStyle = '#1B1A18';
      ctx.textAlign = 'right';
      ctx.fillText(row.value, valRightX, baseY);
      const valW = ctx.measureText(row.value).width;

      // Auto-fit label font so long bilingual labels display completely without truncation
      const maxLabelW = Math.max(100, rowSpanW - valW - compactGap);
      let lPx = rowLabelPx;
      ctx.font = font(lPx, '600');
      while (lPx > 32 && ctx.measureText(row.label).width > maxLabelW) {
        lPx -= 2;
        ctx.font = font(lPx, '600');
      }
      let labelText = row.label;
      if (ctx.measureText(labelText).width > maxLabelW) {
        while (labelText.length > 1 && ctx.measureText(labelText + '…').width > maxLabelW) {
          labelText = labelText.slice(0, -1);
        }
        labelText += '…';
      }
      ctx.fillStyle = '#2B2825';
      ctx.textAlign = 'left';
      ctx.fillText(labelText, startX, baseY);
      const lblW = ctx.measureText(labelText).width;

      const dotsStart = startX + lblW + 10;
      const dotsEnd = valRightX - valW - 12;
      const avail = dotsEnd - dotsStart;
      if (avail > oneDotW * 2) {
        ctx.font = font(36, '400');
        ctx.fillStyle = '#9C8F78';
        ctx.textAlign = 'left';
        const dotCount = Math.max(2, Math.floor(avail / oneDotW));
        ctx.fillText('.'.repeat(dotCount), dotsStart, baseY);
      }

      cy += rowHeight;
      if (idx < rows.length - 1) {
        ctx.strokeStyle = '#E5DAC2';
        ctx.lineWidth = 1.8;
        ctx.beginPath();
        ctx.moveTo(startX, cy);
        ctx.lineTo(startX + colW, cy);
        ctx.stroke();
      }
    });
  };

  if (meas.length === 0 && demands.length === 0) {
    ctx.font = font(36, '500');
    ctx.fillStyle = '#726B5F';
    ctx.textAlign = 'center';
    ctx.fillText('No saved measurements recorded.', width / 2, y + gridH / 2 + 12);
  } else if (twoCols) {
    drawMetricColumn(contentMargin + gridPadH, y + gridPadV, colInnerW, 'MEASUREMENTS', 'ruler', meas, '#8B6B3F');
    const divX = contentMargin + gridPadH + colInnerW + colGap / 2;
    ctx.strokeStyle = '#D5C8AE';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(divX, y + gridPadV);
    ctx.lineTo(divX, y + gridH - gridPadV);
    ctx.stroke();
    drawMetricColumn(contentMargin + gridPadH + colInnerW + colGap, y + gridPadV, colInnerW, 'STYLE DEMANDS', 'wrench', demands, '#715F47');
  } else if (meas.length > 0) {
    drawMetricColumn(contentMargin + gridPadH, y + gridPadV, colInnerW, 'MEASUREMENTS', 'ruler', meas, '#8B6B3F');
  } else {
    drawMetricColumn(contentMargin + gridPadH, y + gridPadV, colInnerW, 'STYLE DEMANDS', 'wrench', demands, '#715F47');
  }

  y += gridH;

  // Additional Notes
  if (noteBoxH > 0) {
    y += 18;
    drawRoundRect(ctx, contentMargin, y, contentWidth, noteBoxH, 16, '#FAF6EC', '#DFD5C0', 2.5);
    ctx.font = font(30, '800');
    ctx.fillStyle = '#8B6B3F';
    ctx.textAlign = 'left';
    ctx.fillText('ADDITIONAL NOTES', contentMargin + 26, y + 46);
    ctx.font = font(44, '500');
    ctx.fillStyle = '#1B1A18';
    let ny = y + 104;
    for (const ln of noteLines) {
      ctx.fillText(ln, contentMargin + 26, ny);
      ny += 54;
    }
    y += noteBoxH;
  }

  // Footer dashed divider
  y += 22;
  ctx.save();
  ctx.strokeStyle = '#C5A467';
  ctx.lineWidth = 3;
  ctx.setLineDash([9, 9]);
  ctx.beginPath();
  ctx.moveTo(contentMargin, y);
  ctx.lineTo(width - contentMargin, y);
  ctx.stroke();
  ctx.restore();

  y += 18;
  ctx.font = font(28, '800');
  ctx.fillStyle = '#7A592B';
  ctx.textAlign = 'left';
  ctx.fillText('TICKET POLICY & DISCLAIMER', contentMargin, y + 28);
  ctx.font = font(28, '400');
  ctx.fillStyle = '#5E584E';
  let dy = y + 66;
  for (const ln of disclaimerLines) {
    ctx.fillText(ln, contentMargin, dy);
    dy += 36;
  }

  const sigW = 360;
  const sigRight = width - contentMargin;
  const sigLineY = y + 68;
  ctx.strokeStyle = '#726B5F';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(sigRight - sigW, sigLineY);
  ctx.lineTo(sigRight, sigLineY);
  ctx.stroke();
  ctx.font = font(30, '700');
  ctx.fillStyle = '#4E473D';
  ctx.textAlign = 'center';
  ctx.fillText('Master Signature', sigRight - sigW / 2, sigLineY + 34);

  ctx.restore();
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 28, undefined, '#D5C5A5', 3.5);
  return canvas;
}

// =====================================================================
// 2. CUSTOMER LEDGER, ORDER & PAYMENT RECEIPTS (1080px — ReceiptGenerator.kt)
// =====================================================================
function renderBronzeLedgerReceipt(
  opts: {
    shopName: string;
    shopPhone: string;
    shopAddress: string;
    proprietorName: string;
    badgeTitle: string;
    badgeTone?: 'gold' | 'green';
    billedHeader: string;
    customerName: string;
    customerPhone: string;
    customerAddress: string;
    infoHeader: string;
    refText: string;
    dateText: string;
    periodText?: string;
    statusText: string;
    statusIsGood: boolean;
    rows: Array<{ title: string; sub?: string; qty: string; price: string; total: string; isCredit?: boolean }>;
    emptyText: string;
    highlightBox?: { label: string; amount: string; note?: string };
    summaryLines: Array<{ label: string; value: string; color?: string; bold?: boolean }>;
    footerBg: string;
    footerTermsTitle: string;
    footerTermsDesc: string;
    footerRightLabel: string;
    footerRightValue: string;
  }
): HTMLCanvasElement {
  const width = 1080;
  const cardMargin = 14;
  const contentMargin = 32;
  const contentWidth = width - contentMargin * 2;
  const probe = makeCanvas(width, 200).ctx;

  const header = measureBronzeHeader(probe, contentWidth, opts.shopName, opts.proprietorName, opts.shopAddress, opts.shopPhone, false);

  // Meta Box
  const metaPadH = 22;
  const metaPadV = 22;
  const metaInnerW = contentWidth - metaPadH * 2;
  const metaLeftW = Math.floor(metaInnerW * 0.53);
  const metaRightW = metaInnerW - metaLeftW - 22;
  const lblFont = font(29, '700');
  const valFont = font(30, '700');
  const metaLineH = 42;

  const leftBlocks = [
    measureLabelValue(probe, 'Name', (opts.customerName || 'GENERAL CUSTOMER').toUpperCase(), lblFont, font(33, '800'), metaLeftW),
  ];
  if (opts.customerPhone.trim()) leftBlocks.push(measureLabelValue(probe, 'Phone', opts.customerPhone.trim(), lblFont, valFont, metaLeftW));
  if (opts.customerAddress.trim()) leftBlocks.push(measureLabelValue(probe, 'Address', opts.customerAddress.trim().toUpperCase(), lblFont, valFont, metaLeftW));

  const rightBlocks = [
    measureLabelValue(probe, 'Ref', opts.refText, lblFont, valFont, metaRightW),
    measureLabelValue(probe, 'Date', opts.dateText, lblFont, valFont, metaRightW),
  ];
  if (opts.periodText) rightBlocks.push(measureLabelValue(probe, 'Period', opts.periodText, lblFont, valFont, metaRightW));

  const leftH = 36 + leftBlocks.reduce((s, r) => s + r.length * metaLineH, 0) + Math.max(0, leftBlocks.length - 1) * 6;
  const rightH = 36 + rightBlocks.reduce((s, r) => s + r.length * metaLineH, 0) + Math.max(0, rightBlocks.length - 1) * 6 + 60;
  const metaBoxH = metaPadV * 2 + Math.max(leftH, rightH);

  // Highlight Box (for single payment)
  let highlightH = 0;
  let noteLines: string[] = [];
  if (opts.highlightBox) {
    if (opts.highlightBox.note) {
      probe.font = font(30, '500');
      noteLines = wrapText(probe, `Note: ${opts.highlightBox.note}`, contentWidth - 64);
    }
    highlightH = 152 + (noteLines.length > 0 ? noteLines.length * 38 + 16 : 0);
  }

  // Table dimensions
  const descColW = Math.floor(contentWidth * 0.43);
  const qtyColW = Math.floor(contentWidth * 0.11);
  const priceColW = Math.floor(contentWidth * 0.22);
  const tableHeaderH = 64;

  const measuredRows = opts.rows.map((r) => {
    probe.font = font(31, '600');
    const titleLines = wrapText(probe, r.title, descColW - 26);
    const subLines = r.sub ? (() => { probe.font = font(25, '400'); return wrapText(probe, r.sub, descColW - 26); })() : [];
    const rh = Math.max(74, 18 + titleLines.length * 38 + (subLines.length > 0 ? subLines.length * 30 + 6 : 0) + 18);
    return { ...r, titleLines, subLines, rh };
  });
  const tableBodyH = opts.rows.length > 0 ? measuredRows.reduce((s, r) => s + r.rh, 0) : opts.highlightBox ? 0 : 96;
  const tableTotalH = opts.highlightBox ? 0 : tableHeaderH + tableBodyH;

  // Summary Box
  const sumH = 26 + opts.summaryLines.length * 54 + 22;

  // Footer Banner
  const footerBannerH = 138;

  const totalH =
    cardMargin +
    18 +
    header.headerHeight +
    24 +
    metaBoxH +
    24 +
    (highlightH > 0 ? highlightH + 24 : 0) +
    (tableTotalH > 0 ? tableTotalH + 24 : 0) +
    sumH +
    26 +
    footerBannerH +
    32 +
    cardMargin;

  const { canvas, ctx } = makeCanvas(width, totalH);
  ctx.fillStyle = '#F5F0E4';
  ctx.fillRect(0, 0, width, canvas.height);

  const cardX = cardMargin;
  const cardY = cardMargin;
  const cardW = width - cardMargin * 2;
  const cardH = canvas.height - cardMargin * 2;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24, '#FFFEFA');

  ctx.save();
  clipRoundRect(ctx, cardX, cardY, cardW, cardH, 24);
  let y = drawBronzeHeader(ctx, width, contentMargin, cardMargin, header, opts.badgeTitle, opts.badgeTone || 'gold');

  // Meta Box
  drawRoundRect(ctx, contentMargin, y, contentWidth, metaBoxH, 16, '#FAF6EC', '#E3D8C2', 2);
  ctx.font = font(24, '800');
  ctx.fillStyle = '#8B6B3F';
  ctx.textAlign = 'left';
  ctx.fillText(opts.billedHeader, contentMargin + metaPadH, y + metaPadV + 24);
  ctx.textAlign = 'right';
  ctx.fillText(opts.infoHeader, width - contentMargin - metaPadH, y + metaPadV + 24);

  let ly = y + metaPadV + 36;
  leftBlocks.forEach((rows, idx) => {
    ly = drawLabelValueRows(ctx, rows, contentMargin + metaPadH, ly, metaLineH, lblFont, idx === 0 ? font(33, '800') : valFont, '#8B6B3F', '#1B1A18', 'left');
    ly += 6;
  });

  let ry = y + metaPadV + 36;
  const rightEdge = width - contentMargin - metaPadH;
  rightBlocks.forEach((rows) => {
    ry = drawLabelValueRows(ctx, rows, rightEdge, ry, metaLineH, lblFont, valFont, '#8B6B3F', '#1B1A18', 'right');
    ry += 6;
  });
  drawLeftPill(
    ctx,
    opts.statusText,
    rightEdge,
    ry + 10,
    font(24, '800'),
    opts.statusIsGood ? '#E8F5E9' : '#FEEBEE',
    opts.statusIsGood ? '#81C784' : '#EF9A9A',
    opts.statusIsGood ? '#15803D' : '#C62828',
    26,
    46
  );
  y += metaBoxH + 24;

  // Highlight Card (Single Payment)
  if (opts.highlightBox && highlightH > 0) {
    drawRoundRect(ctx, contentMargin, y, contentWidth, highlightH, 16, '#E8F5E9', '#A5D6A7', 2.5);
    ctx.textAlign = 'center';
    ctx.font = font(28, '800');
    ctx.fillStyle = '#15803D';
    ctx.fillText(opts.highlightBox.label, width / 2, y + 48);
    ctx.font = font(68, '800', true);
    ctx.fillText(opts.highlightBox.amount, width / 2, y + 122);
    if (noteLines.length > 0) {
      ctx.font = font(30, '500');
      ctx.fillStyle = '#2E5E3E';
      let ny = y + 162;
      for (const ln of noteLines) {
        ctx.fillText(ln, width / 2, ny);
        ny += 38;
      }
    }
    y += highlightH + 24;
  }

  // Table
  if (tableTotalH > 0) {
    drawRoundRect(ctx, contentMargin, y, contentWidth, tableTotalH, 14, '#FFFFFF', '#E0D4B8', 2);
    ctx.save();
    clipRoundRect(ctx, contentMargin, y, contentWidth, tableTotalH, 14);

    ctx.fillStyle = '#8B6B3F';
    ctx.fillRect(contentMargin, y, contentWidth, tableHeaderH);
    ctx.font = font(25, '800');
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('DESCRIPTION', contentMargin + 18, y + tableHeaderH / 2 + 1);
    ctx.textAlign = 'center';
    ctx.fillText('QTY', contentMargin + descColW + qtyColW / 2, y + tableHeaderH / 2 + 1);
    ctx.textAlign = 'right';
    ctx.fillText('PRICE', contentMargin + descColW + qtyColW + priceColW - 14, y + tableHeaderH / 2 + 1);
    ctx.fillText('TOTAL', width - contentMargin - 18, y + tableHeaderH / 2 + 1);

    let ty = y + tableHeaderH;
    ctx.textBaseline = 'alphabetic';
    if (measuredRows.length === 0) {
      ctx.font = font(30, '400');
      ctx.fillStyle = '#726B5F';
      ctx.textAlign = 'center';
      ctx.fillText(opts.emptyText, width / 2, ty + 58);
    } else {
      measuredRows.forEach((r, idx) => {
        if (idx % 2 === 1) {
          ctx.fillStyle = '#FAF7F0';
          ctx.fillRect(contentMargin, ty, contentWidth, r.rh);
        }
        const rowColor = r.isCredit ? '#15803D' : '#1B1A18';
        ctx.textAlign = 'left';
        ctx.font = font(31, '600');
        ctx.fillStyle = rowColor;
        let ly2 = ty + 42;
        for (const ln of r.titleLines) {
          ctx.fillText(ln, contentMargin + 18, ly2);
          ly2 += 38;
        }
        if (r.subLines.length > 0) {
          ctx.font = font(25, '400');
          ctx.fillStyle = r.isCredit ? '#2E7D32' : '#726B5F';
          for (const sl of r.subLines) {
            ctx.fillText(sl, contentMargin + 18, ly2);
            ly2 += 30;
          }
        }
        const midY = ty + 44;
        ctx.font = font(31, '500');
        ctx.fillStyle = rowColor;
        ctx.textAlign = 'center';
        ctx.fillText(r.qty, contentMargin + descColW + qtyColW / 2, midY);
        ctx.textAlign = 'right';
        ctx.fillText(r.price, contentMargin + descColW + qtyColW + priceColW - 14, midY);
        ctx.font = font(31, '800');
        ctx.fillText(r.total, width - contentMargin - 18, midY);

        ty += r.rh;
        if (idx < measuredRows.length - 1) {
          ctx.strokeStyle = '#E5DAC2';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.moveTo(contentMargin, ty);
          ctx.lineTo(width - contentMargin, ty);
          ctx.stroke();
        }
      });
    }
    ctx.restore();
    y += tableTotalH + 24;
  }

  // Summary Box
  drawRoundRect(ctx, contentMargin, y, contentWidth, sumH, 14, '#F7F3E8', '#DDD1B6', 2);
  let sy = y + 26;
  opts.summaryLines.forEach((s, idx) => {
    const isLast = idx === opts.summaryLines.length - 1;
    if (isLast && opts.summaryLines.length > 1) {
      ctx.strokeStyle = '#D6C8A8';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(contentMargin + 24, sy - 6);
      ctx.lineTo(width - contentMargin - 24, sy - 6);
      ctx.stroke();
    }
    ctx.font = font(s.bold ? 35 : 31, s.bold ? '800' : '500');
    ctx.fillStyle = s.color || (s.bold ? '#1B1A18' : '#4E473D');
    ctx.textAlign = 'left';
    ctx.fillText(s.label, contentMargin + 24, sy + 32);
    ctx.textAlign = 'right';
    ctx.fillText(s.value, width - contentMargin - 24, sy + 32);
    sy += 54;
  });
  y += sumH + 26;

  // Footer Banner
  drawRoundRect(ctx, contentMargin, y, contentWidth, footerBannerH, 16, opts.footerBg);
  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'left';
  ctx.font = font(28, '800');
  ctx.fillText(opts.footerTermsTitle, contentMargin + 28, y + 54);
  ctx.font = font(25, '400');
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(opts.footerTermsDesc, contentMargin + 28, y + 96);

  ctx.textAlign = 'right';
  ctx.font = font(23, '700');
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillText(opts.footerRightLabel, width - contentMargin - 28, y + 46);
  ctx.font = font(56, '800');
  ctx.fillStyle = '#FFFFFF';
  ctx.fillText(opts.footerRightValue, width - contentMargin - 28, y + 106);

  ctx.restore();
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24, undefined, '#D5C5A5', 3);
  return canvas;
}

// =====================================================================
// 3. STAFF WAGE STATEMENT (1080px — ReceiptGenerator.kt)
// =====================================================================
function renderStaffStatement(
  p: Extract<ReceiptPayload, { kind: 'STAFF_STATEMENT' }>,
  proprietorFallback: string,
  phoneFallback: string,
  addressFallback: string
): HTMLCanvasElement {
  const width = 1080;
  const cardMargin = 14;
  const contentMargin = 32;
  const contentWidth = width - contentMargin * 2;
  const probe = makeCanvas(width, 200).ctx;

  const prop = (p.proprietorName || proprietorFallback || '').trim();
  const header = measureBronzeHeader(
    probe,
    contentWidth,
    p.shopName,
    prop,
    p.shopAddress ?? addressFallback,
    p.shopPhone ?? phoneFallback,
    false
  );

  const topRibbonH = 18;
  const infoH = 128;
  const sumH = 138;

  const colDateW = Math.floor(contentWidth * 0.20);
  const colDescW = Math.floor(contentWidth * 0.37);
  const colAmtW = Math.floor(contentWidth * 0.21);
  const colBalW = contentWidth - colDateW - colDescW - colAmtW;
  const tableHeaderH = 62;

  const measuredRows = p.rows.map((r) => {
    probe.font = font(29, '600');
    const titleLines = wrapText(probe, r.title, colDescW - 22);
    const subLines = r.subtitle
      ? (() => {
          probe.font = font(24, '400');
          return wrapText(probe, r.subtitle, colDescW - 22);
        })()
      : [];
    const rh = Math.max(
      72,
      18 + titleLines.length * 36 + (subLines.length > 0 ? subLines.length * 29 + 6 : 0) + 18
    );
    return { ...r, titleLines, subLines, rh };
  });
  const tableBodyH = measuredRows.length > 0 ? measuredRows.reduce((s, r) => s + r.rh, 0) : 96;
  const tableTotalH = tableHeaderH + tableBodyH;

  const totalH =
    cardMargin + topRibbonH + header.headerHeight + 24 + infoH + 22 + sumH + 24 + tableTotalH + 40 + 40 + cardMargin;

  const { canvas, ctx } = makeCanvas(width, totalH);
  ctx.fillStyle = '#FCF9F2';
  ctx.fillRect(0, 0, width, canvas.height);

  const cardX = cardMargin;
  const cardY = cardMargin;
  const cardW = width - cardMargin * 2;
  const cardH = canvas.height - cardMargin * 2;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24, '#FFFEFA');

  ctx.save();
  clipRoundRect(ctx, cardX, cardY, cardW, cardH, 24);
  let y = drawBronzeHeader(
    ctx,
    width,
    contentMargin,
    cardMargin,
    header,
    `STAFF WAGE STATEMENT • ${p.periodLabel.toUpperCase()}`,
    'gold'
  );

  // Staff info box
  drawRoundRect(ctx, contentMargin, y, contentWidth, infoH, 14, '#F5F0E3', '#E0D4B8', 2);
  ctx.textAlign = 'left';
  ctx.font = font(32, '800');
  ctx.fillStyle = '#1B1A18';
  ctx.fillText(`STAFF: ${(p.employee.name || '').toUpperCase()}`, contentMargin + 24, y + 52, contentWidth * 0.56);
  ctx.font = font(27, '500');
  ctx.fillStyle = '#4E473D';
  ctx.fillText(`ID: ${p.employee.id ? p.employee.id.slice(0, 6).toUpperCase() : '-'}`, contentMargin + 24, y + 98);

  ctx.textAlign = 'right';
  ctx.font = font(29, '600');
  ctx.fillStyle = '#4E473D';
  ctx.fillText(`ROLE: ${p.employee.role || 'Staff'}`, width - contentMargin - 24, y + 52, contentWidth * 0.36);
  ctx.font = font(25, '400');
  ctx.fillStyle = '#6B6254';
  ctx.fillText(`Date: ${fmtDateTime(Date.now())}`, width - contentMargin - 24, y + 98, contentWidth * 0.55);
  y += infoH + 22;

  // 4-Column Summary Card (#EFE5CF)
  drawRoundRect(ctx, contentMargin, y, contentWidth, sumH, 14, '#EFE5CF', '#D8C7A0', 2);
  const cols = [
    { label: 'EARNED', val: formatPlainAmount(p.totalEarned), color: '#1B1A18' },
    { label: 'PAID', val: formatPlainAmount(p.totalPaid), color: '#2E7D32' },
    { label: 'ADVANCE', val: formatPlainAmount(p.totalAdvance), color: '#C62828' },
    {
      label: p.netBalance >= 0 ? 'WAGE DUE' : 'ADV. DEBT',
      val: formatPlainAmount(Math.abs(p.netBalance)),
      color: p.netBalance > 0 ? '#7A592B' : p.netBalance < 0 ? '#C62828' : '#2E7D32',
    },
  ];
  const cellW = contentWidth / 4;
  ctx.textAlign = 'center';
  cols.forEach((c, i) => {
    const cx = contentMargin + cellW * i + cellW / 2;
    if (i > 0) {
      ctx.strokeStyle = '#D8C7A0';
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(contentMargin + cellW * i, y + 22);
      ctx.lineTo(contentMargin + cellW * i, y + sumH - 22);
      ctx.stroke();
    }
    ctx.font = font(23, '800');
    ctx.fillStyle = '#7A592B';
    ctx.fillText(c.label, cx, y + 48, cellW - 20);
    ctx.font = font(38, '800');
    ctx.fillStyle = c.color;
    ctx.fillText(c.val, cx, y + 102, cellW - 20);
  });
  y += sumH + 24;

  // Table
  drawRoundRect(ctx, contentMargin, y, contentWidth, tableTotalH, 14, '#FFFFFF', '#E0D4B8', 2);
  ctx.save();
  clipRoundRect(ctx, contentMargin, y, contentWidth, tableTotalH, 14);
  ctx.fillStyle = '#8B6B3F';
  ctx.fillRect(contentMargin, y, contentWidth, tableHeaderH);
  ctx.font = font(24, '700');
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('DATE', contentMargin + 18, y + tableHeaderH / 2 + 1);
  ctx.fillText('DETAILS', contentMargin + colDateW + 10, y + tableHeaderH / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText('AMOUNT', contentMargin + colDateW + colDescW + colAmtW - 14, y + tableHeaderH / 2 + 1);
  ctx.fillText('BALANCE', width - contentMargin - 18, y + tableHeaderH / 2 + 1);

  let ty = y + tableHeaderH;
  ctx.textBaseline = 'alphabetic';
  if (measuredRows.length === 0) {
    ctx.font = font(27, '400');
    ctx.fillStyle = '#726B5F';
    ctx.textAlign = 'center';
    ctx.fillText('No transactions recorded in this statement.', width / 2, ty + 56);
  } else {
    measuredRows.forEach((r, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = '#F7F2E8';
        ctx.fillRect(contentMargin, ty, contentWidth, r.rh);
      }
      ctx.textAlign = 'left';
      ctx.font = font(24, '400');
      ctx.fillStyle = '#4E473D';
      ctx.fillText(fmtShortDate(r.date), contentMargin + 18, ty + 42, colDateW - 24);

      ctx.font = font(29, '600');
      ctx.fillStyle = '#1B1A18';
      let ly = ty + 42;
      for (const ln of r.titleLines) {
        ctx.fillText(ln, contentMargin + colDateW + 10, ly);
        ly += 36;
      }
      if (r.subLines.length > 0) {
        ctx.font = font(24, '400');
        ctx.fillStyle = '#6B6254';
        for (const sl of r.subLines) {
          ctx.fillText(sl, contentMargin + colDateW + 10, ly);
          ly += 29;
        }
      }

      const isWork = r.kind === 'WORK';
      ctx.textAlign = 'right';
      ctx.font = font(29, '800');
      ctx.fillStyle = isWork ? '#2E7D32' : '#C62828';
      ctx.fillText(
        `${isWork ? '+' : '-'}${formatPlainAmount(r.amount)}`,
        contentMargin + colDateW + colDescW + colAmtW - 14,
        ty + 42,
        colAmtW - 18
      );

      const balText =
        r.runningBalance > 0
          ? `Due ${formatPlainAmount(r.runningBalance)}`
          : r.runningBalance < 0
          ? `Debt ${formatPlainAmount(Math.abs(r.runningBalance))}`
          : '0';
      ctx.fillStyle = r.runningBalance > 0 ? '#7A592B' : r.runningBalance < 0 ? '#C62828' : '#2E7D32';
      ctx.fillText(balText, width - contentMargin - 18, ty + 42, colBalW - 22);

      ty += r.rh;
      if (idx < measuredRows.length - 1) {
        ctx.strokeStyle = '#E3D9C4';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(contentMargin, ty);
        ctx.lineTo(width - contentMargin, ty);
        ctx.stroke();
      }
    });
  }
  ctx.restore();
  y += tableTotalH + 40;

  ctx.textAlign = 'center';
  ctx.font = font(25, '500');
  ctx.fillStyle = '#8A7E6E';
  ctx.fillText('Generated with Tailor Workspace', width / 2, y + 8);

  ctx.restore();
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24, undefined, '#C5A467', 3);
  return canvas;
}

// =====================================================================
// 4. B2B MATERIAL STATEMENT (1080px — ReceiptGenerator.kt)
// =====================================================================
function renderB2bStatement(p: Extract<ReceiptPayload, { kind: 'B2B_STATEMENT' }>): HTMLCanvasElement {
  const width = 1080;
  const cardMargin = 14;
  const contentMargin = 32;
  const contentWidth = width - contentMargin * 2;
  const topRibbonH = 18;
  const probe = makeCanvas(width, 200).ctx;

  const headerShop = p.isBuyerView ? p.buyerProfile : p.sellerProfile;
  const partner = p.isBuyerView ? p.sellerProfile : p.buyerProfile;
  const rowsWithBal = computeB2bEntriesWithBalance(p.entries);

  const shopTitle = (headerShop.shopName || 'Tailor Workspace').trim();
  const titleSize = fitShopTitleSize(probe, shopTitle, contentWidth - 40, 66, 38);
  const metaParts = [headerShop.proprietorName ? `Prop: ${headerShop.proprietorName}` : '', headerShop.phone || ''].filter(Boolean).join(' • ');
  probe.font = font(27, '400');
  const hAddrLines = headerShop.address ? wrapText(probe, headerShop.address, contentWidth - 40) : [];
  const headerH = 30 + titleSize * 1.15 + (metaParts ? 35 : 0) + hAddrLines.length * 35 + 16 + 52 + 26;

  // Partner box
  const partnerMeta = [partner.proprietorName ? `Prop: ${partner.proprietorName}` : '', partner.phone || ''].filter(Boolean).join(' • ');
  probe.font = font(27, '400');
  const pAddrLines = partner.address ? wrapText(probe, partner.address, contentWidth - 300) : [];
  const partnerH = 26 + 28 + 44 + (partnerMeta ? 34 : 0) + pAddrLines.length * 34 + 26;

  // Summary strip
  const sumH = 134;

  // Table
  const colDateW = Math.floor(contentWidth * 0.17);
  const colDescW = Math.floor(contentWidth * 0.37);
  const colBillW = Math.floor(contentWidth * 0.155);
  const colPaidW = Math.floor(contentWidth * 0.145);
  const colBalW = contentWidth - colDateW - colDescW - colBillW - colPaidW;
  const tableHeaderH = 60;

  const measuredRows = rowsWithBal.map(({ entry: e, runningBalance }) => {
    const isPay = e.entryType === 'PAYMENT';
    const summary = getB2bSummaryText(e) || (isPay ? 'Cash Payment' : 'Supply Entry');
    probe.font = font(27, '600');
    const titleLines = wrapText(probe, summary, colDescW - 20);
    const noteStr = e.note && !summary.includes(e.note) ? `Note: ${e.note}` : '';
    const subLines = noteStr
      ? (() => {
          probe.font = font(22, '400');
          return wrapText(probe, noteStr, colDescW - 20);
        })()
      : [];
    const rh = Math.max(
      68,
      18 + titleLines.length * 34 + (subLines.length > 0 ? subLines.length * 27 + 6 : 0) + 16
    );
    return { e, runningBalance, isPay, titleLines, subLines, rh };
  });
  const tableBodyH = measuredRows.length > 0 ? measuredRows.reduce((s, r) => s + r.rh, 0) : 96;
  const tableTotalH = tableHeaderH + tableBodyH;

  const totalH =
    cardMargin + topRibbonH + headerH + 24 + partnerH + 22 + sumH + 24 + tableTotalH + 40 + 40 + cardMargin;

  const { canvas, ctx } = makeCanvas(width, totalH);
  ctx.fillStyle = '#F4F7F6';
  ctx.fillRect(0, 0, width, canvas.height);

  const cardX = cardMargin;
  const cardY = cardMargin;
  const cardW = width - cardMargin * 2;
  const cardH = canvas.height - cardMargin * 2;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24, '#FFFFFF');

  ctx.save();
  clipRoundRect(ctx, cardX, cardY, cardW, cardH, 24);
  ctx.fillStyle = '#F1F7F6';
  ctx.fillRect(cardX, cardY, cardW, topRibbonH + headerH);
  ctx.fillStyle = '#00695C';
  ctx.fillRect(cardX, cardY, cardW, topRibbonH);

  let y = cardY + topRibbonH + 30;
  ctx.textAlign = 'center';
  ctx.font = font(titleSize, '700', true);
  ctx.fillStyle = '#00695C';
  ctx.fillText(shopTitle, width / 2, y + titleSize * 0.85);
  y += titleSize * 1.15;

  if (metaParts) {
    ctx.font = font(27, '400');
    ctx.fillStyle = '#4E5B59';
    ctx.fillText(metaParts, width / 2, y + 25, contentWidth - 40);
    y += 35;
  }
  if (hAddrLines.length > 0) {
    ctx.font = font(27, '400');
    ctx.fillStyle = '#4E5B59';
    for (const ln of hAddrLines) {
      ctx.fillText(ln, width / 2, y + 25);
      y += 35;
    }
  }
  y += 16;
  drawPill(
    ctx,
    `B2B MATERIAL STATEMENT  •  ${p.periodLabel.toUpperCase()}`,
    width / 2,
    y,
    font(25, '800'),
    '#E6F2F0',
    '#BFD8D4',
    '#00695C',
    32,
    52,
    2
  );
  y += 52 + 26;

  ctx.strokeStyle = '#DCE8E6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentMargin, y);
  ctx.lineTo(width - contentMargin, y);
  ctx.stroke();
  y += 24;

  // Partner Info Box
  drawRoundRect(ctx, contentMargin, y, contentWidth, partnerH, 14, '#F8FBFA', '#BFD8D4', 2);
  ctx.textAlign = 'left';
  ctx.font = font(22, '800');
  ctx.fillStyle = '#00695C';
  ctx.fillText(p.isBuyerView ? 'SUPPLIER SHOP' : 'B2B PARTNER / BUYER SHOP', contentMargin + 24, y + 38);
  ctx.font = font(34, '800');
  ctx.fillStyle = '#18201F';
  ctx.fillText(partner.shopName || 'Partner Shop', contentMargin + 24, y + 80, contentWidth - 280);
  let py = y + 116;
  if (partnerMeta) {
    ctx.font = font(27, '400');
    ctx.fillStyle = '#4E5B59';
    ctx.fillText(partnerMeta, contentMargin + 24, py, contentWidth - 48);
    py += 34;
  }
  for (const ln of pAddrLines) {
    ctx.font = font(27, '400');
    ctx.fillStyle = '#4E5B59';
    ctx.fillText(ln, contentMargin + 24, py);
    py += 34;
  }
  ctx.textAlign = 'right';
  ctx.font = font(24, '400');
  ctx.fillStyle = '#60706E';
  ctx.fillText(`Issued: ${fmtDateTime(Date.now())}`, width - contentMargin - 24, y + 42, contentWidth * 0.42);
  ctx.font = font(24, '700');
  ctx.fillStyle = '#00695C';
  ctx.fillText(`${p.entries.length} records`, width - contentMargin - 24, y + 78);
  y += partnerH + 22;

  // 3-Column Summary Strip
  const boxGap = 16;
  const boxW = (contentWidth - boxGap * 2) / 3;
  const summaries = [
    {
      label: p.isBuyerView ? 'PURCHASED' : 'TOTAL SUPPLIED',
      val: formatPlainAmount(p.totalSupplied),
      bg: 'rgba(122,89,43,0.08)',
      border: 'rgba(122,89,43,0.32)',
      color: '#7A592B',
    },
    {
      label: 'TOTAL PAID',
      val: formatPlainAmount(p.totalPaid),
      bg: 'rgba(0,105,92,0.08)',
      border: 'rgba(0,105,92,0.32)',
      color: '#00695C',
    },
    {
      label: p.isBuyerView ? 'TO PAY' : 'BALANCE DUE',
      val: p.balanceDue > 0 ? formatPlainAmount(p.balanceDue) : 'Settled',
      bg: p.balanceDue > 0 ? 'rgba(178,106,0,0.09)' : 'rgba(0,105,92,0.08)',
      border: p.balanceDue > 0 ? 'rgba(178,106,0,0.35)' : 'rgba(0,105,92,0.32)',
      color: p.balanceDue > 0 ? '#B26A00' : '#00695C',
    },
  ];
  ctx.textAlign = 'center';
  summaries.forEach((s, i) => {
    const bx = contentMargin + (boxW + boxGap) * i;
    drawRoundRect(ctx, bx, y, boxW, sumH, 14, s.bg, s.border, 2);
    ctx.font = font(22, '800');
    ctx.fillStyle = '#60706E';
    ctx.fillText(s.label, bx + boxW / 2, y + 46, boxW - 24);
    ctx.font = font(42, '800');
    ctx.fillStyle = s.color;
    ctx.fillText(s.val, bx + boxW / 2, y + 100, boxW - 24);
  });
  y += sumH + 24;

  // Table
  drawRoundRect(ctx, contentMargin, y, contentWidth, tableTotalH, 14, '#FFFFFF', '#BFD8D4', 2);
  ctx.save();
  clipRoundRect(ctx, contentMargin, y, contentWidth, tableTotalH, 14);
  ctx.fillStyle = '#00695C';
  ctx.fillRect(contentMargin, y, contentWidth, tableHeaderH);
  ctx.font = font(23, '700');
  ctx.fillStyle = '#FFFFFF';
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillText('DATE', contentMargin + 16, y + tableHeaderH / 2 + 1);
  ctx.fillText('ITEMS / PAYMENT', contentMargin + colDateW + 8, y + tableHeaderH / 2 + 1);
  ctx.textAlign = 'right';
  ctx.fillText('BILL', contentMargin + colDateW + colDescW + colBillW - 12, y + tableHeaderH / 2 + 1);
  ctx.fillText('PAID', contentMargin + colDateW + colDescW + colBillW + colPaidW - 12, y + tableHeaderH / 2 + 1);
  ctx.fillText('BAL', width - contentMargin - 16, y + tableHeaderH / 2 + 1);

  let ty = y + tableHeaderH;
  ctx.textBaseline = 'alphabetic';
  if (measuredRows.length === 0) {
    ctx.font = font(26, '400');
    ctx.fillStyle = '#60706E';
    ctx.textAlign = 'center';
    ctx.fillText('No B2B entries found for this period.', width / 2, ty + 56);
  } else {
    measuredRows.forEach((r, idx) => {
      if (idx % 2 === 1) {
        ctx.fillStyle = '#FAFDFC';
        ctx.fillRect(contentMargin, ty, contentWidth, r.rh);
      }
      ctx.textAlign = 'left';
      ctx.font = font(23, '400');
      ctx.fillStyle = '#60706E';
      ctx.fillText(fmtShortDate(r.e.createdAt), contentMargin + 16, ty + 40, colDateW - 22);

      ctx.font = font(27, '600');
      ctx.fillStyle = '#18201F';
      let ly = ty + 40;
      for (const ln of r.titleLines) {
        ctx.fillText(ln, contentMargin + colDateW + 8, ly);
        ly += 34;
      }
      if (r.subLines.length > 0) {
        ctx.font = font(22, '400');
        ctx.fillStyle = '#60706E';
        for (const sl of r.subLines) {
          ctx.fillText(sl, contentMargin + colDateW + 8, ly);
          ly += 27;
        }
      }

      ctx.textAlign = 'right';
      ctx.font = font(26, '500');
      ctx.fillStyle = '#18201F';
      ctx.fillText(
        r.isPay ? '—' : formatPlainAmount(r.e.totalAmount),
        contentMargin + colDateW + colDescW + colBillW - 12,
        ty + 40,
        colBillW - 16
      );

      ctx.font = font(26, '700');
      ctx.fillStyle = r.e.paidAmount > 0 ? '#00695C' : '#90A09E';
      ctx.fillText(
        formatPlainAmount(r.e.paidAmount),
        contentMargin + colDateW + colDescW + colBillW + colPaidW - 12,
        ty + 40,
        colPaidW - 16
      );

      ctx.fillStyle = r.runningBalance > 0 ? '#B26A00' : r.runningBalance < 0 ? '#C62828' : '#00695C';
      ctx.fillText(
        r.runningBalance === 0 ? '0' : formatPlainAmount(r.runningBalance),
        width - contentMargin - 16,
        ty + 40,
        colBalW - 20
      );

      ty += r.rh;
      if (idx < measuredRows.length - 1) {
        ctx.strokeStyle = '#E3ECEA';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(contentMargin, ty);
        ctx.lineTo(width - contentMargin, ty);
        ctx.stroke();
      }
    });
  }
  ctx.restore();
  y += tableTotalH + 40;

  ctx.textAlign = 'center';
  ctx.font = font(25, '500');
  ctx.fillStyle = '#60706E';
  ctx.fillText('Generated with Tailor Workspace • B2B Material Ledger', width / 2, y + 8);

  ctx.restore();
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 24, undefined, '#BFD8D4', 3);
  return canvas;
}

// =====================================================================
// 5. B2B SINGLE ORDER / PAYMENT RECEIPT (880px — ReceiptGenerator.kt)
// =====================================================================
function renderB2bSingle(p: Extract<ReceiptPayload, { kind: 'B2B_SINGLE' }>): HTMLCanvasElement {
  const width = 960;
  const cardMargin = 14;
  const contentMargin = 32;
  const contentWidth = width - contentMargin * 2;
  const topRibbonH = 16;
  const probe = makeCanvas(width, 200).ctx;

  const entry = p.entry;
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
  const badgeTone =
    entry.paymentStatus === 'FULL' || entry.paymentStatus === 'PAYMENT'
      ? { bg: '#E6F2F0', border: '#BFD8D4', text: '#00695C' }
      : entry.paymentStatus === 'PARTIAL'
      ? { bg: '#FFF3DC', border: '#E6B86A', text: '#B26A00' }
      : { bg: '#FEEBEE', border: '#EF9A9A', text: '#C62828' };

  const shopName = (p.sellerProfile.shopName || entry.sellerName || 'Tailor Workspace').trim();
  const titleSize = fitShopTitleSize(probe, shopName, contentWidth - 24, 62, 36);
  const sellerMeta = [p.sellerProfile.proprietorName ? `Prop: ${p.sellerProfile.proprietorName}` : '', p.sellerProfile.phone || ''].filter(Boolean).join(' • ');
  probe.font = font(26, '400');
  const sAddrLines = p.sellerProfile.address ? wrapText(probe, p.sellerProfile.address, contentWidth - 36) : [];
  const headerH = 26 + titleSize * 1.15 + (sellerMeta ? 34 : 0) + sAddrLines.length * 34 + 16 + 50 + 24;

  const buyerMeta = [p.buyerProfile.proprietorName ? `Prop: ${p.buyerProfile.proprietorName}` : '', p.buyerProfile.phone || ''].filter(Boolean).join(' • ');
  probe.font = font(26, '400');
  const bAddrLines = p.buyerProfile.address ? wrapText(probe, p.buyerProfile.address, contentWidth - 280) : [];
  const partnerH = 26 + 26 + 42 + (buyerMeta ? 33 : 0) + bAddrLines.length * 33 + 24;

  const items = entry.items || [];
  const tableHeaderH = 58;
  const colItemW = Math.floor(contentWidth * 0.43);
  const colQtyW = Math.floor(contentWidth * 0.15);
  const colRateW = Math.floor(contentWidth * 0.20);
  const colAmtW = contentWidth - colItemW - colQtyW - colRateW;
  const measuredItems = items.map((line) => {
    probe.font = font(28, '500');
    const lines = wrapText(probe, line.name, colItemW - 22);
    return { line, lines, rh: Math.max(64, 16 + lines.length * 35 + 14) };
  });
  const bodyH = isPayment
    ? 166
    : tableHeaderH + (measuredItems.reduce((s, r) => s + r.rh, 0) || 72) + 20 + 122;
  const stripH = 64;
  probe.font = font(25, '400');
  const noteLines = entry.note ? wrapText(probe, `Note: ${entry.note}`, contentWidth - 16) : [];
  const noteH = noteLines.length > 0 ? noteLines.length * 32 + 18 : 0;

  const totalH =
    cardMargin + topRibbonH + headerH + 22 + partnerH + 20 + bodyH + 20 + stripH + noteH + 34 + 36 + cardMargin;

  const { canvas, ctx } = makeCanvas(width, totalH);
  ctx.fillStyle = '#F4F7F6';
  ctx.fillRect(0, 0, width, canvas.height);

  const cardX = cardMargin;
  const cardY = cardMargin;
  const cardW = width - cardMargin * 2;
  const cardH = canvas.height - cardMargin * 2;
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 22, '#FFFFFF');

  ctx.save();
  clipRoundRect(ctx, cardX, cardY, cardW, cardH, 22);
  ctx.fillStyle = '#F1F7F6';
  ctx.fillRect(cardX, cardY, cardW, topRibbonH + headerH);
  ctx.fillStyle = '#00695C';
  ctx.fillRect(cardX, cardY, cardW, topRibbonH);

  let y = cardY + topRibbonH + 26;
  ctx.textAlign = 'center';
  ctx.font = font(titleSize, '700', true);
  ctx.fillStyle = '#00695C';
  ctx.fillText(shopName, width / 2, y + titleSize * 0.85);
  y += titleSize * 1.15;
  if (sellerMeta) {
    ctx.font = font(26, '400');
    ctx.fillStyle = '#4E5B59';
    ctx.fillText(sellerMeta, width / 2, y + 24, contentWidth - 36);
    y += 34;
  }
  for (const ln of sAddrLines) {
    ctx.font = font(26, '400');
    ctx.fillStyle = '#4E5B59';
    ctx.fillText(ln, width / 2, y + 24);
    y += 34;
  }
  y += 16;
  drawPill(
    ctx,
    `${isPayment ? 'B2B PAYMENT RECEIPT' : 'B2B SUPPLY RECEIPT'}  •  ${statusLabel}`,
    width / 2,
    y,
    font(24, '800'),
    badgeTone.bg,
    badgeTone.border,
    badgeTone.text,
    30,
    50,
    2
  );
  y += 50 + 24;

  ctx.strokeStyle = '#DCE8E6';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(contentMargin, y);
  ctx.lineTo(width - contentMargin, y);
  ctx.stroke();
  y += 22;

  // Buyer Box
  drawRoundRect(ctx, contentMargin, y, contentWidth, partnerH, 12, '#F8FBFA', '#BFD8D4', 2);
  ctx.textAlign = 'left';
  ctx.font = font(22, '800');
  ctx.fillStyle = '#00695C';
  ctx.fillText('B2B PARTNER / BUYER', contentMargin + 22, y + 38);
  ctx.font = font(32, '800');
  ctx.fillStyle = '#18201F';
  ctx.fillText(p.buyerProfile.shopName || entry.buyerName || 'Partner Shop', contentMargin + 22, y + 78, contentWidth - 280);
  let by = y + 112;
  if (buyerMeta) {
    ctx.font = font(26, '400');
    ctx.fillStyle = '#4E5B59';
    ctx.fillText(buyerMeta, contentMargin + 22, by, contentWidth - 44);
    by += 33;
  }
  for (const ln of bAddrLines) {
    ctx.font = font(26, '400');
    ctx.fillStyle = '#4E5B59';
    ctx.fillText(ln, contentMargin + 22, by);
    by += 33;
  }
  ctx.textAlign = 'right';
  ctx.font = font(24, '500');
  ctx.fillStyle = '#60706E';
  ctx.fillText(`Date: ${fmtFullDate(entry.createdAt)}`, width - contentMargin - 22, y + 42, contentWidth * 0.42);
  y += partnerH + 20;

  if (isPayment) {
    drawRoundRect(ctx, contentMargin, y, contentWidth, 166, 14, '#E6F2F0', '#BFD8D4', 2);
    ctx.textAlign = 'center';
    ctx.font = font(26, '800');
    ctx.fillStyle = '#00695C';
    ctx.fillText('CASH PAYMENT RECEIVED', width / 2, y + 52);
    ctx.font = font(66, '800', true);
    ctx.fillText(formatPlainAmount(entry.paidAmount), width / 2, y + 124, contentWidth - 48);
    y += 166 + 20;
  } else {
    const tblH = tableHeaderH + (measuredItems.reduce((s, r) => s + r.rh, 0) || 72);
    drawRoundRect(ctx, contentMargin, y, contentWidth, tblH, 12, '#FFFFFF', '#BFD8D4', 2);
    ctx.save();
    clipRoundRect(ctx, contentMargin, y, contentWidth, tblH, 12);
    ctx.fillStyle = '#00695C';
    ctx.fillRect(contentMargin, y, contentWidth, tableHeaderH);
    ctx.font = font(24, '700');
    ctx.fillStyle = '#FFFFFF';
    ctx.textBaseline = 'middle';
    ctx.textAlign = 'left';
    ctx.fillText('ITEM', contentMargin + 18, y + tableHeaderH / 2 + 1);
    ctx.textAlign = 'right';
    ctx.fillText('QTY', contentMargin + colItemW + colQtyW - 12, y + tableHeaderH / 2 + 1);
    ctx.fillText('RATE', contentMargin + colItemW + colQtyW + colRateW - 12, y + tableHeaderH / 2 + 1);
    ctx.fillText('AMOUNT', width - contentMargin - 18, y + tableHeaderH / 2 + 1);

    let ty = y + tableHeaderH;
    ctx.textBaseline = 'alphabetic';
    measuredItems.forEach((m, i) => {
      if (i % 2 === 1) {
        ctx.fillStyle = '#FAFDFC';
        ctx.fillRect(contentMargin, ty, contentWidth, m.rh);
      }
      ctx.textAlign = 'left';
      ctx.font = font(28, '500');
      ctx.fillStyle = '#18201F';
      let iy = ty + 40;
      for (const ln of m.lines) {
        ctx.fillText(ln, contentMargin + 18, iy);
        iy += 35;
      }
      ctx.textAlign = 'right';
      ctx.fillText(formatPlainQty(m.line.quantity), contentMargin + colItemW + colQtyW - 12, ty + 40, colQtyW - 16);
      ctx.fillText(formatPlainAmount(m.line.unitPrice), contentMargin + colItemW + colQtyW + colRateW - 12, ty + 40, colRateW - 16);
      ctx.font = font(28, '700');
      ctx.fillText(formatPlainAmount(m.line.total), width - contentMargin - 18, ty + 40, colAmtW - 22);

      ty += m.rh;
      if (i < measuredItems.length - 1) {
        ctx.strokeStyle = '#E3ECEA';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(contentMargin, ty);
        ctx.lineTo(width - contentMargin, ty);
        ctx.stroke();
      }
    });
    ctx.restore();
    y += tblH + 20;

    const gap = 14;
    const bw = (contentWidth - gap * 2) / 3;
    const cards = [
      { label: 'ORDER TOTAL', val: formatPlainAmount(entry.totalAmount), bg: 'rgba(122,89,43,0.08)', border: 'rgba(122,89,43,0.32)', color: '#7A592B' },
      { label: 'PAID', val: formatPlainAmount(entry.paidAmount), bg: 'rgba(0,105,92,0.08)', border: 'rgba(0,105,92,0.32)', color: '#00695C' },
      {
        label: 'ORDER DUE',
        val: due > 0 ? formatPlainAmount(due) : '0',
        bg: due > 0 ? 'rgba(178,106,0,0.09)' : 'rgba(0,105,92,0.08)',
        border: due > 0 ? 'rgba(178,106,0,0.35)' : 'rgba(0,105,92,0.32)',
        color: due > 0 ? '#B26A00' : '#00695C',
      },
    ];
    ctx.textAlign = 'center';
    cards.forEach((c, i) => {
      const bx = contentMargin + (bw + gap) * i;
      drawRoundRect(ctx, bx, y, bw, 122, 12, c.bg, c.border, 2);
      ctx.font = font(22, '800');
      ctx.fillStyle = '#60706E';
      ctx.fillText(c.label, bx + bw / 2, y + 42, bw - 20);
      ctx.font = font(38, '800');
      ctx.fillStyle = c.color;
      ctx.fillText(c.val, bx + bw / 2, y + 92, bw - 20);
    });
    y += 122 + 20;
  }

  // Added by / Entry Bal strip
  drawRoundRect(ctx, contentMargin, y, contentWidth, stripH, 10, '#F1F6F5');
  ctx.font = font(25, '500');
  ctx.fillStyle = '#60706E';
  ctx.textAlign = 'left';
  ctx.fillText(entry.createdByName ? `Added by: ${entry.createdByName}` : 'B2B Account Record', contentMargin + 20, y + 40, contentWidth * 0.56);
  ctx.textAlign = 'right';
  ctx.font = font(25, '800');
  ctx.fillStyle = due > 0 ? '#B26A00' : '#00695C';
  ctx.fillText(`Entry Bal: ${due > 0 ? formatPlainAmount(due) : '0'}`, width - contentMargin - 20, y + 40, contentWidth * 0.40);
  y += stripH;

  if (noteLines.length > 0) {
    y += 18;
    ctx.textAlign = 'left';
    ctx.font = font(25, '400');
    ctx.fillStyle = '#4E5B59';
    for (const ln of noteLines) {
      ctx.fillText(ln, contentMargin + 8, y + 24);
      y += 32;
    }
  }

  y += 34;
  ctx.textAlign = 'center';
  ctx.font = font(24, '500');
  ctx.fillStyle = '#60706E';
  ctx.fillText('Tailor Workspace • B2B Receipt', width / 2, y + 6);

  ctx.restore();
  drawRoundRect(ctx, cardX, cardY, cardW, cardH, 22, undefined, '#BFD8D4', 3);
  return canvas;
}

// =====================================================================
// Public Entry Point
// =====================================================================
export async function renderReceiptToCanvas(
  payload: ReceiptPayload,
  fallbacks: { proprietorName: string; phone: string; address: string }
): Promise<HTMLCanvasElement> {
  if (typeof document !== 'undefined' && document.fonts?.ready) {
    await document.fonts.ready.catch(() => undefined);
  }

  switch (payload.kind) {
    case 'SIZING_TICKET':
      return renderSizingTicket(payload, fallbacks.proprietorName);

    case 'SINGLE_ORDER': {
      const ref = `ORD-${payload.order.id.slice(0, 6).toUpperCase()}`;
      const lineTot = payload.order.price * payload.order.quantity;
      const paid = Math.max(0, payload.paidAmount ?? (payload.order.isCompleted ? lineTot : 0));
      const due = Math.max(0, lineTot - paid);
      const isPaid = due <= 0;
      return renderBronzeLedgerReceipt({
        shopName: payload.shopName,
        shopPhone: payload.shopPhone,
        shopAddress: payload.shopAddress,
        proprietorName: payload.proprietorName || fallbacks.proprietorName,
        badgeTitle: 'ORDER RECEIPT',
        billedHeader: 'BILLED TO',
        customerName: payload.customer.name,
        customerPhone: payload.customer.phone || '',
        customerAddress: payload.customer.address || '',
        infoHeader: 'ORDER INFO',
        refText: ref,
        dateText: fmtDateTime(payload.order.orderDate),
        statusText: isPaid ? 'ALL PAID' : 'PENDING DUE',
        statusIsGood: isPaid,
        rows: [
          {
            title: payload.order.itemName || 'Order Item',
            qty: String(payload.order.quantity),
            price: formatFixed2(payload.order.price),
            total: formatFixed2(lineTot),
          },
        ],
        emptyText: 'No items in order.',
        summaryLines: [
          { label: 'Order Total:', value: formatFixed2(lineTot) },
          { label: 'Amount Paid:', value: `-${formatFixed2(paid)}`, color: '#15803D' },
          { label: 'Remaining Due:', value: formatFixed2(due), bold: true },
        ],
        footerBg: isPaid ? '#1D6F51' : '#7A592B',
        footerTermsTitle: 'ORDER TERMS',
        footerTermsDesc: 'Official bespoke tailoring order receipt.',
        footerRightLabel: isPaid ? 'STATUS' : 'TOTAL DUE',
        footerRightValue: isPaid ? 'PAID' : formatFixed2(due),
      });
    }

    case 'SINGLE_PAYMENT': {
      const ref = `PAY-${payload.payment.id.slice(0, 6).toUpperCase()}`;
      return renderBronzeLedgerReceipt({
        shopName: payload.shopName,
        shopPhone: payload.shopPhone,
        shopAddress: payload.shopAddress,
        proprietorName: payload.proprietorName || fallbacks.proprietorName,
        badgeTitle: 'PAYMENT RECEIPT',
        badgeTone: 'green',
        billedHeader: 'RECEIVED FROM',
        customerName: payload.customer.name,
        customerPhone: payload.customer.phone || '',
        customerAddress: payload.customer.address || '',
        infoHeader: 'PAYMENT INFO',
        refText: ref,
        dateText: fmtDateTime(payload.payment.paymentDate),
        statusText: 'RECEIVED',
        statusIsGood: true,
        rows: [],
        emptyText: '',
        highlightBox: {
          label: 'AMOUNT RECEIVED',
          amount: formatFixed2(payload.payment.amountPaid),
          note: payload.payment.note,
        },
        summaryLines: [
          { label: 'Remaining Account Balance:', value: formatFixed2(Math.max(0, payload.remainingDebt)), bold: true },
        ],
        footerBg: '#1D6F51',
        footerTermsTitle: 'PAYMENT CONFIRMATION',
        footerTermsDesc: 'Thank you for your payment. Official receipt record.',
        footerRightLabel: 'CREDITED',
        footerRightValue: formatFixed2(payload.payment.amountPaid),
      });
    }

    case 'CUSTOMER_STATEMENT': {
      const due = Math.max(0, payload.pendingDebt);
      const isDebt = due > 0;
      const netSelected = payload.totalBills - payload.totalPaid;
      const rows = [
        ...payload.orders.map((o) => ({
          title: o.itemName || 'Order Item',
          sub: fmtShortDate(o.orderDate),
          qty: String(o.quantity),
          price: formatFixed2(o.price),
          total: formatFixed2(o.price * o.quantity),
        })),
        ...payload.payments.map((pay) => ({
          title: pay.note?.trim() ? `Credit: ${pay.note}` : 'Payment Credit',
          sub: fmtShortDate(pay.paymentDate),
          qty: '1',
          price: `-${formatFixed2(pay.amountPaid)}`,
          total: `-${formatFixed2(pay.amountPaid)}`,
          isCredit: true,
        })),
      ];
      return renderBronzeLedgerReceipt({
        shopName: payload.shopName,
        shopPhone: payload.shopPhone,
        shopAddress: payload.shopAddress,
        proprietorName: payload.proprietorName || fallbacks.proprietorName,
        badgeTitle: 'LEDGER & BILLING STATEMENT',
        billedHeader: 'BILLED TO',
        customerName: payload.customer.name,
        customerPhone: payload.customer.phone || '',
        customerAddress: payload.customer.address || '',
        infoHeader: 'STATEMENT INFO',
        refText: payload.txRef,
        dateText: fmtFullDate(Date.now()),
        periodText: payload.periodLabel,
        statusText: isDebt ? 'DEBT OUTSTANDING' : 'ALL PAID',
        statusIsGood: !isDebt,
        rows,
        emptyText: 'No ledger records in selected range.',
        summaryLines: [
          { label: 'Selected Period Charges Total:', value: formatFixed2(payload.totalBills) },
          { label: 'Selected Period Credits Applied:', value: `-${formatFixed2(payload.totalPaid)}`, color: '#15803D' },
          { label: 'Selected Period Net Balance Due:', value: formatFixed2(netSelected), bold: true },
        ],
        footerBg: '#7A592B',
        footerTermsTitle: 'LEDGER SUMMARY TERMS',
        footerTermsDesc: 'Official transaction balance record ledger statement.',
        footerRightLabel: 'TOTAL DUE',
        footerRightValue: formatFixed2(due),
      });
    }

    case 'STAFF_STATEMENT':
      return renderStaffStatement(payload, fallbacks.proprietorName, fallbacks.phone, fallbacks.address);

    case 'B2B_STATEMENT':
      return renderB2bStatement(payload);

    case 'B2B_SINGLE':
      return renderB2bSingle(payload);
  }
}

export function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Could not generate receipt PNG'));
    }, 'image/png');
  });
}
