import { queryOptions } from "@tanstack/react-query";
import { apiClient } from "@/api/client";
import { accountQueryKeys } from "@/api/queryKeys";
import { withServiceToken } from "@/api/serviceToken";
import type { components } from "../../../../contracts/generated/api.d.ts";

export type SavedComparison = components["schemas"]["SavedComparisonItem"];
export type SavedComparisons = components["schemas"]["SavedComparisonsResponse"];
export type CreateSavedComparisonPayload = components["schemas"]["CreateSavedComparisonRequest"];
export type UpdateSavedComparisonPayload = components["schemas"]["UpdateSavedComparisonRequest"];
export type AccountOperationStatus = components["schemas"]["AccountOperationStatus"];

export function filterSavedComparisonsForPlayer(
  items: readonly SavedComparison[],
  platform: string,
  accountId: string,
): SavedComparison[] {
  if (!accountId) return [];
  return items.filter(
    (item) => item.platform === platform && item.account_id === accountId,
  );
}

function protectedError(error: unknown, response: Response | undefined, fallback: string): Error {
  const source = error as {
    detail?: { message?: string };
    message?: string;
  } | null;
  const err = new Error(source?.detail?.message || source?.message || fallback);
  (err as Error & { status?: number; error?: unknown }).status = response?.status;
  (err as Error & { status?: number; error?: unknown }).error = error;
  return err;
}

export async function getSavedComparisons(): Promise<SavedComparisons> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/me/comparisons", {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error || !data) {
      throw protectedError(error, response, "Failed to fetch saved comparisons");
    }
    return data;
  });
}

export async function createSavedComparison(
  payload: CreateSavedComparisonPayload
): Promise<SavedComparison> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.POST("/api/v1/me/comparisons", {
      headers: { Authorization: `Bearer ${token}` },
      body: payload,
    });
    if (error || !data) {
      throw protectedError(error, response, "Failed to save comparison");
    }
    return data;
  });
}

export async function renameSavedComparison(
  comparisonId: string,
  title: string
): Promise<SavedComparison> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.PATCH(
      "/api/v1/me/comparisons/{comparison_id}",
      {
        headers: { Authorization: `Bearer ${token}` },
        params: { path: { comparison_id: comparisonId } },
        body: { title },
      }
    );
    if (error || !data) {
      throw protectedError(error, response, "Failed to rename saved comparison");
    }
    return data;
  });
}

export async function deleteSavedComparison(
  comparisonId: string
): Promise<AccountOperationStatus> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.DELETE(
      "/api/v1/me/comparisons/{comparison_id}",
      {
        headers: { Authorization: `Bearer ${token}` },
        params: { path: { comparison_id: comparisonId } },
      }
    );
    if (error || !data) {
      throw protectedError(error, response, "Failed to delete saved comparison");
    }
    return data;
  });
}

export function comparisonsQueryOptions(options?: { enabled?: boolean }) {
  return queryOptions({
    queryKey: accountQueryKeys.comparisons(),
    queryFn: () => getSavedComparisons(),
    enabled: options?.enabled,
  });
}
