import type { BillingView, LedgerView, MutationDTO } from '@agentkit/domain';
import { api } from './client';

export type ClientBillingDTO = { client: { id: string; name: string }; ledger: LedgerView };
export type ExpenseDTO = MutationDTO & { ledger: LedgerView };
export const getBilling = (signal?: AbortSignal) => api<BillingView>('/billing', { signal });
export const getClientBilling = (clientId: string, signal?: AbortSignal) => api<ClientBillingDTO>('/billing/' + clientId, { signal });
export const addExpense = (body: { clientId: string; label: string; amount: number; kind: 'one-time' | 'monthly' }) => api<ExpenseDTO>('/expenses', { method: 'POST', body });
export const deleteExpense = (id: string) => api<ExpenseDTO>('/expenses/' + id, { method: 'DELETE' });
