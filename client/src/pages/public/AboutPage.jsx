import { Link } from 'react-router-dom';
import { PublicFooter } from '../../components/layout/PublicFooter.jsx';
import { PublicNavbar } from '../../components/layout/PublicNavbar.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';

export function AboutPage() {
  return (
    <div className="flex min-h-screen flex-col bg-surface text-on-surface">
      <PublicNavbar />

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-gutter-xl px-page-margin-mobile py-section md:px-gutter-xl">
        <div className="space-y-3">
          <Badge tone="container">About Pixlume</Badge>
          <h1 className="text-display-md-mobile font-bold text-on-surface md:text-display-md">
            Precision dark-studio editing built directly for the browser
          </h1>
          <p className="text-body-lg text-on-surface-variant">
            Pixlume pairs browser-native controls with server-verified ClearBackdrop AI background removal and Cloudinary transformations for creators, e-commerce sellers, and social media teams.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
          {[
            {
              icon: 'shield',
              title: 'Privacy & Ownership First',
              desc: 'Every uploaded image and processed export is strictly isolated per authenticated Google workspace.',
            },
            {
              icon: 'bolt',
              title: 'Fast Non-Destructive Workflows',
              desc: 'Originals remain untouched in My Images whenever you resize, compress, filter, convert, or remove backgrounds.',
            },
            {
              icon: 'credit_score',
              title: 'Fair Durable Credit Protection',
              desc: 'Credits are never lost on provider errors, rate-limit events, or oversized output rejections.',
            },
            {
              icon: 'devices',
              title: 'Cross-Device Continuity',
              desc: 'Start on desktop, review assets on tablet or mobile, and download production-ready formats anywhere.',
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-xl border border-outline-variant bg-surface-container p-gutter-lg"
            >
              <MaterialIcon name={card.icon} className="mb-3 text-primary" size="text-[28px]" />
              <h2 className="mb-2 text-title-lg text-on-surface">{card.title}</h2>
              <p className="text-body-md text-on-surface-variant">{card.desc}</p>
            </div>
          ))}
        </div>

        <div className="rounded-xl border border-outline-variant bg-surface-container-low p-gutter-lg">
          <h2 className="text-title-lg text-on-surface">Ready to try the studio?</h2>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Sign in with Google to receive starter credits automatically.
          </p>
          <div className="mt-gutter-md">
            <Link
              to="/login"
              className="inline-flex min-h-[44px] items-center gap-2 rounded bg-primary px-5 font-semibold text-on-primary hover:bg-on-primary-container"
            >
              Start Editing Free
              <MaterialIcon name="arrow_forward" size="text-[18px]" />
            </Link>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
