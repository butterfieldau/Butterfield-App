import React from 'react';
import { AdminEmptyState } from './primitives/AdminStateViews';

export default function EmptyState({ icon, text }: { icon: string; text: string }) {
  return <AdminEmptyState icon={icon as any} title={text} compact />;
}
