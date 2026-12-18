import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppShell } from '../../components/layout/AppShell.jsx';
import { Badge } from '../../components/ui/Badge.jsx';
import { Button } from '../../components/ui/Button.jsx';
import { Card } from '../../components/ui/Card.jsx';
import { ConfirmModal } from '../../components/ui/ConfirmModal.jsx';
import { ErrorAlert } from '../../components/ui/ErrorAlert.jsx';
import { Input } from '../../components/ui/Input.jsx';
import { MaterialIcon } from '../../components/ui/MaterialIcon.jsx';
import { Skeleton } from '../../components/ui/Skeleton.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { useToast } from '../../context/ToastContext.jsx';
import { userService } from '../../services/userService.js';

/**
 * Approved Decision #5 (CNF-07):
 * Settings renders ONLY: editable displayName, read-only email, read-only Google avatar,
 * Logout, and Logout All Devices. Change Photo, export defaults, EXIF, email alerts,
 * theme toggle, and Delete Workspace are intentionally excluded.
 */
export function SettingsPage() {
  const { user, updateUser, logout } = useAuth();
  const { showToast } = useToast();
  const navigate = useNavigate();

  const [loading, setLoading] = useState(true);
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [avatarUrl, setAvatarUrl] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState(null);
  const [logoutAllModalOpen, setLogoutAllModalOpen] = useState(false);
  const [revokingAll, setRevokingAll] = useState(false);

  useEffect(() => {
    let active = true;
    userService
      .getProfile()
      .then((profile) => {
        if (!active) return;
        setDisplayName(profile.displayName || '');
        setEmail(profile.email || '');
        setAvatarUrl(profile.avatarUrl || '');
        setLoading(false);
      })
      .catch((err) => {
        if (!active) return;
        setError(err.message || 'Unable to load settings.');
        setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    const trimmed = displayName.trim();
    if (!trimmed || trimmed.length > 80) {
      setError('Display name must be between 1 and 80 characters.');
      return;
    }

    setSaving(true);
    setError(null);
    try {
      const updated = await userService.updateProfile({ displayName: trimmed });
      updateUser(updated);
      showToast({ title: 'Profile updated', message: 'Display name saved.' });
    } catch (err) {
      setError(err.message || 'Unable to update display name.');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoutSingle = async () => {
    await logout({ allDevices: false });
    showToast({ title: 'Signed out', message: 'Current browser session cleared.' });
    navigate('/login', { replace: true });
  };

  const handleLogoutAllDevices = async () => {
    setRevokingAll(true);
    try {
      await logout({ allDevices: true });
      setLogoutAllModalOpen(false);
      showToast({ title: 'All sessions signed out', message: 'Signed out on all devices.' });
      navigate('/login', { replace: true });
    } finally {
      setRevokingAll(false);
    }
  };

  return (
    <AppShell title="Settings">
      <div className="mx-auto w-full max-w-[1040px] space-y-gutter-lg">
        <div>
          <h1 className="text-headline-lg-mobile font-bold text-on-surface md:text-headline-md">
            Settings
          </h1>
          <p className="mt-1 text-body-md text-on-surface-variant">
            Manage your connected Google profile and active device sessions.
          </p>
        </div>

        {loading ? (
          <Skeleton className="h-64 w-full rounded-xl" />
        ) : (
          <>
            {error && <ErrorAlert message={error} onDismiss={() => setError(null)} />}

            <Card className="p-gutter-lg">
              <form onSubmit={handleSaveProfile} className="space-y-gutter-lg">
                <div className="flex items-center gap-4 border-b border-outline-variant pb-gutter-md">
                  {avatarUrl || user?.avatarUrl ? (
                    <img
                      src={avatarUrl || user?.avatarUrl}
                      alt={displayName || 'Google avatar'}
                      className="h-16 w-16 rounded-full border border-outline-variant object-cover"
                    />
                  ) : (
                    <div className="flex h-16 w-16 items-center justify-center rounded-full border border-outline-variant bg-surface-container-high text-on-surface-variant">
                      <MaterialIcon name="person" size="text-[28px]" />
                    </div>
                  )}
                  <div>
                    <h2 className="text-title-lg text-on-surface">{displayName || user?.displayName}</h2>
                    <div className="mt-1 flex flex-wrap items-center gap-2 text-body-sm text-on-surface-variant">
                      <span>{email}</span>
                      <Badge>Connected via Google</Badge>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-gutter-md md:grid-cols-2">
                  <Input
                    id="settings-display-name"
                    label="Display Name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    maxLength={80}
                    required
                  />
                  <Input
                    id="settings-email"
                    label="Email Address (Read-only)"
                    value={email}
                    readOnly
                  />
                </div>

                <div className="flex justify-end">
                  <Button type="submit" variant="primary" loading={saving}>
                    Save Display Name
                  </Button>
                </div>
              </form>
            </Card>

            <Card className="p-gutter-lg">
              <div className="space-y-gutter-md">
                <div>
                  <h2 className="text-title-lg text-on-surface">Sessions & Security</h2>
                  <p className="mt-1 text-body-sm text-on-surface-variant">
                    Sign out of this browser or revoke all active sessions across every device.
                  </p>
                </div>

                <div className="flex flex-wrap gap-3">
                  <Button variant="secondary" onClick={handleLogoutSingle}>
                    <MaterialIcon name="logout" size="text-[18px]" />
                    Logout
                  </Button>
                  <Button variant="danger" onClick={() => setLogoutAllModalOpen(true)}>
                    <MaterialIcon name="devices" size="text-[18px]" />
                    Logout All Devices
                  </Button>
                </div>
              </div>
            </Card>
          </>
        )}
      </div>

      <ConfirmModal
        isOpen={logoutAllModalOpen}
        onClose={() => setLogoutAllModalOpen(false)}
        onConfirm={handleLogoutAllDevices}
        title="Logout All Devices?"
        description="This immediately revokes all active refresh sessions across all browsers and requires signing in again with Google."
        confirmLabel="Logout All Devices"
        tone="danger"
        loading={revokingAll}
      />
    </AppShell>
  );
}
