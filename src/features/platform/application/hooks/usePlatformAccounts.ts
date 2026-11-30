import { useQuery } from "@tanstack/react-query";
import {
  platformAccountQueryKeys,
  type PlatformAccountsQueryParams,
} from "../../domain/accounts";
import { platformAccountsApi } from "../../infrastructure/platformAccountsApi";

export const usePlatformAccounts = (params: PlatformAccountsQueryParams) =>
  useQuery({
    queryKey: platformAccountQueryKeys.list(params),
    queryFn: () => platformAccountsApi.listAccounts(params),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });

export const usePlatformAccount = (accountId: string, product?: string) =>
  useQuery({
    queryKey: platformAccountQueryKeys.detail(accountId, product),
    queryFn: () => platformAccountsApi.getAccount(accountId, product),
    enabled: Boolean(accountId),
    staleTime: 30_000,
  });

export const usePlatformAccountContacts = (accountId: string, enabled = true) =>
  useQuery({
    queryKey: platformAccountQueryKeys.contacts(accountId),
    queryFn: () => platformAccountsApi.getContacts(accountId),
    enabled: Boolean(accountId) && enabled,
    staleTime: 60_000,
  });

export const usePlatformAccountCounts = (
  params: Omit<PlatformAccountsQueryParams, "view" | "sort" | "page" | "limit">,
) =>
  useQuery({
    queryKey: platformAccountQueryKeys.counts(params),
    queryFn: () => platformAccountsApi.getCounts(params),
    staleTime: 30_000,
    placeholderData: (previous) => previous,
  });
