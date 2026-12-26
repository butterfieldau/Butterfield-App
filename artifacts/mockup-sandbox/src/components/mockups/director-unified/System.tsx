import { Board, GROUPS } from './_shared/app';

export function System() {
  return <Board title="9. More and System" note="The menu, settings, security log and recipe vault." screens={GROUPS.system} />;
}
