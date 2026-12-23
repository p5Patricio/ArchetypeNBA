import { API_BASE, getJson, postJson } from "./client";

export type HealthResponse = {
  status: string;
  db_connected: boolean;
};

export interface ShutdownResponse {
  status: string;
  message: string;
}

export async function getHealth() {
  return getJson<HealthResponse>(`${API_BASE}/health`);
}

export const checkHealth = getHealth;

export async function shutdownServices(): Promise<ShutdownResponse> {
  return postJson<ShutdownResponse>(`${API_BASE}/system/shutdown`, {});
}
