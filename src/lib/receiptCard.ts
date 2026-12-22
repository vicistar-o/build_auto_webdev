import type { ProjectSessionDTO, ProjectType, PublicPlatformConfig } from '../types';
import { formatMoney } from './stage4Pricing';

export interface GeneratedReceiptPng {
  blob: Blob;
  dataUrl: string;
  filename: string;
}

function formatProjectTypeLabel(projectType: ProjectType): string {
  switch (projectType) {
    case 'mobile_app':
      return 'Mobile App';
    case 'website':
      return 'Web Platform';
    case 'both':
      return 'Web + Mobile App';
    default:
      return 'Custom Software';
  }
}

function resolveDisplayAmount(session: ProjectSessionDTO, config: PublicPlatformConfig): {
  currency: string;
  amount: number;
  formatted: string;
} {
  const currency = (session.paymentCurrency || 'NGN').trim().toUpperCase();
  const amount =
    session.paymentAmount > 0 ? session.paymentAmount : session.amountNgn || config.commitmentFee;
  return {
    currency,
    amount,
    formatted: formatMoney(amount, currency),
  };
}

function resolveProjectTitle(session: ProjectSessionDTO): string {
  return (
    session.projectTitle?.trim() ||
    session.extractedSpec?.businessName?.trim() ||
    session.extractedSpec?.projectTitle?.trim() ||
    'Custom Software System'
  );
}

function resolveReceiptOrigin(): string {
  if (typeof window !== 'undefined' && window.location?.origin) {
    return window.location.origin;
  }
  return 'https://build.aliax.xyz';
}

function formatReceiptDate(session: ProjectSessionDTO): string {
  const raw = session.paidAt || session.updatedAt || session.createdAt;
  const parsed = raw ? new Date(raw) : new Date();
  const safeDate = Number.isNaN(parsed.getTime()) ? new Date() : parsed;
  return safeDate.toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function isAuditNdaSession(
  session: Pick<ProjectSessionDTO, 'extractedSpec' | 'previewHtml'>
): boolean {
  return (
    session.extractedSpec?.scopingTrack === 'audit_nda' ||
    Boolean(session.previewHtml && session.previewHtml.includes('ALIAX_AUDIT_BRIEF'))
  );
}

export function buildPaidWhatsAppReceiptText(
  session: ProjectSessionDTO,
  config: PublicPlatformConfig
): string {
  const isAuditTrack = isAuditNdaSession(session);
  const { formatted } = resolveDisplayAmount(session, config);
  const projectTitle = resolveProjectTitle(session);
  const projectTypeLabel = formatProjectTypeLabel(session.projectType);
  const statusLabel =
    session.paymentStatus === 'paid'
      ? 'PAID · CREDITED TO MAIN PROJECT'
      : 'TRANSFER RECEIPT SUBMITTED';
  const leadFirstName = (config.leadEngineerName || 'Engineering').trim().split(/\s+/)[0];
  const origin = resolveReceiptOrigin();
  const kickoffUrl = `${origin}/project/${session.slug}`;
  const owner = session.ownerName?.trim() || 'Confirmed Client';

  const lines: string[] = [
    `*OFFICIAL PAYMENT RECEIPT — ALIAX SERVICES (CAC ${config.cacNumber})*`,
    '',
    `Status: ${statusLabel}`,
    `Ref: #${session.referenceCode}`,
    `Amount Paid: ${formatted}`,
    `Registered Owner: ${owner}`,
    `Project Name: ${projectTitle}`,
    `Project Type: ${projectTypeLabel}`,
  ];

  if (session.launchTimeline?.trim()) {
    lines.push(`${isAuditTrack ? 'Start Timeline' : 'Launch Timeline'}: ${session.launchTimeline.trim()}`);
  }
  if (session.budgetRange?.trim()) {
    lines.push(`Project Budget: ${session.budgetRange.trim()}`);
  }

  lines.push(
    `${isAuditTrack ? 'Project Room' : 'Kickoff Room'}: ${kickoffUrl}`,
    '',
    isAuditTrack
      ? `Hello ${leadFirstName}, my setup deposit is confirmed and I am ready to receive my written confidentiality agreement (NDA) and review my project with my Senior Engineer.`
      : `Hello ${leadFirstName}, my setup deposit is confirmed and I am ready to review my clickable sample preview with my Senior Engineer.`
  );

  return lines.join('\n');
}

export function buildPaidWhatsAppUrl(
  session: ProjectSessionDTO,
  config: PublicPlatformConfig
): string {
  const cleanedDigits = (config.adminWhatsapp || '').replace(/\D/g, '');
  const text = buildPaidWhatsAppReceiptText(session, config);
  return `https://wa.me/${cleanedDigits}?text=${encodeURIComponent(text)}`;
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function truncateText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string {
  const clean = (text || '').trim();
  if (!clean) return '-';
  if (ctx.measureText(clean).width <= maxWidth) return clean;
  let clipped = clean;
  while (clipped.length > 1 && ctx.measureText(`${clipped}...`).width > maxWidth) {
    clipped = clipped.slice(0, -1);
  }
  return `${clipped}...`;
}

export async function generateReceiptPng(
  session: ProjectSessionDTO,
  config: PublicPlatformConfig
): Promise<GeneratedReceiptPng> {
  const width = 960;
  const height = 1160;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    throw new Error('Unable to initialize canvas 2D context for receipt');
  }

  const { formatted } = resolveDisplayAmount(session, config);
  const projectTitle = resolveProjectTitle(session);
  const projectTypeLabel = formatProjectTypeLabel(session.projectType);
  const receiptDate = formatReceiptDate(session);
  const isPaid = session.paymentStatus === 'paid';
  const filename = `aliax-receipt-${session.referenceCode}.png`;

  // Background canvas
  const bgGrad = ctx.createLinearGradient(0, 0, 0, height);
  bgGrad.addColorStop(0, '#f4faf6');
  bgGrad.addColorStop(1, '#ffffff');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, width, height);

  // Outer receipt shell
  const cardX = 48;
  const cardY = 44;
  const cardW = width - 96;
  const cardH = height - 88;

  ctx.save();
  ctx.shadowColor = 'rgba(5, 38, 23, 0.10)';
  ctx.shadowBlur = 32;
  ctx.shadowOffsetY = 12;
  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.restore();

  drawRoundedRectPath(ctx, cardX, cardY, cardW, cardH, 32);
  ctx.strokeStyle = 'rgba(5, 38, 23, 0.12)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Forest #052617 Header Band
  const headerH = 196;
  ctx.save();
  drawRoundedRectPath(ctx, cardX, cardY, cardW, headerH, 32);
  ctx.clip();
  ctx.fillStyle = '#052617';
  ctx.fillRect(cardX, cardY, cardW, headerH);
  // Square off bottom corners of header
  ctx.fillRect(cardX, cardY + headerH - 32, cardW, 32);
  ctx.restore();

  // Emerald geometric AX emblem
  const emblemX = cardX + 42;
  const emblemY = cardY + 52;
  const emblemSize = 76;
  drawRoundedRectPath(ctx, emblemX, emblemY, emblemSize, emblemSize, 20);
  ctx.fillStyle = '#00c46a';
  ctx.fill();

  ctx.fillStyle = '#052617';
  ctx.font = '800 32px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('AX', emblemX + emblemSize / 2, emblemY + emblemSize / 2 + 2);

  // Brand title & CAC subtitle
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#ffffff';
  ctx.font = '800 30px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('ALIAX SERVICES', emblemX + emblemSize + 24, cardY + 86);

  ctx.fillStyle = '#a7f3d0';
  ctx.font = '700 18px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`CAC REGISTERED · ${config.cacNumber}`, emblemX + emblemSize + 24, cardY + 120);

  // OFFICIAL RECEIPT pill
  const pillW = 216;
  const pillH = 44;
  const pillX = cardX + cardW - 42 - pillW;
  const pillY = cardY + 68;
  drawRoundedRectPath(ctx, pillX, pillY, pillW, pillH, 22);
  ctx.fillStyle = 'rgba(0, 196, 106, 0.18)';
  ctx.fill();
  ctx.strokeStyle = 'rgba(110, 231, 183, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#6ee7b7';
  ctx.font = '800 15px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('OFFICIAL RECEIPT', pillX + pillW / 2, pillY + pillH / 2 + 1);

  // Amount & status section
  const amountBlockY = cardY + headerH + 46;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#64748b';
  ctx.font = '700 16px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText('SETUP DEPOSIT RECEIVED', cardX + 44, amountBlockY);

  ctx.fillStyle = '#052617';
  ctx.font = '800 68px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(formatted, cardX + 42, amountBlockY + 72);

  // Emerald status badge
  const badgeText = isPaid
    ? 'PAID · CREDITED TO MAIN PROJECT'
    : 'RECEIPT SUBMITTED · CREDITED TO MAIN PROJECT';
  ctx.font = '800 16px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  const badgeW = Math.min(cardW - 88, ctx.measureText(badgeText).width + 40);
  const badgeY = amountBlockY + 96;
  drawRoundedRectPath(ctx, cardX + 44, badgeY, badgeW, 40, 20);
  ctx.fillStyle = '#ecfdf5';
  ctx.fill();
  ctx.strokeStyle = 'rgba(5, 150, 105, 0.30)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.fillStyle = '#059669';
  ctx.textBaseline = 'middle';
  ctx.fillText(badgeText, cardX + 64, badgeY + 21);

  // Reference + Date row
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#475569';
  ctx.font = '700 18px "JetBrains Mono", "SFMono-Regular", Consolas, monospace';
  ctx.fillText(`Ref #${session.referenceCode}`, cardX + 44, badgeY + 78);

  ctx.textAlign = 'right';
  ctx.fillStyle = '#64748b';
  ctx.font = '600 18px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(`Issued ${receiptDate}`, cardX + cardW - 44, badgeY + 78);

  // Clean bordered white dossier card
  const dossierX = cardX + 42;
  const dossierY = badgeY + 106;
  const dossierW = cardW - 84;
  const dossierH = 446;

  drawRoundedRectPath(ctx, dossierX, dossierY, dossierW, dossierH, 22);
  ctx.fillStyle = '#ffffff';
  ctx.fill();
  ctx.strokeStyle = 'rgba(15, 23, 42, 0.10)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const isAuditTrack = isAuditNdaSession(session);
  const rows: Array<{ label: string; value: string; highlight?: boolean }> = [
    { label: 'Registered Owner', value: session.ownerName?.trim() || 'Confirmed Client' },
    { label: 'Project Name', value: projectTitle },
    { label: 'Project Type', value: projectTypeLabel },
    { label: 'Delivery Line', value: session.notifDisplay || session.notifContact || 'Verified' },
    {
      label: isAuditTrack ? 'Start Timeline' : 'Launch Timeline',
      value: session.launchTimeline?.trim() || 'Standard Priority',
    },
    {
      label: 'Project Budget',
      value:
        session.budgetRange?.trim() ||
        (isAuditTrack ? 'Confirmed after technical review' : 'To be confirmed after preview'),
    },
    {
      label: 'Payment Status',
      value: isPaid ? 'Confirmed & Credited' : 'Transfer Proof Received',
      highlight: true,
    },
  ];

  const rowHeight = dossierH / rows.length;
  rows.forEach((row, index) => {
    const rowY = dossierY + index * rowHeight;
    if (index > 0) {
      ctx.beginPath();
      ctx.moveTo(dossierX + 24, rowY);
      ctx.lineTo(dossierX + dossierW - 24, rowY);
      ctx.strokeStyle = 'rgba(15, 23, 42, 0.06)';
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }

    const centerY = rowY + rowHeight / 2 + 1;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#64748b';
    ctx.font = '600 18px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    ctx.fillText(row.label, dossierX + 28, centerY);

    ctx.textAlign = 'right';
    ctx.fillStyle = row.highlight ? '#059669' : '#052617';
    ctx.font = '700 19px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
    const clippedVal = truncateText(ctx, row.value, dossierW - 260);
    ctx.fillText(clippedVal, dossierX + dossierW - 28, centerY);
  });

  // Emerald footer seal
  const footerY = dossierY + dossierH + 34;
  const footerH = 114;
  drawRoundedRectPath(ctx, dossierX, footerY, dossierW, footerH, 20);
  ctx.fillStyle = '#ecfdf5';
  ctx.fill();
  ctx.strokeStyle = 'rgba(5, 150, 105, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#052617';
  ctx.font = '800 17px Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.fillText(
    isAuditTrack
      ? 'Senior Engineer Assigned · Written NDA & Technical Review · 1-Page Agreement'
      : 'Senior Engineer Assigned · Clickable Sample Preview · Signed 1-Page Agreement',
    dossierX + dossierW / 2,
    footerY + 38
  );

  ctx.fillStyle = '#059669';
  ctx.font = '700 17px "JetBrains Mono", "SFMono-Regular", Consolas, monospace';
  ctx.fillText(`build.aliax.xyz/project/${session.slug}`, dossierX + dossierW / 2, footerY + 76);

  const dataUrl = canvas.toDataURL('image/png');
  const blob = await new Promise<Blob>((resolve, reject) => {
    canvas.toBlob((b) => {
      if (b) {
        resolve(b);
      } else {
        reject(new Error('Failed to export receipt PNG blob'));
      }
    }, 'image/png');
  });

  return { blob, dataUrl, filename };
}

export function triggerReceiptDownload(dataUrl: string, filename: string): void {
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  link.rel = 'noopener';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
}

export async function shareOrDownloadReceiptToWhatsApp(
  session: ProjectSessionDTO,
  config: PublicPlatformConfig
): Promise<'shared' | 'downloaded_and_opened'> {
  const { dataUrl, filename } = await generateReceiptPng(session, config);
  triggerReceiptDownload(dataUrl, filename);
  const waUrl = buildPaidWhatsAppUrl(session, config);
  if (typeof window !== 'undefined') {
    window.open(waUrl, '_blank', 'noopener,noreferrer');
  }
  return 'downloaded_and_opened';
}
