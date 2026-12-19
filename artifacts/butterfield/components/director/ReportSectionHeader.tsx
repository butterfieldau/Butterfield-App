import React from 'react';
import { AdminSectionHeading } from './primitives/AdminSectionHeading';

export default function ReportSectionHeader({ title, icon }: { title: string; icon: string }) {
  return <AdminSectionHeading title={title} icon={icon as any} variant="overline" />;
}
