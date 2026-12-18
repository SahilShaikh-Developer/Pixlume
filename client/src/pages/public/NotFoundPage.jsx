import { Link } from 'react-router-dom';
import { PublicNavbar } from '../../components/layout/PublicNavbar.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { useAuth } from '../../context/AuthContext.jsx';

export function NotFoundPage() {
  const { isAuthenticated } = useAuth();

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <PublicNavbar />

      <main className="flex flex-1 flex-col items-center justify-center px-page-margin-mobile py-section text-center">
        <p className="font-mono text-headline-lg text-primary">404</p>
        <h1 className="mt-2 text-display-md-mobile font-bold text-on-surface md:text-headline-lg">
          Page not found
        </h1>
        <p className="mt-2 max-w-md text-body-md text-on-surface-variant">
          The workspace route you requested does not exist or has moved.
        </p>

        <div className="mt-gutter-lg flex flex-wrap justify-center gap-3">
          <Link
            to="/"
            className="inline-flex min-h-[44px] items-center gap-2 rounded border border-outline-variant bg-surface-container-high px-5 font-semibold text-on-surface hover:border-outline"
          >
            Back Home
          </Link>
          {isAuthenticated && (
            <Link
              to="/dashboard"
              className="inline-flex min-h-[44px] items-center gap-2 rounded bg-primary px-5 font-semibold text-on-primary hover:bg-on-primary-container"
            >
              <MaterialIcon name="dashboard" size="text-[18px]" />
              Open Dashboard
            </Link>
          )}
        </div>
      </main>
    </div>
  );
}
