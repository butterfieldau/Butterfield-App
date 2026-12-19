/**
 * Session-scoped in-memory filter & navigation context store for administrative screens.
 * Preserves active filters, tabs, and search context when switching between top-level
 * departments (Orders, People, Finance) or navigating to/from detail screens.
 * Cleared on sign-out so a new account never inherits the previous user's filters.
 */

export type OrdersFilterSnapshot = {
  channelTab: 'all' | 'app' | 'pos' | 'wholesale';
  viewMode: 'today' | 'week' | 'month' | 'date' | 'all';
  filter: string;
  paymentFilter: string;
  searchQuery: string;
  wsFilterParam: string;
  liveFilter: 'all' | 'received' | 'being_prepared' | 'ready_for_pickup';
};

export type PeopleFilterSnapshot = {
  tab: 'Customers' | 'Wholesale' | 'Staff';
  customerSearch: string;
  customerSegment: string;
  wholesaleSearch: string;
  wholesaleStatus: string;
  staffSearch: string;
  staffStatus: string;
};

export type FinanceFilterSnapshot = {
  tab: 'overview' | 'transactions' | 'refunds' | 'wholesale' | 'costs' | 'exports';
  preset: 'today' | 'week' | 'month' | 'quarter' | 'year' | 'custom';
  customRange: { from: string; to: string } | null;
  channelFilter: 'all' | 'pos' | 'app' | 'wholesale';
  tenderFilter: 'all' | 'eftpos' | 'cash' | 'split' | 'other' | 'wholesale';
};

const DEFAULT_ORDERS: OrdersFilterSnapshot = {
  channelTab: 'all',
  viewMode: 'today',
  filter: 'all',
  paymentFilter: 'all',
  searchQuery: '',
  wsFilterParam: 'all',
  liveFilter: 'all',
};

const DEFAULT_PEOPLE: PeopleFilterSnapshot = {
  tab: 'Customers',
  customerSearch: '',
  customerSegment: '',
  wholesaleSearch: '',
  wholesaleStatus: 'all',
  staffSearch: '',
  staffStatus: 'active',
};

const DEFAULT_FINANCE: FinanceFilterSnapshot = {
  tab: 'overview',
  preset: 'month',
  customRange: null,
  channelFilter: 'all',
  tenderFilter: 'all',
};

let ordersSnapshot: OrdersFilterSnapshot = { ...DEFAULT_ORDERS };
let peopleSnapshot: PeopleFilterSnapshot = { ...DEFAULT_PEOPLE };
let financeSnapshot: FinanceFilterSnapshot = { ...DEFAULT_FINANCE };

export function getOrdersFilterSnapshot(): OrdersFilterSnapshot {
  return ordersSnapshot;
}

export function patchOrdersFilterSnapshot(patch: Partial<OrdersFilterSnapshot>): void {
  ordersSnapshot = { ...ordersSnapshot, ...patch };
}

export function getPeopleFilterSnapshot(): PeopleFilterSnapshot {
  return peopleSnapshot;
}

export function patchPeopleFilterSnapshot(patch: Partial<PeopleFilterSnapshot>): void {
  peopleSnapshot = { ...peopleSnapshot, ...patch };
}

export function getFinanceFilterSnapshot(): FinanceFilterSnapshot {
  return financeSnapshot;
}

export function patchFinanceFilterSnapshot(patch: Partial<FinanceFilterSnapshot>): void {
  financeSnapshot = { ...financeSnapshot, ...patch };
}

export function resetDirectorFilterStore(): void {
  ordersSnapshot = { ...DEFAULT_ORDERS };
  peopleSnapshot = { ...DEFAULT_PEOPLE };
  financeSnapshot = { ...DEFAULT_FINANCE };
}
