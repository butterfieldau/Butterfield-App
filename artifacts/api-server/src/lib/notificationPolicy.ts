export const PUSH_AUDIENCE_ROLES = ['customer', 'wholesale', 'staff', 'manager', 'director', 'master', 'shop_display'];

export function promotionsAllowed(preferences: string | null | undefined): boolean {
  try { return !preferences || JSON.parse(preferences).promotions !== false; }
  catch { return true; }
}
