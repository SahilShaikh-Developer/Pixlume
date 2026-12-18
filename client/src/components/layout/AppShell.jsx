import { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { WORKSPACE_NAV_ITEMS } from '../../config/constants.js';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { formatDate } from '../../utils/formatters.js';
import { BrandLogo } from '../ui/BrandLogo.jsx';
import { MaterialIcon } from '../ui/MaterialIcon.jsx';

function SidebarContent({ user, subscription, onNavigate }) {
  const toolLinks = WORKSPACE_NAV_ITEMS.filter((i) => i.section === 'tools');
  const accountLinks = WORKSPACE_NAV_ITEMS.filter((i) => i.section === 'account');
  const isPro = subscription?.planCode === 'pro' && subscription?.status === 'active';

  const renderLink = (item) => (
    <NavLink
      key={item.to}
      to={item.to}
      onClick={onNavigate}
      className={({ isActive }) =>
        `flex min-h-[44px] items-center gap-3 rounded-md px-3 py-2 text-body-md font-medium transition-colors duration-state-change ${
          isActive
            ? 'bg-primary text-on-primary font-semibold'
            : 'text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface'
        }`
      }
    >
      {({ isActive }) => (
        <>
          <MaterialIcon name={item.icon} filled={isActive} />
          <span>{item.label}</span>
        </>
      )}
    </NavLink>
  );

  return (
    <div className="flex h-full flex-col justify-between gap-gutter-md p-gutter-md">
      <div className="space-y-gutter-lg">
        <div className="flex items-center justify-between px-1">
          <Link to="/dashboard" onClick={onNavigate} aria-label="Pixlume Dashboard">
            <BrandLogo />
          </Link>
        </div>

        <nav aria-label="Workspace tools" className="flex flex-col gap-1">
          {toolLinks.map(renderLink)}
          <div className="my-2 border-t border-outline-variant" />
          {accountLinks.map(renderLink)}
        </nav>
      </div>

      <div className="space-y-3 rounded-xl border border-outline-variant bg-surface-container-high p-3.5">
        <div className="flex items-center gap-3">
          {user?.avatarUrl ? (
            <img
              src={user.avatarUrl}
              alt={user?.displayName || 'User avatar'}
              className="h-10 w-10 shrink-0 rounded-full border border-outline-variant object-cover"
            />
          ) : (
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full border border-outline-variant bg-surface-container text-on-surface-variant">
              <MaterialIcon name="person" size="text-[20px]" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <p className="truncate text-title-sm text-on-surface">{user?.displayName || 'Creator'}</p>
            <p className="truncate text-body-sm text-on-surface-variant">{user?.email}</p>
          </div>
          <span
            className={`shrink-0 rounded-full px-2 py-0.5 font-mono text-mono-sm uppercase ${
              isPro
                ? 'bg-primary text-on-primary font-semibold'
                : 'border border-outline-variant bg-surface-container text-on-surface-variant'
            }`}
          >
            {isPro ? 'PRO' : 'FREE'}
          </span>
        </div>

        {isPro ? (
          <Link
            to="/billing"
            onClick={onNavigate}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded border border-primary/40 bg-primary-container px-3 py-1.5 text-label-md font-semibold text-on-primary-container hover:border-primary"
          >
            <MaterialIcon name="bolt" size="text-[16px]" />
            <span>Ends {formatDate(subscription.currentPeriodEnd)}</span>
          </Link>
        ) : (
          <Link
            to="/billing"
            onClick={onNavigate}
            className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded bg-primary px-3 py-1.5 text-label-md font-semibold text-on-primary transition-colors duration-state-change hover:bg-on-primary-container"
          >
            <MaterialIcon name="bolt" size="text-[16px]" />
            <span>Upgrade to Pro</span>
          </Link>
        )}
      </div>
    </div>
  );
}

/**
 * Authenticated application shell matching Stitch reference (260px sidebar + 64px topbar).
 * Intentionally omits global topbar search, notifications bell, and theme switcher (CNF-03, CNF-07).
 */
export function AppShell({ title, children }) {
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const { user, subscription, credits, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  useEffect(() => {
    const handleKey = (e) => {
      if (e.key === 'Escape') {
        setDrawerOpen(false);
        setMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, []);

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout({ allDevices: false });
    showToast({ title: 'Signed out', message: 'Your session has been closed.' });
    navigate('/login', { replace: true });
  };

  const availableCredits = credits?.availableCredits ?? 0;

  return (
    <div className="flex min-h-screen bg-surface text-on-surface">
      {/* Desktop persistent 260px sidebar */}
      <aside
        id="app-sidebar"
        aria-label="Primary sidebar"
        className="hidden w-sidebar shrink-0 border-r border-outline-variant bg-surface-container lg:block"
      >
        <div className="sticky top-0 h-screen overflow-y-auto">
          <SidebarContent user={user} subscription={subscription} />
        </div>
      </aside>

      {/* Mobile slide-over drawer */}
      {drawerOpen && (
        <div
          id="mobile-drawer"
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Mobile navigation drawer"
        >
          <div
            className="fixed inset-0 bg-black/75"
            onClick={() => setDrawerOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 flex h-full w-sidebar flex-col border-r border-outline-variant bg-surface-container overflow-y-auto">
            <div className="flex justify-end px-gutter-md pt-gutter-sm">
              <button
                type="button"
                aria-label="Close navigation menu"
                onClick={() => setDrawerOpen(false)}
                className="inline-flex h-11 w-11 items-center justify-center rounded-md text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
              >
                <MaterialIcon name="close" />
              </button>
            </div>
            <SidebarContent
              user={user}
              subscription={subscription}
              onNavigate={() => setDrawerOpen(false)}
            />
          </aside>
        </div>
      )}

      {/* Main Content Column */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between border-b border-outline-variant bg-surface px-page-margin-mobile md:px-gutter-xl">
          <div className="flex items-center gap-3">
            <button
              type="button"
              id="sidebar-toggle"
              aria-label="Open workspace navigation"
              onClick={() => setDrawerOpen(true)}
              className="inline-flex h-11 w-11 items-center justify-center rounded-md border border-outline-variant text-on-surface hover:bg-surface-container-high lg:hidden"
            >
              <MaterialIcon name="menu" />
            </button>
            <div className="flex items-center gap-2 text-body-md">
              <span className="hidden text-on-surface-variant sm:inline">Workspace</span>
              <span className="hidden text-outline sm:inline">/</span>
              <span className="font-semibold text-on-surface">{title}</span>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <Link
              to="/billing"
              aria-label="Available editing credits"
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-outline-variant bg-surface-container px-3.5 py-1.5 transition-colors duration-state-change hover:border-primary"
            >
              <MaterialIcon name="toll" className="text-primary" size="text-[18px]" />
              <span className="font-mono text-mono-md tabular-nums text-on-surface">
                {availableCredits} {availableCredits === 1 ? 'credit' : 'credits'}
              </span>
            </Link>

            <div className="relative">
              <button
                type="button"
                aria-expanded={menuOpen}
                aria-haspopup="menu"
                aria-label="Account menu"
                onClick={() => setMenuOpen((prev) => !prev)}
                className="flex h-11 w-11 items-center justify-center overflow-hidden rounded-full border border-outline-variant bg-surface-container hover:border-primary"
              >
                {user?.avatarUrl ? (
                  <img
                    src={user.avatarUrl}
                    alt={user?.displayName || 'Account'}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <MaterialIcon name="person" size="text-[20px]" className="text-on-surface-variant" />
                )}
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-outline-variant bg-surface-container p-2 shadow-xl"
                >
                  <div className="border-b border-outline-variant px-3 py-2">
                    <p className="truncate text-title-sm text-on-surface">{user?.displayName}</p>
                    <p className="truncate text-body-sm text-on-surface-variant">{user?.email}</p>
                  </div>
                  <Link
                    to="/settings"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="mt-1 flex min-h-[44px] items-center gap-2 rounded-md px-3 py-2 text-body-sm text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                  >
                    <MaterialIcon name="settings" size="text-[18px]" />
                    <span>Settings</span>
                  </Link>
                  <Link
                    to="/billing"
                    role="menuitem"
                    onClick={() => setMenuOpen(false)}
                    className="flex min-h-[44px] items-center gap-2 rounded-md px-3 py-2 text-body-sm text-on-surface-variant hover:bg-surface-container-high hover:text-on-surface"
                  >
                    <MaterialIcon name="credit_card" size="text-[18px]" />
                    <span>Billing & Credits</span>
                  </Link>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={handleLogout}
                    className="flex min-h-[44px] w-full items-center gap-2 rounded-md px-3 py-2 text-left text-body-sm text-error hover:bg-error-container"
                  >
                    <MaterialIcon name="logout" size="text-[18px]" />
                    <span>Sign Out</span>
                  </button>
                </div>
              )}
            </div>
          </div>
        </header>

        <main className="mx-auto flex w-full max-w-marketing flex-1 flex-col gap-gutter-lg p-page-margin-mobile md:p-gutter-xl">
          {children}
        </main>
      </div>
    </div>
  );
}
