import { Board, GROUPS } from './_shared/app';

export function Orders() {
  return <Board title="1. Orders" note="App Orders, Wholesale and POS Terminal, with every inner page." screens={GROUPS.orders} />;
}
