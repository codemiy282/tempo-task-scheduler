import apiClient, { ensureArray } from './apiClient';
import type { RequestOptions } from './apiClient';
import type { WorkSession } from '../types/domain';
import type { SessionStatus } from '../types/sessionProgress';

export interface BackendWorkSession {
  id: string;
  taskId: string;
  taskTitle?: string;
  start: string;
  end: string;
  durationMinutes: number;
  locked: boolean;
  status?: SessionStatus;
}

export interface NormalizedWorkSession extends WorkSession {
  durationMinutes: number;
  status?: SessionStatus;
}

export function normalizeWorkSession(raw: BackendWorkSession): NormalizedWorkSession {
  const computedMins = Math.max(
    0,
    Math.round((new Date(raw.end).getTime() - new Date(raw.start).getTime()) / 60000)
  );
  return {
    id: raw.id,
    taskId: raw.taskId,
    taskTitle: raw.taskTitle || 'Work Session',
    startAt: raw.start,
    endAt: raw.end,
    durationMinutes: raw.durationMinutes ?? computedMins,
    isLocked: Boolean(raw.locked),
    status: raw.status,
  };
}

export const workSessionService = {
  async getSessions(
    params?: { from?: string; to?: string },
    options?: RequestOptions
  ): Promise<NormalizedWorkSession[]> {
    const { data } = await apiClient.get<unknown>('/work-sessions', {
      params,
      signal: options?.signal,
    });
    const list = ensureArray<BackendWorkSession>(data, 'GET /api/work-sessions');
    return list.map(normalizeWorkSession);
  },

  async setLocked(id: string, isLocked: boolean, options?: RequestOptions): Promise<NormalizedWorkSession> {
    const { data } = await apiClient.patch<BackendWorkSession>(
      `/work-sessions/${encodeURIComponent(id)}`,
      { isLocked },
      { signal: options?.signal }
    );
    return normalizeWorkSession(data);
  },
};
