import { router, useLocalSearchParams } from 'expo-router';
import React, { useMemo } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useAuth } from '@/context/AuthContext';
import { api } from '@/lib/api';
import { buildCategories } from './_moreCategories';
import { DirectorStandaloneScreen } from '@/components/DirectorStandaloneScreen';
import { Body, Section, Card, Row, Button, Empty } from '@/components/director/kit';

export default function MoreCategoryScreen() {
  const { user } = useAuth();
  const isManager  = user?.role === 'manager';
  const isDirector = !isManager;
  const { category: categoryKey } = useLocalSearchParams<{ category?: string }>();

  const { data: managerProfileData } = useQuery({
    queryKey: ['manager-profile'],
    queryFn: () => api.manager.profile(),
    enabled: isManager,
    staleTime: 60_000,
  });
  const managerPerms: string[] = useMemo(
    () => managerProfileData?.data?.permissions ?? [],
    [managerProfileData],
  );
  const canSee = (perm: string) => !isManager || managerPerms.includes(perm);

  const categories = useMemo(
    () => buildCategories(canSee, isDirector),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [isManager, managerPerms.join(','), isDirector],
  );

  const openCategory = categoryKey
    ? categories.find(c => c.key === categoryKey) ?? null
    : null;

  if (!openCategory) {
    return (
      <DirectorStandaloneScreen title="More">
        <Body><Empty icon="alert-circle" title="Category not found" text="This More category is no longer available." />
          <Button title="Go Back" kind="secondary" onPress={() => router.back()} /></Body>
      </DirectorStandaloneScreen>
    );
  }

  const liveGroups = openCategory.groups.map(g => ({
    ...g,
    items: g.items.filter(i => !i.soon),
  })).filter(g => g.items.length > 0);

  return (
    <DirectorStandaloneScreen title={openCategory.label} subtitle={openCategory.description}>
      <Body>
        {liveGroups.map(group => <Section key={group.label} title={group.label}>
          <Card>{group.items.map((item, i) => <Row key={item.label} title={item.label} subtitle={item.sub}
            icon={item.icon as any} onPress={item.onPress} first={i === 0} />)}</Card>
        </Section>)}
      </Body>
    </DirectorStandaloneScreen>
  );
}
