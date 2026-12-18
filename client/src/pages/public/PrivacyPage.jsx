import { PublicFooter } from '../../components/layout/PublicFooter.jsx';
import { PublicNavbar } from '../../components/layout/PublicNavbar.jsx';
import { Badge } from '../../components/ui/Badge.jsx';

export function PrivacyPage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <PublicNavbar />

      <main className="mx-auto w-full max-w-3xl flex-1 space-y-gutter-lg px-page-margin-mobile py-section md:px-gutter-xl">
        <div className="space-y-2 border-b border-outline-variant pb-gutter-md">
          <Badge>Legal Documentation</Badge>
          <h1 className="text-headline-lg font-bold text-on-surface">Privacy Policy</h1>
          <p className="font-mono text-mono-sm text-on-surface-variant">Last updated: December 2026</p>
        </div>

        <section className="space-y-2">
          <h2 className="text-title-lg text-on-surface">1. Google OAuth Identity Data</h2>
          <p className="text-body-md text-on-surface-variant">
            Pixlume authenticates users exclusively via Google OAuth 2.0 and stores your verified email address, Google subject ID, display name, and avatar URL to isolate your workspace and manage editing credits.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-title-lg text-on-surface">2. Uploaded Media & Processing Partners</h2>
          <p className="text-body-md text-on-surface-variant">
            Uploaded originals and processed exports are stored under user-isolated folders in Cloudinary. When you trigger AI Background Removal, the selected image is transmitted securely from Pixlume servers to ClearBackdrop solely to produce your transparent PNG cutout.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="text-title-lg text-on-surface">3. Session Cookies & Asset Deletion</h2>
          <p className="text-body-md text-on-surface-variant">
            Session security relies on HttpOnly cookies (`pixlume_refresh_token`) and double-submit CSRF tokens rather than storing JWTs in browser local storage. Deleting an asset inside My Images permanently removes the underlying Cloudinary media file and removes it from your active library.
          </p>
        </section>
      </main>

      <PublicFooter />
    </div>
  );
}
