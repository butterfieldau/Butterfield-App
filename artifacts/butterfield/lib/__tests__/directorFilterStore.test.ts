import { describe, expect, it, beforeEach } from 'vitest';
import {
  getFinanceFilterSnapshot,
  getOrdersFilterSnapshot,
  getPeopleFilterSnapshot,
  patchFinanceFilterSnapshot,
  patchOrdersFilterSnapshot,
  patchPeopleFilterSnapshot,
  resetDirectorFilterStore,
} from '../directorFilterStore';

describe('directorFilterStore', () => {
  beforeEach(() => {
    resetDirectorFilterStore();
  });

  it('preserves active filter context for Orders, People, and Finance across navigation transitions', () => {
    patchOrdersFilterSnapshot({ channelTab: 'pos', viewMode: 'week', filter: 'completed', searchQuery: 'INV-42' });
    patchPeopleFilterSnapshot({ tab: 'Wholesale', wholesaleStatus: 'pending', wholesaleSearch: 'Acme' });
    patchFinanceFilterSnapshot({ tab: 'transactions', preset: 'week', channelFilter: 'pos', tenderFilter: 'cash' });

    expect(getOrdersFilterSnapshot()).toMatchObject({
      channelTab: 'pos',
      viewMode: 'week',
      filter: 'completed',
      searchQuery: 'INV-42',
    });
    expect(getPeopleFilterSnapshot()).toMatchObject({
      tab: 'Wholesale',
      wholesaleStatus: 'pending',
      wholesaleSearch: 'Acme',
    });
    expect(getFinanceFilterSnapshot()).toMatchObject({
      tab: 'transactions',
      preset: 'week',
      channelFilter: 'pos',
      tenderFilter: 'cash',
    });
  });

  it('resets all snapshots back to defaults on sign-out', () => {
    patchOrdersFilterSnapshot({ channelTab: 'wholesale', searchQuery: 'foo' });
    patchPeopleFilterSnapshot({ tab: 'Staff', staffSearch: 'bar' });
    patchFinanceFilterSnapshot({ tab: 'exports', tenderFilter: 'eftpos' });

    resetDirectorFilterStore();

    expect(getOrdersFilterSnapshot().channelTab).toBe('all');
    expect(getOrdersFilterSnapshot().searchQuery).toBe('');
    expect(getPeopleFilterSnapshot().tab).toBe('Customers');
    expect(getPeopleFilterSnapshot().staffSearch).toBe('');
    expect(getFinanceFilterSnapshot().tab).toBe('overview');
    expect(getFinanceFilterSnapshot().tenderFilter).toBe('all');
  });
});
