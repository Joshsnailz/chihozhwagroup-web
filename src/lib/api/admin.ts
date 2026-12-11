import { apiFetch, query } from "./http";
import type {
  AdminStats,
  AdminUser,
  ConversationDetail,
  ConversationSummary,
  CustomerDetail,
  CustomerSummary,
  Page,
} from "./types";

const base = "/api/admin";

export const adminApi = {
  login: (email: string, password: string) =>
    apiFetch<AdminUser>(`${base}/login`, {
      method: "POST",
      json: { email, password },
    }),
  logout: () => apiFetch<unknown>(`${base}/logout`, { method: "POST" }),
  me: () => apiFetch<AdminUser>(`${base}/me`),
  stats: () => apiFetch<AdminStats>(`${base}/stats`),
  conversations: (params: {
    limit: number;
    offset: number;
    q?: string;
    flag?: string;
    decision?: string;
  }) =>
    apiFetch<Page<ConversationSummary>>(
      `${base}/conversations${query(params)}`,
    ),
  conversation: (id: string) =>
    apiFetch<ConversationDetail>(
      `${base}/conversations/${encodeURIComponent(id)}`,
    ),
  customers: (params: { limit: number; offset: number; q?: string }) =>
    apiFetch<Page<CustomerSummary>>(`${base}/customers${query(params)}`),
  customer: (id: string) =>
    apiFetch<CustomerDetail>(`${base}/customers/${encodeURIComponent(id)}`),
};
