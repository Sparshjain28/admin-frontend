import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useQuery } from '@tanstack/react-query';
import { ChevronDown, Copy, LogOut, Search } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { ROLE_LABELS, getDashboardPath } from '@/lib/auth';
import { api } from '@/lib/api';
import { useNavItems } from '@/components/DashboardLayout';
import { getLoanUrlId } from '@/lib/resourceUrl';
import NotificationBell from '@/components/NotificationBell';
import RoleSwitchButton from '@/components/RoleSwitchButton';
import { useDesignScale } from '@/hooks/use-mobile';
import finonestLogo from '@/assets/home/finonest_logo_wide.png';

// Same colours as the partner dashboard (Figma "DSA · Partner Dashboard").
const C = { page: '#f4f8fd', ink: '#191816', muted: '#696a67', cyan: '#01bed9', border: '#dfe7ef' };
// White chips lifted off the page by a soft shadow, so the headings stand out on the pale background.
const CHIP_SHADOW = 'shadow-[0_1px_2px_rgba(25,24,22,0.06),0_3px_8px_rgba(25,24,22,0.07)]';
const outfit = { fontFamily: "'Outfit', 'Inter', system-ui, sans-serif" } as const;

// `group`: the heading a page sits under inside the More menu.
type MenuItem = { label: string; path: string; group?: string };
// The admin menu has more headings than fit in one row: the first ones stay as tabs, the rest go into More.
const MAX_TABS = 5;

// Pages opened from a listed page light up the same heading. Add Lead has its own item now.
const PARENT_PATHS: [RegExp, string][] = [[/^\/leads\//, '/leads-list']];

function isActive(pathname: string, path?: string) {
  if (!path) return false;
  const current = PARENT_PATHS.find(([pattern]) => pattern.test(pathname))?.[1] ?? pathname.replace(/\/$/, '');
  return current === path || (path !== '/dashboard' && current.startsWith(`${path}/`));
}

// Closes on a click outside or Escape.
export function useDismiss(open: boolean, close: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => { if (ref.current && !ref.current.contains(e.target as Node)) close(); };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => { document.removeEventListener('mousedown', onDown); document.removeEventListener('keydown', onKey); };
  }, [open, close]);
  return ref;
}

const panelCls = 'absolute top-[60px] z-40 min-w-[250px] rounded-[24px] border bg-white p-[10px] shadow-[0_18px_40px_rgba(22,21,20,0.12)]';
const itemCls = 'flex h-[48px] w-full items-center rounded-full px-[18px] text-left text-[15.5px] hover:bg-[#f4f8fd]';

const tabCls = 'group relative flex h-[52px] shrink-0 items-center whitespace-nowrap rounded-full px-[17px] text-[15.5px]';

// Each heading is in two layers, so the blue background can slide between its chip and its text.
function TabFace({ children }: { children: ReactNode }) {
  return (
    <>
      <span aria-hidden className={`absolute inset-0 rounded-full bg-white transition-colors group-hover:bg-[#eef8fb] ${CHIP_SHADOW}`} />
      <span className="relative z-20 flex items-center gap-1 font-medium [[data-active-tab]_&]:font-semibold">{children}</span>
    </>
  );
}

const SLIDE_MS = 950;
type PillSpot = { label: string; left: number; width: number };
// Every page draws its own top bar, so the last place is kept here for the next page to start from.
let lastSpot: PillSpot | null = null;

// Slides across the headings a little stretched, then wobbles like jelly where it stops.
function slidePill(pill: HTMLElement, from: PillSpot, to: PillSpot) {
  const travel = from.left + from.width / 2 - (to.left + to.width / 2);
  const dir = travel > 0 ? -1 : 1;
  const stretched = (from.width + to.width) / 2 + Math.min(Math.abs(travel) * 0.35, 90);
  const at = (x: number, sx: number, sy: number) => `translateX(${x}px) scale(${sx}, ${sy})`;
  pill.animate?.(
    [
      { offset: 0, transform: at(travel, from.width / to.width, 1), easing: 'ease-in' },
      { offset: 0.24, transform: at(travel * 0.45, stretched / to.width, 0.84), easing: 'ease-out' },
      { offset: 0.48, transform: at(9 * dir, 0.88, 1.14), easing: 'ease-in-out' },
      { offset: 0.63, transform: at(-5 * dir, 1.1, 0.9), easing: 'ease-in-out' },
      { offset: 0.77, transform: at(2 * dir, 0.95, 1.06), easing: 'ease-in-out' },
      { offset: 0.89, transform: at(0, 1.025, 0.97), easing: 'ease-in-out' },
      { offset: 1, transform: at(0, 1, 1) },
    ],
    { duration: SLIDE_MS },
  );
}

// The blue background behind the open page's heading.
function ActivePill({ label }: { label?: string }) {
  const pillRef = useRef<HTMLSpanElement>(null);

  useLayoutEffect(() => {
    const pill = pillRef.current;
    const nav = pill?.parentElement;
    if (!pill || !nav) return;
    const place = () => {
      const tab = nav.querySelector<HTMLElement>('[data-active-tab]');
      pill.style.opacity = tab ? '1' : '0';
      if (!tab || !label) return null;
      const spot = { label, left: tab.offsetLeft, width: tab.offsetWidth };
      pill.style.left = `${spot.left}px`;
      pill.style.width = `${spot.width}px`;
      const before = lastSpot;
      lastSpot = spot;
      return { before, spot };
    };
    const placed = place();
    if (placed?.before && placed.before.label !== label && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      pill.getAnimations?.().forEach(a => a.cancel());
      slidePill(pill, placed.before, placed.spot);
    }
    // Headings change width when the font or the user's page access loads.
    const ro = new ResizeObserver(() => { place(); });
    ro.observe(nav);
    return () => ro.disconnect();
  }, [label]);

  return <span ref={pillRef} aria-hidden className="pointer-events-none absolute top-0 z-10 h-[52px] rounded-full shadow-[0_3px_10px_rgba(1,150,180,0.28)]" style={{ background: C.cyan }} />;
}

function NavMenu({ label, items, active, pathname }: { label: string; items: MenuItem[]; active: boolean; pathname: string }) {
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  return (
    <div ref={ref} className="relative" data-active-tab={active || undefined}>
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={tabCls}
      >
        <TabFace>
          {label}
          <ChevronDown size={15} strokeWidth={1.8} className={open ? 'rotate-180 transition-transform' : 'transition-transform'} />
        </TabFace>
      </button>
      {open && (
        // A long menu (More) scrolls inside the screen.
        <div role="menu" className={panelCls} style={{ left: 0, borderColor: C.border, maxHeight: 'calc(100vh - 120px)', overflowY: 'auto' }}>
          {items.map((item, i) => (
            <div key={item.path}>
              {item.group && item.group !== items[i - 1]?.group && (
                <p className="px-[18px] pb-1 pt-3 text-[12.5px] font-medium uppercase tracking-wide first:pt-1" style={{ color: C.muted }}>{item.group}</p>
              )}
            <Link
              to={item.path}
              // While a lead is being filled, the calculator opens beside it.
              target={pathname === '/add-lead' && item.path === '/tools/emi-calculator' ? '_blank' : undefined}
              role="menuitem"
              onClick={() => setOpen(false)}
              className={`${itemCls} ${isActive(pathname, item.path) ? 'bg-[#f4f8fd] font-medium' : ''}`}
            >
              {item.label}
            </Link>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ProfileMenu() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const ref = useDismiss(open, () => setOpen(false));
  if (!user) return null;
  const shownName = user.name;
  const initials = shownName
    ? shownName.split(' ').map(n => n[0]).join('').slice(0, 2).toUpperCase()
    : user.phone.slice(0, 2).toUpperCase();
  const roleLabel = ROLE_LABELS[user.role] ?? '';
  const showRefer = ['team_leader', 'branch_manager', 'dsa'].includes(user.role) && Boolean(user.refer_code);

  const copyCode = async () => {
    try {
      await navigator.clipboard.writeText(user.refer_code ?? '');
      toast.success('Refer code copied!');
    } catch {
      toast.error('Could not copy. Please try again.');
    }
  };
  const signOut = async () => { if (await logout()) navigate('/login'); };

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-label="Account menu"
        aria-expanded={open}
        onClick={() => setOpen(o => !o)}
        className={`flex h-[52px] items-center gap-[6px] rounded-full bg-white pl-1 pr-[18px] text-[14.5px] font-medium ${CHIP_SHADOW}`}
      >
        <span className="flex h-[44px] w-[44px] items-center justify-center rounded-full text-white" style={{ background: '#161514' }}>{initials}</span>
        <span>{user.role === 'dsa' ? 'DSA' : roleLabel.replace(/^L\d - /, '')}</span>
      </button>
      {open && (
        <div role="menu" className={panelCls} style={{ right: 0, width: 290, borderColor: C.border }}>
          <div className="px-[14px] pb-[8px] pt-[10px]">
            <p className="truncate text-[14px] font-medium">{shownName || 'User'}</p>
            <p className="text-[12px]" style={{ color: C.muted }}>{roleLabel}</p>
            {user.role === 'executive' && (
              <p className="text-[12px]" style={{ color: C.muted }}>Team: {user.manager_name || 'No team leader assigned'}</p>
            )}
          </div>
          {showRefer && (
            <div className="mx-[6px] mb-[6px] rounded-[16px] bg-[#f4f8fd] px-[12px] py-[8px]">
              <p className="text-[11px]" style={{ color: C.muted }}>Refer Code</p>
              <div className="flex items-center justify-between gap-2">
                <code className="text-[13px] font-semibold">{user.refer_code}</code>
                <button type="button" onClick={copyCode} aria-label="Copy refer code" className="rounded-full p-[6px] hover:bg-white"><Copy size={15} /></button>
              </div>
            </div>
          )}
          <Link to="/profile" role="menuitem" onClick={() => setOpen(false)} className={itemCls}>View Profile</Link>
          {/* Staff with a second role switch portals here, as in the old header. */}
          <RoleSwitchButton onBeforeSwitch={() => setOpen(false)} className={itemCls} />
          <Link to="/account-deletion" role="menuitem" onClick={() => setOpen(false)} className={itemCls} style={{ color: C.muted }}>Delete Account</Link>
          <button type="button" role="menuitem" onClick={signOut} className={`${itemCls} gap-2 font-medium text-[#c0392b]`}><LogOut size={15} /> Logout</button>
        </div>
      )}
    </div>
  );
}

// ── Search ────────────────────────────────────────────────────────────────────────────────────
// Finds drafts (GET /leads, the Drafts page list and rule) and leads (GET /loans?search=…, the
// Leads page search) by name, mobile, RC (vehicle) number and the like. Up to five of each, from three characters on.
// Enter with nothing picked opens the Leads page with the search.
// The admin menu has many pages, so the pages of the top bar (More included) are found here too, from two letters on.
type DraftRow = { id: number | string; customer_name?: string | null; phone?: string | null; customer_id?: string | null; vehicle_number?: string | null; converted_to_loan?: boolean | null; created_by?: number | null };
type LoanRow = { id: number | string; applicant_name?: string | null; customer_name?: string | null; mobile?: string | null; vehicle_number?: string | null; loan_number?: string | null; application_stage_label?: string | null };
type Result = { key: string; title: string; detail: string; to: string };
const MIN_CHARS = 3;
const MIN_PAGE_CHARS = 2;
const MAX_PAGES = 6;
const MAX_EACH = 5;

function useDebounced(value: string, ms: number) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const t = window.setTimeout(() => setDebounced(value), ms);
    return () => window.clearTimeout(t);
  }, [value, ms]);
  return debounced;
}

// variant "tile" (phone and tablet home): a 44px search tile that opens into the field when tapped;
// its results line up with the right edge of the bell beside it (44px tile + 9px gap).
// fill (phone home): the open field takes the whole row; onExpandedChange lets the home hide the
// greeting and name meanwhile.
export function TopBarSearch({ pages = [], variant = 'bar', fill = false, onExpandedChange }: { pages?: MenuItem[]; variant?: 'bar' | 'tile'; fill?: boolean; onExpandedChange?: (open: boolean) => void }) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const [text, setText] = useState('');
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const tile = variant === 'tile';
  // Tile only: whether the field is showing instead of the tile.
  const [expanded, setExpanded] = useState(false);
  useEffect(() => { onExpandedChange?.(expanded); }, [expanded, onExpandedChange]);
  const ref = useDismiss(open || expanded, () => {
    setOpen(false);
    if (tile) {
      setExpanded(false);
      setText('');
    }
  });
  const query = useDebounced(text.trim(), 300);
  const ready = query.length >= MIN_CHARS;
  // An RC number ("RJ14 AB 1234") goes to the server without spaces or dashes, as RCs are stored.
  const serverQuery = /^[a-z]{2}[\s-]?\d/i.test(query) ? query.replace(/[\s-]/g, '') : query;

  // The whole drafts list is small and is searched here, like on the Drafts page.
  const drafts = useQuery({
    queryKey: ['topbar-search-leads', user?.id],
    queryFn: () => api.get('/leads') as Promise<DraftRow[]>,
    enabled: open && !!user,
    staleTime: 60_000,
  });
  const loans = useQuery({
    queryKey: ['topbar-search-loans', user?.id, serverQuery],
    queryFn: () => api.get(`/loans?search=${encodeURIComponent(serverQuery)}&limit=${MAX_EACH}`) as Promise<LoanRow[]>,
    enabled: open && ready && !!user,
    staleTime: 30_000,
  });

  const needle = query.toLowerCase();
  // RC numbers are typed with or without spaces and dashes ("RJ14 AB 1234", "rj14ab1234").
  const plain = (v: string) => v.toLowerCase().replace(/[\s-]/g, '');
  const plainNeedle = plain(query);
  const draftResults: Result[] = !ready ? [] : (Array.isArray(drafts.data) ? drafts.data : [])
    .filter(l => !l.converted_to_loan && (user?.role !== 'executive' || l.created_by === user?.id))
    .filter(l => [l.customer_name, l.phone, l.customer_id].some(v => v?.toLowerCase().includes(needle))
      || (!!l.vehicle_number && !!plainNeedle && plain(l.vehicle_number).includes(plainNeedle)))
    .slice(0, MAX_EACH)
    .map(l => ({ key: `d${l.id}`, title: l.customer_name || 'No name', detail: [l.phone, l.vehicle_number?.toUpperCase(), l.customer_id].filter(Boolean).join(' · '), to: `/leads/${l.id}` }));
  const loanResults: Result[] = !ready ? [] : (Array.isArray(loans.data) ? loans.data : [])
    .slice(0, MAX_EACH)
    .map(l => ({
      key: `l${l.id}`,
      title: l.applicant_name || l.customer_name || 'No name',
      detail: [l.mobile, l.vehicle_number?.toUpperCase(), l.application_stage_label].filter(Boolean).join(' · '),
      to: `/loans/${getLoanUrlId(l)}`,
    }));
  const pageNeedle = text.trim().toLowerCase();
  const pageResults: Result[] = pageNeedle.length < MIN_PAGE_CHARS ? [] : pages
    .filter(page => `${page.label} ${page.group ?? ''}`.toLowerCase().includes(pageNeedle))
    .slice(0, MAX_PAGES)
    .map(page => ({ key: `p${page.path}`, title: page.label, detail: page.group ?? 'Page', to: page.path }));
  const results = [...pageResults, ...draftResults, ...loanResults];
  const loading = ready && (drafts.isLoading || loans.isLoading);
  const failed = ready && drafts.isError && loans.isError;

  useEffect(() => { setActive(-1); }, [query]);

  const go = (to: string) => {
    setOpen(false);
    setExpanded(false);
    setText('');
    navigate(to);
  };
  const onKeyDown = (e: ReactKeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (!results.length) return;
      setOpen(true);
      setActive(i => (e.key === 'ArrowDown' ? (i + 1) % results.length : (i <= 0 ? results.length - 1 : i - 1)));
    } else if (e.key === 'Enter') {
      if (active >= 0 && results[active]) go(results[active].to);
      else if (text.trim()) go(`/loans?search=${encodeURIComponent(text.trim())}`);
    } else if (e.key === 'Escape') {
      setOpen(false);
      if (tile) {
        setExpanded(false);
        setText('');
      }
      e.currentTarget.blur();
    }
  };

  const group = (label: string, rows: Result[], offset: number) => rows.length > 0 && (
    <div className="py-1">
      <p className="px-[14px] pb-1 pt-2 text-[12px] font-medium uppercase tracking-wide" style={{ color: C.muted }}>{label}</p>
      {rows.map((row, i) => (
        <button
          key={row.key}
          type="button"
          role="option"
          aria-selected={active === offset + i}
          onMouseEnter={() => setActive(offset + i)}
          onClick={() => go(row.to)}
          className={`flex w-full flex-col items-start rounded-[16px] px-[14px] py-[9px] text-left ${active === offset + i ? 'bg-[#f4f8fd]' : ''}`}
        >
          <span className="w-full truncate text-[15px] font-medium">{row.title}</span>
          {row.detail && <span className="w-full truncate text-[13px]" style={{ color: C.muted }}>{row.detail}</span>}
        </button>
      ))}
    </div>
  );

  if (tile && !expanded) {
    return (
      <button
        type="button"
        onClick={() => { setExpanded(true); setOpen(true); }}
        aria-label="Search drafts and leads by name, mobile or RC number"
        className="flex h-11 w-11 items-center justify-center rounded-[14px] border border-[#BAE6FD] bg-white transition-transform active:scale-95"
      >
        <Search size={20} className="text-[#0B1E36]" />
      </button>
    );
  }

  return (
    <div ref={ref} className={fill && tile ? 'relative min-w-0 flex-1' : 'relative'}>
      <label
        className={tile
          ? `flex h-11 ${fill ? 'w-full' : 'w-[min(300px,calc(100vw-190px))]'} items-center gap-2 rounded-[14px] border border-[#BAE6FD] bg-white px-3 text-[15px]`
          : `flex h-[52px] w-[190px] items-center gap-2 rounded-full bg-white px-4 text-[15.5px] ${CHIP_SHADOW}`}
        style={{ color: C.muted }}
      >
        <Search size={16} className="shrink-0" />
        <input
          type="search"
          autoFocus={tile}
          value={text}
          onChange={e => { setText(e.target.value); setOpen(true); }}
          onFocus={() => setOpen(true)}
          onKeyDown={onKeyDown}
          placeholder={tile ? 'Search leads' : 'Search'}
          aria-label={tile ? 'Search drafts and leads by name, mobile or RC number' : 'Search pages, or drafts and leads by name, mobile or RC number'}
          role="combobox"
          aria-expanded={open && text.trim().length > 0}
          aria-controls="topbar-search-results"
          autoComplete="off"
          className="w-full min-w-0 bg-transparent outline-none placeholder:text-[#696a67]"
          style={{ color: C.ink }}
        />
      </label>
      {open && text.trim().length > 0 && (
        <div id="topbar-search-results" role="listbox" className={panelCls} style={{ right: tile ? -53 : 0, width: tile ? 'min(380px, calc(100vw - 32px))' : 380, borderColor: C.border, maxHeight: 460, overflowY: 'auto', top: tile ? 52 : undefined }}>
          {group('Pages', pageResults, 0)}
          {!ready ? (
            pageResults.length === 0 && <p className="px-[14px] py-3 text-[14px]" style={{ color: C.muted }}>Type at least {MIN_CHARS} letters or digits.</p>
          ) : loading ? (
            <p className="px-[14px] py-3 text-[14px]" style={{ color: C.muted }} role="status">Searching…</p>
          ) : failed ? (
            <p className="px-[14px] py-3 text-[14px]" style={{ color: C.muted }} role="status">
              Could not search right now.{' '}
              <button type="button" className="font-medium underline" onClick={() => { void drafts.refetch(); void loans.refetch(); }}>Try again</button>
            </p>
          ) : draftResults.length + loanResults.length === 0 ? (
            pageResults.length === 0 && <p className="px-[14px] py-3 text-[14px]" style={{ color: C.muted }} role="status">No pages, drafts or leads match “{query}”.</p>
          ) : (
            <>
              {group('Drafts', draftResults, pageResults.length)}
              {group('Leads', loanResults, pageResults.length + draftResults.length)}
              <button type="button" onClick={() => go(`/loans?search=${encodeURIComponent(query)}`)} className="mt-1 w-full rounded-[16px] px-[14px] py-[10px] text-left text-[14px] font-medium hover:bg-[#f4f8fd]" style={{ color: '#00758b' }}>
                See all leads for “{query}”
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}

// The top bar of the whole desktop site: the old sidebar's headings and pages, in the same order.
export default function PartnerTopBar({ tag, className = '' }: { tag?: ReactNode; className?: string }) {
  const { pathname } = useLocation();
  const allTabs = useNavItems().map(item => {
    if (!item.children) return { label: item.label, path: item.path, active: isActive(pathname, item.path) };
    let items: MenuItem[] = [...item.children];
    // Desktop names: the leads list holds drafts, and loan applications are the partner's leads.
    // Add Lead comes first. The phone drawer keeps the old names.
    if (item.label === 'Leads & Loans') {
      const rename: Record<string, string> = { '/leads-list': 'Drafts', '/loans': 'Leads' };
      items = [
        { label: 'Add Lead', path: '/add-lead' },
        ...items.filter(child => child.path !== '/loan').map(child => ({ ...child, label: rename[child.path] ?? child.label })),
      ];
    }
    // The EMI calculator was a dashboard tool, not a sidebar page, so it is added here.
    if (item.label === 'Find My Tool') items.push({ label: 'EMI Calculator', path: '/tools/emi-calculator' });
    return { label: item.label, items, active: items.some(child => isActive(pathname, child.path)) };
  });
  const { user } = useAuth();
  const homePath = getDashboardPath(user?.role);
  let tabs = allTabs;
  if (allTabs.length > MAX_TABS) {
    const rest = allTabs.slice(MAX_TABS - 1);
    const items: MenuItem[] = rest.flatMap(tab => tab.items
      ? tab.items.map(child => ({ ...child, group: tab.label }))
      : [{ label: tab.label, path: tab.path ?? homePath }]);
    tabs = [...allTabs.slice(0, MAX_TABS - 1), { label: 'More', items, active: rest.some(tab => tab.active) }];
  }
  // Every page of the bar, for the search box.
  const seenPaths = new Set<string>();
  const pages: MenuItem[] = allTabs
    .flatMap(tab => (tab.items ? tab.items.map(child => ({ ...child, group: tab.label })) : [{ label: tab.label, path: tab.path ?? homePath }]))
    .filter(page => !seenPaths.has(page.path) && seenPaths.add(page.path));
  return (
    <header className={`relative flex items-center gap-2 ${className}`} style={{ ...outfit, color: C.ink }}>
      {tag}
      <Link to={homePath} onClick={() => { localStorage.removeItem('finonest_history_tabs'); window.dispatchEvent(new Event('clear-history-tabs')); }} className="mr-4 flex shrink-0 items-center" aria-label="Finonest home">
        <img src={finonestLogo} alt="" className="h-[43px] w-[123px] object-contain" />
      </Link>
      <nav aria-label="Main" className="relative z-40 flex items-center gap-2">
        {tabs.map(({ label, path, items, active }) => items ? (
          <NavMenu key={label} label={label} items={items} active={active} pathname={pathname} />
        ) : (
          <Link key={label} to={path ?? homePath} aria-current={active ? 'page' : undefined} data-active-tab={active || undefined} className={tabCls}>
            <TabFace>{label}</TabFace>
          </Link>
        ))}
        <ActivePill label={tabs.find(tab => tab.active)?.label} />
      </nav>
      <div className="ml-auto flex shrink-0 items-center gap-2">
        <TopBarSearch pages={pages} />
        <NotificationBell variant="bar" />
        <ProfileMenu />
      </div>
    </header>
  );
}

// The bar for pages that are not scaled themselves: same size and place as on the dashboard.
export function ScaledTopBar() {
  const scale = useDesignScale();
  return (
    <div className="px-[26px] pb-3 pt-[26px]" style={{ zoom: scale }}>
      <PartnerTopBar />
    </div>
  );
}

// A full desktop page with the top bar fixed above it and the page colours of the new design.
export function PartnerPageShell({ children }: { children: ReactNode }) {
  return (
    <div className="min-h-screen" style={{ background: C.page, ...outfit, color: C.ink }}>
      <div className="sticky top-0 z-[45]" style={{ background: C.page }}>
        <ScaledTopBar />
      </div>
      <main className="px-[26px] pt-2 pb-8">{children}</main>
    </div>
  );
}
