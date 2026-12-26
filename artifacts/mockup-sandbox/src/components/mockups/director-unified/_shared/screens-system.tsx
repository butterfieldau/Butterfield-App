import { Actions, Chips, Empty, Form, Hero, List, Notice, Page, Search, Stats, Tiles, type Field, type IconName } from './kit';
import type { Screen } from './types';

const msgTabs: [string, string][] = [['Send now', 'msg-send'], ['Scheduled', 'msg-scheduled'], ['Segments', 'msg-segments']];
const rewardTabs: [string, string][] = [['Rewards', 'rewards'], ['Loyalty tiers', 'loyalty'], ['Claims', 'claims']];
const logTabs: [string, string][] = [['Audit log', 'audit'], ['Login history', 'logins']];
const on = (l: string): Field => [l, 'on', 'toggle'];

export const marketing: Screen[] = [
  ['discounts', 'Discount codes', () => <Page title="Discounts" sub="Promotional codes" back="more" action={['Plus', 'New code', 'discount-edit']}>
    <List items={[{ t: 'SUMMER25', s: '25% off · 41 uses', icon: 'Percent', b: ['Active', 'green'], to: 'discount-edit' }, { t: 'FREEDEL', s: 'Free delivery · expired', icon: 'Percent', tone: 'navy', b: ['Ended', 'navy'], to: 'discount-edit' }]} />
  </Page>],
  ['discount-edit', 'Discount editor', () => <Page title="SUMMER25" sub="Discount code" back="discounts" footer={['Save', 'Cancel', 'discounts']}>
    <Form title="Offer" fields={[['Code', 'SUMMER25'], ['Description', 'Summer sale — 25% off all orders'], ['Discount type', 'Percentage', 'select'], ['Value', '25'], ['Max discount AUD (optional)', '20.00'], ['Minimum order AUD (optional)', '']]} />
    <Form title="Limits and eligibility" fields={[['Total usage limit', '200'], ['Per-customer limit', '1'], ['Order types', 'All', 'select'], ['Customers', 'Everyone', 'select'], ['Wholesale eligible', 'off', 'toggle']]} />
    <Form title="Availability" fields={[on('Usable immediately'), ['Expiry date (optional)', '31/12/2026'], ['Internal notes', 'Directors only', 'area']]} />
  </Page>],
  ['rewards', 'Reward catalogue', () => <Page title="Rewards" sub="Loyalty" back="more" tabs={rewardTabs} active="rewards" action={['Plus', 'New reward', 'reward-edit']}>
    <List items={[{ t: 'Free cookie', s: '500 points', icon: 'Gift', b: ['Active', 'green'], to: 'reward-edit' }, { t: 'Free Flat White', s: '350 points · app only', icon: 'Coffee', b: ['Active', 'green'], to: 'reward-edit' }, { t: '$5 off', s: '1,000 points', icon: 'BadgeDollarSign', tone: 'navy', b: ['Inactive', 'navy'], to: 'reward-edit' }]} />
  </Page>],
  ['reward-edit', 'Reward editor', () => <Page title="Free cookie" sub="Reward" back="rewards" footer={['Save', 'Cancel', 'rewards']}>
    <Form fields={[['Name', 'Free cookie'], ['Description', 'What does the customer get?', 'area'], ['Type', 'Free item', 'select'], ['Value (money off)', '5.00'], ['Linked product (optional)', 'Search products'], ['Points', '500'], ['Category', 'Food', 'select'], ['Claim limit', 'Unlimited'], ['Valid days', '30'], ['Minimum order (AUD)', ''], ['Expiry (YYYY-MM-DD)', ''], on('Claimable by customers in app'), ['App-only reward', 'off', 'toggle'], on('Active')]} />
    <Actions items={[['Deactivate'], ['Delete', 'danger']]} />
  </Page>],
  ['claims', 'Claim history', () => <Page title="Rewards" sub="Claim history" back="more" tabs={rewardTabs} active="claims">
    <Chips items={['All', 'Available', 'In cart', 'Redeemed', 'Expired', 'Cancelled']} />
    <List items={[{ t: 'Free cookie · Omar Ismail', s: '18 Dec', b: ['Redeemed', 'green'], icon: 'Gift' }, { t: 'Free Flat White · Olivia Martin', s: '22 Dec', b: ['Available', 'blue'], icon: 'Coffee' }]} />
  </Page>],
  ['loyalty', 'Loyalty tiers', () => <Page title="Rewards" sub="Tier names, thresholds and design" back="more" tabs={rewardTabs} active="loyalty">
    <List items={[['Blue', '$0'], ['Silver', '$200'], ['Gold', '$500'], ['Black', '$1,200']].map(([t, r]) => ({ t, r, s: 'Spend threshold', icon: 'Award' as const, to: 'loyalty-edit' }))} />
    <Notice text="This page sets up tiers. Upgrade rules stay in the customer app." tone="blue" icon="Info" />
  </Page>],
  ['loyalty-edit', 'Loyalty tier editor', () => <Page title="Gold" sub="Loyalty tier" back="loyalty" footer={['Save', 'Cancel', 'loyalty']}>
    <Form title="Tier" fields={[['Tier name', 'Gold'], ['Spend threshold (AUD)', '500'], ['Tier benefits (one per line)', 'Birthday treat\nEarly access', 'area'], ['Reward settings', 'Free coffee on upgrade', 'area']]} />
    <Form title="Card design" fields={[['Gradient start', '#1493FF', 'color'], ['Gradient end', '#0C63D8', 'color'], ['Accent colour', '#FFD166', 'color'], ['Progress colour', '#7FD3FF', 'color']]} />
  </Page>],
  ['banners', 'Banners', () => <Page title="Banners" sub="Customer home screen" back="more" action={['Plus', 'Add slide', 'slide-edit']} footer={['Save banner']}>
    <Hero label="Preview · slide 1 of 2" value="Summer is here" note="Order Soft Serve today" />
    <List title="Slides" items={[{ t: 'Summer is here', s: 'Live', icon: 'Image', toggle: true }, { t: 'New Year boxes', s: 'Hidden', icon: 'Image', toggle: false }, { t: 'Edit slide', icon: 'Pencil', to: 'slide-edit' }]} />
  </Page>],
  ['slide-edit', 'Slide editor', () => <Page title="Slide" sub="Banner" back="banners" footer={['Save', 'Cancel', 'banners']}>
    <Form fields={[['Image', 'Upload banner image', 'upload'], ['Title', 'Summer is here'], ['Subtitle', 'Order Soft Serve today'], ['Button label', 'Order now'], ['Opens', 'Product', 'select'], on('Active')]} />
  </Page>],
  ['msg-send', 'Messages · Send now', () => <Page title="Messages" sub="Push notifications" back="more" tabs={msgTabs} active="msg-send" footer={['Review push', undefined, 'msg-review']}>
    <Form fields={[['Audience', 'All registered devices', 'select'], ['Title', 'A concise title'], ['Message', 'Write the message customers will see', 'area'], ['When someone taps', 'Open the app', 'select']]} />
    <Hero wide={false} label="Preview" value="Butterfield" note="A concise title — your message" />
    <List title="Recent sends" items={[{ t: 'Boxing Day treats', s: 'All customers · today', icon: 'Bell' }]} />
  </Page>],
  ['msg-review', 'Review push', () => <Page title="Send this push now?" sub="Final review" back="msg-send" footer={['Send push now', 'Back', 'msg-send']}>
    <List items={[{ t: 'Audience', r: 'All customers' }, { t: 'Title', r: 'Boxing Day treats' }, { t: 'Opens', r: 'Cookie menu' }]} />
    <Notice text="This reaches phones straight away and can’t be undone." />
  </Page>],
  ['msg-scheduled', 'Messages · Scheduled', () => <Page title="Messages" sub="Planned ahead" back="more" tabs={msgTabs} active="msg-scheduled" action={['Plus', 'Schedule', 'msg-schedule']}>
    <Chips items={['Scheduled', 'Draft', 'Sent', 'Cancelled', 'Failed']} />
    <List items={[{ t: 'New Year’s Eve boxes', s: '31 Dec · 9:00 am · All customers', icon: 'CalendarClock', b: ['Scheduled', 'blue'], to: 'msg-schedule' }]} />
  </Page>],
  ['msg-schedule', 'Schedule a message', () => <Page title="Schedule" sub="Notification" back="msg-scheduled" footer={['Schedule', 'Save draft', 'msg-scheduled']}>
    <Form fields={[['Title', 'New loyalty reward available'], ['Message', 'Let customers know what’s happening.', 'area'], ['Audience', 'All customers', 'select'], ['Send date', '31/12/2026'], ['Send time', '09:00'], ['Image (optional)', 'Add image', 'upload'], ['Action link (optional)', 'https://']]} />
  </Page>],
  ['msg-segments', 'Messages · Segments', () => <Page title="Messages" sub="Customer segments" back="more" tabs={msgTabs} active="msg-segments">
    <List items={[{ t: 'VIP', s: '64 customers', icon: 'Users', tone: 'amber', to: 'segment' }, { t: 'Inactive', s: '86 customers', icon: 'Users', tone: 'navy', to: 'segment' }, { t: 'New this month', s: '112 customers', icon: 'Users', to: 'segment' }]} />
  </Page>],
  ['segment', 'Notify segment', () => <Page title="VIP" sub="64 customers" back="msg-segments" footer={['Send notification', 'Cancel', 'msg-segments']}>
    <Form fields={[['Notification title', 'Special offer for VIP members'], ['Message', 'Write your message here', 'area']]} />
  </Page>],
];

const m = (t: string, s: string, icon: IconName, to: string) => ({ t, s, icon, to });
export const system: Screen[] = [
  ['more', 'More', () => <Page title="More" sub="Everything, once">
    <Tiles items={[['Reports', 'ChartColumn', 'blue', 'reports'], ['Timesheets', 'Clock3', 'amber', 'timesheets'], ['Staff Hub', 'ClipboardList', 'green', 'tasks'], ['Feedback', 'MessageSquare', 'navy', 'feedback']]} />
    <List title="Operations" items={[m('Stores', 'Hours, tables and QR', 'MapPin', 'stores'), m('Delivery', 'Retail and wholesale', 'Truck', 'delivery'), m('Inventory', 'Stock on hand', 'Archive', 'inventory'), m('Build a Box', 'Sizes and add-ons', 'Box', 'box'), m('App Specials', 'Markdowns and combos', 'Zap', 'specials'), m('Recipe Vault', 'PIN protected', 'Lock', 'vault-lock')]} />
    <List title="Wholesale" items={[m('Accounts', 'Applications and credit', 'BriefcaseBusiness', 'wh-accounts'), m('Invoices', 'Unpaid and overdue', 'FileText', 'invoices'), m('Pricing', 'Tiers and volume rules', 'Tag', 'pricing'), m('Security', 'Screenshots and terms', 'Shield', 'wh-security')]} />
    <List title="Marketing" items={[m('Messages', 'Push, scheduled, segments', 'Bell', 'msg-send'), m('Rewards', 'Catalogue, tiers, claims', 'Gift', 'rewards'), m('Discounts', 'Promo codes', 'Percent', 'discounts'), m('Banners', 'Home screen slides', 'Image', 'banners')]} />
    <List title="System" items={[m('Settings', 'General', 'Settings', 'settings'), m('My profile', 'Account and alerts', 'User', 'profile'), m('POS thresholds', 'Manager PIN gates', 'KeyRound', 'thresholds'), m('Security log', 'Audit and logins', 'ShieldCheck', 'audit')]} />
  </Page>],
  ['settings', 'Settings', () => <Page title="Settings" sub="Only what has no page of its own" back="more" footer={['Save']}>
    <Form title="Business" fields={[on('Online ordering')]} />
    <Form title="Announcements in app" fields={[['Title', 'Holiday hours'], ['Message', 'We open 8am on public holidays.', 'area'], on('Active')]} />
    <List title="Shortcuts" items={[m('Stores', 'Open status and daily special', 'MapPin', 'stores'), m('Delivery', 'Fees and slots', 'Truck', 'delivery')]} />
    <Actions items={[['Seed / reset demo accounts']]} />
  </Page>],
  ['profile', 'My profile', () => <Page title="Profile" sub="Demo Director" back="more" footer={['Save', 'Sign out']}>
    <Form title="Details" fields={[['Name', 'Demo Director'], ['Email', 'director@demo.com'], ['Phone', '0400 000 000']]} />
    <List items={[m('My notifications', 'What you get told about', 'BellRing', 'notif'), m('Help & support', 'Mon–Fri 8am–4pm AEST', 'LifeBuoy', 'profile')]} />
  </Page>],
  ['notif', 'My notifications', () => <Page title="Notifications" sub="What to notify me about" back="profile">
    <Form fields={['All notifications', 'New orders', 'Wholesale orders', 'Staff alerts', 'Task alerts', 'Shift updates', 'Team updates', 'Announcements', 'Order updates', 'Account updates'].map(on)} />
  </Page>],
  ['thresholds', 'POS thresholds', () => <Page title="POS thresholds" sub="Manager PIN for sensitive actions" back="more" footer={['Save changes']}>
    <Form title="Refunds" fields={[on('Require PIN for all refunds')]} />
    <Form title="Discounts" fields={[['Ask for PIN above (%)', '20']]} />
    <List title="Current settings" items={[{ t: 'Refunds', r: 'PIN required' }, { t: 'Discounts', r: 'Over 20%' }]} />
  </Page>],
  ['audit', 'Security · Audit', () => <Page title="Security log" sub="Audit events" back="more" tabs={logTabs} active="audit">
    <Search placeholder="Search by name" />
    <Chips items={['All', 'POS', 'Auth', 'Settings', 'Director']} />
    <Chips items={['All time', 'Today', '7 days', '30 days']} on={2} />
    <List items={[{ t: 'Settings changed', s: 'Demo Director · 1:12 pm', icon: 'Settings', to: 'audit-detail' }, { t: 'POS refund', s: 'Mia Chen · 12:40 pm', icon: 'Undo2', tone: 'amber', to: 'audit-detail' }]} />
  </Page>],
  ['audit-detail', 'Audit event', () => <Page title="Settings changed" sub="Demo Director · 1:12 pm" back="audit">
    <Form fields={[['Before', 'delivery_fee: 10.00', 'area'], ['After', 'delivery_fee: 12.00', 'area'], ['Metadata', 'Source: Director portal', 'area']]} />
  </Page>],
  ['logins', 'Security · Logins', () => <Page title="Security log" sub="Login history" back="more" tabs={logTabs} active="logins">
    <Search placeholder="Search by email" />
    <Chips items={['All', 'Success', 'Failed']} />
    <List items={[{ t: 'director@demo.com', s: 'Today 9:02 am', b: ['Success', 'green'], icon: 'LogIn', tone: 'green' }, { t: 'unknown@example.com', s: 'Yesterday', b: ['Failed', 'red'], icon: 'LogIn', tone: 'red' }]} />
  </Page>],
  ['vault-lock', 'Vault · Locked', () => <Page title="Recipe Vault" sub="Locked" back="more" footer={['Unlock', 'Use Face ID', 'vault']}>
    <Empty icon="Lock" title="Enter your vault PIN" text="Recipes and costs are private to directors." />
    <Form fields={[['PIN', '••••']]} />
  </Page>],
  ['vault', 'Vault · Recipes', () => <Page title="Recipe Vault" sub="Unlocked" back="more" action={['Plus', 'New recipe', 'recipe-edit']}>
    <Stats items={[['Recipes', '24'], ['Avg batch cost', '$38'], ['Categories', '5']]} />
    <Search placeholder="Search recipes" />
    <List title="Recipes" meta="Security" to="vault-security" items={[{ t: 'Classic Choc Chip', s: 'Cookies · batch of 48', r: '$36.20', icon: 'ChefHat', tone: 'amber', to: 'recipe' }, { t: 'Biscoff', s: 'Cookies · batch of 36', r: '$41.00', icon: 'ChefHat', tone: 'amber', to: 'recipe' }]} />
  </Page>],
  ['recipe', 'Recipe', () => <Page title="Classic Choc Chip" sub="Batch of 48" back="vault" footer={['Edit', undefined, 'recipe-edit']}>
    <Hero label="Batch cost" value="$36.20" note="$0.75 per cookie" />
    <List title="Ingredients" items={[{ t: 'Plain flour', s: '2 kg', r: '$4.80' }, { t: 'Butter', s: '1.2 kg', r: '$14.40' }, { t: 'Choc chips', s: '1 kg', r: '$17.00' }]} />
    <Form title="Method" fields={[['Steps', 'Cream butter and sugar. Fold in flour and chips. Rest, portion, bake.', 'area']]} />
  </Page>],
  ['recipe-edit', 'Recipe editor', () => <Page title="Edit recipe" back="vault" footer={['Save', 'Cancel', 'vault']}>
    <Form fields={[['Name', 'Classic Choc Chip'], ['Category', 'Cookies', 'select'], ['Batch yield', '48'], ['Ingredients', 'Plain flour, 2 kg, 4.80', 'area'], ['Method', '', 'area']]} />
  </Page>],
  ['vault-security', 'Vault security', () => <Page title="Vault security" back="vault">
    <List items={[m('Change PIN', 'Update your vault PIN', 'KeyRound', 'vault-lock'), m('Manage categories', 'Recipe groups', 'Folder', 'vault'), m('Lock vault now', 'Require PIN again', 'Lock', 'vault-lock')]} />
  </Page>],
];
