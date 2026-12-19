import {
  buildMoreWorkspaces,
  resolveMoreWorkspaceKey,
  type MoreWorkspace,
  type WorkspaceNavGroup,
  type WorkspaceNavItem,
} from '@/lib/directorNavigation';

export type RowItem = WorkspaceNavItem;
export type RowGroup = WorkspaceNavGroup;
export type Category = MoreWorkspace & { premium?: boolean };

export function buildCategories(
  canSee: (perm: string) => boolean,
  isDirector: boolean,
): Category[] {
  return buildMoreWorkspaces(canSee, isDirector);
}

export { resolveMoreWorkspaceKey };

export function getLiveItemCount(cat: Category): number {
  return cat.groups.flatMap((g) => g.items).filter((i) => !i.soon).length;
}

export function getSoonItemNames(cat: Category): string[] {
  return cat.groups.flatMap((g) => g.items).filter((i) => i.soon).map((i) => i.label);
}
