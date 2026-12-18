import { useEffect, useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { useGoogleLogin } from '@react-oauth/google';
import { BrandLogo } from '../../components/ui/BrandLogo.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { envConfig } from '../../config/env.js';
import { useAuth } from '../../context/AuthContext.jsx';

export function getSafeRedirectTarget(rawRedirect) {
  if (!rawRedirect || typeof rawRedirect !== 'string') return '/dashboard';
  const trimmed = rawRedirect.trim();
  if (!trimmed.startsWith('/') || trimmed.startsWith('//') || trimmed.startsWith('/login')) {
    return '/dashboard';
  }
  return trimmed;
}

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M21.35 11.1h-9.17v2.92h5.27c-.23 1.44-1.66 4.22-5.27 4.22-3.17 0-5.76-2.63-5.76-5.88s2.59-5.88 5.76-5.88c1.81 0 3.02.77 3.71 1.43l2.53-2.44C16.8 3.96 14.69 3 12.18 3 7.21 3 3.18 7.03 3.18 12s4.03 9 9 9c5.2 0 8.64-3.65 8.64-8.79 0-.59-.06-1.04-.17-1.11Z"
      />
    </svg>
  );
}

function RealGoogleOAuthButton({ onCode, onError, disabled }) {
  const isClientConfigured =
    Boolean(envConfig.googleClientId) &&
    !envConfig.googleClientId.startsWith('mock-') &&
    !envConfig.googleClientId.startsWith('your_');

  const launchPopup = useGoogleLogin({
    flow: 'auth-code',
    onSuccess: (tokenResponse) => {
      if (tokenResponse?.code) {
        onCode(tokenResponse.code, 'postmessage');
      } else {
        onError({
          code: 'GOOGLE_AUTH_FAILED',
          message: 'Google sign-in did not return an authorization code.',
        });
      }
    },
    onError: (err) => {
      onError({
        code: err?.error || 'GOOGLE_AUTH_FAILED',
        message: err?.error_description || 'Google OAuth sign-in failed.',
      });
    },
    onNonOAuthError: (err) => {
      const msg =
        err?.type === 'popup_failed_to_open'
          ? 'Google sign-in popup was blocked by your browser. Allow popups and try again.'
          : 'Google sign-in popup was closed before completing authentication.';
      onError({ code: err?.type || 'OAUTH_POPUP_CANCELED', message: msg });
    },
  });

  const handleClick = () => {
    if (!isClientConfigured) {
      onError({
        code: 'CONFIGURATION_ERROR',
        message: 'Google OAuth Client ID (VITE_GOOGLE_CLIENT_ID) is not configured.',
      });
      return;
    }
    launchPopup();
  };

  return (
    <Button variant="primary" size="lg" className="w-full" disabled={disabled} onClick={handleClick}>
      <GoogleIcon />
      Continue with Google
    </Button>
  );
}

export function LoginPage() {
  const { status, isAuthenticated, signInWithGoogleCode, authError, clearAuthError } = useAuth();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const [submitting, setSubmitting] = useState(false);
  const [oauthUiError, setOauthUiError] = useState(null);

  const redirectTarget = useMemo(
    () => getSafeRedirectTarget(searchParams.get('redirect')),
    [searchParams]
  );

  useEffect(() => {
    clearAuthError();
    setOauthUiError(null);
  }, [clearAuthError]);

  if (isAuthenticated) {
    return <Navigate to={redirectTarget} replace />;
  }

  const handleGoogleSignIn = async (
    code = 'mock_google_auth_code_2026',
    redirectUri = window.location.origin
  ) => {
    setSubmitting(true);
    setOauthUiError(null);
    try {
      await signInWithGoogleCode(code, redirectUri);
      // Direct redirect immediately to /dashboard or ?redirect= without intermediate welcome card (CNF-12)
      navigate(redirectTarget, { replace: true });
    } catch {
      // ErrorAlert renders authError state cleanly
    } finally {
      setSubmitting(false);
    }
  };

  const activeError = oauthUiError || authError;

  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <header className="flex items-center justify-end px-page-margin-mobile pt-gutter-lg md:px-gutter-xl">
        <Link
          to="/"
          className="inline-flex min-h-[44px] items-center gap-2 rounded px-3 text-body-md text-on-surface-variant hover:text-on-surface"
        >
          <MaterialIcon name="arrow_back" size="text-[18px]" />
          Back to Home
        </Link>
      </header>

      <main className="flex flex-1 items-center justify-center px-page-margin-mobile py-gutter-xl md:px-gutter-xl">
        <div className="w-full max-w-[420px]">
          {submitting || status === 'hydrating' ? (
            <section
              aria-label="Signing in progress"
              className="flex flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container p-gutter-lg md:p-gutter-xl"
            >
              <BrandLogo />
              <div className="flex flex-col items-center gap-4 py-4 text-center">
                <div className="h-10 w-10 animate-spin rounded-full border-2 border-primary border-t-transparent" />
                <h1 className="text-headline-sm font-bold text-on-surface md:text-headline-md">
                  Signing you in...
                </h1>
                <p className="text-body-md text-on-surface-variant">
                  Verifying your Google account and preparing your Pixlume workspace.
                </p>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-surface-container-high">
                  <div className="h-full w-2/3 animate-pulse rounded-full bg-primary" />
                </div>
              </div>
              <p className="text-center text-body-sm text-on-surface-variant">
                Connecting securely via Google OAuth
              </p>
            </section>
          ) : (
            <section className="flex flex-col gap-gutter-lg rounded-xl border border-outline-variant bg-surface-container p-gutter-lg md:p-gutter-xl">
              <BrandLogo />

              <div className="space-y-2">
                <h1 className="text-headline-sm font-bold text-on-surface md:text-headline-md">
                  Welcome to Pixlume
                </h1>
                <p className="text-body-md text-on-surface-variant">
                  Your creative workspace for smarter image editing.
                </p>
              </div>

              {activeError && (
                <ErrorAlert
                  code={activeError.code}
                  message={activeError.message}
                  onDismiss={() => {
                    setOauthUiError(null);
                    clearAuthError();
                  }}
                />
              )}

              {import.meta.env.DEV && !import.meta.env.PROD && envConfig.useMockApi ? (
                <Button
                  variant="primary"
                  size="lg"
                  className="w-full"
                  onClick={() => handleGoogleSignIn()}
                >
                  <GoogleIcon />
                  Continue with Google
                </Button>
              ) : (
                <RealGoogleOAuthButton
                  disabled={submitting}
                  onCode={(code, uri) => handleGoogleSignIn(code, uri)}
                  onError={(err) => setOauthUiError(err)}
                />
              )}

              {import.meta.env.DEV && !import.meta.env.PROD && envConfig.useMockApi && (
                <div className="rounded-lg border border-outline-variant bg-surface-container-low p-3 text-body-sm text-on-surface-variant">
                  <p className="font-mono text-mono-sm text-primary">PHASE 2 MOCK AUTH MODE</p>
                  <p className="mt-1">
                    Click Continue with Google for simulated sign-in, or test{' '}
                    <button
                      type="button"
                      className="underline hover:text-on-surface"
                      onClick={() => handleGoogleSignIn('invalid')}
                    >
                      simulated OAuth error
                    </button>
                    .
                  </p>
                </div>
              )}

              <p className="text-center text-body-sm text-on-surface-variant">
                By continuing, you agree to Pixlume&apos;s{' '}
                <Link to="/terms" className="text-on-surface underline hover:text-primary">
                  Terms of Service
                </Link>{' '}
                and{' '}
                <Link to="/privacy" className="text-on-surface underline hover:text-primary">
                  Privacy Policy
                </Link>
                .
              </p>
            </section>
          )}
        </div>
      </main>
    </div>
  );
}
