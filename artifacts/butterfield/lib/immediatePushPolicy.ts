// An explicit "send now" is never an offline job, nor an automatically retried
// operation: retrying a broadcast can notify the same devices twice.
export const IMMEDIATE_PUSH_MUTATION_OPTIONS = {
  retry: false,
  networkMode: 'always' as const,
};
