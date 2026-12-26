import { Board, GROUPS } from './_shared/app';

export function People() {
  return <Board title="2. People" note="Staff, customers, roles and POS devices." screens={GROUPS.people} />;
}
