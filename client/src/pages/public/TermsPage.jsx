import { PublicFooter } from '../../components/layout/PublicFooter.jsx';
import { PublicNavbar } from '../../components/layout/PublicNavbar.jsx';
import { Badge } from '../../components/ui/Badge.jsx';

export function TermsPage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <PublicNavbar />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-gutter-lg px-page-margin-mobile py-section md:px-gutter-xl">
        <div className="space-y-2 border-b border-outline-variant pb-gutter-md">
          <Badge>Legal Documentation</Badge>
          <h1 className="text-headline-lg font-bold text-on-surface">Terms and Conditions</h1>
          <p className="font-mono text-mono-sm text-on-surface-variant">Last updated: December 2026</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-title-lg text-on-surface">1. Acceptable Media Usage</h2>
          <p className="text-body-md text-on-surface-variant">
            You retain ownership of all images you upload and export through Pixlume. You agree not to upload unlawful, infringing, or harmful materials and acknowledge automated format and size bounds configured for the platform.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-title-lg text-on-surface">2. Credits & Manual 30-Day Pro Billing</h2>
          <p className="text-body-md text-on-surface-variant">
            Free workspaces receive configurable monthly credit allowances. One-time Pro passes (processed through Razorpay Orders) unlock expanded credits for 30 days without automatic recurring charges; when a Pro period ends, accounts revert cleanly to Free allowances until renewed manually.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-title-lg text-on-surface">3. Service Availability</h2>
          <p className="text-body-md text-on-surface-variant">
            AI processing depends on third-party infrastructure availability and shared provider rate limits. Credits reserved for failed AI jobs are automatically returned to your balance.
          </p>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
