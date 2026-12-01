import type { FeatureKey } from '@wallet/shared';
import { useMe } from './auth';

/** true se il piano dell'utente include la funzione (o se i pagamenti non sono attivi). */
export function useFeature(key: FeatureKey): boolean {
  const { data: me } = useMe();
  return !!me?.entitlements.features.includes(key);
}
