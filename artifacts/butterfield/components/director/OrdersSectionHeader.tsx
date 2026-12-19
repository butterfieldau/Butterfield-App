import React, { type ReactNode } from 'react';
import { styles } from './directorOrdersStyles';
import { AdminSectionHeading } from './primitives/AdminSectionHeading';

export default function OrdersSectionHeader({ title, count, right }: { title: string; count: number; right?: ReactNode }) {
  return (
    <AdminSectionHeading
      title={title}
      count={count}
      right={right}
      style={styles.sectionHeader}
    />
  );
}
