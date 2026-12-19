export function isDirectorOrMaster(role: string | undefined | null): boolean {
  return role === 'director' || role === 'master';
}

export const STAFF_SENSITIVE_EDIT_FIELDS = [
  'taxFileNumber',
  'dateOfBirth',
  'hourlyRateCents',
] as const;

export const WHOLESALE_FINANCIAL_EDIT_FIELDS = [
  'creditEnabled',
  'creditLimitCents',
  'creditNotes',
  'pricingTier',
  'tierId',
  'paymentTerms',
  'customPricingEnabled',
  'internalNotes',
] as const;

export function getForbiddenStaffEditFields(
  body: Record<string, unknown> | undefined | null,
  viewerRole: string | undefined | null,
): string[] {
  if (isDirectorOrMaster(viewerRole) || !body) return [];
  return STAFF_SENSITIVE_EDIT_FIELDS.filter((field) => body[field] !== undefined);
}

export function getForbiddenWholesaleEditFields(
  body: Record<string, unknown> | undefined | null,
  viewerRole: string | undefined | null,
): string[] {
  if (isDirectorOrMaster(viewerRole) || !body) return [];
  return WHOLESALE_FINANCIAL_EDIT_FIELDS.filter((field) => body[field] !== undefined);
}

export function sanitizeStaffProfileForViewer<T extends Record<string, any>>(
  profile: T | null | undefined,
  viewerRole: string | undefined | null,
  options: { isSelf?: boolean } = {},
): (Omit<T, 'clockPin' | 'settingsPinHash'> & {
  hasClockPin: boolean;
  sensitiveFieldsRedacted: boolean;
}) | null {
  if (!profile) return null;
  const { clockPin, settingsPinHash, ...rest } = profile;
  const hasClockPin = Boolean(clockPin || settingsPinHash);
  const canViewSensitive = isDirectorOrMaster(viewerRole) || Boolean(options.isSelf);

  if (canViewSensitive) {
    return {
      ...rest,
      hasClockPin,
      sensitiveFieldsRedacted: false,
    };
  }

  return {
    ...rest,
    taxFileNumber: null,
    dateOfBirth: null,
    hourlyRateCents: null,
    hasClockPin,
    sensitiveFieldsRedacted: true,
  };
}

export function sanitizeWholesaleAccountForViewer<T extends Record<string, any>>(
  account: T | null | undefined,
  viewerRole: string | undefined | null,
): (T & { financialTermsRedacted: boolean }) | null {
  if (!account) return null;
  if (isDirectorOrMaster(viewerRole)) {
    return {
      ...account,
      financialTermsRedacted: false,
    };
  }

  return {
    ...account,
    creditEnabled: false,
    creditLimitCents: null,
    creditNotes: null,
    paymentTerms: null,
    pricingTier: null,
    tierId: null,
    customPricingEnabled: false,
    internalNotes: null,
    financialTermsRedacted: true,
  };
}
