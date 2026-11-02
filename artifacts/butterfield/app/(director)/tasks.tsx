import { Redirect, useLocalSearchParams } from 'expo-router';
import { directorHref } from '@/lib/directorRouter';

export default function TasksRedirect() {
  const { initialTab, tab } = useLocalSearchParams<{ initialTab?: string; tab?: string }>();
  const dest = initialTab ?? tab ?? 'tasks';
  return <Redirect href={directorHref({ pathname: '/(director)/staffhub', params: { tab: dest } } as any)} />;
}
