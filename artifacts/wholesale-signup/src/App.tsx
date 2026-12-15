import { useEffect, useMemo, useState } from 'react';
import type { FormEvent } from 'react';
import { QueryClient, QueryClientProvider, useQueryClient } from '@tanstack/react-query';
import { Router as WouterRouter } from 'wouter';
import {
  AlertCircle, ArrowRight, BadgeCheck, Building2, Check, ChevronDown, ChevronUp,
  ClipboardCheck, Eye, EyeOff, LockKeyhole, LogOut, Search, ShieldCheck, Sparkles,
  Store, UserRound, Users,
} from 'lucide-react';
import {
  getGetWholesaleOnboardMetaQueryKey,
  useGetWholesaleOnboardMeta,
  useRegisterWholesaleAccount,
  useStaffWebLogin,
} from '@workspace/api-client-react';
import type { WholesaleOnboardInput } from '@workspace/api-client-react';

type StaffUser = { id: string; email: string; role: string; name: string };
type FormValues = WholesaleOnboardInput;
const blankForm: FormValues = {
  companyName: '', contactName: '', phone: '', abn: '', email: '', password: '',
  deliveryAddress: '', suburb: '', state: '', postcode: '', accountsEmail: '',
  tierId: '', notes: '',
};
const states = ['NSW', 'VIC', 'QLD', 'WA', 'SA', 'TAS', 'ACT', 'NT'];

function getStatus(error: unknown) {
  if (!error || typeof error !== 'object') return undefined;
  const e = error as { status?: number; response?: { status?: number }; cause?: { status?: number } };
  return e.status ?? e.response?.status ?? e.cause?.status;
}
function getMessage(error: unknown, fallback: string) {
  if (error && typeof error === 'object') {
    const e = error as { message?: string; payload?: { message?: string }; response?: { data?: { message?: string } } };
    return e.payload?.message ?? e.response?.data?.message ?? e.message ?? fallback;
  }
  return fallback;
}
function readUser(): StaffUser | null {
  try {
    const raw = sessionStorage.getItem('bf_ws_onboard_user');
    return raw ? JSON.parse(raw) as StaffUser : null;
  } catch { return null; }
}
function TextField({ label, value, onChange, placeholder, type = 'text', required = false, hint, action, onAction, testId, className = '' }: {
  label: string; value: string; onChange: (value: string) => void; placeholder?: string;
  type?: string; required?: boolean; hint?: string; action?: string; onAction?: () => void; testId: string; className?: string;
}) {
  return <div className={`field ${className}`}>
    <label htmlFor={testId}>{label}{required && <span className="required"> *</span>}</label>
    <div className="control-wrap">
      <input id={testId} data-testid={testId} type={type} required={required} value={value} placeholder={placeholder} onChange={e => onChange(e.target.value)} className={action ? 'has-action' : ''} />
      {action && <button type="button" className="input-action" onClick={onAction} data-testid={`button-${testId}-action`}>{action}</button>}
    </div>
    {hint && <div className="hint">{hint}</div>}
  </div>;
}
function PasswordField({ label, value, onChange, required, action, onAction, hint, testId }: {
  label: string; value: string; onChange: (value: string) => void; required?: boolean; action?: string; onAction?: () => void; hint?: string; testId: string;
}) {
  const [visible, setVisible] = useState(false);
  return <div className="field">
    <label htmlFor={testId}>{label}{required && <span className="required"> *</span>}</label>
    <div className="control-wrap">
      <input id={testId} data-testid={testId} className={action ? 'has-action' : 'password-input'} type={visible ? 'text' : 'password'} value={value} onChange={e => onChange(e.target.value)} required={required} autoComplete="new-password" placeholder="At least 6 characters" />
      <button type="button" className="input-toggle" style={action ? { right: 57 } : undefined} onClick={() => setVisible(v => !v)} aria-label={visible ? 'Hide password' : 'Show password'} data-testid={`button-${testId}-visibility`}>{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>
      {action && <button type="button" className="input-action" onClick={onAction} data-testid={`button-${testId}-generate`}>{action}</button>}
    </div>
    {hint && <div className="hint">{hint}</div>}
  </div>;
}
function ErrorAlert({ children }: { children: string }) {
  return <div className="error-alert" role="alert" data-testid="alert-error"><AlertCircle size={16} /> <span>{children}</span></div>;
}
function SignIn({ onSignedIn }: { onSignedIn: (token: string, user: StaffUser) => void }) {
  const login = useStaffWebLogin();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [visible, setVisible] = useState(false);
  const [error, setError] = useState('');
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError('');
    login.mutate({ data: { email: email.trim(), password } }, {
      onSuccess: result => {
        if (!['manager', 'director', 'master'].includes(result.user.role)) {
          sessionStorage.removeItem('bf_ws_onboard_token');
          sessionStorage.removeItem('bf_ws_onboard_user');
          setError('This link is for Butterfield managers and directors only.');
          return;
        }
        onSignedIn(result.token, result.user);
      },
      onError: err => setError(getMessage(err, 'We couldn’t sign you in. Check your details and try again.')),
    });
  };
  return <main className="signin-page">
    <section className="signin-visual">
      <img className="logo-white" src={`${import.meta.env.BASE_URL}logo-white.png`} alt="Butterfield Cookies" />
      <div className="visual-copy">
        <div className="visual-kicker">A better start for every new partner</div>
        <h1>Good things<br />start together.</h1>
        <p>Welcome new wholesale customers in minutes. Create their account, share their login, and they’re ready to order.</p>
      </div>
      <div className="visual-footer">Butterfield Cookies · Wholesale partner onboarding</div>
    </section>
    <section className="signin-main">
      <form className="signin-card" onSubmit={submit}>
        <img className="signin-mobile-logo" src={`${import.meta.env.BASE_URL}logo-blue.png`} alt="Butterfield Cookies" />
        <div className="eyebrow">Manager & director access</div>
        <h2>Wholesale Registration</h2>
        <p className="subcopy">Sign in with your Butterfield staff account to onboard a wholesale customer.</p>
        {error && <ErrorAlert>{error}</ErrorAlert>}
        <div className="form-stack">
          <TextField label="Work email" value={email} onChange={setEmail} placeholder="name@butterfieldcookies.com" required type="email" testId="input-staff-email" />
          <div className="field">
            <label htmlFor="input-staff-password">Password<span className="required"> *</span></label>
            <div className="control-wrap">
              <input id="input-staff-password" data-testid="input-staff-password" className="password-input" type={visible ? 'text' : 'password'} value={password} onChange={e => setPassword(e.target.value)} placeholder="Your staff password" required autoComplete="current-password" />
              <button type="button" className="input-toggle" onClick={() => setVisible(v => !v)} aria-label={visible ? 'Hide password' : 'Show password'} data-testid="button-staff-password-visibility">{visible ? <EyeOff size={16} /> : <Eye size={16} />}</button>
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-large" disabled={login.isPending} data-testid="button-sign-in">
            {login.isPending ? <><span className="spinner" /> Signing in…</> : <>Sign in to continue <ArrowRight size={16} /></>}
          </button>
        </div>
        <p className="signin-foot"><LockKeyhole size={12} style={{ verticalAlign: 'middle', marginRight: 5 }} /> Secure access for Butterfield team members</p>
      </form>
    </section>
  </main>;
}
function Workspace({ user, onSignOut }: { user: StaffUser; onSignOut: () => void }) {
  const queryClient = useQueryClient();
  const metaQuery = useGetWholesaleOnboardMeta({
    query: {
      enabled: true,
      queryKey: getGetWholesaleOnboardMetaQueryKey(),
      retry: false,
    },
  });
  const register = useRegisterWholesaleAccount({ mutation: { retry: false } });
  const [values, setValues] = useState<FormValues>(blankForm);
  const [formError, setFormError] = useState('');
  const [optionalOpen, setOptionalOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [created, setCreated] = useState<WholesaleOnboardInput | null>(null);
  const [createdAccount, setCreatedAccount] = useState<{ companyName: string; email: string; status: string; id: string } | null>(null);
  const [createdVisible, setCreatedVisible] = useState(false);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (metaQuery.isError && [401, 403].includes(getStatus(metaQuery.error) ?? 0)) onSignOut();
  }, [metaQuery.isError, metaQuery.error, onSignOut]);
  const update = (key: keyof FormValues, value: string) => setValues(prev => ({ ...prev, [key]: value }));
  const generatePassword = () => {
    const words = ['Cookie', 'Butter', 'Crumb', 'Biscuit'];
    const word = words[Math.floor(Math.random() * words.length)];
    update('password', `${word}-${Math.floor(1000 + Math.random() * 9000)}`);
  };
  const filteredAccounts = useMemo(() => {
    const accounts = metaQuery.data?.recentAccounts ?? [];
    const q = search.trim().toLowerCase();
    return q ? accounts.filter(a => [a.companyName, a.contactName, a.email].some(v => v?.toLowerCase().includes(q))) : accounts;
  }, [metaQuery.data?.recentAccounts, search]);
  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setFormError('');
    if (!values.companyName.trim() || !values.contactName.trim() || !values.email.trim() || values.password.length < 6) {
      setFormError('Add the business name, contact name, login email, and a password of at least 6 characters.');
      return;
    }
    const tierId = values.tierId || metaQuery.data?.tiers.find(t => t.name.toLowerCase() === 'standard')?.id || metaQuery.data?.tiers[0]?.id || '';
    const payload = {
      ...values,
      companyName: values.companyName.trim(),
      contactName: values.contactName.trim(),
      email: values.email.trim(),
      phone: values.phone?.trim() || undefined,
      abn: values.abn?.trim() || undefined,
      deliveryAddress: values.deliveryAddress?.trim() || undefined,
      suburb: values.suburb?.trim() || undefined,
      state: values.state || undefined,
      postcode: values.postcode?.trim() || undefined,
      accountsEmail: values.accountsEmail?.trim() || undefined,
      notes: values.notes?.trim() || undefined,
      tierId: tierId || undefined,
    };
    register.mutate({ data: payload }, {
      onSuccess: result => {
        setCreated(payload);
        setCreatedAccount(result.account);
        setCreatedVisible(false);
        setCopied(false);
        queryClient.invalidateQueries({ queryKey: getGetWholesaleOnboardMetaQueryKey() });
      },
      onError: error => setFormError(getMessage(error, 'We couldn’t create this account. Please check the details and try again.')),
    });
  };
  const copyDetails = async () => {
    if (!created) return;
    const text = `Welcome to Butterfield Cookies, ${created.companyName}! Your wholesale account is ready.\n\nLogin email: ${created.email}\nPassword: ${created.password}\n\nDownload the Butterfield Cookies app and sign in with these details to start ordering.`;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setFormError('Clipboard access was blocked. You can select and copy the login details above.');
    }
  };
  const resetForm = () => {
    setCreated(null); setCreatedAccount(null); setValues(blankForm); setFormError(''); setOptionalOpen(false); setCopied(false);
  };

  return <div className="app-shell">
    <header className="topbar">
      <div className="topbar-inner">
        <img className="brand-logo" src={`${import.meta.env.BASE_URL}logo-blue.png`} alt="Butterfield Cookies" data-testid="img-brand-logo" />
        <div className="brand-divider" />
        <div className="page-title">Wholesale Registration</div>
        <div className="topbar-spacer" />
        <div className="count-pill" data-testid="text-approved-count"><Users size={14} /><strong>{metaQuery.data?.totalApprovedCount ?? '—'}</strong> approved accounts</div>
        <div className="user-info">
          <div className="user-avatar" aria-hidden="true">{user.name.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()}</div>
          <div><strong>{user.name}</strong><div><span className="role-badge">{user.role}</span></div></div>
        </div>
        <a className="btn btn-quiet" href="/director-portal/director-products" data-testid="link-products-portal">Products & Pricing</a>
        <button className="btn btn-quiet" onClick={onSignOut} data-testid="button-sign-out"><LogOut size={15} /> Sign out</button>
      </div>
    </header>
    <main className="workspace">
      <div className="workspace-heading">
        <div><div className="eyebrow">Wholesale partner desk</div><h1>Make a new connection.</h1><p>Set up a customer and get them ordering straight away.</p></div>
      </div>
      <div className="layout">
        <section>
          {created && createdAccount ? <div className="panel success-panel" data-testid="panel-registration-success">
            <div className="success-banner">
              <div className="success-mark"><Check size={22} strokeWidth={3} /></div>
              <div><h2>They’re ready to order.</h2><p>{created.companyName} is now an active wholesale partner.</p></div>
            </div>
            <div className="success-body">
              <div className="approved-ribbon"><BadgeCheck size={14} /> Approved & active</div>
              <div className="credential-box">
                <div className="credential-label">Business name</div><div className="credential-value" data-testid="text-created-business">{createdAccount.companyName}</div>
                <div className="credential-label">Login email</div><div className="credential-value" data-testid="text-created-email">{created.email}</div>
                <div className="credential-label">Temporary password</div>
                <div className="credential-value password-display" data-testid="text-created-password">
                  <span>{createdVisible ? created.password : '••••••••••••'}</span>
                  <button className="btn btn-link" type="button" onClick={() => setCreatedVisible(v => !v)} data-testid="button-created-password-visibility">{createdVisible ? <EyeOff size={15} /> : <Eye size={15} />}{createdVisible ? 'Hide' : 'Show'}</button>
                </div>
              </div>
              <div className="secure-note"><ShieldCheck size={16} /><span>Share these details directly with your customer. They can download the Butterfield Cookies app and sign in immediately.</span></div>
              <div className="success-actions">
                <button type="button" className="btn btn-primary copy-button" onClick={copyDetails} data-testid="button-copy-login-details">{copied ? <ClipboardCheck size={16} /> : <ClipboardCheck size={16} />}{copied ? 'Copied!' : 'Copy Login Details'}</button>
                <button type="button" className="btn btn-quiet" onClick={resetForm} data-testid="button-sign-up-another">Sign up another</button>
              </div>
            </div>
          </div> : <form className="panel form-panel" onSubmit={submit} noValidate>
            <div className="panel-heading">
              <div className="heading-icon"><Store size={20} /></div>
              <div><h2>Quick wholesale registration</h2><p>Just the essentials first. Add delivery details if you have them.</p></div>
            </div>
            {formError && <ErrorAlert>{formError}</ErrorAlert>}
            <div className="form-section">
              <div className="section-title"><span className="section-num">1</span> Business & contact</div>
              <div className="field-grid">
                <TextField label="Company / Business Name" value={values.companyName} onChange={v => update('companyName', v)} placeholder="e.g. Harbour House Café" required testId="input-company-name" />
                <TextField label="Contact Name" value={values.contactName} onChange={v => update('contactName', v)} placeholder="First and last name" required testId="input-contact-name" />
                <TextField label="Phone" value={values.phone ?? ''} onChange={v => update('phone', v)} placeholder="04xx xxx xxx" testId="input-phone" />
                <TextField label="ABN" value={values.abn ?? ''} onChange={v => update('abn', v)} placeholder="11 digit ABN" testId="input-abn" />
              </div>
            </div>
            <div className="form-section">
              <div className="section-title"><span className="section-num">2</span> App login credentials</div>
              <div className="field-grid">
                <TextField label="Login Email (Username)" value={values.email} onChange={v => update('email', v)} placeholder="customer@business.com.au" type="email" required testId="input-login-email" />
                <PasswordField label="Password" value={values.password} onChange={v => update('password', v)} required action="Generate" onAction={generatePassword} hint="At least 6 characters. Make it easy to share." testId="input-login-password" />
              </div>
              <div className="secure-note"><Sparkles size={16} /><span>Approved immediately — your customer can download the app and sign in straight away. No approval wait.</span></div>
            </div>
            <button className="optional-toggle" type="button" onClick={() => setOptionalOpen(v => !v)} aria-expanded={optionalOpen} data-testid="button-toggle-optional">
              <span><span className="section-num"><Building2 size={12} /></span> Pricing & delivery <span style={{ color: '#9aa7b7', fontWeight: 500 }}>· optional</span></span>{optionalOpen ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
            </button>
            {optionalOpen && <div className="optional-content">
              <div className="field-grid">
                <div className="field">
                  <label htmlFor="select-tier">Pricing Tier</label>
                  <select id="select-tier" data-testid="select-pricing-tier" value={values.tierId || (metaQuery.data?.tiers.find(t => t.name.toLowerCase() === 'standard')?.id ?? '')} onChange={e => update('tierId', e.target.value)}>
                    <option value="">Select a tier</option>
                    {(metaQuery.data?.tiers ?? []).map(tier => <option key={tier.id} value={tier.id}>{tier.name}{tier.discountPercent ? ` · ${tier.discountPercent}% off` : ''}</option>)}
                  </select>
                </div>
                <TextField label="Delivery Address" value={values.deliveryAddress ?? ''} onChange={v => update('deliveryAddress', v)} placeholder="Street address" testId="input-delivery-address" />
                <TextField label="Suburb" value={values.suburb ?? ''} onChange={v => update('suburb', v)} placeholder="Suburb" testId="input-suburb" />
                <div className="field"><label htmlFor="select-state">State</label><select id="select-state" data-testid="select-state" value={values.state ?? ''} onChange={e => update('state', e.target.value)}><option value="">Select state</option>{states.map(state => <option key={state} value={state}>{state}</option>)}</select></div>
                <TextField label="Postcode" value={values.postcode ?? ''} onChange={v => update('postcode', v)} placeholder="e.g. 2000" testId="input-postcode" />
                <TextField label="Accounts / Invoice Email" value={values.accountsEmail ?? ''} onChange={v => update('accountsEmail', v)} placeholder="accounts@business.com.au" type="email" testId="input-accounts-email" />
                <div className="field full"><label htmlFor="input-notes">Notes</label><textarea id="input-notes" data-testid="input-notes" value={values.notes ?? ''} onChange={e => update('notes', e.target.value)} placeholder="Anything useful for the Butterfield team…" /></div>
              </div>
            </div>}
            <div className="submit-row">
              <div className="hint">Fields marked <span className="required">*</span> are required.</div>
              <button className="btn btn-primary" type="submit" disabled={register.isPending} data-testid="button-create-account">
                {register.isPending ? <><span className="spinner" /> Creating account…</> : <>Create Wholesale Account <ArrowRight size={15} /></>}
              </button>
            </div>
          </form>}
        </section>
        <aside className="panel recent-panel">
          <div className="recent-head">
            <div><h2>Recently onboarded</h2><p>New partners, ready to order.</p></div>
            <span className="recent-count">{metaQuery.data?.recentAccounts.length ?? 0} recent</span>
          </div>
          <div className="searchbox"><Search size={15} /><input data-testid="input-search-accounts" value={search} onChange={e => setSearch(e.target.value)} placeholder="Search businesses…" aria-label="Search recent accounts" /></div>
          {metaQuery.isLoading ? <div aria-label="Loading recent accounts" data-testid="loading-recent-accounts"><div className="skeleton" /><div className="skeleton" /><div className="skeleton" /></div>
            : metaQuery.isError ? <div className="state-box"><AlertCircle size={24} /><div>We couldn’t load recent accounts.</div><button type="button" className="btn btn-quiet inline-retry" onClick={() => metaQuery.refetch()} data-testid="button-retry-recent">Try again</button></div>
              : filteredAccounts.length === 0 ? <div className="state-box"><UserRound size={25} /><div>{search ? 'No partners match that search.' : 'Your newest wholesale partners will appear here.'}</div></div>
                : <div className="account-list" data-testid="list-recent-accounts">
                  {filteredAccounts.map(account => <article key={account.id} className="account-card" data-testid={`card-account-${account.id}`}>
                    <div className="account-top"><div><h3 className="account-company">{account.companyName}</h3><div className="account-contact">{account.contactName || 'Contact not listed'}</div></div><span className="status-pill"><Check size={11} /> Approved</span></div>
                    <div className="account-email">{account.email}</div>
                    <div className="account-meta"><span className="tier-pill">{account.pricingTier || 'Standard'}</span><span>{account.createdAt ? new Date(account.createdAt).toLocaleDateString('en-AU', { day: 'numeric', month: 'short', year: 'numeric' }) : 'Just now'}</span></div>
                  </article>)}
                </div>}
          {!metaQuery.isLoading && !metaQuery.isError && metaQuery.data?.recentAccounts.length === 0 && <p className="hint" style={{ textAlign: 'center', marginTop: 14 }}>Your registrations are approved instantly.</p>}
        </aside>
      </div>
    </main>
  </div>;
}

const queryClient = new QueryClient();
function Portal() {
  const [token, setToken] = useState(() => sessionStorage.getItem('bf_ws_onboard_token'));
  const [user, setUser] = useState<StaffUser | null>(() => readUser());
  const signOut = () => {
    sessionStorage.removeItem('bf_ws_onboard_token');
    sessionStorage.removeItem('bf_ws_onboard_user');
    setToken(null); setUser(null);
    queryClient.clear();
  };
  const signedIn = (newToken: string, newUser: StaffUser) => {
    sessionStorage.setItem('bf_ws_onboard_token', newToken);
    sessionStorage.setItem('bf_ws_onboard_user', JSON.stringify(newUser));
    setToken(newToken); setUser(newUser);
  };
  if (!token || !user || !['manager', 'director', 'master'].includes(user.role)) return <SignIn onSignedIn={signedIn} />;
  return <Workspace user={user} onSignOut={signOut} />;
}
export default function App() {
  return <QueryClientProvider client={queryClient}><WouterRouter base={import.meta.env.BASE_URL.replace(/\/$/, '')}><Portal /></WouterRouter></QueryClientProvider>;
}
