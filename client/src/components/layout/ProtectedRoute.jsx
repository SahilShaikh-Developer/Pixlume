import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { BrandLogo } from '../ui/BrandLogo.jsx';

export function ProtectedRoute({ children }) {
  const { status } = useAuth();
  const location = useLocation();

  if (status === 'hydrating') {
    return (
      <div
        role="status"
        aria-label="Restoring session"
        className="flex min-h-screen flex-col items-center justify-center gap-4 bg-surface px-4"
      >
        <BrandLogo />
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
        <p className="text-body-sm text-on-surface-variant">Preparing your studio workspace...</p>
      </div>
    );
  }

  if (status !== 'authenticated') {
    const target = `${location.pathname}${location.search || ''}`;
    return <Navigate to={`/login?redirect=${encodeURIComponent(target)}`} replace />;
  }

  return children;
}
