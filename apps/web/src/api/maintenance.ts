import type { components } from "../../../../contracts/generated/api.d.ts";
import { apiClient } from "@/api/client";
import { withServiceToken } from "@/api/serviceToken";

/** Administrator view of the service maintenance mode (role + 2FA, enforced by the API). */
export type MaintenanceAdmin = components["schemas"]["MaintenanceAdminResponse"];
export type MaintenanceRequest = components["schemas"]["MaintenanceRequest"];

export const maintenanceQueryKey = ["admin", "maintenance"] as const;

function fail(error: unknown, status: number | undefined, fallback: string): never {
  const detail = (error as { detail?: { code?: string; message?: string } } | undefined)?.detail;
  const err = new Error(detail?.message || fallback) as Error & { status?: number; code?: string };
  err.status = status;
  err.code = detail?.code;
  throw err;
}

export function fetchMaintenance(): Promise<MaintenanceAdmin> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.GET("/api/v1/admin/maintenance", { headers: { Authorization: `Bearer ${token}` } });
    if (error || !data) fail(error, response?.status, "Failed to read maintenance state");
    return data;
  });
}

export function startMaintenance(body: MaintenanceRequest): Promise<MaintenanceAdmin> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.PUT("/api/v1/admin/maintenance", { body, headers: { Authorization: `Bearer ${token}` } });
    if (error || !data) fail(error, response?.status, "Failed to start maintenance");
    return data;
  });
}

export function endMaintenance(): Promise<MaintenanceAdmin> {
  return withServiceToken(async (token) => {
    const { data, error, response } = await apiClient.DELETE("/api/v1/admin/maintenance", { headers: { Authorization: `Bearer ${token}` } });
    if (error || !data) fail(error, response?.status, "Failed to end maintenance");
    return data;
  });
}

/** `datetime-local` text (Korea time) to an ISO instant; null when empty or unreadable. */
export function kstInputToIso(value: string): string | null {
  if (!value) return null;
  const at = new Date(`${value}:00+09:00`);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}
