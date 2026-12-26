import { Board, GROUPS } from './_shared/app';

export function Insights() {
  return <Board title="4. Reports and Timesheets" note="Analytics, register, exports, rosters and payroll." screens={[...GROUPS.reports, ...GROUPS.time]} />;
}
