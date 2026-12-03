export const verifiedState = { emailVerified: true };

export function isJustVerified(state: unknown): boolean {
  return (
    typeof state === 'object' &&
    state !== null &&
    'emailVerified' in state &&
    state.emailVerified === true
  );
}
