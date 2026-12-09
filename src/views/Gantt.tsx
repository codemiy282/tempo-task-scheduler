import { useEffect, useMemo, useState } from 'react';
import { Loader2, AlertTriangle, Link2 } from 'lucide-react';
import { taskService } from '../services/taskService';
import { workSessionService } from '../services/workSessionService';
import type { ApiError } from '../services/apiClient';
import type { TaskInput, TaskStatus, WorkSession } from '../types/domain';
import { cn } from '../lib/cn';

const ROW_HEIGHT = 56;
const DAY_WIDTH = 64;
const TOTAL_DAYS = 14;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

const statusBarClass: Record<TaskStatus, string> = {
  DONE: 'bg-emerald-500',
  IN_PROGRESS: 'bg-indigo-500',
  TODO: 'bg-primary-500',
  PAUSED: 'bg-amber-500',
  CANCELLED: 'bg-rose-400',
};

function startOfLocalDay(date: Date): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate());
}

export default function Gantt() {
  const [tasks, setTasks] = useState<TaskInput[]>([]);
  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const chartStart = useMemo(() => startOfLocalDay(new Date()), []);
  const days = useMemo(
    () =>
      Array.from({ length: TOTAL_DAYS }, (_, i) => {
        const d = new Date(chartStart);
        d.setDate(d.getDate() + i);
        return d;
      }),
    [chartStart]
  );

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const [t, s] = await Promise.all([taskService.getTasks(), workSessionService.getSessions()]);
        setTasks(t);
        setSessions(s);
      } catch (err) {
        const apiErr = err as ApiError;
        setErrorMsg(apiErr.message || 'Could not load timeline data.');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  const titleById = useMemo(() => new Map(tasks.map((t) => [t.id, t.title])), [tasks]);

  const spanByTaskId = useMemo(() => {
    const startMs = chartStart.getTime();
    const map = new Map<string, { startOffset: number; durationDays: number; hasSessions: boolean }>();

    for (const task of tasks) {
      const taskSessions = sessions.filter((s) => s.taskId === task.id);
      if (taskSessions.length > 0) {
        const minStart = Math.min(...taskSessions.map((s) => new Date(s.startAt).getTime()));
        const maxEnd = Math.max(...taskSessions.map((s) => new Date(s.endAt).getTime()));
        const rawStart = (minStart - startMs) / MS_PER_DAY;
        const rawEnd = (maxEnd - startMs) / MS_PER_DAY;
        const clampedStart = Math.max(0, Math.min(TOTAL_DAYS - 0.5, rawStart));
        const durationDays = Math.max(0.5, Math.min(TOTAL_DAYS - clampedStart, rawEnd - clampedStart));
        map.set(task.id, { startOffset: clampedStart, durationDays, hasSessions: true });
      } else if (task.deadline) {
        const dlDay = (new Date(task.deadline).getTime() - startMs) / MS_PER_DAY;
        const end = Math.max(1, Math.min(TOTAL_DAYS, dlDay));
        map.set(task.id, { startOffset: 0, durationDays: Math.max(0.5, end), hasSessions: false });
      } else {
        map.set(task.id, { startOffset: 0, durationDays: 1, hasSessions: false });
      }
    }
    return map;
  }, [tasks, sessions, chartStart]);

  return (
    <div className="flex flex-col h-full bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="p-4 border-b border-gray-200 flex items-center justify-between">
        <div>
          <h2 className="text-lg font-semibold text-text">Timeline & Dependencies</h2>
          <p className="text-xs text-muted-500 mt-0.5">
            Next {TOTAL_DAYS} days starting {chartStart.toLocaleDateString()} — bars reflect scheduled work sessions (solid) or deadlines (faded).
          </p>
        </div>
      </div>

      {errorMsg && (
        <div role="alert" className="m-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center p-12 text-sm text-gray-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading Gantt timeline…
        </div>
      ) : tasks.length === 0 ? (
        <div className="flex-1 flex items-center justify-center p-12 text-sm text-gray-500">
          No tasks to display yet. Create tasks and run Auto Schedule to see your real timeline.
        </div>
      ) : (
        <div className="flex-1 flex overflow-hidden">
          <div className="w-[260px] flex-shrink-0 border-r border-gray-200 bg-white z-10">
            <div className="h-12 border-b border-gray-200 flex items-center px-4 bg-gray-50/80">
              <span className="text-xs font-semibold text-muted-500 uppercase tracking-wider">Task</span>
            </div>
            <div className="flex flex-col">
              {tasks.map((task) => {
                const deps = (task.dependencyIds ?? []).map((id) => titleById.get(id) ?? id);
                return (
                  <div key={task.id} style={{ height: ROW_HEIGHT }} className="border-b border-gray-100 flex items-center px-4 hover:bg-gray-50">
                    <div className="flex flex-col gap-0.5 w-full overflow-hidden">
                      <span className={cn('text-sm font-medium truncate', task.status === 'DONE' ? 'text-gray-400 line-through' : 'text-text')}>
                        {task.title}
                      </span>
                      {deps.length > 0 && (
                        <span className="inline-flex items-center gap-1 text-[11px] text-gray-400 truncate">
                          <Link2 className="w-3 h-3 shrink-0" />
                          After: {deps.join(', ')}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="flex-1 min-w-[700px] overflow-x-auto relative">
            <div className="h-12 border-b border-gray-200 flex bg-gray-50/80 sticky top-0 z-10 w-max min-w-full">
              {days.map((date) => (
                <div key={date.toISOString()} style={{ width: DAY_WIDTH }} className="flex-shrink-0 border-r border-gray-200 flex flex-col items-center justify-center">
                  <span className="text-[10px] text-muted-500 font-medium uppercase">
                    {date.toLocaleDateString('en-US', { month: 'short' })}
                  </span>
                  <span className="text-xs font-semibold text-text">{date.getDate()}</span>
                </div>
              ))}
            </div>

            <div className="relative w-max min-w-full">
              <div className="absolute inset-0 flex pointer-events-none">
                {days.map((date) => (
                  <div key={date.toISOString()} style={{ width: DAY_WIDTH }} className="flex-shrink-0 border-r border-gray-100/70 h-full" />
                ))}
              </div>

              <div className="flex flex-col relative z-10">
                {tasks.map((task) => {
                  const span = spanByTaskId.get(task.id) ?? { startOffset: 0, durationDays: 1, hasSessions: false };
                  const left = span.startOffset * DAY_WIDTH;
                  const width = Math.max(28, span.durationDays * DAY_WIDTH);
                  const progress =
                    task.status === 'DONE'
                      ? 100
                      : task.estimatedMinutes > 0
                        ? Math.round(((task.estimatedMinutes - task.remainingMinutes) / task.estimatedMinutes) * 100)
                        : 0;

                  return (
                    <div key={task.id} style={{ height: ROW_HEIGHT }} className="border-b border-gray-100 flex items-center relative">
                      <div
                        title={`${task.title} (${span.hasSessions ? 'Scheduled sessions' : 'Unscheduled — showing deadline window'})`}
                        className={cn(
                          'absolute h-6 rounded-full flex items-center px-3 transition-all',
                          statusBarClass[task.status] || 'bg-gray-400',
                          !span.hasSessions && 'opacity-45 border border-dashed border-gray-600',
                          task.status === 'DONE' && 'opacity-60'
                        )}
                        style={{ left, width }}
                      >
                        <span className="text-white text-[10px] font-medium truncate">
                          {progress > 0 ? `${progress}%` : span.hasSessions ? `${task.remainingMinutes}m` : 'Unscheduled'}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
