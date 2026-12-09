import apiClient from './apiClient';
import type { RequestOptions } from './apiClient';
import type { ScheduleWarning } from '../types/domain';
import type { BackendWorkSession } from './workSessionService';

export interface BackendUnscheduledTask {
  taskId: string;
  remainingMinutes: number;
  missingMinutes: number;
  reason: string;
}

export const SCHEDULER_TIMEOUT_MS = 60_000;

export interface AutoScheduleRequestDto {
  planningHorizonDays?: number;
  minSessionMinutes?: number;
  maxSessionMinutes?: number;
  bufferMinutes?: number;
  dailyMaxMinutes?: number;
}

export interface RescheduleRequestDto {
  newBusyEventId?: string;
  completedTaskId?: string;
  mode?: 'MINIMAL_DISRUPTION' | 'FULL_OPTIMIZATION';
}

export interface BackendSchedulerResponse {
  runId: string;
  runtimeMs: number;
  plannedSessions: BackendWorkSession[];
  unscheduledTasks: BackendUnscheduledTask[];
  warnings: ScheduleWarning[];
}

export interface BackendRescheduleResponse extends BackendSchedulerResponse {
  summary: {
    retained: number;
    moved: number;
    cancelled: number;
    added: number;
  };
}

export const schedulerService = {
  async autoSchedule(
    input: AutoScheduleRequestDto = {},
    options?: RequestOptions
  ): Promise<BackendSchedulerResponse> {
    const response = await apiClient.post<BackendSchedulerResponse>('/scheduler/auto-schedule', input, {
      signal: options?.signal,
      timeout: SCHEDULER_TIMEOUT_MS,
    });
    return response.data;
  },

  async reschedule(
    input: RescheduleRequestDto = {},
    options?: RequestOptions
  ): Promise<BackendRescheduleResponse> {
    const response = await apiClient.post<BackendRescheduleResponse>('/scheduler/reschedule', input, {
      signal: options?.signal,
      timeout: SCHEDULER_TIMEOUT_MS,
    });
    return response.data;
  },
};
