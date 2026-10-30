import { queryOptions } from "@tanstack/react-query";

import type { components } from "../../../../contracts/generated/api.d.ts";
import { apiClient } from "@/api/client";
import { withServiceToken } from "@/api/serviceToken";

export type PatchNote = components["schemas"]["PatchNoteItem"];
export type PatchNotes = components["schemas"]["PatchNotesResponse"];
export type PatchChange = components["schemas"]["PatchChangeItem"];

export const patchNoteQueryKeys = {
  all: ["patch-notes"] as const,
  public: () => [...patchNoteQueryKeys.all, "public"] as const,
  admin: () => [...patchNoteQueryKeys.all, "admin"] as const,
};

function fail(error: unknown, status: number | undefined, fallback: string): never {
  const detail = (error as { detail?: { code?: string; message?: string } } | undefined)?.detail;
  const err = new Error(detail?.message || fallback) as Error & { status?: number; code?: string };
  err.status = status;
  err.code = detail?.code;
  throw err;
}

/** Published patch notes, newest first (public, no sign-in). */
export async function fetchPatchNotes(): Promise<PatchNotes> {
  const { data, error, response } = await apiClient.GET("/api/v1/patch-notes");
  if (error || !data) fail(error, (response as Response | undefined)?.status, "Failed to fetch patch notes");
  return data;
}

export function patchNotesQueryOptions() {
  return queryOptions({
    queryKey: patchNoteQueryKeys.public(),
    queryFn: fetchPatchNotes,
    staleTime: 5 * 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/* ------------------------------------------------------------------ admin (role + 2FA, enforced by the API) */

export async function fetchAdminPatchNotes(): Promise<PatchNotes> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/admin/patch-notes", { headers: { Authorization: `Bearer ${token}` } });
    if (error || !data) fail(error, response?.status, "Failed to fetch patch notes");
    return data;
  });
}

export function adminPatchNotesQueryOptions(options: { enabled: boolean }) {
  return queryOptions({
    queryKey: patchNoteQueryKeys.admin(),
    queryFn: fetchAdminPatchNotes,
    enabled: options.enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export async function approvePatchNote(newsId: string): Promise<PatchNote> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.POST("/api/v1/admin/patch-notes/{news_id}/approve", {
      params: { path: { news_id: newsId } },
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error || !data) fail(error, response?.status, "Failed to approve patch note");
    return data;
  });
}
