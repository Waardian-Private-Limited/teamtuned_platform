'use client';

import { use } from 'react';
import { PrefillsPage } from '@/features/data-collection/components/prefills/PrefillsPage';

export default function FormPrefillsRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <PrefillsPage formId={Number(id)} basePath="/org-admin/data-collection/forms" />;
}
