import { Actions, Bars, Chips, Empty, Form, Hero, List, Notice, Page, Search, Stats } from './kit';
import type { Screen } from './types';

const reportTabs: [string, string][] = [['Analytics', 'reports'], ['Register', 'register'], ['Export', 'export']];
const timeTabs: [string, string][] = [['Rosters', 'rosters'], ['Timesheets', 'timesheets'], ['Payroll', 'payroll']];
const hubTabs: [string, string][] = [['Tasks', 'tasks'], ['Issues', 'issues'], ['Wastage', 'wastage'], ['Leave', 'leave']];
const week = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const reports: Screen[] = [
  ['reports', 'Reports · Analytics', () => <Page title="Reports" sub="Analytics" back="more" tabs={reportTabs} active="reports" action={['Download', 'Download report', 'report-download']}>
    <Chips items={['Today', '7 days', 'Month', 'Custom']} on={1} />
    <Hero label="Revenue · 7 days" value="$26,740" note="↑ 3.1% on the previous period" pairs={[['Orders', '902'], ['Avg order', '$29.65']]} />
    <Chips items={['Sales', 'Payments', 'Products', 'Staff', 'Customers', 'Busy times']} />
    <Bars title="Sales by day" values={[31, 34, 29, 42, 51, 62, 40]} labels={week} />
    <List title="Top products" items={[{ t: 'Biscoff Cookie', s: '412 sold', r: '$3,296' }, { t: 'Flat White', s: '388 sold', r: '$1,940' }]} />
    <List title="Payments" items={[{ t: 'EFTPOS', r: '$19,210' }, { t: 'Online', r: '$5,480' }, { t: 'Cash', r: '$2,050' }, { t: 'Refunds', r: '−$120' }]} />
  </Page>],
  ['register', 'Reports · Register', () => <Page title="Reports" sub="Daily register summary" back="more" tabs={reportTabs} active="register">
    <Form fields={[['Register', 'All registers', 'select'], ['Staff', 'All staff', 'select'], ['Close method', 'All', 'select']]} />
    <Chips items={['All sessions', 'With variance', 'No variance', 'Active only', 'Empty only']} />
    <Stats items={[['Total sales', '$2,614'], ['Card', '$2,190'], ['Cash', '$424']]} />
    <List title="Sessions" items={[{ t: 'Merrylands · 26 Dec', s: 'Manual close · Mia Chen', r: '$2,614', b: ['Balanced', 'green'], to: 'register-session' }, { t: 'Merrylands · 24 Dec', s: 'Auto close', r: '$3,102', b: ['−$4.50', 'red'], to: 'register-session' }]} />
  </Page>],
  ['register-session', 'Register session', () => <Page title="24 December" sub="Merrylands · auto close" back="register">
    <Hero label="Cash variance" value="−$4.50" pairs={[['Expected cash', '$424.50'], ['Actual cash', '$420.00']]} />
    <List title="Takings" items={[{ t: 'Card', r: '$2,640' }, { t: 'Cash', r: '$420' }, { t: 'Other', r: '$42' }]} />
    <Actions items={[['Print Z report', 'primary']]} />
  </Page>],
  ['export', 'Reports · Export', () => <Page title="Reports" sub="Export centre" back="more" tabs={reportTabs} active="export">
    <Chips items={['Today', '7 days', 'Month', 'Custom']} on={2} />
    <List title="Available exports" items={[{ t: 'Sales report (Excel)', icon: 'FileSpreadsheet', tone: 'green', to: 'report-download' }, { t: 'Payroll and timesheets', icon: 'Clock3', to: 'report-download' }, { t: 'Wholesale invoices', icon: 'FileText', tone: 'amber', to: 'report-download' }]} />
    <Form title="Scheduled reports" fields={[['Send weekly to accountant', 'off', 'toggle'], ['Email', 'accounts@example.com']]} />
  </Page>],
  ['report-download', 'Download report', () => <Page title="Download" sub="Report" back="export" footer={['Download', 'Cancel', 'export']}>
    <Form fields={[['Report', 'Sales report', 'select'], ['From', '01/12/2026'], ['To', '26/12/2026'], ['Format', 'Excel', 'select']]} />
  </Page>],
];

export const time: Screen[] = [
  ['rosters', 'Rosters', () => <Page title="Timesheets" sub="21 – 27 December" back="more" tabs={timeTabs} active="rosters" action={['Plus', 'Add shift', 'shift-edit']}>
    <Chips items={week.map((d, i) => `${d} ${21 + i}`)} on={5} />
    <Stats items={[['Shifts', '5'], ['Hours', '37.5'], ['Confirmed', '4 of 5']]} />
    <List title="Saturday" meta="Confirm all" items={[{ t: 'Mia Chen', s: '7:00 am – 3:00 pm', av: 'MC', b: ['Confirmed', 'green'], to: 'shift-edit' }, { t: 'Jane Smith', s: '9:00 am – 5:00 pm', av: 'JS', b: ['Pending', 'amber'], to: 'shift-edit' }]} />
    <Actions items={[['Add shift', 'primary', 'shift-edit'], ['Bulk add', 'secondary', 'shift-bulk']]} />
    <List title="Week summary" items={[{ t: 'Mia Chen', s: '4 shifts', r: '30h', to: 'staff-week' }, { t: 'Jane Smith', s: '3 shifts', r: '22.5h', to: 'staff-week' }]} />
  </Page>],
  ['shift-edit', 'Shift editor', () => <Page title="Shift" sub="Saturday 26 December" back="rosters" footer={['Save shift', 'Cancel', 'rosters']}>
    <Form fields={[['Team member', 'Mia Chen', 'select'], ['Preset', '7am–3pm', 'select'], ['Start', '7:00 am'], ['Finish', '3:00 pm'], ['Meal break', '30 min', 'select'], ['Notes (optional)', '', 'area']]} />
    <Actions items={[['Delete shift', 'danger']]} />
  </Page>],
  ['shift-bulk', 'Bulk add shifts', () => <Page title="Bulk add" sub="Week of 21 December" back="rosters" footer={['Add shifts', 'Cancel', 'rosters']}>
    <Form fields={[['Team members', '2 selected', 'select'], ['Start', '9:00 am'], ['Finish', '5:00 pm']]} />
    <List title="Days" items={week.map((d, i) => ({ t: d, check: i < 5 }))} />
  </Page>],
  ['timesheets', 'Timesheets', () => <Page title="Timesheets" sub="21 – 27 December" back="more" tabs={timeTabs} active="timesheets">
    <Stats items={[['Hours', '142h'], ['Owing', '$3,980'], ['Shifts', '19']]} />
    <Chips items={['All', 'Pending', 'Approved']} />
    <List title="Pending approval" meta="Approve all" items={[{ t: 'Jane Smith', s: 'Wed · 9:00 am – 5:00 pm', r: '7.5h', av: 'JS', b: ['Pending', 'amber'], to: 'timesheet-edit' }]} />
    <List title="Approved" items={[{ t: 'Mia Chen', s: 'Thu · 7:00 am – 3:00 pm', r: '7.5h', av: 'MC', b: ['Approved', 'green'], to: 'timesheet-edit' }]} />
  </Page>],
  ['timesheet-edit', 'Edit timesheet', () => <Page title="Jane Smith" sub="Wednesday 23 December" back="timesheets" footer={['Approve', 'Save', 'timesheets']}>
    <Form fields={[['Date', '23/12/2026'], ['Clock in', '9:00 am'], ['Clock out', '5:00 pm'], ['Break', '30 min']]} />
    <Stats items={[['Hours worked', '7.5'], ['Owing', '$213.75']]} />
    <Actions items={[['Delete entry', 'danger']]} />
  </Page>],
  ['staff-week', 'Staff week', () => <Page title="Mia Chen" sub="Barista · 21 – 27 December" back="timesheets">
    <Stats items={[['Rostered', '30h'], ['Worked', '29h'], ['Est. pay', '$826']]} />
    <List title="Roster" items={[{ t: 'Monday', s: '7:00 am – 3:00 pm' }, { t: 'Tuesday', s: 'Not rostered' }, { t: 'Thursday', s: '7:00 am – 3:00 pm' }]} />
    <List title="Timesheets" items={[{ t: 'Monday', s: '6:58 am – 3:04 pm', r: '7.6h' }, { t: 'Thursday', s: '7:00 am – 3:00 pm', r: '7.5h' }]} />
    <Actions items={[['View profile', 'secondary', 'staff-profile']]} />
  </Page>],
  ['payroll', 'Payroll', () => <Page title="Timesheets" sub="Pay run" back="more" tabs={timeTabs} active="payroll">
    <Hero label="Approved payable wages" value="$3,766.25" pairs={[['Staff', '6'], ['Hours', '134.5']]} />
    <Notice text="1 shift is missing a clock-out, so its pay can’t be calculated." />
    <List title="Staff pay" items={[{ t: 'Mia Chen', s: '29h', r: '$826.50', av: 'MC', to: 'payslip' }, { t: 'Jane Smith', s: '22.5h', r: '$641.25', av: 'JS', to: 'payslip' }]} />
    <Actions items={[['Download pay slips'], ['Prepare payroll review', 'primary', 'payroll-review']]} />
  </Page>],
  ['payroll-review', 'Payroll review', () => <Page title="Review pay run" sub="21 – 27 December" back="payroll" footer={['Confirm finalisation', 'Keep reviewing', 'payroll']}>
    <Notice text="Finalising locks this pay run." tone="red" icon="Lock" />
    <List title="Totals" items={[{ t: 'Gross pay', r: '$3,766.25' }, { t: 'Net pay (estimate)', r: '$3,120.00' }, { t: 'Shifts', r: '19' }]} />
  </Page>],
  ['payslip', 'Pay slip', () => <Page title="Mia Chen" sub="Pay slip" back="payroll" footer={['Download PDF']}>
    <Hero label="Gross pay" value="$826.50" pairs={[['Pay rate', '$28.50 / h'], ['Total hours', '29']]} />
    <List title="Shift breakdown" items={[{ t: 'Mon 21 Dec', s: '7.6h', r: '$216.60' }, { t: 'Thu 24 Dec', s: '7.5h', r: '$213.75' }]} />
  </Page>],
];

export const hub: Screen[] = [
  ['tasks', 'Staff Hub · Tasks', () => <Page title="Staff Hub" sub="Manage your team" back="more" tabs={hubTabs} active="tasks" action={['Plus', 'Add task', 'task-edit']}>
    <Chips items={['Manage', 'My shift']} />
    <Stats items={[['Completed', '9'], ['Incomplete', '17'], ['Done', '35%']]} />
    <Chips items={['General shift', 'Opening', 'Closing', 'Coffee bar', 'Cleaning', 'Stock check']} />
    <List title="Daily tasks" items={[{ t: 'Turn on coffee machine', s: 'All staff', check: true }, { t: 'Restock cookie display', s: 'Mia Chen', check: false }]} />
    <List title="Weekly tasks" meta="Edit" to="task-edit" items={[{ t: 'Deep clean grinder', s: 'All staff', check: false }]} />
    <List title="One-off tasks" items={[{ t: 'Count packaging', s: 'Jane Smith', check: false }]} />
  </Page>],
  ['task-edit', 'Task editor', () => <Page title="Task" back="tasks" footer={['Save', 'Cancel', 'tasks']}>
    <Form fields={[['Task name', 'Turn on coffee machine'], ['Description', 'Optional details', 'area'], ['Task type', 'Opening', 'select'], ['Cadence', 'Daily', 'select'], ['Assign to', 'All staff', 'select']]} />
  </Page>],
  ['issues', 'Staff Hub · Issues', () => <Page title="Staff Hub" sub="Issues" back="more" tabs={hubTabs} active="issues" action={['Plus', 'Report issue', 'issue-new']}>
    <List title="Open" items={[{ t: 'Cold room temperature', s: 'Mia Chen · today', b: ['High', 'red'], icon: 'CircleAlert', tone: 'red', to: 'issue' }, { t: 'Loose table leg', s: 'Jane Smith · Tue', b: ['Low', 'navy'], icon: 'Wrench', tone: 'navy', to: 'issue' }]} />
    <List title="Resolved" items={[{ t: 'Receipt printer offline', s: '18 Dec', b: ['Resolved', 'green'], icon: 'Check', tone: 'green', to: 'issue' }]} />
  </Page>],
  ['issue', 'Issue detail', () => <Page title="Cold room temperature" sub="Reported by Mia Chen" back="issues" footer={['Mark resolved', undefined, 'issues']}>
    <Form fields={[['Priority', 'High', 'select'], ['Status', 'Open', 'select'], ['Details', 'Reading 7°C at 6:45 am.', 'area']]} />
  </Page>],
  ['issue-new', 'Report issue', () => <Page title="Report an issue" back="issues" footer={['Report issue', 'Cancel', 'issues']}>
    <Form fields={[['Title', 'Brief description'], ['Details', 'What happened? Where? When?', 'area'], ['Priority', 'Medium', 'select']]} />
  </Page>],
  ['wastage', 'Staff Hub · Wastage', () => <Page title="Staff Hub" sub="Wastage" back="more" tabs={hubTabs} active="wastage" action={['Plus', 'Log wastage', 'wastage-new']}>
    <Chips items={['Today', 'This week']} on={1} />
    <Hero label="Estimated loss" value="$146.80" note="8 items logged" />
    <List items={[{ t: 'Classic Choc Chip × 3', s: 'Burnt · Mia Chen', r: '$18.50', icon: 'Trash2', tone: 'navy' }, { t: 'Full cream milk × 2 L', s: 'Expired', r: '$4.80', icon: 'Trash2', tone: 'navy' }]} />
  </Page>],
  ['wastage-new', 'Log wastage', () => <Page title="Log wastage" back="wastage" footer={['Log wastage', 'Cancel', 'wastage']}>
    <Form fields={[['Product name', 'Classic Choc Chip'], ['Quantity', '3'], ['Reason', 'Burnt'], ['Loss amount (AUD)', '18.50'], ['Notes', '', 'area']]} />
  </Page>],
  ['leave', 'Staff Hub · Leave', () => <Page title="Staff Hub" sub="Leave requests" back="more" tabs={hubTabs} active="leave">
    <List title="Pending" items={[{ t: 'Jane Smith', s: 'Annual · 4–8 Jan', av: 'JS', b: ['Pending', 'amber'], to: 'leave-detail' }]} />
    <List title="Decided" items={[{ t: 'Mia Chen', s: 'Personal · 14 Dec', av: 'MC', b: ['Approved', 'green'], to: 'leave-detail' }]} />
  </Page>],
  ['leave-detail', 'Leave request', () => <Page title="Jane Smith" sub="Annual leave request" back="leave" footer={['Approve', 'Decline', 'leave']}>
    <Form fields={[['Start date', '04/01/2027'], ['End date', '08/01/2027'], ['Reason', 'Family holiday', 'area']]} />
  </Page>],
  ['feedback', 'Feedback inbox', () => <Page title="Feedback" sub="Customer and staff feedback together" back="more">
    <Stats items={[['Average', '4.7 ★'], ['New', '3'], ['This week', '14']]} />
    <Search placeholder="Search comments" />
    <Chips items={['All', 'Customers', 'Staff', 'Order reviews', 'Low ratings']} />
    <List items={[{ t: '★★★★★ Olivia Martin', s: 'Best Biscoff cookie in Sydney', icon: 'MessageSquare', to: 'feedback-detail' }, { t: '★★☆☆☆ Order #BF00098', s: 'Delivery arrived late', icon: 'MessageSquare', tone: 'red', to: 'feedback-detail' }]} />
    <Empty icon="Inbox" title="Nothing else to read" text="New ratings and comments appear here." />
  </Page>],
  ['feedback-detail', 'Feedback detail', () => <Page title="★★☆☆☆" sub="Order #BF00098 · 24 Dec" back="feedback" footer={['Mark as read', 'Message customer', 'feedback']}>
    <Form fields={[['Comment', 'Delivery arrived late and the box was warm.', 'area']]} />
    <List items={[{ t: 'View order', icon: 'ShoppingBag', to: 'order-detail' }, { t: 'View customer', icon: 'User', to: 'customer' }]} />
  </Page>],
];
