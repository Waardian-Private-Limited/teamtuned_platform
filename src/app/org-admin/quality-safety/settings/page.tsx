'use client';

import RouteGuard from '@/components/auth/RouteGuard';
import { QsSettingsPage } from '@/features/quality-safety/components/SettingsPage';

export default function Page() {
  return (
    <RouteGuard requiredPermissions={['QS_MANAGE', 'QS_ADMIN']} requireAny fallbackPath="/org-admin/quality-safety">
      <QsSettingsPage />
    </RouteGuard>
  );
}
