import apiClient, { ensureArray } from './apiClient';
import type { RequestOptions } from './apiClient';
import type { CalendarEvent } from '../types/domain';
import type { CreateCalendarEventDto, WorkingHours } from '../types/api';

export interface WorkingHoursResponse {
  timezone: string;
  workingHours: Array<WorkingHours & { id?: string }>;
}

/**
 * Calendar events and working hours (NestJS backend).
 * All routes are relative to API_BASE_URL (which already ends in `/api`).
 */
export const calendarService = {
  async getEvents(options?: RequestOptions): Promise<CalendarEvent[]> {
    const { data } = await apiClient.get<unknown>('/calendar/events', { signal: options?.signal });
    return ensureArray<CalendarEvent>(data, 'GET /api/calendar/events');
  },

  async createEvent(data: CreateCalendarEventDto, options?: RequestOptions): Promise<CalendarEvent> {
    const response = await apiClient.post<CalendarEvent>('/calendar/events', data, { signal: options?.signal });
    return response.data;
  },

  async deleteEvent(id: string, options?: RequestOptions): Promise<void> {
    await apiClient.delete(`/calendar/events/${encodeURIComponent(id)}`, { signal: options?.signal });
  },

  /**
   * Backend returns `{ timezone: string, workingHours: WorkingHourSlot[] }`.
   */
  async getWorkingHours(options?: RequestOptions): Promise<WorkingHoursResponse> {
    const { data } = await apiClient.get<WorkingHoursResponse>('/users/working-hours', { signal: options?.signal });
    return {
      timezone: typeof data?.timezone === 'string' ? data.timezone : 'Asia/Ho_Chi_Minh',
      workingHours: Array.isArray(data?.workingHours) ? data.workingHours : [],
    };
  },

  /**
   * Backend expects `{ workingHours: WorkingHourSlotDto[] }`.
   */
  async updateWorkingHours(hours: WorkingHours[], options?: RequestOptions): Promise<WorkingHoursResponse> {
    const payload = {
      workingHours: hours.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime })),
    };
    const { data } = await apiClient.put<WorkingHoursResponse>('/users/working-hours', payload, { signal: options?.signal });
    return {
      timezone: typeof data?.timezone === 'string' ? data.timezone : 'Asia/Ho_Chi_Minh',
      workingHours: Array.isArray(data?.workingHours) ? data.workingHours : [],
    };
  },
};
