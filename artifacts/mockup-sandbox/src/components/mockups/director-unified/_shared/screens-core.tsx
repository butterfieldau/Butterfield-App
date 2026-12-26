import { Actions, Bars, Chips, Form, Hero, List, Notice, Page, Search, Stats, Tiles, type Item } from './kit';
import type { Screen } from './types';

const orderTabs: [string, string][] = [['App Orders', 'orders-app'], ['Wholesale', 'orders-wholesale'], ['POS Terminal', 'orders-pos']];
const peopleTabs: [string, string][] = [['Staff', 'people-staff'], ['Customers', 'people-customers'], ['Roles', 'people-roles'], ['Devices', 'people-devices']];
const productTabs: [string, string][] = [['Products', 'products'], ['Categories', 'categories'], ['Options', 'options']];
const bag = (t: string, s: string, r: string, b: Item['b'], to: string): Item => ({ t, s, r, b, to, icon: 'ShoppingBag' });

export const orders: Screen[] = [
  ['orders-app', 'App Orders', () => <Page title="Orders" sub="Saturday 26 December" tabs={orderTabs} active="orders-app" action={['CalendarDays', 'Pick date']}>
    <Search placeholder="Search order # or customer" />
    <Chips items={['Active', 'All', 'Scheduled', 'Pending']} />
    <Chips items={['Today', 'This week', 'Month', 'Pick date']} />
    <Stats items={[['Total orders', '42'], ['Avg ticket', '$29.70'], ['Fulfilment', '96%']]} />
    <List title="Live queue" items={[bag('#BF00103 · Omar Ismail', 'Pickup · 2 items · 2:14 pm', '$21.00', ['Pending', 'amber'], 'order-detail'), bag('#BF00102 · Olivia Martin', 'Delivery · 4 items · 1:58 pm', '$46.50', ['Preparing', 'blue'], 'order-detail'), bag('#BF00101 · Ethan Williams', 'Table 6 · 1 item · 1:51 pm', '$8.50', ['Ready', 'green'], 'order-detail')]} />
    <List title="Earlier today" items={[bag('#BF00099 · Mia Chen', 'Pickup · 11:20 am', '$16.50', ['Done', 'navy'], 'order-detail'), bag('#BF00098 · Lucas Bennett', 'Delivery · 10:05 am', '$32.00', ['Cancelled', 'red'], 'order-detail')]} />
  </Page>],
  ['order-detail', 'Order detail', () => <Page title="#BF00103" sub="Omar Ismail · Pickup · 2:14 pm" back="orders-app" footer={['Accept order', 'Print receipt']}>
    <Actions items={[['Call'], ['Email'], ['Message']]} />
    <Form title="Status" fields={[['Update status', 'Pending → Preparing', 'select']]} />
    <List title="Order items" meta="Modify order" to="order-modify" items={[{ t: '2 × Biscoff Cookie', s: 'Warmed', r: '$16.00' }, { t: '1 × Flat White', s: 'Oat milk', r: '$5.00' }]} />
    <List title="Payment" items={[{ t: 'Discount', r: '−$0.00' }, { t: 'Points redeemed', r: '0' }, { t: 'Total', r: '$21.00', b: ['Paid', 'green'] }, { t: 'Points earned', r: '21' }]} />
    <Form title="Notes" fields={[['Order notes', 'No bag needed', 'area']]} />
    <Actions items={[['Cancel / refund order', 'danger']]} />
  </Page>],
  ['order-modify', 'Modify order', () => <Page title="Modify order" sub="#BF00103 · customer approves changes" back="order-detail" footer={['Send for approval', 'Discard', 'order-detail']}>
    <Notice text="The customer must approve before the order changes." tone="blue" icon="Info" />
    <List title="Current items" items={[{ t: 'Biscoff Cookie', s: 'Qty 2', r: '$16.00', icon: 'Minus' }, { t: 'Flat White', s: 'Qty 1', r: '$5.00', icon: 'Minus' }]} />
    <Search placeholder="Search products to add" />
    <List title="Add items" items={[{ t: 'Belgian Hot Choc', r: '$6.50', icon: 'Plus' }, { t: 'Almond Croissant Cookie', r: '$8.50', icon: 'Plus' }]} />
    <Stats items={[['Current total', '$21.00'], ['New total', '$27.50']]} />
  </Page>],
  ['orders-wholesale', 'Wholesale orders', () => <Page title="Orders" sub="Wholesale" tabs={orderTabs} active="orders-wholesale" action={['Plus', 'New wholesale order', 'wholesale-new']}>
    <Stats items={[['Outstanding', '$1,920'], ['Avg order', '$290'], ['This week', '6']]} />
    <Chips items={['All active', 'Overdue', 'Confirmed', 'Dispatched', 'Invoiced', 'Delivered']} />
    <List title="Orders" items={[{ t: 'WS00008 · Harbour Lane Café', s: 'PO-2044 · due 2 Jan', r: '$486.00', b: ['Confirmed', 'blue'], icon: 'Truck', to: 'wholesale-order' }, { t: 'WS00007 · Juniper & Rye', s: 'PO-1981 · 12 days late', r: '$312.40', b: ['Overdue', 'red'], icon: 'Truck', tone: 'red', to: 'wholesale-order' }, { t: 'WS00006 · Demo Wholesale Co.', s: 'Delivered 21 Dec', r: '$90.27', b: ['Paid', 'green'], icon: 'Truck', tone: 'green', to: 'wholesale-order' }]} />
    <Actions items={[['Account statement', 'secondary', 'statement']]} />
  </Page>],
  ['wholesale-order', 'Wholesale order', () => <Page title="WS00008" sub="Harbour Lane Café · PO-2044" back="orders-wholesale" footer={['Mark as paid', 'Edit items', 'wholesale-new']}>
    <Hero label="Invoice total" value="$486.00" pairs={[['Issued', '24 Dec'], ['Due', '2 Jan']]} />
    <Form fields={[['Status', 'Confirmed', 'select'], ['Scheduled delivery', 'Mon 28 Dec'], ['Payment reference', 'e.g. EFT receipt']]} />
    <List title="Items" items={[{ t: '48 × Classic Choc Chip', r: '$201.60' }, { t: '36 × Biscoff Cookie', r: '$162.00' }, { t: '24 × Almond Croissant', r: '$110.40' }, { t: 'Delivery charge', r: '$12.00' }]} />
    <Actions items={[['Adjust / credit'], ['Resend revised invoice'], ['View invoice', 'secondary', 'invoice-detail'], ['Cancel order', 'danger']]} />
  </Page>],
  ['wholesale-new', 'New wholesale order', () => <Page title="New order" sub="Wholesale" back="orders-wholesale" footer={['Create order', undefined, 'wholesale-order']}>
    <Form title="Account" fields={[['Approved account', 'Harbour Lane Café', 'select']]} />
    <List title="Items" items={[{ t: 'Classic Choc Chip', s: 'Gold tier · $4.20 each', r: '48', icon: 'Package' }, { t: 'Biscoff Cookie', s: 'Gold tier · $4.50 each', r: '36', icon: 'Package' }, { t: 'Add product', icon: 'Plus' }]} />
    <Form title="Fulfilment" fields={[['Scheduled delivery (optional)', '2026-12-28'], ['PO reference', 'PO-2044'], ['Notes', 'Deliver before 8am', 'area']]} />
  </Page>],
  ['statement', 'Account statement', () => <Page title="Statement" sub="Harbour Lane Café" back="orders-wholesale" footer={['Send statement', 'Download PDF']}>
    <Hero label="Balance owing" value="$798.40" pairs={[['Current', '$486.00'], ['Overdue', '$312.40']]} />
    <List title="Recorded invoices" items={[{ t: 'WS00008', s: 'Due 2 Jan', r: '$486.00', b: ['Current', 'blue'] }, { t: 'WS00005', s: '1–30 days overdue', r: '$312.40', b: ['Overdue', 'red'] }]} />
  </Page>],
  ['orders-pos', 'POS Terminal', () => <Page title="Orders" sub="POS Terminal · live" tabs={orderTabs} active="orders-pos" action={['CalendarDays', 'Pick date']}>
    <Stats items={[['Sales', '$2,614'], ['Avg ticket', '$30.40'], ['Top seller', 'Biscoff']]} />
    <Chips items={['History', 'In progress', 'Issues']} />
    <Search placeholder="Search receipt #, item or amount" />
    <Chips items={['All', 'EFTPOS', 'Cash', 'Split', 'Other', 'Refunded', 'Voided']} />
    <List title="Transactions" items={[{ t: 'R-10482 · 3 items', s: 'EFTPOS · Merrylands · 2:20 pm', r: '$24.50', icon: 'CreditCard', to: 'pos-detail' }, { t: 'R-10481 · 1 item', s: 'Cash · 2:08 pm', r: '$5.00', icon: 'Banknote', tone: 'green', to: 'pos-detail' }, { t: 'R-10479 · 2 items', s: 'Split · 1:40 pm', r: '$17.00', b: ['Refunded', 'amber'], icon: 'Split', tone: 'amber', to: 'pos-detail' }]} />
  </Page>],
  ['pos-detail', 'POS transaction', () => <Page title="R-10482" sub="EFTPOS · Merrylands · 2:20 pm" back="orders-pos" footer={['Refund', 'Reprint']}>
    <Hero label="Total" value="$24.50" note="Served by Mia Chen" />
    <List title="Items" items={[{ t: '2 × Classic Choc Chip', r: '$13.00' }, { t: '1 × Iced Matcha', r: '$11.50' }]} />
    <Actions items={[['Void sale', 'danger']]} />
  </Page>],
];

export const people: Screen[] = [
  ['people-staff', 'Staff', () => <Page title="People" sub="Staff" tabs={peopleTabs} active="people-staff" action={['UserPlus', 'Add staff', 'add-person']}>
    <Search placeholder="Search name or email" />
    <Chips items={['Active', 'Pending', 'Terminated', 'Deleted']} />
    <List title="Awaiting approval" items={[{ t: 'Lucas Bennett', s: 'Barista · applied today', av: 'LB', b: ['Approve', 'amber'], to: 'staff-profile' }]} />
    <List title="Team" meta="Invite link" to="invite" items={[{ t: 'Mia Chen', s: 'Barista · Merrylands', av: 'MC', b: ['Clocked in', 'green'], to: 'staff-profile' }, { t: 'Jane Smith', s: 'Staff · Floor', av: 'JS', to: 'staff-profile' }, { t: 'Demo Manager', s: 'Store manager', av: 'DM', to: 'staff-profile' }]} />
  </Page>],
  ['staff-profile', 'Staff profile', () => <Page title="Mia Chen" sub="Barista · Clocked in" back="people-staff" tabs={[['Profile', 'staff-profile'], ['Job', 'staff-employment'], ['History', 'staff-history'], ['Access', 'staff-access']]} active="staff-profile" footer={['Save changes']}>
    <Actions items={[['Call'], ['Email'], ['Message']]} />
    <Form title="Contact details" fields={[['Full name', 'Mia Chen'], ['Email', 'mia@example.com'], ['Phone', '0400 000 000'], ['Home address', '12 Example St, Merrylands']]} />
  </Page>],
  ['staff-employment', 'Staff · Job', () => <Page title="Mia Chen" sub="Employment" back="people-staff" tabs={[['Profile', 'staff-profile'], ['Job', 'staff-employment'], ['History', 'staff-history'], ['Access', 'staff-access']]} active="staff-employment" footer={['Save changes']}>
    <Form fields={[['Position', 'Barista'], ['Department', 'Floor'], ['Hourly rate (AUD)', '28.50'], ['Tax File Number (optional)', '••• ••• •••'], ['Employment status', 'Active', 'select']]} />
  </Page>],
  ['staff-history', 'Staff · History', () => <Page title="Mia Chen" sub="Timesheets and logins" back="people-staff" tabs={[['Profile', 'staff-profile'], ['Job', 'staff-employment'], ['History', 'staff-history'], ['Access', 'staff-access']]} active="staff-history">
    <List title="Timesheets and payroll" meta="Week view" to="staff-week" items={[{ t: 'Thu 24 Dec', s: '7:00 am – 3:00 pm', r: '7h 30m', b: ['Approved', 'green'] }, { t: 'Wed 23 Dec', s: '9:00 am – 5:00 pm', r: '7h 30m', b: ['Pending', 'amber'] }]} />
    <List title="Recent logins" items={[{ t: 'iPhone', s: 'Today 6:58 am', icon: 'Smartphone' }]} />
  </Page>],
  ['staff-access', 'Staff · Access', () => <Page title="Mia Chen" sub="Access" back="people-staff" tabs={[['Profile', 'staff-profile'], ['Job', 'staff-employment'], ['History', 'staff-history'], ['Access', 'staff-access']]} active="staff-access" footer={['Save access']}>
    <Form fields={[['Approved to sign in', 'on', 'toggle'], ['Can view orders', 'on', 'toggle'], ['Role', 'Staff', 'select']]} />
    <Actions items={[['Terminate', 'danger'], ['Delete account', 'danger']]} />
  </Page>],
  ['add-person', 'Add staff', () => <Page title="Add staff" back="people-staff" footer={['Create account', undefined, 'people-staff']}>
    <Form title="Contact" fields={[['Full name', ''], ['Email address', ''], ['Temporary password (min. 8 characters)', ''], ['Phone (optional)', ''], ['Home address (optional)', '']]} />
    <Form title="Employment" fields={[['Position', 'Barista'], ['Department', 'Floor'], ['Status', 'Active', 'select'], ['Hourly rate', '24.50'], ['Tax File Number (optional)', '']]} />
  </Page>],
  ['invite', 'Staff invite link', () => <Page title="Invite link" sub="Let new staff register themselves" back="people-staff" footer={['Generate code', 'Share']}>
    <Hero label="Current invite code" value="BF-7Q2K" note="Accounts still need your approval" />
    <Form fields={[['Note (optional)', 'For Sam — weekend barista']]} />
    <List title="How it works" items={[{ t: 'Share the link', icon: 'Share2' }, { t: 'They create an account', icon: 'UserPlus' }, { t: 'You approve them', icon: 'ShieldCheck' }]} />
  </Page>],
  ['people-customers', 'Customers', () => <Page title="People" sub="Customers" tabs={peopleTabs} active="people-customers" action={['UserPlus', 'Add customer', 'customer-new']}>
    <Stats items={[['Total', '1,284'], ['New', '12'], ['Repeat', '63%'], ['Inactive', '86']]} />
    <Search placeholder="Search name, email or phone" />
    <Chips items={['All', 'VIP', 'Loyal', 'New', 'At risk', 'Flagged']} />
    <Chips items={['Total spend', 'Last order', 'Total orders', 'Avg order']} />
    <List title="Customers" meta="Segments" to="msg-segments" items={[{ t: 'Omar Ismail', s: '38 orders · Gold', r: '$690.81', av: 'OI', b: ['VIP', 'amber'], to: 'customer' }, { t: 'Olivia Martin', s: '21 orders · Silver', r: '$433.10', av: 'OM', b: ['Loyal', 'green'], to: 'customer' }, { t: 'Noah Reid', s: '1 order · Blue', r: '$16.50', av: 'NR', b: ['New', 'blue'], to: 'customer' }]} />
  </Page>],
  ['customer', 'Customer profile', () => <Page title="Omar Ismail" sub="Gold member · VIP" back="people-customers" tabs={[['Profile', 'customer'], ['Orders', 'customer-orders'], ['Activity', 'customer-activity'], ['Actions', 'customer-actions']]} active="customer">
    <Stats items={[['Total spend', '$690.81'], ['Orders', '38'], ['Avg order', '$18.18'], ['Last order', 'Today']]} />
    <Stats items={[['Points', '1,240'], ['Stamps', '6 of 9'], ['Free coffees', '2']]} />
    <Form title="Contact information" fields={[['Name', 'Omar Ismail'], ['Email', 'omar@example.com'], ['Phone', '0400 111 222'], ['Birthday DD/MM/YYYY', '04/03/1994'], ['Email marketing', 'on', 'toggle'], ['Allow pay at pickup', 'on', 'toggle']]} />
    <List title="Saved details" items={[{ t: 'Default address', s: '8 Sample Rd, Parramatta', icon: 'MapPin' }, { t: 'Saved payment methods', s: 'Visa ending 4242', icon: 'CreditCard' }]} />
  </Page>],
  ['customer-orders', 'Customer · Orders', () => <Page title="Omar Ismail" sub="Order history" back="people-customers" tabs={[['Profile', 'customer'], ['Orders', 'customer-orders'], ['Activity', 'customer-activity'], ['Actions', 'customer-actions']]} active="customer-orders">
    <List items={[bag('#BF00103', 'Pickup · today', '$21.00', ['Pending', 'amber'], 'order-detail'), bag('#BF00094', 'Pickup · 20 Dec', '$6.91', ['Done', 'navy'], 'order-detail')]} />
    <Actions items={[['Load more orders']]} />
  </Page>],
  ['customer-activity', 'Customer · Activity', () => <Page title="Omar Ismail" sub="Activity" back="people-customers" tabs={[['Profile', 'customer'], ['Orders', 'customer-orders'], ['Activity', 'customer-activity'], ['Actions', 'customer-actions']]} active="customer-activity">
    <Chips items={['All', 'Coffee', 'Rewards', 'Delivery', 'Pickup']} />
    <List items={[{ t: 'Coffee stamp earned', s: 'Today 2:14 pm', icon: 'Coffee' }, { t: 'Reward redeemed', s: 'Free cookie · 18 Dec', icon: 'Gift', tone: 'amber' }]} />
  </Page>],
  ['customer-actions', 'Customer · Actions', () => <Page title="Omar Ismail" sub="Actions" back="people-customers" tabs={[['Profile', 'customer'], ['Orders', 'customer-orders'], ['Activity', 'customer-activity'], ['Actions', 'customer-actions']]} active="customer-actions">
    <Form title="Adjust coffee stamps" fields={[['Amount (+1 or −2)', '+1'], ['Reason (required)', 'Goodwill']]} />
    <Actions items={[['Apply adjustment', 'primary']]} />
    <Form title="Send a notification" fields={[['Title', 'A treat for you'], ['Message', 'Come in this week.', 'area']]} />
    <Actions items={[['Send notification', 'primary']]} />
    <Form title="Flags" fields={[['Follow up', 'off', 'toggle'], ['Flagged', 'off', 'toggle']]} />
  </Page>],
  ['customer-new', 'Add customer', () => <Page title="Add customer" back="people-customers" footer={['Save', 'Cancel', 'people-customers']}>
    <Form fields={[['Name', ''], ['Email', ''], ['Phone (optional)', ''], ['Birthday DD/MM/YYYY', '']]} />
  </Page>],
  ['people-roles', 'Roles & permissions', () => <Page title="People" sub="One place for access control" tabs={peopleTabs} active="people-roles" action={['Plus', 'Create role account', 'role-new']}>
    <List title="Directors and master" meta="Add director" to="role-new" items={[{ t: 'Demo Director', s: 'director@demo.com', av: 'DD', b: ['Director', 'red'], to: 'role-edit' }]} />
    <List title="Managers and supervisors" items={[{ t: 'Demo Manager', s: 'Store manager · 4 areas', av: 'DM', b: ['Manager', 'green'], to: 'role-edit' }, { t: 'Priya Nair', s: 'Supervisor · 2 areas', av: 'PN', b: ['Supervisor', 'blue'], to: 'role-edit' }]} />
    <List title="Staff to promote" items={[{ t: 'Mia Chen', s: 'Currently staff', av: 'MC', to: 'role-edit' }]} />
  </Page>],
  ['role-edit', 'Edit permissions', () => <Page title="Demo Manager" sub="Portal access" back="people-roles" footer={['Save access', 'Cancel', 'people-roles']}>
    <Form title="Role" fields={[['Role type', 'Store Manager', 'select']]} />
    <Form title="Access" fields={['Dashboard', 'Orders', 'Users', 'Timesheets', 'Tasks', 'Products', 'Reports'].map((l) => [l, 'on', 'toggle'] as [string, string, 'toggle'])} />
    <Form title="More access" fields={['Rewards', 'Announcements', 'Settings', 'Pricing', 'Banner', 'Stock', 'Web portal (products & wholesale)'].map((l) => [l, 'off', 'toggle'] as [string, string, 'toggle'])} />
  </Page>],
  ['role-new', 'New role account', () => <Page title="New account" sub="Manager or director" back="people-roles" footer={['Create', 'Cancel', 'people-roles']}>
    <Form fields={[['Full name', ''], ['Email', ''], ['Password (min 8 characters)', ''], ['Role', 'Store Manager', 'select'], ['Notes (optional)', '', 'area']]} />
  </Page>],
  ['people-devices', 'POS devices', () => <Page title="People" sub="Counter iPad logins" tabs={peopleTabs} active="people-devices" action={['Plus', 'Add POS screen', 'device']}>
    <List items={[{ t: 'Merrylands counter', s: 'Last seen 2 min ago', icon: 'Tablet', b: ['Online', 'green'], to: 'device' }, { t: 'Parramatta counter', s: 'Last seen yesterday', icon: 'Tablet', tone: 'navy', b: ['Offline', 'navy'], to: 'device' }]} />
  </Page>],
  ['device', 'POS device', () => <Page title="Merrylands counter" sub="POS screen" back="people-devices" footer={['Save']}>
    <Form fields={[['Screen name', 'Merrylands counter'], ['Email login', 'pos.merrylands@example.com'], ['Store', 'Merrylands', 'select'], ['Active', 'on', 'toggle'], ['Open cash drawer automatically', 'on', 'toggle']]} />
    <Actions items={[['Reset password'], ['Remove', 'danger']]} />
  </Page>],
];

export const products: Screen[] = [
  ['products', 'Products', () => <Page title="Products" sub="66 products" tabs={productTabs} active="products" action={['Plus', 'Add product', 'product-edit']}>
    <Search placeholder="Search products, SKU, category" />
    <Chips items={['All', 'Active', 'Draft', 'Archived', 'Other']} />
    <List title="Catalogue" items={[{ t: 'Biscoff Cookie', s: 'Cookies · available', r: '$8.00', icon: 'Cookie', tone: 'amber', b: ['Featured', 'blue'], to: 'product-edit' }, { t: 'Belgian Hot Choc', s: 'Coffee · available', r: '$6.50', icon: 'Coffee', to: 'product-edit' }, { t: 'Red Velvet Cookie', s: 'Cookies', r: '$8.00', icon: 'Cookie', tone: 'amber', b: ['Sold out', 'red'], to: 'product-edit' }]} />
  </Page>],
  ['product-edit', 'Product editor', () => <Page title="Biscoff Cookie" sub="Edit product and pricing" back="products" footer={['Save', 'Cancel', 'products']}>
    <Form title="Photos" fields={[['Hero image', 'Upload product photo', 'upload'], ['Gallery images', 'Upload', 'upload']]} />
    <Form title="Basic information" fields={[['Product name', 'Biscoff Cookie'], ['Short description', 'Spiced caramel centre'], ['Full description', 'Brown butter dough with a Biscoff centre.', 'area'], ['Category', 'Cookies', 'select'], ['Product type', 'Food', 'select']]} />
    <Form title="Pricing" fields={[['Retail price (AUD)', '8.00'], ['Sale price', ''], ['Cost price', '2.10'], ['Wholesale price', '4.50'], ['GST included', 'on', 'toggle']]} />
    <Form title="Sale and visibility" fields={[['Available for sale', 'on', 'toggle'], ['Featured', 'on', 'toggle'], ['New product badge', 'off', 'toggle'], ['Wholesale available', 'on', 'toggle'], ['Stock status', 'In stock', 'select'], ['Limited drop', 'off', 'toggle']]} />
    <Form title="Access restrictions" fields={[['Pickup only', 'off', 'toggle'], ['Staff only visibility', 'off', 'toggle']]} />
    <Actions items={[['Archive product'], ['Delete permanently', 'danger']]} />
  </Page>],
  ['categories', 'Categories', () => <Page title="Products" sub="Menu order and visibility" tabs={productTabs} active="categories" action={['Plus', 'Add category', 'category-edit']}>
    <List title="Butterfield category order" items={['Cookies', 'Coffee', 'Matcha', 'Tea', 'Soft Serve', 'Boxes', 'Merch', 'Seasonal'].map((t, i) => ({ t, s: i < 4 ? 'Shown on home screen' : 'Menu only', icon: 'GripVertical' as const, to: 'category-edit' }))} />
  </Page>],
  ['category-edit', 'Category editor', () => <Page title="Coffee" sub="Category" back="categories" footer={['Save', 'Cancel', 'categories']}>
    <Form fields={[['Name', 'Coffee'], ['Slug (URL key)', 'coffee'], ['Description', 'Short description', 'area'], ['Category icon', 'Upload icon', 'upload'], ['POS colour', '#087EA8', 'color']]} />
    <Form title="Visibility" fields={[['Show on home screen', 'on', 'toggle'], ['Home display order', '2'], ['Sort order', '2'], ['Visible to customers', 'on', 'toggle'], ['Visible to wholesale', 'off', 'toggle'], ['POS only', 'off', 'toggle']]} />
  </Page>],
  ['options', 'Options', () => <Page title="Products" sub="Option groups" tabs={productTabs} active="options" action={['Plus', 'Add group', 'option-edit']}>
    <List items={[{ t: 'Milk Type', s: '4 options · Coffee', b: ['Required', 'amber'], icon: 'Milk', to: 'option-edit' }, { t: 'Size', s: '2 options · Coffee, Matcha', b: ['Required', 'amber'], icon: 'Ruler', to: 'option-edit' }, { t: 'Extras', s: '3 options', icon: 'CirclePlus', to: 'option-edit' }]} />
  </Page>],
  ['option-edit', 'Option group editor', () => <Page title="Milk Type" sub="Option group" back="options" footer={['Save', 'Cancel', 'options']}>
    <Form title="Group settings" fields={[['Group name', 'Milk Type'], ['Selection type', 'Single choice', 'select'], ['Required', 'on', 'toggle'], ['Applies to categories', 'Coffee, Matcha', 'select'], ['Include specific products', 'Search products…'], ['Exclude specific products', 'Search products…']]} />
    <List title="Options" meta="Add option" items={[{ t: 'Full cream', r: 'Free', b: ['Default', 'blue'], icon: 'GripVertical' }, { t: 'Oat milk', r: '+$0.80', icon: 'GripVertical' }]} />
    <Form title="Option details" fields={[['Option name', 'Oat milk'], ['Price adjustment (AUD)', '0.80'], ['Default selection', 'off', 'toggle']]} />
  </Page>],
];

export const home: Screen[] = [
  ['home', 'Dashboard (shortened)', () => <Page title="Good morning, Alex." sub="Saturday 26 December" action={['CalendarDays', 'Open roster', 'rosters']}>
    <Hero label="Today’s revenue" value="$4,286.40" note="↑ 8.4% vs same time last week" pairs={[['This week', '$26,740'], ['This month', '$98,520']]} />
    <Stats items={[['Active orders', '18', 'right now'], ['Staff on shift', '7', 'clocked in'], ['New customers', '12'], ['Approvals', '4']]} />
    <List title="Needs your attention" items={[{ t: '1 staff account awaiting approval', icon: 'UserCheck', tone: 'red', to: 'people-staff' }, { t: '1 wholesale application pending', icon: 'BriefcaseBusiness', tone: 'red', to: 'wh-accounts' }]} />
    <List title="Live orders" meta="See all" to="orders-app" items={[bag('#BF00103 · Omar Ismail', '4 min ago', '$21.00', ['Pending', 'amber'], 'order-detail')]} />
    <Tiles items={[['Orders', 'ShoppingBag', 'green', 'orders-app'], ['Products', 'Package', 'blue', 'products'], ['Reports', 'ChartColumn', 'blue', 'reports'], ['Staff', 'Users', 'amber', 'people-staff'], ['Notify', 'Bell', 'blue', 'msg-send'], ['Wholesale', 'BriefcaseBusiness', 'amber', 'wh-accounts'], ['Tasks', 'ClipboardList', 'navy', 'tasks'], ['Settings', 'Settings2', 'navy', 'settings']]} />
    <Bars wide title="Today, hour by hour" values={[28, 56, 76, 64, 88, 72, 43, 32]} labels={['7a', '8a', '9a', '10a', '11a', '12p', '1p', '2p']} />
  </Page>],
];

