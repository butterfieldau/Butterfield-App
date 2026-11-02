import React, { useState } from 'react';
import { Home, ShoppingBag, Users, Package, UserCheck, BarChart2, Clock, Calendar, Briefcase, List, User, Grid, Award, Shield, CheckSquare, Lock, MoreHorizontal, LogOut } from 'lucide-react';
import './current.css';

// Extracted from DirectorBrowserShell.tsx: same CORE items, order, dimensions,
// typography and colour values. RN View/Text/Link become equivalent DOM nodes;
// router/auth/query dependencies are isolated demo state, not live API calls.
const CORE = [
  ['Dashboard', Home], ['Orders', ShoppingBag], ['People', Users], ['Products', Package],
  ['Customers', UserCheck], ['Reports', BarChart2], ['Timesheets', Clock], ['Roster', Calendar],
  ['Staff Hub', Briefcase], ['Schedule', List], ['Profile', User], ['Tables & QR', Grid],
  ['Directors', Award], ['Managers & permissions', Shield], ['Staff accounts', Users],
  ['Staff shift confirmations', CheckSquare], ['Vault', Lock], ['More', MoreHorizontal],
] as const;

export function Current() {
  const [active, setActive] = useState('Dashboard');
  return <div className="bf-current">
    <aside className="bf-current-side" aria-label="Director navigation">
      <div className="bf-current-brand"><strong>Butterfield</strong><span>DIRECTOR PORTAL</span></div>
      <nav><p className="bf-current-group">Main</p>{CORE.map(([label, Icon]) =>
        <button key={label} className={active === label ? 'is-active' : ''} onClick={() => setActive(label)}><Icon size={15} /><span>{label}</span></button>
      )}</nav>
      <footer><strong>Demo Director</strong><small>Design preview account</small><button><LogOut size={14} />Sign out</button></footer>
    </aside>
    <main className="bf-current-main">
      <div className="bf-current-context">CURRENT BROWSER NAVIGATION · EXTRACTED SOURCE</div>
      <h1>{active}</h1>
      <p className="bf-current-explainer">This is the existing portal shell, isolated from sign-in and live data for comparison.</p>
      <section className="bf-current-revenue">
        {['Today', 'This week', 'This month'].map((label, i) => <React.Fragment key={label}>
          {i > 0 && <div className="bf-current-divider" />}
          <div><span>{label}</span><strong>{['$2,846', '$16,920', '$68,540'][i]}</strong></div>
        </React.Fragment>)}
      </section>
      <div className="bf-current-grid">{[['12', 'App orders'], ['8', 'Wholesale orders'], ['4', 'Staff on shift'], ['3', 'Awaiting approval']].map(([value, label]) =>
        <section key={label}><strong>{value}</strong><span>{label}</span></section>
      )}</div>
      <p className="bf-current-caption">Sample data for design review. Navigation styles extracted from DirectorBrowserShell; revenue and KPI styles extracted from the Director dashboard.</p>
    </main>
  </div>;
}
