import { queryOptions } from "@tanstack/react-query";

import type { components } from "../../../../contracts/generated/api.d.ts";
import { apiClient } from "@/api/client";
import { withServiceToken } from "@/api/serviceToken";

export type Notice = components["schemas"]["NoticeItem"];
export type Notices = components["schemas"]["NoticesResponse"];
export type NoticeWrite = components["schemas"]["NoticeWriteRequest"];

export const noticeQueryKeys = {
  all: ["notices"] as const,
  public: () => [...noticeQueryKeys.all, "public"] as const,
  admin: () => [...noticeQueryKeys.all, "admin"] as const,
};

function fail(error: unknown, status: number | undefined, fallback: string): never {
  const detail = (error as { detail?: { code?: string; message?: string } } | undefined)?.detail;
  const err = new Error(detail?.message || fallback) as Error & { status?: number; code?: string };
  err.status = status;
  err.code = detail?.code;
  throw err;
}

/** Published notices, pinned first (public, no sign-in). */
export async function fetchNotices(): Promise<Notices> {
  const { data, error, response } = await apiClient.GET("/api/v1/notices");
  if (error || !data) fail(error, (response as Response | undefined)?.status, "Failed to fetch notices");
  return data;
}

export function noticesQueryOptions() {
  return queryOptions({
    queryKey: noticeQueryKeys.public(),
    queryFn: fetchNotices,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
    retry: false,
  });
}

/* ------------------------------------------------------------------ admin (role + 2FA, enforced by the API) */

export async function fetchAdminNotices(): Promise<Notices> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/admin/notices", { headers: { Authorization: `Bearer ${token}` } });
    if (error || !data) fail(error, response?.status, "Failed to fetch notices");
    return data;
  });
}

export function adminNoticesQueryOptions(options: { enabled: boolean }) {
  return queryOptions({
    queryKey: noticeQueryKeys.admin(),
    queryFn: fetchAdminNotices,
    enabled: options.enabled,
    retry: false,
    refetchOnWindowFocus: false,
  });
}

export async function createNotice(body: NoticeWrite): Promise<Notice> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.POST("/api/v1/admin/notices", { headers: { Authorization: `Bearer ${token}` }, body });
    if (error || !data) fail(error, response?.status, "Failed to create notice");
    return data;
  });
}

export async function updateNotice(noticeId: string, body: NoticeWrite): Promise<Notice> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.PATCH("/api/v1/admin/notices/{notice_id}", {
      params: { path: { notice_id: noticeId } },
      headers: { Authorization: `Bearer ${token}` },
      body,
    });
    if (error || !data) fail(error, response?.status, "Failed to update notice");
    return data;
  });
}

export async function deleteNotice(noticeId: string): Promise<void> {
  return withServiceToken(async (token) => {
    const { error, response } = await apiClient.DELETE("/api/v1/admin/notices/{notice_id}", {
      params: { path: { notice_id: noticeId } },
      headers: { Authorization: `Bearer ${token}` },
    });
    if (error) fail(error, response?.status, "Failed to delete notice");
  });
}
