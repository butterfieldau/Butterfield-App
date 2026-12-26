import { Actions, Bars, Chips, Empty, Form, Hero, List, Notice, Page, Search, Stats, type Field } from './kit';
import type { Screen } from './types';

const priceTabs: [string, string][] = [['Tiers', 'pricing'], ['Volume rules', 'pricing-breaks'], ['Overrides', 'pricing-custom'], ['Assign', 'pricing-assign']];
const delTabs: [string, string][] = [['Retail', 'delivery'], ['Wholesale', 'delivery-wholesale']];
const on = (l: string): Field => [l, 'on', 'toggle'];

export const wholesale: Screen[] = [
  ['wh-accounts', 'Wholesale accounts', () => <Page title="Accounts" sub="Wholesale" back="more" action={['Plus', 'Add account', 'wh-account-new']}>
    <Search placeholder="Search business, ABN or contact" />
    <Chips items={['All', 'Approved', 'Pending', 'Rejected', 'Suspended']} />
    <List title="Applications" items={[{ t: 'Juniper & Rye', s: 'Applied 24 Dec · ABN 12 345 678 901', icon: 'BriefcaseBusiness', tone: 'amber', b: ['Pending', 'amber'], to: 'wh-account' }]} />
    <List title="Accounts" items={[{ t: 'Harbour Lane Café', s: 'Gold tier · Net 14', r: '$798', icon: 'BriefcaseBusiness', b: ['Approved', 'green'], to: 'wh-account' }, { t: 'Demo Wholesale Co.', s: 'Silver tier · pay upfront', icon: 'BriefcaseBusiness', b: ['Approved', 'green'], to: 'wh-account' }]} />
  </Page>],
  ['wh-account', 'Wholesale account', () => <Page title="Harbour Lane Café" sub="Approved · Gold tier" back="wh-accounts" tabs={[['Account', 'wh-account'], ['Orders & payments', 'wh-account-orders']]} active="wh-account" footer={['Save changes', 'Suspend']}>
    <Form title="Business details" fields={[['Company name', 'Harbour Lane Café Pty Ltd'], ['ABN', '12 345 678 901'], ['Contact name', 'Sam Lee'], ['Contact email', 'sam@example.com'], ['Contact phone', '0400 000 000'], ['Pricing tier', 'Gold', 'select'], ['Business hours', 'Mon–Fri 8am–4pm'], ['Referred via', 'Website']]} />
    <Form title="Account manager" fields={[['Manager name', 'Sarah Thompson'], ['Manager phone', '0400 222 333'], ['Manager email', 'sarah@example.com']]} />
    <Form title="Credit" fields={[on('Credit account'), ['Credit limit (AUD)', '5000'], ['Payment terms', 'Net 14'], ['Internal credit notes', 'Reviewed yearly', 'area']]} />
    <Form title="Invoice delivery" fields={[['Accounts team email', 'accounts@example.com']]} />
  </Page>],
  ['wh-account-orders', 'Account · Orders', () => <Page title="Harbour Lane Café" sub="Orders and payments" back="wh-accounts" tabs={[['Account', 'wh-account'], ['Orders & payments', 'wh-account-orders']]} active="wh-account-orders">
    <Stats items={[['Credit used', '$798'], ['Credit limit', '$5,000']]} />
    <List title="Orders" items={[{ t: 'WS00008', s: '24 Dec', r: '$486.00', b: ['Confirmed', 'blue'], to: 'wholesale-order' }, { t: 'WS00005', s: '1 Dec', r: '$312.40', b: ['Overdue', 'red'], to: 'wholesale-order' }]} />
    <Actions items={[['Account statement', 'primary', 'statement']]} />
  </Page>],
  ['wh-account-new', 'Add wholesale account', () => <Page title="New account" sub="Wholesale" back="wh-accounts" footer={['Create account', 'Cancel', 'wh-accounts']}>
    <Form title="Contact" fields={[['Full name', ''], ['Email address', ''], ['Temporary password', ''], ['Phone (optional)', '']]} />
    <Form title="Company details" fields={[['Company name', ''], ['ABN (optional)', ''], ['Company phone (optional)', '']]} />
  </Page>],
  ['invoices', 'Invoices', () => <Page title="Invoices" sub="Wholesale" back="more">
    <Hero label="Outstanding" value="$1,920.00" pairs={[['Overdue', '$312.40'], ['Paid this month', '$4,180']]} />
    <Chips items={['All', 'Unpaid', 'Overdue', 'Paid']} />
    <List items={[{ t: 'INV-0042 · Harbour Lane Café', s: 'Due 2 Jan', r: '$486.00', b: ['Unpaid', 'amber'], icon: 'FileText', tone: 'amber', to: 'invoice-detail' }, { t: 'INV-0039 · Juniper & Rye', s: 'Due 14 Dec', r: '$312.40', b: ['Overdue', 'red'], icon: 'FileText', tone: 'red', to: 'invoice-detail' }, { t: 'INV-0038 · Demo Wholesale', s: 'Paid 21 Dec', r: '$90.27', b: ['Paid', 'green'], icon: 'FileText', tone: 'green', to: 'invoice-detail' }]} />
  </Page>],
  ['invoice-detail', 'Invoice detail', () => <Page title="INV-0042" sub="Harbour Lane Café · Unpaid" back="invoices" footer={['Mark as paid', 'Download PDF']}>
    <Hero label="Total (AUD)" value="$486.00" pairs={[['Products (ex. GST)', '$431.82'], ['Delivery', '$12.00']]} />
    <List title="Billing details" items={[{ t: 'Company', s: 'Harbour Lane Café Pty Ltd' }, { t: 'ABN', s: '12 345 678 901' }, { t: 'Accounts', s: 'accounts@example.com' }, { t: 'Address', s: '3 Wharf St, Sydney' }]} />
    <List title="Order details" items={[{ t: 'Order #', r: 'WS00008', to: 'wholesale-order' }, { t: 'PO ref', r: 'PO-2044' }, { t: 'Issued', r: '24 Dec' }]} />
    <Form fields={[['Payment reference (optional)', 'e.g. EFT receipt']]} />
  </Page>],
  ['pricing', 'Pricing · Tiers', () => <Page title="Pricing" sub="Wholesale" back="more" tabs={priceTabs} active="pricing" action={['Plus', 'New tier', 'tier-edit']}>
    <List title="Wholesale tiers" items={[{ t: 'Gold', s: '30% off · 12 customers', icon: 'Tag', tone: 'amber', to: 'tier-edit' }, { t: 'Silver', s: '20% off · 8 customers', icon: 'Tag', tone: 'navy', to: 'tier-edit' }, { t: 'Trade', s: '10% off · 4 customers', icon: 'Tag', to: 'tier-edit' }]} />
  </Page>],
  ['tier-edit', 'Tier editor', () => <Page title="Gold" sub="Pricing tier" back="pricing" footer={['Save', 'Archive', 'pricing']}>
    <Form fields={[['Tier name', 'Gold'], ['Description', 'High-volume partners', 'area'], ['Default discount % off standard wholesale', '30'], ['Status', 'Active', 'select']]} />
    <List title="Product prices" items={[{ t: 'Classic Choc Chip', r: '$4.20' }, { t: 'Biscoff Cookie', r: '$4.50' }]} />
  </Page>],
  ['pricing-breaks', 'Pricing · Volume rules', () => <Page title="Pricing" sub="Quantity breaks" back="more" tabs={priceTabs} active="pricing-breaks" action={['Plus', 'New rule', 'rule-edit']}>
    <Chips items={['All tiers', 'Gold', 'Silver', 'Customers']} />
    <Search placeholder="Filter products" />
    <List title="All volume rules" items={[{ t: 'Classic Choc Chip', s: 'Gold · 24+ $4.00 · 48+ $3.80', icon: 'Layers', to: 'rule-edit' }, { t: 'Biscoff Cookie', s: 'Silver · 24+ 5% off', icon: 'Layers', to: 'rule-edit' }]} />
  </Page>],
  ['rule-edit', 'Volume rule editor', () => <Page title="Volume rule" back="pricing-breaks" footer={['Save', 'Cancel', 'pricing-breaks']}>
    <Form fields={[['Applies to', 'Gold tier', 'select'], ['Product', 'Classic Choc Chip', 'select'], ['Pricing type', 'Set price per unit', 'select']]} />
    <List title="Quantity break schedule" meta="Add another break" items={[{ t: 'Min 24', r: '$4.00 each' }, { t: 'Min 48', r: '$3.80 each' }]} />
  </Page>],
  ['pricing-custom', 'Pricing · Overrides', () => <Page title="Pricing" sub="Customer overrides" back="more" tabs={priceTabs} active="pricing-custom" action={['Plus', 'New override', 'override-edit']}>
    <List items={[{ t: 'Harbour Lane Café', s: 'Biscoff Cookie · $4.10', icon: 'UserCog', b: ['Active', 'green'], to: 'override-edit' }]} />
  </Page>],
  ['override-edit', 'Override editor', () => <Page title="Override" back="pricing-custom" footer={['Save', 'Cancel', 'pricing-custom']}>
    <Form fields={[['Customer', 'Harbour Lane Café', 'select'], ['Product', 'Biscoff Cookie', 'select'], ['Price per unit (AUD)', '4.10'], on('Active')]} />
  </Page>],
  ['pricing-assign', 'Pricing · Assign', () => <Page title="Pricing" sub="Assign tiers" back="more" tabs={priceTabs} active="pricing-assign">
    <Form fields={[['Harbour Lane Café', 'Gold', 'select'], ['Demo Wholesale Co.', 'Silver', 'select'], ['Juniper & Rye', 'No tier', 'select']]} />
  </Page>],
  ['wh-security', 'Security events', () => <Page title="Security" sub="Wholesale screenshots and terms" back="more" tabs={[['Security events', 'wh-security'], ['Terms acceptances', 'wh-terms']]} active="wh-security">
    <Search placeholder="Business name" />
    <Form fields={[['Event type', 'All events', 'select']]} />
    <List items={[{ t: 'Screenshot taken', s: 'Harbour Lane Café · 2:02 pm', icon: 'Camera', tone: 'red' }, { t: 'Pricing viewed', s: 'Demo Wholesale Co. · 11:40 am', icon: 'Eye' }]} />
  </Page>],
  ['wh-terms', 'Terms acceptances', () => <Page title="Security" sub="Wholesale screenshots and terms" back="more" tabs={[['Security events', 'wh-security'], ['Terms acceptances', 'wh-terms']]} active="wh-terms">
    <Search placeholder="Business name" />
    <List items={[{ t: 'Harbour Lane Café', s: 'Accepted 2 Dec · Sam Lee', icon: 'FileCheck', tone: 'green' }]} />
  </Page>],
];

export const operations: Screen[] = [
  ['stores', 'Store locations', () => <Page title="Stores" sub="Locations, hours and devices" back="more" action={['Plus', 'Add store', 'store-edit']}>
    <List items={[{ t: 'Butterfield Merrylands', s: 'Pickup · Delivery', icon: 'MapPin', b: ['Open', 'green'], to: 'store' }, { t: 'Butterfield Parramatta', s: 'Pickup', icon: 'MapPin', tone: 'amber', b: ['Coming soon', 'amber'], to: 'store' }]} />
  </Page>],
  ['store', 'Store overview', () => <Page title="Merrylands" sub="Open until 8:00 pm" back="stores" tabs={[['Overview', 'store'], ['Details', 'store-edit'], ['Tables & QR', 'tables']]} active="store">
    <Form title="Today" fields={[on('Store open'), ['Status', 'Open', 'select'], ['Daily special', 'Free cookie with large coffee']]} />
    <List title="Opening hours" meta="Edit" to="store-hours" items={[{ t: 'Monday – Friday', r: '7am – 8pm', icon: 'Clock3' }, { t: 'Saturday – Sunday', r: '8am – 9pm', icon: 'Clock3' }]} />
  </Page>],
  ['store-hours', 'Opening hours', () => <Page title="Opening hours" sub="Merrylands" back="store" footer={['Save', 'Cancel', 'store']}>
    {['Monday – Friday', 'Saturday', 'Sunday'].map((d) => <Form key={d} title={d} fields={[on('Open'), ['Opens', '7:00 am', 'select'], ['Closes', '8:00 pm', 'select']]} />)}
  </Page>],
  ['store-edit', 'Store editor', () => <Page title="Merrylands" sub="Store details" back="stores" tabs={[['Overview', 'store'], ['Details', 'store-edit'], ['Tables & QR', 'tables']]} active="store-edit" footer={['Save', 'Cancel', 'store']}>
    <Form title="Store details" fields={[['Search store address', ''], ['Store name', 'Butterfield Merrylands'], ['Street address', '123 Main St'], ['Suburb', 'Merrylands'], ['State', 'NSW'], ['Postcode', '2160'], ['Phone', '+61 2 9000 0000'], ['Email', 'merrylands@example.com'], ['Website', 'https://example.com'], ['Store image', 'Upload image', 'upload']]} />
    <Form title="Pickup and service" fields={[on('Pickup available'), on('Delivery available'), ['Pickup order cut-off', '16:00']]} />
    <Form title="Location and geofence" fields={[['Latitude', '-33.8349'], ['Longitude', '150.9942'], ['Geofence radius (m)', '100']]} />
    <Actions items={[['Delete store', 'danger']]} />
  </Page>],
  ['tables', 'Tables & QR', () => <Page title="Merrylands" sub="Table ordering codes" back="stores" tabs={[['Overview', 'store'], ['Details', 'store-edit'], ['Tables & QR', 'tables']]} active="tables">
    <List items={['Table 1', 'Table 2', 'Table 3', 'Table 4'].map((t) => ({ t, s: 'Scan to order', icon: 'QrCode' as const, to: 'table-qr' }))} />
    <Actions items={[['Add table', 'primary']]} />
  </Page>],
  ['table-qr', 'Table QR code', () => <Page title="Table 3" sub="QR code" back="tables" footer={['Copy link', 'Print']}>
    <Empty icon="QrCode" title="Table 3 · Merrylands" text="Customers scan this code to order." />
  </Page>],
  ['delivery', 'Delivery · Retail', () => <Page title="Delivery" sub="Retail slots, fee and eligibility" back="more" tabs={delTabs} active="delivery" footer={['Save changes']}>
    <Form title="Service" fields={[on('Retail delivery'), ['Delivery fee (AUD)', '12.00']]} />
    <List title="Delivery slots" meta="Add slot" to="slot-edit" items={[{ t: 'Monday', s: 'Order by Saturday 9pm · 8am–5pm', icon: 'Truck', to: 'slot-edit' }, { t: 'Thursday', s: 'Order by Tuesday 9pm · 8am–5pm', icon: 'Truck', to: 'slot-edit' }]} />
    <List title="Blackout dates" meta="Add date" items={[{ t: '01/01/2027', s: 'New Year’s Day', icon: 'CalendarOff', tone: 'red' }]} />
    <List title="Category eligibility" items={[{ t: 'Cookies', toggle: true }, { t: 'Coffee', s: 'Pickup only', toggle: false }, { t: 'Soft Serve', s: 'Pickup only', toggle: false }]} />
  </Page>],
  ['slot-edit', 'Delivery slot editor', () => <Page title="Delivery slot" back="delivery" footer={['Save slot', 'Cancel', 'delivery']}>
    <Form fields={[['Delivery day', 'Monday', 'select'], ['Order cut-off day', 'Saturday', 'select'], ['Cut-off hour', '21'], ['Window opens', '8am'], ['Window closes', '5pm']]} />
    <Notice text="Orders placed by Saturday 9pm arrive Monday, 8am–5pm." tone="blue" icon="Info" />
  </Page>],
  ['delivery-wholesale', 'Delivery · Wholesale', () => <Page title="Delivery" sub="Wholesale windows and reminders" back="more" tabs={delTabs} active="delivery-wholesale" footer={['Save changes']}>
    <Form title="Delivery windows" fields={[['Cut-off day', 'Friday', 'select'], ['Cut-off time', '2:00 pm'], ['Delivery opens', '8:00 am'], ['Delivery closes', '5:00 pm']]} />
    <Form title="Push notifications" fields={[on('Cut-off reminders')]} />
  </Page>],
  ['inventory', 'Inventory', () => <Page title="Inventory" sub="Stock on hand" back="more" action={['Plus', 'Add item', 'stock-edit']}>
    <Notice text="2 items are low on stock." />
    <Search placeholder="Search items or supplier" />
    <Chips items={['All', 'Dairy', 'Dry goods', 'Packaging']} />
    <List title="Items" meta="Categories" to="stock-categories" items={[{ t: 'Full cream milk', s: 'Dairy · alert at 10 L', r: '6 L', b: ['Low', 'red'], icon: 'Milk', tone: 'red', to: 'stock-qty' }, { t: 'Plain flour', s: 'Dry goods', r: '42 kg', icon: 'Wheat', tone: 'amber', to: 'stock-qty' }, { t: '6-pack boxes', s: 'Packaging', r: '180', icon: 'Box', to: 'stock-qty' }]} />
  </Page>],
  ['stock-qty', 'Adjust quantity', () => <Page title="Full cream milk" sub="Current: 6 L" back="inventory" footer={['Save', 'Cancel', 'inventory']}>
    <Form fields={[['New quantity', '20'], ['Notes', 'Delivery received', 'area']]} />
    <Actions items={[['Edit item', 'secondary', 'stock-edit']]} />
  </Page>],
  ['stock-edit', 'Stock item editor', () => <Page title="Stock item" back="inventory" footer={['Save', 'Cancel', 'inventory']}>
    <Form fields={[['Item name', 'Full cream milk'], ['Category', 'Dairy', 'select'], ['Unit', 'L', 'select'], ['Current qty', '6'], ['Low stock alert (0 = off)', '10'], ['Cost per unit (AUD)', '2.40'], ['Supplier', 'Supplier name'], ['Notes', '', 'area']]} />
    <Actions items={[['Delete item', 'danger']]} />
  </Page>],
  ['stock-categories', 'Stock categories', () => <Page title="Categories" sub="Inventory" back="inventory">
    <Form fields={[['New category name', '']]} />
    <List items={[{ t: 'Dairy', b: ['In use', 'blue'] }, { t: 'Dry goods', b: ['In use', 'blue'] }, { t: 'Cleaning', icon: 'Trash2', tone: 'red' }]} />
  </Page>],
  ['box', 'Build a Box', () => <Page title="Build a Box" sub="Sizes, exclusions and premium add-ons" back="more" footer={['Save']}>
    <List title="Size tiers" meta="Add size" to="box-size" items={[{ t: '4-Pack', s: '4 slots', r: '$28', icon: 'Box', to: 'box-size' }, { t: '6-Pack', s: '6 slots', r: '$39', icon: 'Box', to: 'box-size' }]} />
    <List title="Cookies in picker" items={[{ t: 'Biscoff Cookie', s: 'Premium +$1.00', toggle: true }, { t: 'Classic Choc Chip', toggle: true }, { t: 'Red Velvet', s: 'Hidden from picker', toggle: false }]} />
  </Page>],
  ['box-size', 'Box size editor', () => <Page title="6-Pack" sub="Size tier" back="box" footer={['Save', 'Cancel', 'box']}>
    <Form fields={[['Label', '6-Pack'], ['Slots', '6'], ['Price (AUD)', '39.00'], ['Photo', 'Upload photo', 'upload']]} />
    <Actions items={[['Remove photo'], ['Delete size', 'danger']]} />
  </Page>],
  ['specials', 'App Specials', () => <Page title="App Specials" sub="Directors only · customer app only" back="more" action={['Plus', 'New special', 'special-edit']}>
    <Form fields={[on('Show specials to customers')]} />
    <Chips items={['All', 'Live', 'Scheduled', 'Paused', 'Draft', 'Ended']} />
    <List items={[{ t: 'Cookie + Soft Serve', s: 'Combo · ends 31 Dec', r: '$12.00', b: ['Live', 'green'], icon: 'Zap', to: 'special-edit' }, { t: 'New Year markdown', s: 'Starts 1 Jan', b: ['Scheduled', 'blue'], icon: 'Zap', to: 'special-edit' }]} />
  </Page>],
  ['special-edit', 'Special editor', () => <Page title="Cookie + Soft Serve" sub="Combo" back="specials" footer={['Publish', 'Save draft', 'specials']}>
    <Form fields={[['Type', 'Cookie + Soft Serve combo', 'select'], ['Name', 'Cookie + Soft Serve'], ['Price (AUD)', '12.00']]} />
    <Form title="Schedule" fields={[['Start date', '2026-12-26'], ['Start time', '09:00'], ['End date', '2026-12-31'], ['End time', '21:00']]} />
    <List title="Slots" meta="Add slot" items={[{ t: 'Cookie', s: '8 eligible products · included', to: 'special-products' }, { t: 'Soft serve', s: '3 eligible products · paid extra', to: 'special-products' }]} />
    <Hero wide={false} label="Customer preview" value="$12.00" note="Cookie + Soft Serve" />
  </Page>],
  ['special-products', 'Choose products', () => <Page title="Eligible products" sub="Cookie slot" back="special-edit" footer={['Add products', 'Back', 'special-edit']}>
    <Search placeholder="Search products" />
    <List items={[{ t: 'Biscoff Cookie', check: true }, { t: 'Classic Choc Chip', check: true }, { t: 'Red Velvet', check: false }]} />
  </Page>],
];
