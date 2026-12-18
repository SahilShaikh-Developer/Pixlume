import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { ProtectedRoute } from './components/layout/ProtectedRoute.jsx';
import { BrandLogo } from './components/ui/BrandLogo.jsx';
import { ErrorAlert } from './components/ui/ErrorAlert.jsx';
import { envConfigError } from './config/env.js';
import { AuthProvider } from './context/AuthContext.jsx';
import { ToastProvider } from './context/ToastContext.jsx';
import { LandingPage } from './pages/public/LandingPage.jsx';
import { LoginPage } from './pages/public/LoginPage.jsx';
import { PricingPage } from './pages/public/PricingPage.jsx';
import { AboutPage } from './pages/public/AboutPage.jsx';
import { PrivacyPage } from './pages/public/PrivacyPage.jsx';
import { TermsPage } from './pages/public/TermsPage.jsx';
import { NotFoundPage } from './pages/public/NotFoundPage.jsx';
import { DashboardPage } from './pages/app/DashboardPage.jsx';
import { BackgroundRemoverPage } from './pages/app/BackgroundRemoverPage.jsx';
import { ResizerPage } from './pages/app/ResizerPage.jsx';
import { CompressorPage } from './pages/app/CompressorPage.jsx';
import { FiltersPage } from './pages/app/FiltersPage.jsx';
import { ConverterPage } from './pages/app/ConverterPage.jsx';
import { MyImagesPage } from './pages/app/MyImagesPage.jsx';
import { BillingPage } from './pages/app/BillingPage.jsx';
import { SettingsPage } from './pages/app/SettingsPage.jsx';

function FatalConfigErrorScreen({ error }) {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-surface px-4 text-on-surface">
      <div className="w-full max-w-lg space-y-4 rounded-xl border border-error bg-surface-container p-gutter-xl">
        <BrandLogo />
        <h1 className="text-headline-sm font-bold text-on-surface">Configuration Error</h1>
        <ErrorAlert
          code="CONFIGURATION_ERROR"
          message={error?.message || 'Pixlume runtime environment validation failed.'}
        />
        <p className="text-body-sm text-on-surface-variant">
          Production mode refuses to silently display mock data. Verify environment settings and redeploy.
        </p>
      </div>
    </div>
  );
}

export function AppRoutes() {
  return (
    <Routes>
      {/* Public Routes */}
      <Route path="/" element={<LandingPage />} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/pricing" element={<PricingPage />} />
      <Route path="/about" element={<AboutPage />} />
      <Route path="/privacy" element={<PrivacyPage />} />
      <Route path="/terms" element={<TermsPage />} />

      {/* Protected Workspace Routes */}
      <Route
        path="/dashboard"
        element={
          <ProtectedRoute>
            <DashboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/tools/background-remover"
        element={
          <ProtectedRoute>
            <BackgroundRemoverPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/tools/resizer"
        element={
          <ProtectedRoute>
            <ResizerPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/tools/compressor"
        element={
          <ProtectedRoute>
            <CompressorPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/tools/filters"
        element={
          <ProtectedRoute>
            <FiltersPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/tools/converter"
        element={
          <ProtectedRoute>
            <ConverterPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/images"
        element={
          <ProtectedRoute>
            <MyImagesPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/billing"
        element={
          <ProtectedRoute>
            <BillingPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/settings"
        element={
          <ProtectedRoute>
            <SettingsPage />
          </ProtectedRoute>
        }
      />

      {/* Fallback 404 */}
      <Route path="*" element={<NotFoundPage />} />
    </Routes>
  );
}

export default function App() {
  if (envConfigError) {
    return <FatalConfigErrorScreen error={envConfigError} />;
  }

  return (
    <BrowserRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}>
      <ToastProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ToastProvider>
    </BrowserRouter>
  );
}
