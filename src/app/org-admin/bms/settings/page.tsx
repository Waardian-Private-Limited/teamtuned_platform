'use client';

import RouteGuard from '@/components/auth/RouteGuard';
import { BmsSettingsPage } from '@/features/quality-safety/components/SettingsPage';
import { BMS_SETTINGS_PERMS } from '@/features/quality-safety/constants/qs.constants';

export default function Page() {
  return (
    <RouteGuard requiredPermissions={BMS_SETTINGS_PERMS} requireAny fallbackPath="/org-admin">
      <BmsSettingsPage />
    </RouteGuard>
  );
}
