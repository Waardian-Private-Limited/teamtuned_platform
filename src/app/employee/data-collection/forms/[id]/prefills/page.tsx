'use client';

import { use } from 'react';
import RouteGuard from '@/components/auth/RouteGuard';
import { PrefillsPage } from '@/features/data-collection/components/prefills/PrefillsPage';

export default function FormPrefillsRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return (
    <RouteGuard requiredPermissions={['DC_FORMS_MANAGE', 'DC_ASSIGN', 'DC_REPORTS']} requireAny>
      <PrefillsPage formId={Number(id)} basePath="/employee/data-collection/forms" />
    </RouteGuard>
  );
}
