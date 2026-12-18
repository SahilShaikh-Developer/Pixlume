import { Link } from 'react-router-dom';
import { BrandLogo } from '../ui/BrandLogo.jsx';

export function PublicFooter() {
  return (
    <footer className="border-t border-outline-variant bg-surface py-section">
      <div className="mx-auto max-w-marketing px-page-margin-mobile md:px-gutter-xl">
        <div className="flex flex-col justify-between gap-gutter-lg md:flex-row md:items-center">
          <div className="space-y-2">
            <Link to="/" aria-label="Pixlume Home">
              <BrandLogo />
            </Link>
            <p className="max-w-sm text-body-sm text-on-surface-variant">
              Precision dark studio for AI background removal, resizing, compression, filters, and format conversion.
            </p>
          </div>

          <nav aria-label="Footer navigation" className="flex flex-wrap items-center gap-x-gutter-lg gap-y-2">
            <a href="/#features" className="text-body-sm text-on-surface-variant hover:text-on-surface">
              Features
            </a>
            <Link to="/pricing" className="text-body-sm text-on-surface-variant hover:text-on-surface">
              Pricing
            </Link>
            <Link to="/about" className="text-body-sm text-on-surface-variant hover:text-on-surface">
              About
            </Link>
            <Link to="/privacy" className="text-body-sm text-on-surface-variant hover:text-on-surface">
              Privacy Policy
            </Link>
            <Link to="/terms" className="text-body-sm text-on-surface-variant hover:text-on-surface">
              Terms and Conditions
            </Link>
          </nav>
        </div>

        <div className="mt-gutter-lg flex flex-col justify-between gap-2 border-t border-outline-variant pt-gutter-md text-body-sm text-on-surface-variant sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} Pixlume. All rights reserved.</p>
          <p className="font-mono text-mono-sm">Built for creators, designers & e-commerce teams.</p>
        </div>
      </div>
    </footer>
  );
}
