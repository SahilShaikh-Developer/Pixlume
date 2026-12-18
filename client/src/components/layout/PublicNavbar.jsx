import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { BrandLogo } from '../ui/BrandLogo.jsx';
import { MaterialIcon } from '../ui/MaterialIcon.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export function PublicNavbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const { isAuthenticated } = useAuth();
  const menuBtnRef = useRef(null);

  useEffect(() => {
    if (!mobileOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        menuBtnRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mobileOpen]);

  return (
    <header className="sticky top-0 z-40 border-b border-outline-variant bg-surface">
      <div className="mx-auto flex h-20 max-w-marketing items-center justify-between px-page-margin-mobile md:px-gutter-xl">
        <Link to="/" className="shrink-0" aria-label="Pixlume Home">
          <BrandLogo />
        </Link>

        <nav aria-label="Primary navigation" className="hidden items-center gap-gutter-lg md:flex">
          <a
            href="/#features"
            className="text-body-md font-medium text-on-surface-variant transition-colors duration-state-change hover:text-on-surface"
          >
            Features
          </a>
          <a
            href="/#how-it-works"
            className="text-body-md font-medium text-on-surface-variant transition-colors duration-state-change hover:text-on-surface"
          >
            How It Works
          </a>
          <Link
            to="/pricing"
            className="text-body-md font-medium text-on-surface-variant transition-colors duration-state-change hover:text-on-surface"
          >
            Pricing
          </Link>
          <Link
            to="/about"
            className="text-body-md font-medium text-on-surface-variant transition-colors duration-state-change hover:text-on-surface"
          >
            About
          </Link>
        </nav>

        <div className="hidden items-center gap-gutter-sm md:flex">
          {isAuthenticated ? (
            <Link
              to="/dashboard"
              className="inline-flex min-h-[44px] items-center gap-2 rounded bg-primary px-5 py-2.5 text-label-lg font-semibold text-on-primary transition-colors duration-state-change hover:bg-on-primary-container"
            >
              Go to Dashboard
              <MaterialIcon name="arrow_forward" size="text-[18px]" />
            </Link>
          ) : (
            <>
              <Link
                to="/login"
                className="inline-flex min-h-[44px] items-center rounded px-4 py-2 text-label-lg font-medium text-on-surface-variant transition-colors duration-state-change hover:text-on-surface"
              >
                Sign In
              </Link>
              <Link
                to="/login"
                className="inline-flex min-h-[44px] items-center rounded bg-primary px-5 py-2.5 text-label-lg font-semibold text-on-primary transition-colors duration-state-change hover:bg-on-primary-container"
              >
                Get Started
              </Link>
            </>
          )}
        </div>

        <button
          ref={menuBtnRef}
          type="button"
          className="inline-flex h-11 w-11 items-center justify-center rounded border border-outline-variant text-on-surface md:hidden"
          aria-expanded={mobileOpen}
          aria-controls="public-mobile-menu"
          aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
          onClick={() => setMobileOpen((o) => !o)}
        >
          <MaterialIcon name={mobileOpen ? 'close' : 'menu'} />
        </button>
      </div>

      {mobileOpen && (
        <div
          id="public-mobile-menu"
          className="border-t border-outline-variant bg-surface-container px-page-margin-mobile py-gutter-md md:hidden"
        >
          <div className="flex flex-col gap-1">
            <a
              href="/#features"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded px-2 text-body-md text-on-surface-variant hover:text-on-surface"
            >
              Features
            </a>
            <a
              href="/#how-it-works"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded px-2 text-body-md text-on-surface-variant hover:text-on-surface"
            >
              How It Works
            </a>
            <Link
              to="/pricing"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded px-2 text-body-md text-on-surface-variant hover:text-on-surface"
            >
              Pricing
            </Link>
            <Link
              to="/about"
              onClick={() => setMobileOpen(false)}
              className="flex min-h-[44px] items-center rounded px-2 text-body-md text-on-surface-variant hover:text-on-surface"
            >
              About
            </Link>
            <div className="mt-2 flex flex-col gap-2 border-t border-outline-variant pt-3">
              {isAuthenticated ? (
                <Link
                  to="/dashboard"
                  onClick={() => setMobileOpen(false)}
                  className="inline-flex min-h-[44px] items-center justify-center rounded bg-primary px-4 font-semibold text-on-primary"
                >
                  Go to Dashboard
                </Link>
              ) : (
                <>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded border border-outline-variant bg-surface-container-high px-4 font-semibold text-on-surface"
                  >
                    Sign In
                  </Link>
                  <Link
                    to="/login"
                    onClick={() => setMobileOpen(false)}
                    className="inline-flex min-h-[44px] items-center justify-center rounded bg-primary px-4 font-semibold text-on-primary"
                  >
                    Get Started Free
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
