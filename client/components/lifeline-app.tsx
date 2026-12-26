'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { FormEvent, useCallback, useEffect, useMemo, useState } from 'react';
import {
  Activity, ArrowDownRight, ArrowRight, ArrowUpRight, Bell, CalendarDays, Check,
  ChevronDown, ChevronLeft, ChevronRight, CircleHelp, Clock3, Droplet, Heart,
  HeartHandshake, LayoutDashboard, LifeBuoy, LogIn, LogOut, Menu, MapPin,
  MessageCircle, Search, Settings, ShieldCheck, Sparkles, Users, Wallet, X,
} from 'lucide-react';
import locations from '../app/locations.json';
import { apiRequest, ApiError } from '../lib/api';
import { AppUser, useAuth, UserRole } from '../lib/auth-context';

type DonationStatus = 'pending' | 'inprogress' | 'done' | 'canceled';
type DonationRequest = {
  id: string;
  recipientName: string;
  requesterName: string;
  requesterEmail?: string;
  donorName?: string | null;
  donorEmail?: string | null;
  district: string;
  upazila: string;
  hospital: string;
  address: string;
  bloodGroup: string;
  date: string;
  time: string;
  neededAt?: string;
  message: string;
  status: DonationStatus;
  createdAt: string;
};
type SiteContent = {
  heroTitle: string;
  heroDescription: string;
  contactEmail: string;
  contactPhone: string;
};
type PublicSummary = { donors: number; requests: number; completed: number; funding: number };
type Notice = { kind: 'success' | 'error' | 'info'; message: string };

const bloodGroups = ['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const districtNames = Object.keys(locations).sort((a, b) => a.localeCompare(b));
const defaultContent: SiteContent = {
  heroTitle: 'Be there for someone’s next chapter.',
  heroDescription: 'A clear path from a blood request to a helping hand. Find a donor, answer a call or simply be ready.',
  contactEmail: 'hello@lifeline.example',
  contactPhone: '+880 1700-000000',
};

function dateLabel(value?: string | Date) {
  if (!value) return 'Date to be confirmed';
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? String(value) : date.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
}
function timeLabel(value?: string) {
  if (!value) return '';
  const [hour, minute] = value.split(':').map(Number);
  if (Number.isNaN(hour) || Number.isNaN(minute)) return value;
  const d = new Date(); d.setHours(hour, minute, 0, 0);
  return d.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
}
function getRequestDate(request: DonationRequest) {
  return request.neededAt || (request.date ? `${request.date}T${request.time || '00:00'}:00` : request.createdAt);
}
function statusClass(status: string) {
  return status === 'pending' ? 'status-pending' : status === 'inprogress' ? 'status-progress' : status === 'done' ? 'status-done' : 'status-canceled';
}
function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Something went wrong. Please try again.';
}

function Brand({ light = false }: { light?: boolean }) {
  return <Link href="/" className={`brand ${light ? 'brand-light' : ''}`} aria-label="Lifeline home">
    <span className="brand-icon"><Droplet size={19} fill="currentColor" strokeWidth={1.5}/></span>
    <span>lifeline<span className="brand-period">.</span></span>
  </Link>;
}

function ActionButton({ children, variant = 'primary', type = 'button', disabled = false, onClick, className = '' }: {
  children: React.ReactNode; variant?: 'primary' | 'secondary' | 'outline' | 'danger' | 'quiet'; type?: 'button' | 'submit'; disabled?: boolean; onClick?: () => void; className?: string;
}) {
  return <button type={type} disabled={disabled} onClick={onClick} className={`button button-${variant} ${className}`}>{children}</button>;
}

function SiteHeader({ user, onSignOut }: { user: AppUser | null; onSignOut: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  return <header className="site-header">
    <div className="site-header-inner">
      <Brand/>
      <nav className="main-nav" aria-label="Main navigation">
        <Link href="/">Home</Link><Link href="/donation-requests">Blood requests</Link><Link href="/search">Find donors</Link>
      </nav>
      <div className="header-actions">
        {user ? <>
          <Link href="/dashboard" className="header-dashboard"><LayoutDashboard size={16}/> Dashboard</Link>
          <button className="user-pill" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen}>
            <span className="avatar-small">{user.name.slice(0, 1).toUpperCase()}</span><span>{user.name.split(' ')[0]}</span><ChevronDown size={14}/>
          </button>
          {menuOpen && <div className="header-menu">
            <Link href="/dashboard/profile" onClick={() => setMenuOpen(false)}>My profile</Link>
            <button onClick={() => { setMenuOpen(false); onSignOut(); }}><LogOut size={14}/> Sign out</button>
          </div>}
        </> : <><Link href="/login" className="header-login">Log in</Link><Link href="/register" className="button button-primary header-join">Become a donor <ArrowRight size={15}/></Link></>}
      </div>
      <button className="mobile-nav-trigger" onClick={() => setMenuOpen((v) => !v)} aria-label="Toggle navigation"><Menu/></button>
      {menuOpen && <div className="mobile-nav-panel">
        <Link href="/" onClick={() => setMenuOpen(false)}>Home</Link><Link href="/donation-requests" onClick={() => setMenuOpen(false)}>Blood requests</Link><Link href="/search" onClick={() => setMenuOpen(false)}>Find donors</Link>
        {user ? <><Link href="/dashboard" onClick={() => setMenuOpen(false)}>Dashboard</Link><button onClick={() => { setMenuOpen(false); onSignOut(); }}>Sign out</button></> : <Link href="/login" onClick={() => setMenuOpen(false)}>Log in</Link>}
      </div>}
    </div>
  </header>;
}

function SiteFooter({ content }: { content: SiteContent }) {
  return <footer className="site-footer">
    <div className="footer-grid">
      <div className="footer-brand"><Brand light/><p>One small moment can give someone<br/>the time they need.</p></div>
      <div><span className="footer-label">Explore</span><Link href="/donation-requests">Blood requests</Link><Link href="/search">Find donors</Link><Link href="/register">Become a donor</Link></div>
      <div><span className="footer-label">Your account</span><Link href="/login">Log in</Link><Link href="/dashboard">Dashboard</Link><Link href="/dashboard/funding">Community funding</Link></div>
      <div><span className="footer-label">Contact</span><a href={`mailto:${content.contactEmail}`}>{content.contactEmail}</a><a href={`tel:${content.contactPhone.replace(/[^+\d]/g, '')}`}>{content.contactPhone}</a></div>
    </div>
    <div className="footer-bottom"><span>© {new Date().getFullYear()} Lifeline Network</span><span>Made with care for every community <Heart size={14}/></span></div>
  </footer>;
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow?: string; title: string; description?: string; action?: React.ReactNode }) {
  return <div className="page-heading"><div>{eyebrow && <div className="eyebrow">{eyebrow}</div>}<h1>{title}</h1>{description && <p>{description}</p>}</div>{action}</div>;
}

function EmptyState({ icon = <Droplet/>, title, description, action }: { icon?: React.ReactNode; title: string; description: string; action?: React.ReactNode }) {
  return <div className="empty-state"><span className="empty-icon">{icon}</span><h3>{title}</h3><p>{description}</p>{action}</div>;
}

function BloodBadge({ group }: { group: string }) {
  return <span className="blood-badge"><Droplet size={13} fill="currentColor"/>{group}</span>;
}

function StatusBadge({ status }: { status: DonationStatus }) {
  return <span className={`status-badge ${statusClass(status)}`}>{status === 'inprogress' ? 'In progress' : status}</span>;
}

function RequestCard({ request, onDonate }: { request: DonationRequest; onDonate: (request: DonationRequest) => void }) {
  return <article className="request-card">
    <div className="request-card-top"><BloodBadge group={request.bloodGroup}/><span className="request-label">BLOOD NEEDED</span></div>
    <h3>{request.recipientName}</h3>
    <p className="request-subtitle">Requested by {request.requesterName || 'Lifeline member'}</p>
    <div className="request-details">
      <span><MapPin size={15}/>{request.upazila}, {request.district}</span>
      <span><HeartHandshake size={15}/>{request.hospital}</span>
      <span><CalendarDays size={15}/>{dateLabel(getRequestDate(request))} {request.time ? `· ${timeLabel(request.time)}` : ''}</span>
    </div>
    <div className="request-card-footer"><span className="availability-dot"><i/> Open request</span><button onClick={() => onDonate(request)}>I can donate <ArrowRight size={14}/></button></div>
  </article>;
}

function Modal({ title, children, onClose }: { title: string; children: React.ReactNode; onClose: () => void }) {
  useEffect(() => {
    const closeOnEscape = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose(); };
    window.addEventListener('keydown', closeOnEscape);
    return () => window.removeEventListener('keydown', closeOnEscape);
  }, [onClose]);
  return <div className="lifeline-modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose(); }}>
    <section className="lifeline-modal" role="dialog" aria-modal="true" aria-labelledby="modal-title">
      <div className="modal-heading"><div><span className="eyebrow">LIFELINE CONFIRMATION</span><h2 id="modal-title">{title}</h2></div><button className="icon-button" onClick={onClose} aria-label="Close dialog"><X/></button></div>
      {children}
    </section>
  </div>;
}

function Toast({ notice, onClose }: { notice: Notice; onClose: () => void }) {
  useEffect(() => { const timer = window.setTimeout(onClose, 4200); return () => window.clearTimeout(timer); }, [notice, onClose]);
  return <div className={`toast toast-${notice.kind}`} role="status"><span>{notice.kind === 'success' ? <Check size={17}/> : notice.kind === 'error' ? <X size={17}/> : <Bell size={17}/>}</span>{notice.message}<button onClick={onClose} aria-label="Dismiss notification"><X size={14}/></button></div>;
}

function LoadingScreen({ label = 'Getting things ready…' }: { label?: string }) {
  return <div className="loading-screen"><span className="loading-mark"><Droplet size={22} fill="currentColor"/></span><span className="spinner"/><p>{label}</p></div>;
}

export default function LifelineApp() {
  const pathname = usePathname() || '/';
  const router = useRouter();
  const { user, loading, signOut } = useAuth();
  const [content, setContent] = useState<SiteContent>(defaultContent);
  const [summary, setSummary] = useState<PublicSummary | null>(null);
  const [homeRequests, setHomeRequests] = useState<DonationRequest[]>([]);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [donateTarget, setDonateTarget] = useState<DonationRequest | null>(null);

  const notify = useCallback((kind: Notice['kind'], message: string) => setNotice({ kind, message }), []);
  const clearNotice = useCallback(() => setNotice(null), []);

  const refreshPublic = useCallback(async () => {
    const [nextContent, nextSummary, nextRequests] = await Promise.all([
      apiRequest<SiteContent>('/content'),
      apiRequest<PublicSummary>('/public/summary'),
      apiRequest<DonationRequest[]>('/donations/public'),
    ]);
    setContent({ ...defaultContent, ...nextContent });
    setSummary(nextSummary);
    setHomeRequests(nextRequests.slice(0, 3));
  }, []);

  useEffect(() => { void refreshPublic().catch((error) => notify('error', `Some public information could not load: ${errorMessage(error)}`)); }, [refreshPublic, notify]);

  const handleSignOut = async () => {
    await signOut();
    notify('success', 'You have signed out.');
    router.push('/');
  };

  const openDonate = (request: DonationRequest) => {
    if (!user) {
      router.push('/login');
      notify('info', 'Please log in before responding to a blood request.');
      return;
    }
    if (request.requesterEmail === user.email) {
      notify('info', 'You cannot accept your own blood request.');
      return;
    }
    setDonateTarget(request);
  };

  if (loading) return <LoadingScreen/>;
  if (pathname === '/login' || pathname === '/register') {
    return <AuthPage mode={pathname === '/register' ? 'register' : 'login'} onNotice={notify}/>;
  }
  if (pathname.startsWith('/dashboard') && !user) {
    return <AuthPage mode="login" onNotice={notify} redirectMessage="Sign in to open your Lifeline workspace."/>;
  }
  if (pathname.startsWith('/dashboard') && user?.status === 'blocked') {
    return <main className="auth-page"><section className="auth-card"><div className="auth-form-wrap"><span className="round-icon icon-rose"><ShieldCheck size={22}/></span><span className="eyebrow">ACCOUNT ACCESS</span><h1>Account access is paused.</h1><p>Your Lifeline account has been temporarily blocked. Contact an administrator if you believe this is a mistake.</p><a className="button button-primary" href={`mailto:${defaultContent.contactEmail}`}>Contact support</a><button className="button button-outline" onClick={() => void handleSignOut()}>Sign out</button></div></section></main>;
  }

  const isDashboard = pathname.startsWith('/dashboard');
  return <>
    {isDashboard ? <DashboardApp path={pathname} user={user!} onNotice={notify} onSignOut={handleSignOut}/> : <>
      <SiteHeader user={user} onSignOut={handleSignOut}/>
      <PublicRoute path={pathname} user={user} content={content} summary={summary} requests={homeRequests} onDonate={openDonate} onNotice={notify}/>
      <SiteFooter content={content}/>
    </>}
    {donateTarget && <DonateModal request={donateTarget} onClose={() => setDonateTarget(null)} onNotice={notify} onSuccess={(updated) => {
      setDonateTarget(null);
      setHomeRequests((current) => current.filter((row) => row.id !== updated.id));
      notify('success', 'Thank you. You are now the responding donor for this request.');
      router.push('/dashboard/my-donation-requests');
    }}/>}
    {notice && <Toast notice={notice} onClose={clearNotice}/>}
  </>;
}

function DonateModal({ request, onClose, onNotice, onSuccess }: {
  request: DonationRequest; onClose: () => void; onNotice: (kind: Notice['kind'], message: string) => void; onSuccess: (request: DonationRequest) => void;
}) {
  const [busy, setBusy] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const confirm = async () => {
    if (!confirmed) { onNotice('info', 'Please confirm that you are ready to contact the requester.'); return; }
    setBusy(true);
    try {
      const updated = await apiRequest<DonationRequest>(`/donations/${request.id}/donate`, { method: 'POST', body: JSON.stringify({}) });
      onSuccess(updated);
    } catch (error) {
      onNotice('error', errorMessage(error));
      setBusy(false);
    }
  };
  return <Modal title="Confirm your willingness to donate" onClose={() => { if (!busy) onClose(); }}>
    <div className="donate-summary"><BloodBadge group={request.bloodGroup}/><div><strong>{request.recipientName}</strong><span>{request.hospital} · {request.upazila}, {request.district}</span></div></div>
    <p className="modal-description">By continuing, you are letting the requester know that you are willing to help. Lifeline will record you as the responding donor so both sides can coordinate directly.</p>
    <label className="check-row"><input type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)}/><span>I understand that I should contact the requester and only donate when it is medically and personally safe for me.</span></label>
    <div className="modal-actions"><ActionButton variant="outline" onClick={onClose} disabled={busy}>Not now</ActionButton><ActionButton onClick={confirm} disabled={busy}>{busy ? <><span className="button-spinner"/> Confirming…</> : <>Confirm I can donate <ArrowRight size={15}/></>}</ActionButton></div>
  </Modal>;
}

function PublicRoute({ path, user, content, summary, requests, onDonate, onNotice }: {
  path: string; user: AppUser | null; content: SiteContent; summary: PublicSummary | null; requests: DonationRequest[];
  onDonate: (request: DonationRequest) => void; onNotice: (kind: Notice['kind'], message: string) => void;
}) {
  if (path === '/' || path === '') return <HomePage user={user} content={content} summary={summary} requests={requests} onDonate={onDonate}/>;
  if (path === '/donation-requests') return <PublicRequestsPage onDonate={onDonate}/>;
  if (path === '/search') return <DonorSearchPage/>;
  if (path.startsWith('/donation-requests/')) return <RequestDetailsPage id={decodeURIComponent(path.split('/').pop() || '')} user={user} onDonate={onDonate}/>;
  return <div className="public-page"><EmptyState icon={<Search/>} title="We couldn't find that page" description="The page may have moved. Return to the Lifeline homepage to continue." action={<Link className="button button-primary" href="/">Back to home</Link>}/></div>;
}

function HomePage({ user, content, summary, requests, onDonate }: {
  user: AppUser | null; content: SiteContent; summary: PublicSummary | null; requests: DonationRequest[]; onDonate: (request: DonationRequest) => void;
}) {
  return <main>
    <section className="hero-section">
      <div className="hero-orb hero-orb-one"/><div className="hero-orb hero-orb-two"/>
      <div className="hero-inner">
        <div className="hero-copy">
          <span className="hero-kicker"><i/> A COMMUNITY THAT SHOWS UP</span>
          <h1>{content.heroTitle.split(' ').slice(0, -2).join(' ')} <em>{content.heroTitle.split(' ').slice(-2).join(' ')}</em></h1>
          <p>{content.heroDescription}</p>
          <div className="hero-buttons"><Link href="/donation-requests" className="button button-warm">Find a blood request <ArrowRight size={16}/></Link><Link href={user ? '/dashboard/create-donation-request' : '/register'} className="button button-glass">{user ? 'Create a request' : 'Become a donor'}</Link></div>
          <div className="hero-trust"><span className="trust-icons"><i>R</i><i>S</i><i>M</i><i>+</i></span><span><strong>A little help goes a long way</strong><small>Every response begins with a person.</small></span></div>
        </div>
        <div className="hero-visual" aria-label="Illustration of a blood drop and caring hands">
          <div className="hero-visual-ring ring-one"/><div className="hero-visual-ring ring-two"/>
          <div className="hero-sun"/><div className="hero-card hero-card-top"><span><HeartHandshake size={17}/></span><div><strong>Care in action</strong><small>One response can change a day.</small></div></div>
          <div className="hero-illustration"><div className="illustration-halo"/><div className="illustration-drop"><Droplet size={118} fill="currentColor" strokeWidth={1}/><Heart className="drop-heart" size={42} fill="none"/></div><div className="illustration-hand hand-left"/><div className="illustration-hand hand-right"/></div>
          <div className="hero-card hero-card-bottom"><span><ShieldCheck size={17}/></span><div><strong>People first</strong><small>Respect, privacy and care.</small></div></div>
        </div>
      </div>
      <div className="hero-bottomline"><div className="hero-bottom-inner"><span>BUILT FOR LOCAL COMMUNITIES</span><span><MapPin size={14}/> Bangladesh</span><span><Heart size={14}/> Give blood. Keep a story going.</span></div></div>
    </section>

    <section className="impact-strip"><div className="impact-grid">
      <div><span className="impact-number">{summary ? summary.donors.toLocaleString() : '—'}</span><strong>Active donors</strong><small>People ready to help</small></div>
      <div><span className="impact-number">{summary ? summary.requests.toLocaleString() : '—'}</span><strong>Requests shared</strong><small>Needs raised by families</small></div>
      <div><span className="impact-number">{summary ? summary.completed.toLocaleString() : '—'}</span><strong>Requests completed</strong><small>Community responses recorded</small></div>
      <div className="impact-note"><span className="eyebrow">SMALL ACTS. REAL IMPACT.</span><p>Every request is a chance to show up for someone nearby.</p></div>
    </div></section>

    <section className="section-wrap section-requests"><div className="section-heading"><div><span className="eyebrow">A COMMUNITY IN MOTION</span><h2>People who need a hand.</h2><p>Open blood requests shared by members of the community.</p></div><Link href="/donation-requests" className="text-link">See all requests <ArrowUpRight size={16}/></Link></div>
      {requests.length ? <div className="request-grid">{requests.map((request) => <RequestCard key={request.id} request={request} onDonate={onDonate}/>)}</div> : <EmptyState icon={<Droplet/>} title="No open requests right now" description="There are no pending blood requests at the moment. Check back soon, or register to be ready when someone needs you." action={<Link href="/register" className="button button-outline">Join the community <ArrowRight size={15}/></Link>}/>}
    </section>

    <section className="how-section"><div className="how-inner"><div className="how-intro"><span className="eyebrow">HOW LIFELINE WORKS</span><h2>Simple steps.<br/><em>Meaningful help.</em></h2><p>We bring requests and willing donors closer together, with clear information at each step.</p><Link href="/register" className="button button-primary">Get involved <ArrowRight size={15}/></Link></div><div className="how-steps">
      <div className="how-step"><span>01</span><div><h3>Create or find a request</h3><p>Share the blood group, location and hospital details, or browse open requests near you.</p></div><Activity size={20}/></div>
      <div className="how-step"><span>02</span><div><h3>Respond when you can</h3><p>Let the requester know you are willing to help. Both sides can coordinate directly.</p></div><HeartHandshake size={20}/></div>
      <div className="how-step"><span>03</span><div><h3>Close the loop</h3><p>Update the request when the donation is completed or the need has changed.</p></div><Check size={20}/></div>
    </div></div></section>

    <section className="join-section"><div className="join-panel"><div><span className="eyebrow">YOUR COMMUNITY NEEDS YOU</span><h2>Be someone's reason<br/>to feel hopeful.</h2><p>Join Lifeline and help make local blood donation coordination a little easier.</p></div><div className="join-actions"><Link href={user ? '/dashboard' : '/register'} className="button button-warm">{user ? 'Open your dashboard' : 'Join Lifeline'} <ArrowRight size={16}/></Link><span><ShieldCheck size={14}/> Private by design. Community at heart.</span></div></div></section>
  </main>;
}

function PublicRequestsPage({ onDonate }: { onDonate: (request: DonationRequest) => void }) {
  const [requests, setRequests] = useState<DonationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [bloodGroup, setBloodGroup] = useState('');
  const [district, setDistrict] = useState('');
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setLoading(true); setError('');
    try { setRequests(await apiRequest<DonationRequest[]>('/donations/public')); }
    catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  }, []);
  useEffect(() => { void load(); }, [load]);
  const filtered = useMemo(() => requests.filter((request) =>
    (!bloodGroup || request.bloodGroup === bloodGroup) && (!district || request.district === district) &&
    (!search || `${request.recipientName} ${request.hospital} ${request.upazila} ${request.district}`.toLowerCase().includes(search.toLowerCase())),
  ), [requests, bloodGroup, district, search]);
  return <main className="public-page">
    <PageHeading eyebrow="OPEN BLOOD REQUESTS" title="A request. A chance to help." description="Browse current requests shared by Lifeline members. Respond only when you are willing and able to help."/>
    <div className="filter-panel"><label className="search-field"><Search size={17}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search hospital, recipient or area"/></label><select value={bloodGroup} onChange={(event) => setBloodGroup(event.target.value)}><option value="">All blood groups</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select><select value={district} onChange={(event) => setDistrict(event.target.value)}><option value="">All districts</option>{districtNames.map((name) => <option key={name}>{name}</option>)}</select><ActionButton variant="outline" onClick={() => { setSearch(''); setBloodGroup(''); setDistrict(''); }}>Reset</ActionButton></div>
    {loading ? <LoadingScreen label="Loading open requests…"/> : error ? <EmptyState icon={<CircleHelp/>} title="Requests couldn't be loaded" description={error} action={<ActionButton onClick={() => void load()}>Try again</ActionButton>}/> : filtered.length ? <><div className="result-count">Showing <strong>{filtered.length}</strong> open {filtered.length === 1 ? 'request' : 'requests'}</div><div className="request-grid">{filtered.map((request) => <RequestCard key={request.id} request={request} onDonate={onDonate}/>)}</div></> : <EmptyState icon={<Search/>} title="No matching requests" description="Try adjusting the filters. If there are no open requests, check again later." action={<ActionButton variant="outline" onClick={() => { setSearch(''); setBloodGroup(''); setDistrict(''); }}>Clear filters</ActionButton>}/>}
  </main>;
}

function RequestDetailsPage({ id, user, onDonate }: { id: string; user: AppUser | null; onDonate: (request: DonationRequest) => void }) {
  const [request, setRequest] = useState<DonationRequest | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  useEffect(() => {
    let active = true;
    void apiRequest<DonationRequest>(`/donations/${id}`).then((data) => { if (active) setRequest(data); }).catch((err) => { if (active) setError(errorMessage(err)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [id]);
  if (loading) return <main className="public-page"><LoadingScreen label="Opening this request…"/></main>;
  if (!request) return <main className="public-page"><EmptyState title="Request not available" description={error || 'This request may have been removed or is no longer public.'} action={<Link className="button button-primary" href="/donation-requests">Back to requests</Link>}/></main>;
  return <main className="public-page"><Link className="back-link" href="/donation-requests"><ChevronLeft size={16}/> All requests</Link><section className="detail-card"><div className="detail-header"><div><span className="eyebrow">BLOOD REQUEST DETAILS</span><h1>{request.recipientName}</h1><p>Requested by {request.requesterName}</p></div><BloodBadge group={request.bloodGroup}/></div><div className="detail-facts"><div><MapPin/><small>Location</small><strong>{request.upazila}, {request.district}</strong></div><div><HeartHandshake/><small>Hospital</small><strong>{request.hospital}</strong></div><div><CalendarDays/><small>Needed on</small><strong>{dateLabel(getRequestDate(request))} {request.time && `at ${timeLabel(request.time)}`}</strong></div></div><div className="detail-address"><span className="eyebrow">ADDRESS</span><p>{request.address}</p></div><div className="detail-message"><span className="eyebrow">MESSAGE FROM THE REQUESTER</span><p>{request.message}</p></div>{request.status === 'pending' ? <ActionButton onClick={() => onDonate(request)}>I can donate <ArrowRight size={16}/></ActionButton> : <StatusBadge status={request.status}/>}</section></main>;
}

function DonorSearchPage() {
  const [bloodGroup, setBloodGroup] = useState('');
  const [district, setDistrict] = useState('');
  const [upazila, setUpazila] = useState('');
  const [donors, setDonors] = useState<Array<{ id: string; name: string; bloodGroup: string; district: string; upazila: string; avatar: string }>>([]);
  const [loading, setLoading] = useState(false);
  const [searched, setSearched] = useState(false);
  const [error, setError] = useState('');
  const search = async (event: FormEvent) => {
    event.preventDefault(); setLoading(true); setError(''); setSearched(true);
    const params = new URLSearchParams(); if (bloodGroup) params.set('bloodGroup', bloodGroup); if (district) params.set('district', district); if (upazila) params.set('upazila', upazila);
    try { setDonors(await apiRequest<Array<{ id: string; name: string; bloodGroup: string; district: string; upazila: string; avatar: string }>>(`/users/search?${params.toString()}`)); }
    catch (err) { setError(errorMessage(err)); }
    finally { setLoading(false); }
  };
  const upazilas = district ? ((locations as Record<string, string[]>)[district] || []) : [];
  return <main className="public-page"><PageHeading eyebrow="DONOR DIRECTORY" title="Find help close to home." description="Browse active donor profiles by blood group and area. Personal contact details are never listed in the public directory."/>
    <form className="filter-panel donor-search-form" onSubmit={search}><select value={bloodGroup} onChange={(event) => setBloodGroup(event.target.value)}><option value="">Any blood group</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select><select value={district} onChange={(event) => { setDistrict(event.target.value); setUpazila(''); }}><option value="">Any district</option>{districtNames.map((name) => <option key={name}>{name}</option>)}</select><select value={upazila} onChange={(event) => setUpazila(event.target.value)} disabled={!district}><option value="">Any upazila</option>{upazilas.map((name) => <option key={name}>{name}</option>)}</select><ActionButton type="submit" disabled={loading}>{loading ? 'Searching…' : <><Search size={15}/> Search donors</>}</ActionButton></form>
    {error && <div className="inline-error">{error}</div>}
    {searched && !loading && !error && (donors.length ? <div className="donor-grid">{donors.map((donor) => <article className="donor-card" key={donor.id}><span className="avatar-large">{donor.name.slice(0, 1).toUpperCase()}</span><div><h3>{donor.name}</h3><p>{donor.upazila}, {donor.district}</p></div><BloodBadge group={donor.bloodGroup}/><span className="donor-privacy"><ShieldCheck size={13}/> Contact details are private</span></article>)}</div> : <EmptyState icon={<Users/>} title="No donors matched those filters" description="Try selecting a wider area or a different blood group."/>)}
    {!searched && <EmptyState icon={<Search/>} title="Start with a blood group or location" description="Choose one or more filters above to search active donor profiles."/>}
  </main>;
}

function AuthPage({ mode, onNotice, redirectMessage }: { mode: 'login' | 'register'; onNotice: (kind: Notice['kind'], message: string) => void; redirectMessage?: string }) {
  const { signIn, signUp } = useAuth();
  const router = useRouter();
  const isRegister = mode === 'register';
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [district, setDistrict] = useState('');
  const [upazila, setUpazila] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const upazilaOptions = district ? ((locations as Record<string, string[]>)[district] || []) : [];
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setError(''); setBusy(true);
    const form = new FormData(event.currentTarget);
    const email = String(form.get('email') || '').trim();
    const password = String(form.get('password') || '');
    try {
      if (isRegister) {
        const name = String(form.get('name') || '').trim();
        const bloodGroup = String(form.get('bloodGroup') || '');
        if (password.length < 8) throw new Error('Use a password with at least 8 characters.');
        if (password !== String(form.get('confirmPassword') || '')) throw new Error('The passwords do not match.');
        if (!district || !upazila) throw new Error('Choose your district and upazila.');
        await signUp({ name, email, password, bloodGroup, district, upazila });
        onNotice('success', 'Your Lifeline account is ready. Welcome to the community.');
      } else {
        await signIn(email, password);
        onNotice('success', 'Welcome back to Lifeline.');
      }
      router.push('/dashboard');
    } catch (err) { setError(errorMessage(err)); }
    finally { setBusy(false); }
  };
  return <main className="auth-page"><div className="auth-card"><div className="auth-aside"><Brand light/><div className="auth-aside-copy"><span className="eyebrow">A COMMUNITY THAT CARES</span><h1>{isRegister ? 'A little time can mean everything.' : 'Welcome back to your community.'}</h1><p>{isRegister ? 'Create an account to share a request, find donors or be there when someone needs you.' : 'Sign in to manage your requests and stay connected to the people you can help.'}</p></div><div className="auth-aside-foot"><HeartHandshake size={18}/> People first. Always.</div></div>
    <div className="auth-form-wrap"><div className="auth-form-heading"><span className="eyebrow">{isRegister ? 'JOIN LIFELINE' : 'MEMBER ACCESS'}</span><h2>{isRegister ? 'Create your account' : 'Sign in'}</h2><p>{redirectMessage || (isRegister ? 'A few details to get your account started.' : 'Use the email and password linked to your account.')}</p></div>
      <form className="stack-form" onSubmit={submit}>
        {isRegister && <label>Full name<input name="name" minLength={2} maxLength={100} placeholder="Your full name" autoComplete="name" required/></label>}
        <label>Email address<input type="email" name="email" placeholder="you@example.com" autoComplete="email" required/></label>
        <label>Password<div className="password-field"><input type={showPassword ? 'text' : 'password'} name="password" placeholder="At least 8 characters" minLength={8} autoComplete={isRegister ? 'new-password' : 'current-password'} required/><button type="button" onClick={() => setShowPassword((value) => !value)}>{showPassword ? 'Hide' : 'Show'}</button></div></label>
        {isRegister && <>
          <label>Confirm password<input type="password" name="confirmPassword" minLength={8} autoComplete="new-password" required/></label>
          <div className="form-two-col"><label>Blood group<select name="bloodGroup" required defaultValue=""><option value="" disabled>Choose</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select></label><label>District<select value={district} onChange={(event) => { setDistrict(event.target.value); setUpazila(''); }} required><option value="">Choose</option>{districtNames.map((name) => <option key={name}>{name}</option>)}</select></label></div>
          <label>Upazila<select value={upazila} onChange={(event) => setUpazila(event.target.value)} disabled={!district} required><option value="">Choose upazila</option>{upazilaOptions.map((name) => <option key={name}>{name}</option>)}</select></label>
        </>}
        {error && <div className="form-error" role="alert">{error}</div>}
        <ActionButton type="submit" disabled={busy} className="auth-submit">{busy ? <><span className="button-spinner"/>{isRegister ? 'Creating account…' : 'Signing in…'}</> : <>{isRegister ? 'Create account' : 'Sign in'} <ArrowRight size={16}/></>}</ActionButton>
      </form>
      <p className="auth-switch">{isRegister ? 'Already a member?' : 'New to Lifeline?'} <Link href={isRegister ? '/login' : '/register'}>{isRegister ? 'Sign in' : 'Create an account'}</Link></p>
      <p className="auth-safety"><ShieldCheck size={14}/> Your account information is protected.</p>
    </div></div><Link href="/" className="auth-home-link"><ChevronLeft size={15}/> Back to Lifeline</Link></main>;
}

function DashboardApp({ path, user, onNotice, onSignOut }: { path: string; user: AppUser; onNotice: (kind: Notice['kind'], message: string) => void; onSignOut: () => void }) {
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const isAdmin = user.role === 'admin';
  const isStaff = user.role === 'admin' || user.role === 'volunteer';
  const navItems = user.role === 'admin'
    ? [['Overview', '/dashboard', LayoutDashboard], ['All requests', '/dashboard/all-blood-donation-request', Droplet], ['Members', '/dashboard/all-users', Users], ['Funding', '/dashboard/funding', Wallet], ['Homepage content', '/dashboard/content', Settings], ['My profile', '/dashboard/profile', ShieldCheck]] as const
    : user.role === 'volunteer'
      ? [['Overview', '/dashboard', LayoutDashboard], ['All requests', '/dashboard/all-blood-donation-request', Droplet], ['Funding', '/dashboard/funding', Wallet], ['My profile', '/dashboard/profile', ShieldCheck]] as const
      : [['Overview', '/dashboard', LayoutDashboard], ['My requests', '/dashboard/my-donation-requests', Droplet], ['Create a request', '/dashboard/create-donation-request', HeartHandshake], ['My profile', '/dashboard/profile', ShieldCheck]] as const;

  const isPeople = path === '/dashboard/all-users';
  const isContent = path === '/dashboard/content';
  const isAllRequests = path === '/dashboard/all-blood-donation-request';
  const isMyRequests = path === '/dashboard/my-donation-requests';
  const isCreate = path === '/dashboard/create-donation-request';
  const isEdit = path.startsWith('/dashboard/edit-donation-request/');
  const isProfile = path === '/dashboard/profile';
  const isFunding = path === '/dashboard/funding';
  const forbidden = (isPeople || isContent) && !isAdmin || isAllRequests && !isStaff || isMyRequests && isStaff || (isCreate || isEdit) && user.role === 'volunteer';

  useEffect(() => {
    if (forbidden) {
      onNotice('error', 'This workspace page is not available for your account role.');
      router.replace('/dashboard');
    }
  }, [forbidden, onNotice, router]);

  const title = isPeople ? 'Community members' : isContent ? 'Homepage content' : isAllRequests ? 'All blood requests' : isMyRequests ? 'My requests' : isCreate ? 'Create a request' : isEdit ? 'Edit request' : isProfile ? 'My profile' : isFunding ? 'Community funding' : 'Your workspace';
  const subtitle = isPeople ? 'Manage member roles and account access.' : isContent ? 'Keep the public Lifeline homepage accurate and welcoming.' : isAllRequests ? 'Review open needs and follow their progress.' : isMyRequests ? 'Keep track of the requests you have shared and the donations you have accepted.' : isCreate ? 'Share the details someone nearby needs to respond.' : isEdit ? 'Update the details while the request is still pending.' : isProfile ? 'Your personal details and donor information.' : isFunding ? 'Review verified community contributions.' : 'A clear view of the work happening in your community.';

  if (forbidden) return null;
  return <div className="dashboard-layout">
    <aside className={`dashboard-sidebar ${mobileOpen ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand-row"><Brand light/><button className="sidebar-close" onClick={() => setMobileOpen(false)} aria-label="Close menu"><X/></button></div>
      <div className="sidebar-caption">LIFELINE WORKSPACE</div>
      <nav className="dashboard-nav">{navItems.map(([label, href, Icon]) => <Link key={href} href={href} onClick={() => setMobileOpen(false)} className={path === href || (href === '/dashboard' && path === '/dashboard') ? 'active' : ''}><Icon size={18}/><span>{label}</span>{label === 'All requests' && <i className="nav-pip"/>}</Link>)}</nav>
      {isAdmin && <div className="sidebar-admin-note"><ShieldCheck size={17}/><div><strong>Administrator access</strong><small>System-wide management</small></div></div>}
      <div className="sidebar-help"><span><LifeBuoy size={18}/></span><strong>Need a hand?</strong><p>Questions about using Lifeline?</p><a href={`mailto:${defaultContent.contactEmail}`}>Contact support <ArrowUpRight size={13}/></a></div>
      <button className="sidebar-user" onClick={() => router.push('/dashboard/profile')}><span className="avatar-small avatar-sidebar">{user.name.slice(0, 1).toUpperCase()}</span><span><strong>{user.name}</strong><small>{user.role}</small></span><ChevronRight size={16}/></button>
    </aside>
    {mobileOpen && <button className="sidebar-scrim" onClick={() => setMobileOpen(false)} aria-label="Close navigation"/>}
    <main className="dashboard-main">
      <header className="dashboard-topbar"><button className="mobile-nav-trigger dashboard-menu-trigger" onClick={() => setMobileOpen(true)} aria-label="Open navigation"><Menu/></button><div className="breadcrumb"><span>Workspace</span><ChevronRight size={14}/><strong>{title}</strong></div><div className="topbar-right"><span className="today-label">{new Date().toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' })}</span><span className="role-chip">{user.role}</span><button className="icon-button" onClick={onSignOut} title="Sign out" aria-label="Sign out"><LogOut size={17}/></button></div></header>
      <div className="dashboard-content"><PageHeading eyebrow={`${user.role.toUpperCase()} WORKSPACE`} title={title} description={subtitle}/>
        {path === '/dashboard' && <OverviewPage user={user} onNotice={onNotice}/>}
        {(isAllRequests || isMyRequests) && <RequestWorkspace user={user} mode={isAllRequests ? 'all' : 'mine'} onNotice={onNotice}/>}
        {(isCreate || isEdit) && <RequestEditor path={path} user={user} onNotice={onNotice}/>}
        {isPeople && <PeopleManager user={user} onNotice={onNotice}/>}
        {isContent && <ContentEditor onNotice={onNotice}/>}
        {isFunding && <FundingPage user={user} onNotice={onNotice}/>}
        {isProfile && <ProfileEditor user={user} onNotice={onNotice}/>}
      </div>
    </main>
  </div>;
}

function OverviewPage({ user, onNotice }: { user: AppUser; onNotice: (kind: Notice['kind'], message: string) => void }) {
  const [requests, setRequests] = useState<DonationRequest[]>([]);
  const [overview, setOverview] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const isStaff = user.role === 'admin' || user.role === 'volunteer';
  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try {
      if (isStaff) {
        const data = await apiRequest<any>('/admin/overview');
        setOverview(data); setRequests(data.recentRequests || []);
      } else {
        setRequests(await apiRequest<DonationRequest[]>('/donations'));
      }
    } catch (error) { setLoadError(errorMessage(error)); }
    finally { setLoading(false); }
  }, [isStaff]);
  useEffect(() => { void load(); }, [load]);
  if (loading) return <LoadingScreen label="Loading your workspace…"/>;
  if (loadError) return <EmptyState icon={<CircleHelp/>} title="Dashboard data couldn't be loaded" description={loadError} action={<ActionButton onClick={() => void load()}>Try again</ActionButton>}/>;

  const stats = isStaff ? [
    { label: 'Community members', value: overview?.totals?.users ?? 0, icon: <Users/>, accent: 'lavender' },
    { label: 'All requests', value: overview?.totals?.requests ?? 0, icon: <Droplet/>, accent: 'rose' },
    { label: 'Awaiting a donor', value: overview?.totals?.pending ?? 0, icon: <Clock3/>, accent: 'amber' },
    { label: 'Verified funding', value: `৳${Number(overview?.totals?.funding || 0).toLocaleString()}`, icon: <Wallet/>, accent: 'mint' },
  ] : [
    { label: 'My requests', value: requests.filter((item) => item.requesterEmail === user.email).length, icon: <Droplet/>, accent: 'rose' },
    { label: 'Donations accepted', value: requests.filter((item) => item.donorEmail === user.email).length, icon: <HeartHandshake/>, accent: 'mint' },
    { label: 'In progress', value: requests.filter((item) => item.status === 'inprogress').length, icon: <Clock3/>, accent: 'amber' },
    { label: 'Completed', value: requests.filter((item) => item.status === 'done').length, icon: <Check/>, accent: 'lavender' },
  ];
  return <div className="overview-stack">
    {user.status === 'blocked' && <div className="inline-warning"><ShieldCheck size={17}/> Your account is currently blocked. You can view your details, but you cannot create or accept requests.</div>}
    <div className="stat-grid">{stats.map((stat) => <article className="stat-card" key={stat.label}><span className={`stat-icon stat-${stat.accent}`}>{stat.icon}</span><span className="stat-label">{stat.label}</span><strong>{stat.value}</strong></article>)}</div>
    {isStaff ? <>
      <div className="overview-panels"><section className="panel-card activity-card"><div className="panel-heading"><div><span className="eyebrow">REQUEST ACTIVITY</span><h2>Recent activity</h2></div><span className="period-chip">Last 7 days</span></div>
        <div className="activity-chart">{(overview?.dailyActivity || []).length ? (overview.dailyActivity as Array<{date: string; count: number}>).map((point) => <div className="activity-bar" key={point.date}><span className="bar-count">{point.count}</span><div className="bar-track"><i style={{ height: `${Math.max(5, point.count / Math.max(1, ...overview.dailyActivity.map((p: any) => p.count)) * 100)}%` }}/></div><small>{new Date(point.date).toLocaleDateString('en-GB', { weekday: 'short' })}</small></div>) : <div className="chart-empty">Request activity will appear here when members submit requests.</div>}</div>
      </section><section className="panel-card quick-panel"><span className="eyebrow">QUICK ACCESS</span><h2>Keep things moving.</h2><p>Go directly to the areas you manage most.</p><Link href="/dashboard/all-blood-donation-request"><Droplet size={17}/> Review blood requests <ArrowRight size={15}/></Link>{user.role === 'admin' && <Link href="/dashboard/all-users"><Users size={17}/> Manage community members <ArrowRight size={15}/></Link>}<Link href="/dashboard/funding"><Wallet size={17}/> View community funding <ArrowRight size={15}/></Link></section></div>
      <section className="panel-card"><div className="panel-heading"><div><span className="eyebrow">LATEST RECORDS</span><h2>Recent blood requests</h2></div><Link href="/dashboard/all-blood-donation-request" className="text-link">View all <ArrowRight size={14}/></Link></div><RequestMiniTable requests={requests}/></section>
    </> : <>
      <section className="panel-card"><div className="panel-heading"><div><span className="eyebrow">YOUR ACTIVITY</span><h2>Requests and responses</h2></div><Link href="/dashboard/create-donation-request" className="button button-primary button-small"><HeartHandshake size={15}/> Create request</Link></div><RequestMiniTable requests={requests}/></section>
      <div className="profile-tip"><span><ShieldCheck size={18}/></span><div><strong>Keep your profile up to date.</strong><p>Accurate blood group and location details help the community coordinate more clearly.</p></div><Link href="/dashboard/profile">Update profile <ArrowRight size={14}/></Link></div>
    </>}
  </div>;
}

function RequestMiniTable({ requests }: { requests: DonationRequest[] }) {
  if (!requests.length) return <EmptyState icon={<Droplet/>} title="No requests yet" description="When you or your community share a request, it will appear here."/>;
  return <div className="table-wrap"><table className="data-table"><thead><tr><th>RECIPIENT</th><th>BLOOD GROUP</th><th>AREA</th><th>NEEDED</th><th>STATUS</th></tr></thead><tbody>{requests.slice(0, 7).map((row) => <tr key={row.id}><td><strong>{row.recipientName}</strong><small>{row.requesterName}</small></td><td><BloodBadge group={row.bloodGroup}/></td><td>{row.upazila}, {row.district}</td><td>{dateLabel(getRequestDate(row))}</td><td><StatusBadge status={row.status}/></td></tr>)}</tbody></table></div>;
}

function RequestWorkspace({ user, mode, onNotice }: { user: AppUser; mode: 'mine' | 'all'; onNotice: (kind: Notice['kind'], message: string) => void }) {
  const [requests, setRequests] = useState<DonationRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('all');
  const [search, setSearch] = useState('');
  const [busyId, setBusyId] = useState('');
  const router = useRouter();
  const load = useCallback(async () => {
    setLoading(true); setLoadError('');
    try { setRequests(await apiRequest<DonationRequest[]>(`/donations${filter === 'all' ? '' : `?status=${filter}`}`)); }
    catch (error) { setLoadError(errorMessage(error)); }
    finally { setLoading(false); }
  }, [filter]);
  useEffect(() => { void load(); }, [load]);

  const act = async (row: DonationRequest, action: 'done' | 'canceled' | 'delete') => {
    const question = action === 'delete' ? 'Permanently delete this pending request?' : action === 'done' ? 'Mark this request as completed?' : 'Cancel this request?';
    if (!window.confirm(question)) return;
    setBusyId(row.id);
    try {
      if (action === 'delete') await apiRequest(`/donations/${row.id}`, { method: 'DELETE' });
      else await apiRequest(`/donations/${row.id}/status`, { method: 'PATCH', body: JSON.stringify({ status: action }) });
      onNotice('success', action === 'delete' ? 'Request deleted.' : `Request marked ${action}.`);
      await load();
    } catch (error) { onNotice('error', errorMessage(error)); }
    finally { setBusyId(''); }
  };

  const visible = useMemo(() => requests.filter((row) => `${row.recipientName} ${row.hospital} ${row.district} ${row.upazila}`.toLowerCase().includes(search.toLowerCase())), [requests, search]);
  if (loading) return <LoadingScreen label="Loading blood requests…"/>;
  if (loadError) return <EmptyState icon={<CircleHelp/>} title="Requests couldn't be loaded" description={loadError} action={<ActionButton onClick={() => void load()}>Try again</ActionButton>}/>;
  return <section className="panel-card workspace-table-card">
    <div className="toolbar-row"><label className="search-field"><Search size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search requests"/></label><div className="toolbar-filters"><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All statuses</option><option value="pending">Pending</option><option value="inprogress">In progress</option><option value="done">Completed</option><option value="canceled">Canceled</option></select><ActionButton variant="outline" onClick={() => void load()}><Activity size={14}/> Refresh</ActionButton></div></div>
    {visible.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>RECIPIENT</th><th>DETAILS</th><th>LOCATION</th><th>NEEDED</th><th>STATUS</th><th>PRIVATE CONTACT</th><th>ACTIONS</th></tr></thead><tbody>{visible.map((row) => {
      const owner = row.requesterEmail === user.email;
      const acceptedByMe = row.donorEmail === user.email;
      const contactEmail = owner ? row.donorEmail : acceptedByMe ? row.requesterEmail : undefined;
      return <tr key={row.id}><td><strong>{row.recipientName}</strong><small>By {row.requesterName}</small></td><td><BloodBadge group={row.bloodGroup}/><small>{row.hospital}</small></td><td>{row.upazila}, {row.district}</td><td>{dateLabel(getRequestDate(row))}<small>{timeLabel(row.time)}</small></td><td><StatusBadge status={row.status}/></td><td>{contactEmail ? <a href={`mailto:${contactEmail}`} className="text-link">Email contact</a> : owner && row.status === 'pending' ? <small>Waiting for a donor</small> : '—'}</td><td><div className="table-actions">
        <Link href={`/donation-requests/${row.id}`} title="View details"><ArrowUpRight size={15}/></Link>
        {owner && row.status === 'pending' && <Link href={`/dashboard/edit-donation-request/${row.id}`} title="Edit request"><Settings size={15}/></Link>}
        {row.status === 'inprogress' && (acceptedByMe || user.role === 'volunteer' || user.role === 'admin') && <button disabled={busyId === row.id} title="Mark completed" onClick={() => void act(row, 'done')}><Check size={15}/></button>}
        {(owner || acceptedByMe || user.role === 'admin' || user.role === 'volunteer') && (row.status === 'pending' || row.status === 'inprogress') && <button disabled={busyId === row.id} title="Cancel request" onClick={() => void act(row, 'canceled')}><X size={15}/></button>}
        {owner && (row.status === 'pending' || row.status === 'canceled') && <button disabled={busyId === row.id} title="Delete request" className="danger-action" onClick={() => void act(row, 'delete')}><X size={15}/></button>}
      </div></td></tr>;
    })}</tbody></table></div> : <EmptyState icon={<Droplet/>} title="No requests in this view" description="Try another status or search term. Requests are loaded directly from your Lifeline database." action={mode === 'mine' ? <Link href="/dashboard/create-donation-request" className="button button-primary">Create a request <ArrowRight size={15}/></Link> : undefined}/>}
  </section>;
}

function RequestEditor({ path, user, onNotice }: { path: string; user: AppUser; onNotice: (kind: Notice['kind'], message: string) => void }) {
  const router = useRouter();
  const editId = path.startsWith('/dashboard/edit-donation-request/') ? decodeURIComponent(path.split('/').pop() || '') : '';
  const [initial, setInitial] = useState<DonationRequest | null>(null);
  const [loading, setLoading] = useState(Boolean(editId));
  useEffect(() => {
    if (!editId) return;
    let active = true;
    void apiRequest<DonationRequest>(`/donations/${editId}`).then((row) => { if (active) setInitial(row); }).catch((error) => { if (active) onNotice('error', errorMessage(error)); }).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [editId, onNotice]);
  if (loading) return <LoadingScreen label="Loading request details…"/>;
  if (editId && !initial) return <EmptyState title="Request not available" description="This request may have been removed or may no longer be editable." action={<Link href="/dashboard/my-donation-requests" className="button button-primary">Back to my requests</Link>}/>;
  return <RequestForm initial={initial} user={user} onNotice={onNotice} onSaved={(row) => {
    onNotice('success', initial ? 'Your request has been updated.' : 'Your blood request has been published.');
    router.push(initial ? '/dashboard/my-donation-requests' : '/dashboard/my-donation-requests');
  }}/>;
}

function RequestForm({ initial, user, onNotice, onSaved }: { initial: DonationRequest | null; user: AppUser; onNotice: (kind: Notice['kind'], message: string) => void; onSaved: (row: DonationRequest) => void }) {
  const [district, setDistrict] = useState(initial?.district || user.district || '');
  const [upazila, setUpazila] = useState(initial?.upazila || user.upazila || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const availableUpazilas = district ? ((locations as Record<string, string[]>)[district] || []) : [];
  const minimumDate = new Date().toLocaleDateString('en-CA');

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true); setError('');
    const data = new FormData(event.currentTarget);
    const payload = {
      recipientName: String(data.get('recipientName') || '').trim(),
      district,
      upazila,
      hospital: String(data.get('hospital') || '').trim(),
      address: String(data.get('address') || '').trim(),
      bloodGroup: String(data.get('bloodGroup') || ''),
      date: String(data.get('date') || ''),
      time: String(data.get('time') || ''),
      message: String(data.get('message') || '').trim(),
    };
    try {
      const saved = await apiRequest<DonationRequest>(initial ? `/donations/${initial.id}` : '/donations', {
        method: initial ? 'PUT' : 'POST',
        body: JSON.stringify(payload),
      });
      onSaved(saved);
    } catch (err) {
      const message = errorMessage(err); setError(message); onNotice('error', message);
    } finally { setBusy(false); }
  };

  return <form className="panel-card request-editor" onSubmit={submit}>
    <div className="editor-intro"><span className="round-icon icon-rose"><Droplet size={19}/></span><div><h2>{initial ? 'Update a blood request' : 'Share a blood request'}</h2><p>Give the community clear, accurate details so a willing donor can respond.</p></div></div>
    <div className="form-section-label">PATIENT AND BLOOD DETAILS</div>
    <div className="form-grid"><label>Recipient / patient name<input name="recipientName" defaultValue={initial?.recipientName || ''} placeholder="Patient's name" minLength={2} maxLength={100} required/></label><label>Blood group<select name="bloodGroup" defaultValue={initial?.bloodGroup || ''} required><option value="" disabled>Select blood group</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select></label><label>Hospital / medical centre<input name="hospital" defaultValue={initial?.hospital || ''} placeholder="Hospital name" required maxLength={160}/></label><label>Full address<input name="address" defaultValue={initial?.address || ''} placeholder="Road, area, landmark" required maxLength={240}/></label></div>
    <div className="form-section-label">WHERE AND WHEN</div>
    <div className="form-grid"><label>District<select value={district} onChange={(event) => { setDistrict(event.target.value); setUpazila(''); }} required><option value="">Choose district</option>{districtNames.map((name) => <option key={name}>{name}</option>)}</select></label><label>Upazila<select value={upazila} onChange={(event) => setUpazila(event.target.value)} disabled={!district} required><option value="">Choose upazila</option>{availableUpazilas.map((name) => <option key={name}>{name}</option>)}</select></label><label>Required date<input type="date" name="date" min={minimumDate} defaultValue={initial?.date || (initial?.neededAt ? new Date(initial.neededAt).toLocaleDateString('en-CA') : '')} required/></label><label>Preferred time<input type="time" name="time" defaultValue={initial?.time || ''} required/></label></div>
    <div className="form-section-label">ADDITIONAL INFORMATION</div>
    <label className="full-field">Message<textarea name="message" rows={4} minLength={5} maxLength={1200} defaultValue={initial?.message || ''} placeholder="Share any helpful details for a donor…" required/></label>
    {error && <div className="form-error" role="alert">{error}</div>}
    <div className="editor-footer"><span><ShieldCheck size={15}/> Your email stays private on public listings.</span><div><Link href="/dashboard" className="button button-outline">Cancel</Link><ActionButton type="submit" disabled={busy}>{busy ? <><span className="button-spinner"/> Saving…</> : <>{initial ? 'Save changes' : 'Publish request'} <ArrowRight size={15}/></>}</ActionButton></div></div>
  </form>;
}

function PeopleManager({ user, onNotice }: { user: AppUser; onNotice: (kind: Notice['kind'], message: string) => void }) {
  const [people, setPeople] = useState<Array<{ id: string; name: string; email: string; role: UserRole; status: 'active' | 'blocked'; bloodGroup: string; district: string; upazila: string }>>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [filter, setFilter] = useState('all');
  const [busyId, setBusyId] = useState('');
  const [search, setSearch] = useState('');
  const load = useCallback(async () => {
    setLoading(true);
    try { setPeople(await apiRequest<Array<{ id: string; name: string; email: string; role: UserRole; status: 'active' | 'blocked'; bloodGroup: string; district: string; upazila: string }>>(`/users${filter === 'all' ? '' : `?status=${filter}`}`)); }
    catch (error) { onNotice('error', errorMessage(error)); }
    finally { setLoading(false); }
  }, [filter, onNotice]);
  useEffect(() => { void load(); }, [load]);
  const update = async (person: typeof people[number], field: 'role' | 'status', value: string) => {
    setBusyId(person.id);
    try {
      await apiRequest(`/users/${person.id}/${field}`, { method: 'PATCH', body: JSON.stringify({ [field]: value }) });
      onNotice('success', `${person.name}'s ${field} has been updated.`);
      await load();
    } catch (error) { onNotice('error', errorMessage(error)); }
    finally { setBusyId(''); }
  };
  const filtered = people.filter((person) => person.email !== user.email && `${person.name} ${person.email} ${person.district} ${person.upazila}`.toLowerCase().includes(search.toLowerCase()));
  if (loading) return <LoadingScreen label="Loading community members…"/>;
  return <section className="panel-card">
    <div className="toolbar-row"><label className="search-field"><Search size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search name, email or area"/></label><div className="toolbar-filters"><select value={filter} onChange={(event) => setFilter(event.target.value)}><option value="all">All members</option><option value="active">Active</option><option value="blocked">Blocked</option></select><ActionButton variant="outline" onClick={() => void load()}>Refresh</ActionButton></div></div>
    {filtered.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>MEMBER</th><th>EMAIL</th><th>AREA</th><th>ROLE</th><th>ACCOUNT</th><th>MANAGE</th></tr></thead><tbody>{filtered.map((person) => <tr key={person.id}><td><div className="member-cell"><span className="avatar-small">{person.name.slice(0, 1).toUpperCase()}</span><strong>{person.name}</strong></div></td><td>{person.email}</td><td>{person.upazila}, {person.district}</td><td><select className="table-select" aria-label={`Role for ${person.name}`} value={person.role} disabled={busyId === person.id} onChange={(event) => void update(person, 'role', event.target.value)}><option value="donor">Donor</option><option value="volunteer">Volunteer</option><option value="admin">Admin</option></select></td><td><span className={`status-badge ${person.status === 'active' ? 'status-done' : 'status-canceled'}`}>{person.status}</span></td><td><ActionButton variant={person.status === 'active' ? 'danger' : 'outline'} className="button-small" disabled={busyId === person.id} onClick={() => void update(person, 'status', person.status === 'active' ? 'blocked' : 'active')}>{person.status === 'active' ? 'Block' : 'Unblock'}</ActionButton></td></tr>)}</tbody></table></div> : <EmptyState icon={<Users/>} title="No members in this list" description="Newly registered Lifeline members will appear here."/>}
    <div className="table-footnote"><ShieldCheck size={15}/> Your account is not shown here. Role changes are validated by the server, including protection for the last active administrator.</div>
  </section>;
}

function ContentEditor({ onNotice }: { onNotice: (kind: Notice['kind'], message: string) => void }) {
  const [draft, setDraft] = useState<SiteContent>(defaultContent);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    void apiRequest<SiteContent>('/content').then((value) => { if (active) setDraft({ ...defaultContent, ...value }); }).catch((error) => onNotice('error', errorMessage(error))).finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [onNotice]);
  const save = async (event: FormEvent) => {
    event.preventDefault(); setBusy(true);
    try {
      const updated = await apiRequest<SiteContent>('/content', { method: 'PATCH', body: JSON.stringify(draft) });
      setDraft({ ...defaultContent, ...updated }); onNotice('success', 'Homepage content has been saved.');
    } catch (error) { onNotice('error', errorMessage(error)); }
    finally { setBusy(false); }
  };
  if (loading) return <LoadingScreen label="Loading website content…"/>;
  return <form className="panel-card content-editor" onSubmit={save}><div className="editor-intro"><span className="round-icon icon-lavender"><Settings size={19}/></span><div><h2>Public homepage content</h2><p>Changes are saved to MongoDB and appear on the public homepage.</p></div></div><label>Hero heading<input value={draft.heroTitle} onChange={(event) => setDraft({ ...draft, heroTitle: event.target.value })} minLength={8} maxLength={120} required/></label><label>Hero description<textarea rows={4} value={draft.heroDescription} onChange={(event) => setDraft({ ...draft, heroDescription: event.target.value })} minLength={20} maxLength={300} required/></label><div className="form-grid"><label>Contact email<input type="email" value={draft.contactEmail} onChange={(event) => setDraft({ ...draft, contactEmail: event.target.value })} required/></label><label>Contact phone<input value={draft.contactPhone} onChange={(event) => setDraft({ ...draft, contactPhone: event.target.value })} minLength={7} maxLength={32} required/></label></div><div className="editor-footer"><span><ShieldCheck size={15}/> Admin-only website editor</span><ActionButton type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save homepage content'} <Check size={15}/></ActionButton></div></form>;
}

function ProfileEditor({ user, onNotice }: { user: AppUser; onNotice: (kind: Notice['kind'], message: string) => void }) {
  const { refreshUser } = useAuth();
  const [district, setDistrict] = useState(user.district);
  const [upazila, setUpazila] = useState(user.upazila);
  const [busy, setBusy] = useState(false);
  const upazilas = district ? ((locations as Record<string, string[]>)[district] || []) : [];
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault(); setBusy(true);
    const form = new FormData(event.currentTarget);
    try {
      await apiRequest('/users/me/profile', { method: 'PATCH', body: JSON.stringify({
        name: String(form.get('name') || '').trim(), bloodGroup: String(form.get('bloodGroup') || ''),
        district, upazila, avatar: String(form.get('avatar') || ''),
      }) });
      await refreshUser(); onNotice('success', 'Your profile has been updated.');
    } catch (error) { onNotice('error', errorMessage(error)); }
    finally { setBusy(false); }
  };
  return <div className="profile-layout"><form className="panel-card profile-editor" onSubmit={save}><div className="editor-intro"><span className="avatar-large">{user.name.slice(0, 1).toUpperCase()}</span><div><h2>Personal information</h2><p>Keep your details accurate so requests can be coordinated clearly.</p></div></div><label>Full name<input name="name" defaultValue={user.name} minLength={2} maxLength={100} required/></label><label>Email address<input value={user.email} readOnly disabled/><small>Your sign-in email cannot be changed here.</small></label><div className="form-grid"><label>Blood group<select name="bloodGroup" defaultValue={user.bloodGroup} required><option value="">Select</option>{bloodGroups.map((group) => <option key={group}>{group}</option>)}</select></label><label>District<select value={district} onChange={(event) => { setDistrict(event.target.value); setUpazila(''); }} required><option value="">Select</option>{districtNames.map((name) => <option key={name}>{name}</option>)}</select></label></div><label>Upazila<select value={upazila} onChange={(event) => setUpazila(event.target.value)} disabled={!district} required><option value="">Select</option>{upazilas.map((name) => <option key={name}>{name}</option>)}</select></label><label>Profile image URL <input type="url" name="avatar" defaultValue={user.avatar} placeholder="https://…"/></label><div className="editor-footer"><span><ShieldCheck size={15}/> Your email is never shown in public donor search.</span><ActionButton type="submit" disabled={busy}>{busy ? 'Saving…' : 'Save profile'} <Check size={15}/></ActionButton></div></form><aside className="panel-card privacy-card"><span className="round-icon icon-mint"><ShieldCheck/></span><span className="eyebrow">YOUR PRIVACY</span><h3>Good care starts with trust.</h3><p>Your phone number and email are not exposed in public donor search. Only the information needed for coordination is shown.</p><div className="privacy-divider"/><div><small>ACCOUNT ROLE</small><strong>{user.role}</strong></div><div><small>ACCOUNT STATUS</small><strong>{user.status}</strong></div></aside></div>;
}

function FundingPage({ user, onNotice }: { user: AppUser; onNotice: (kind: Notice['kind'], message: string) => void }) {
  const [funds, setFunds] = useState<Array<{ id: string; name: string; amount: number; currency: string; createdAt: string }>>([]);
  const [total, setTotal] = useState(0);
  const [amount, setAmount] = useState('500');
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [stripeEnabled, setStripeEnabled] = useState(false);
  const [paymentFeedback, setPaymentFeedback] = useState<{ kind: 'success' | 'pending' | 'cancelled' | 'error'; message: string } | null>(null);
  const isStaff = user.role === 'admin' || user.role === 'volunteer';

  const refreshFundingData = useCallback(async () => {
    const summary = await apiRequest<PublicSummary>('/public/summary');
    setTotal(summary.funding || 0);
    if (isStaff) {
      const ledger = await apiRequest<Array<{ id: string; name: string; amount: number; currency: string; createdAt: string }>>('/funds');
      setFunds(ledger);
    }
  }, [isStaff]);

  useEffect(() => {
    let active = true;
    const load = async () => {
      try {
        const summary = await apiRequest<PublicSummary>('/public/summary');
        if (active) setTotal(summary.funding || 0);
      } catch (error) {
        if (active) onNotice('error', errorMessage(error));
      }

      try {
        const config = await apiRequest<{ enabled: boolean; currency: string }>('/payments/config');
        if (active) setStripeEnabled(config.enabled === true && config.currency === 'BDT');
      } catch {
        if (active) setStripeEnabled(false);
      }

      if (isStaff) {
        try {
          const ledger = await apiRequest<Array<{ id: string; name: string; amount: number; currency: string; createdAt: string }>>('/funds');
          if (active) setFunds(ledger);
        } catch (error) {
          if (active) onNotice('error', errorMessage(error));
        }
      }
      if (active) setLoading(false);
    };
    void load();
    return () => { active = false; };
  }, [isStaff, onNotice]);

  // Reconcile the Checkout return with Stripe on the server. Never trust the query string as proof of payment.
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const payment = params.get('payment');
    const sessionId = params.get('session_id');
    if (!payment) return;

    window.history.replaceState({}, '', window.location.pathname);
    if (payment === 'cancelled') {
      setPaymentFeedback({ kind: 'cancelled', message: 'Your contribution was cancelled. No payment was recorded.' });
      return;
    }
    if (payment !== 'success' || !sessionId) {
      setPaymentFeedback({ kind: 'error', message: 'The payment return link was incomplete. Check your Stripe receipt before trying again.' });
      return;
    }

    let active = true;
    setPaymentFeedback({ kind: 'pending', message: 'Payment received by Checkout. Verifying the payment securely…' });
    apiRequest<{ paid: boolean; paymentStatus: string; amount: number | null; currency: string }>(`/payments/session/${encodeURIComponent(sessionId)}`)
      .then(async (result) => {
        if (!active) return;
        if (result.paid) {
          setPaymentFeedback({ kind: 'success', message: `Thank you! Your contribution of ৳${Number(result.amount || 0).toLocaleString()} has been verified.` });
          try { await refreshFundingData(); } catch (error) { if (active) onNotice('error', `Payment was verified, but the funding summary could not refresh: ${errorMessage(error)}`); }
        } else {
          setPaymentFeedback({ kind: 'pending', message: 'Your payment is still processing. The contribution will appear after Stripe confirms it.' });
        }
      })
      .catch((error) => {
        if (active) setPaymentFeedback({ kind: 'error', message: `We could not verify this Checkout Session: ${errorMessage(error)} Check your Stripe receipt before trying again.` });
      });
    return () => { active = false; };
  }, [refreshFundingData, onNotice]);

  const checkout = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    try {
      const result = await apiRequest<{ url: string }>('/payments/checkout', {
        method: 'POST',
        body: JSON.stringify({ amount: Number(amount) }),
      });
      if (!result.url) throw new Error('The payment provider did not return a checkout link.');
      window.location.assign(result.url);
    } catch (error) {
      onNotice('error', errorMessage(error));
      setBusy(false);
    }
  };

  if (loading) return <LoadingScreen label="Loading community funding…"/>;
  return <div className="funding-layout">
    <section className="funding-summary panel-card">
      <span className="round-icon icon-lavender"><Wallet size={20}/></span>
      <span className="eyebrow">VERIFIED COMMUNITY CONTRIBUTIONS</span>
      <strong className="funding-total">৳{total.toLocaleString()}</strong>
      <p>Contributions are added only after Stripe confirms a successful payment. Payment card details are handled by Stripe Checkout and never stored by Lifeline.</p>
      {paymentFeedback && <div className={`payment-feedback payment-${paymentFeedback.kind}`} role="status">{paymentFeedback.message}</div>}
      {stripeEnabled ? <form className="donation-form" onSubmit={checkout}>
        <label>Contribution amount (BDT)
          <select value={amount} onChange={(event) => setAmount(event.target.value)}>
            <option value="100">৳100</option><option value="250">৳250</option><option value="500">৳500</option>
            <option value="1000">৳1,000</option><option value="2000">৳2,000</option><option value="5000">৳5,000</option>
          </select>
        </label>
        <ActionButton type="submit" disabled={busy}>{busy ? 'Opening secure checkout…' : <>Contribute securely <ArrowRight size={15}/></>}</ActionButton>
        <small><ShieldCheck size={13}/> Secure, hosted Stripe Checkout · Test/live mode follows your server key.</small>
      </form> : <div className="payment-disabled"><ShieldCheck size={16}/><span>Online contributions are unavailable until both Stripe API keys and the webhook endpoint are configured on the backend.</span></div>}
    </section>
    <section className="funding-ledger panel-card">
      <div className="panel-heading"><div><span className="eyebrow">COMMUNITY LEDGER</span><h2>Recent contributions</h2></div>{isStaff && <span className="period-chip">Admin view</span>}</div>
      {isStaff ? funds.length ? <div className="table-wrap"><table className="data-table"><thead><tr><th>CONTRIBUTOR</th><th>DATE</th><th>AMOUNT</th></tr></thead><tbody>{funds.map((fund) => <tr key={fund.id}><td><strong>{fund.name}</strong></td><td>{dateLabel(fund.createdAt)}</td><td><strong>৳{fund.amount.toLocaleString()}</strong></td></tr>)}</tbody></table></div> : <EmptyState icon={<Wallet/>} title="No contributions recorded" description="Successful and verified contributions will appear here."/> : <div className="privacy-ledger"><span className="round-icon icon-mint"><ShieldCheck/></span><h3>Transparent totals. Private details.</h3><p>The public total includes verified contributions. Personal contribution records are visible only to authorized staff.</p></div>}
    </section>
  </div>;
}
