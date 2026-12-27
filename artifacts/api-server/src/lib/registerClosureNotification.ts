import type { RegisterSessionReport } from './registers.js';
import { sendNotification } from './notificationService.js';
import { logger } from './logger.js';

function formatCents(cents: number): string {
  const amount = `$${(Math.abs(cents) / 100).toFixed(2)}`;
  return cents < 0 ? `-${amount}` : amount;
}

function describeVariance(report: RegisterSessionReport): string {
  const variance = report.summary.varianceCents;
  if (report.autoClosed && report.summary.actualCountedCashCents === null) {
    return 'Cash count not recorded (automatic close)';
  }
  if (variance === null) return 'Cash discrepancy not calculated';
  const counted = report.summary.actualCountedCashCents;
  if (variance === 0) return `Cash balanced (${formatCents(counted ?? 0)} counted)`;
  return `Cash ${variance < 0 ? 'short' : 'over'} ${formatCents(Math.abs(variance))} (${formatCents(counted ?? 0)} counted vs ${formatCents(report.summary.expectedCashCents)} expected)`;
}

export async function notifyDirectorsOfRegisterClosure(report: RegisterSessionReport): Promise<void> {
  const sales = formatCents(report.summary.totalSalesCents);
  const varianceSummary = describeVariance(report);
  const note = report.varianceNote?.trim();
  const body = [
    `${report.tradingDate} · Sales ${sales}`,
    varianceSummary,
    note ? `Reason: ${note}` : null,
  ].filter(Boolean).join(' · ').slice(0, 1000);

  try {
    await sendNotification({
      role: 'director',
      type: 'register_closure',
      title: `Register closed: ${report.registerName}`.slice(0, 120),
      body,
      data: {
        screen: `/director-reports?registerSessionId=${encodeURIComponent(report.id)}`,
        registerSessionId: report.id,
        registerName: report.registerName,
        tradingDate: report.tradingDate,
        varianceCents: report.summary.varianceCents,
        actualCountedCashCents: report.summary.actualCountedCashCents,
        expectedCashCents: report.summary.expectedCashCents,
      },
      channelId: 'butterfield-staff',
    });
  } catch (error) {
    // A push failure must never undo or block a completed register close.
    logger.warn({ error, registerSessionId: report.id }, 'Register closure push notification failed');
  }
}
