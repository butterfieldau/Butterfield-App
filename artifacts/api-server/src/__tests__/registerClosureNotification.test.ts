import { beforeEach, describe, expect, it, vi } from 'vitest';

const fixture = vi.hoisted(() => ({ send: vi.fn(), warn: vi.fn() }));
vi.mock('../lib/notificationService.js', () => ({ sendNotification: fixture.send }));
vi.mock('../lib/logger.js', () => ({ logger: { warn: fixture.warn } }));

import { notifyDirectorsOfRegisterClosure } from '../lib/registerClosureNotification.js';
import type { RegisterSessionReport } from '../lib/registers.js';

function makeReport(overrides: Partial<RegisterSessionReport> = {}): RegisterSessionReport {
  return {
    id: 'session-1',
    storeId: 'store-1',
    registerName: 'Main Register',
    registerLocation: 'Merrylands',
    tradingDate: '2026-12-27',
    openedAt: '2026-12-27T08:00:00.000Z',
    openedByUserId: 'staff-1',
    openedByName: 'Staff',
    startingFloatEnteredAt: null,
    startingFloatEnteredByUserId: null,
    startingFloatEnteredByName: null,
    closedAt: '2026-12-27T12:00:00.000Z',
    closedByUserId: 'staff-1',
    closedByName: 'Staff',
    closeMethod: 'manual',
    closeNote: null,
    varianceNote: null,
    varianceApprovedByUserId: null,
    varianceApprovedByName: null,
    printedAt: null,
    autoClosed: false,
    isEmpty: false,
    summary: {
      startingFloatCents: 10000,
      cashSalesCents: 5000,
      cardSalesCents: 20000,
      otherSalesCents: 0,
      cashRefundsCents: 0,
      cardRefundsCents: 0,
      otherRefundsCents: 0,
      totalRefundsCents: 0,
      discountsCents: 0,
      surchargesCents: 0,
      cashRoundingCents: 0,
      cashAddedCents: 0,
      cashRemovedCents: 0,
      expectedCashCents: 15000,
      actualCountedCashCents: 14000,
      varianceCents: -1000,
      totalSalesCents: 25000,
    },
    ...overrides,
  };
}

describe('director register closure notifications', () => {
  beforeEach(() => {
    fixture.send.mockReset().mockResolvedValue({ logId: 'log-1', successCount: 1, failureCount: 0 });
    fixture.warn.mockReset();
  });

  it('sends one director-only alert with sales, cash variance and the reports destination', async () => {
    await notifyDirectorsOfRegisterClosure(makeReport({ varianceNote: 'Short count after recount' }));

    expect(fixture.send).toHaveBeenCalledOnce();
    expect(fixture.send).toHaveBeenCalledWith(expect.objectContaining({
      role: 'director',
      type: 'register_closure',
      title: 'Register closed: Main Register',
      body: expect.stringContaining('Cash short $10.00 ($140.00 counted vs $150.00 expected) · Reason: Short count after recount'),
      data: expect.objectContaining({
        screen: '/director-reports?registerSessionId=session-1',
        registerSessionId: 'session-1',
        varianceCents: -1000,
        actualCountedCashCents: 14000,
        expectedCashCents: 15000,
      }),
      channelId: 'butterfield-staff',
    }));
  });

  it('clearly reports automatic closes where cash was not counted', async () => {
    const report = makeReport({
      autoClosed: true,
      closeMethod: 'auto',
      summary: { ...makeReport().summary, actualCountedCashCents: null, varianceCents: null },
    });
    await notifyDirectorsOfRegisterClosure(report);

    expect(fixture.send.mock.calls[0][0].body).toContain('Cash count not recorded (automatic close)');
  });

  it('does not let a push-provider failure interrupt register closure', async () => {
    fixture.send.mockRejectedValue(new Error('provider unavailable'));

    await expect(notifyDirectorsOfRegisterClosure(makeReport())).resolves.toBeUndefined();
    expect(fixture.warn).toHaveBeenCalledOnce();
  });
});
