import type {
  Fund,
  FundMovementInput,
  FundSettingsInput,
  Overview,
  PaymentDetails,
  OverviewMissing,
  Profile,
  ProfileInput,
  TaxReturn,
  TaxReturnInput,
} from '@wallet/shared';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import type { DocumentInfo, EventInput, ExtraordinaryEvent } from '@wallet/shared';
import { api, ApiError, upload } from './api';

export type OverviewResponse = Overview | OverviewMissing;
export const isMissing = (o: OverviewResponse | undefined): o is OverviewMissing =>
  !!o && 'missing' in o;

export function useOverview() {
  return useQuery({ queryKey: ['overview'], queryFn: () => api<OverviewResponse>('/overview') });
}

export function useProfile() {
  return useQuery({
    queryKey: ['profile'],
    queryFn: async () => {
      try {
        return await api<Profile>('/profile');
      } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
      }
    },
  });
}

export function useTaxReturns() {
  return useQuery({ queryKey: ['tax-returns'], queryFn: () => api<TaxReturn[]>('/tax-returns') });
}

export interface AtecoHit {
  code: string;
  description: string | null;
  groupLabel: string;
  coefficientBp: number;
}

export function useAtecoSearch(q: string) {
  return useQuery({
    queryKey: ['ateco', q],
    queryFn: () => api<AtecoHit[]>(`/catalog/ateco?q=${encodeURIComponent(q)}`),
    staleTime: 5 * 60_000,
  });
}

/** Invalida tutto ciò che dipende dai dati fiscali. */
function useRefresh() {
  const qc = useQueryClient();
  return () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['overview'] }),
      qc.invalidateQueries({ queryKey: ['profile'] }),
      qc.invalidateQueries({ queryKey: ['tax-returns'] }),
      qc.invalidateQueries({ queryKey: ['me'] }),
      qc.invalidateQueries({ queryKey: ['events'] }),
    ]);
}

export function useSaveProfile() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (input: ProfileInput) => api<Profile>('/profile', { method: 'PUT', body: input }),
    onSuccess: refresh,
  });
}

export function usePaymentDetails() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentDetails) =>
      api<Profile>('/profile/payment-details', { method: 'PUT', body: input }),
    onSuccess: (p) => qc.setQueryData(['profile'], p),
  });
}

export function useSaveTaxReturn() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ year, ...input }: TaxReturnInput & { year: number }) =>
      api<TaxReturn>(`/tax-returns/${year}`, { method: 'PUT', body: input }),
    onSuccess: refresh,
  });
}

export function useDeleteTaxReturn() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (year: number) => api(`/tax-returns/${year}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
}

export function useSaveClosedYear() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      year,
      ...input
    }: {
      year: number;
      revenueCents: number;
      contributionsPaidCents?: number | null;
      taxAdvancesPaidCents?: number | null;
      contribAdvancesPaidCents?: number | null;
    }) => api(`/years/${year}/closed`, { method: 'PUT', body: input }),
    onSuccess: refresh,
  });
}

export function useSaveEstimate() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      year,
      ...input
    }: {
      year: number;
      estimatedRevenueCents: number | null;
      estimateAdjustmentBp: number;
    }) => api(`/years/${year}/estimate`, { method: 'PUT', body: input }),
    onSuccess: refresh,
  });
}

export function useSavePayment() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ key, ...input }: { key: string; paidOn: string; amountCents: number }) =>
      api(`/deadlines/${encodeURIComponent(key)}/payment`, { method: 'PUT', body: input }),
    onSuccess: refresh,
  });
}

export function useDeletePayment() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (key: string) =>
      api(`/deadlines/${encodeURIComponent(key)}/payment`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
}

export function useSaveSaving() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({
      month,
      ...input
    }: {
      month: string;
      savedCents: number;
      targetCents?: number;
    }) => api(`/savings/${month}`, { method: 'PUT', body: input }),
    onSuccess: refresh,
  });
}

// ---------------------------------------------------------- Eventi e documenti (F2)

export function useEvents() {
  return useQuery({ queryKey: ['events'], queryFn: () => api<ExtraordinaryEvent[]>('/events') });
}

export function useSaveEvent() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: ({ id, ...input }: EventInput & { id?: string }) =>
      api<ExtraordinaryEvent>(id ? `/events/${id}` : '/events', {
        method: id ? 'PUT' : 'POST',
        body: input,
      }),
    onSuccess: refresh,
  });
}

export function useDeleteEvent() {
  const refresh = useRefresh();
  return useMutation({
    mutationFn: (id: string) => api(`/events/${id}`, { method: 'DELETE' }),
    onSuccess: refresh,
  });
}

export function useUpload() {
  return useMutation({
    mutationFn: ({ file, kind }: { file: File; kind: DocumentInfo['kind'] }) => {
      const form = new FormData();
      form.append('kind', kind);
      form.append('file', file);
      return upload<DocumentInfo>('/documents', form);
    },
  });
}

export const documentUrl = (id: string) =>
  `${(import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')}/api/documents/${id}/file`;

// ---------------------------------------------------------- Fondo dei 5 anni (F4)

export function useFund(enabled = true) {
  return useQuery({ queryKey: ['fund'], queryFn: () => api<Fund>('/fund'), enabled });
}

function useFundMutation<T>(fn: (input: T) => Promise<Fund>) {
  const qc = useQueryClient();
  return useMutation({ mutationFn: fn, onSuccess: (f) => qc.setQueryData(['fund'], f) });
}

export const useStartFund = () =>
  useFundMutation<FundSettingsInput>((s) => api<Fund>('/fund/start', { method: 'POST', body: s }));
export const useAddFundMovement = () =>
  useFundMutation<FundMovementInput>((m) =>
    api<Fund>('/fund/movements', { method: 'POST', body: m }),
  );
export const useDeleteFundMovement = () =>
  useFundMutation<string>((id) => api<Fund>(`/fund/movements/${id}`, { method: 'DELETE' }));
export const useFundSettings = () =>
  useFundMutation<FundSettingsInput>((s) =>
    api<Fund>('/fund/settings', { method: 'PUT', body: s }),
  );
