import { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Clock, Target, Lock, Loader2, AlertTriangle } from 'lucide-react';
import { taskService } from '../services/taskService';
import { workSessionService, type NormalizedWorkSession } from '../services/workSessionService';
import type { ApiError } from '../services/apiClient';
import type { Priority, TaskInput } from '../types/domain';
import { cn } from '../lib/cn';

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;

export default function Progress() {
  const [tasks, setTasks] = useState<TaskInput[]>([]);
  const [sessions, setSessions] = useState<NormalizedWorkSession[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const [t, s] = await Promise.all([taskService.getTasks(), workSessionService.getSessions()]);
        setTasks(t);
        setSessions(s);
      } catch (err) {
        const apiErr = err as ApiError;
        setErrorMsg(apiErr.message || 'Could not load progress analytics.');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  const metrics = useMemo(() => {
    const totalTasks = tasks.length;
    const doneTasks = tasks.filter((t) => t.status === 'DONE').length;
    const completionPct = totalTasks > 0 ? Math.round((doneTasks / totalTasks) * 100) : 0;
    const plannedMinutes = sessions.reduce((acc, s) => acc + s.durationMinutes, 0);
    const plannedHours = (plannedMinutes / 60).toFixed(1);
    const lockedSessions = sessions.filter((s) => s.isLocked).length;

    const byPriority: Record<Priority, number> = { URGENT: 0, HIGH: 0, MEDIUM: 0, LOW: 0 };
    for (const t of tasks) byPriority[t.priority] = (byPriority[t.priority] ?? 0) + 1;

    // Hours planned per weekday (Mon..Sun)
    const hoursByDay = [0, 0, 0, 0, 0, 0, 0];
    for (const s of sessions) {
      const dow = new Date(s.startAt).getDay();
      hoursByDay[dow] += s.durationMinutes / 60;
    }
    const orderedDays = [1, 2, 3, 4, 5, 6, 0].map((dow) => ({
      label: WEEKDAY_LABELS[dow],
      hours: Number(hoursByDay[dow].toFixed(1)),
    }));
    const maxDayHours = Math.max(1, ...orderedDays.map((d) => d.hours));

    return {
      totalTasks,
      doneTasks,
      completionPct,
      plannedHours,
      totalSessions: sessions.length,
      lockedSessions,
      byPriority,
      orderedDays,
      maxDayHours,
    };
  }, [tasks, sessions]);

  const stats = [
    { title: 'Tasks Completed', value: `${metrics.doneTasks} / ${metrics.totalTasks}`, icon: CheckCircle2, color: 'text-emerald-600', bg: 'bg-emerald-100' },
    { title: 'Scheduled Hours', value: `${metrics.plannedHours} h`, icon: Clock, color: 'text-indigo-600', bg: 'bg-indigo-100' },
    { title: 'Completion Rate', value: `${metrics.completionPct}%`, icon: Target, color: 'text-rose-600', bg: 'bg-rose-100' },
    { title: 'Locked Sessions', value: `${metrics.lockedSessions} / ${metrics.totalSessions}`, icon: Lock, color: 'text-amber-600', bg: 'bg-amber-100' },
  ];

  const priorityRows: Array<{ key: Priority; label: string; color: string }> = [
    { key: 'URGENT', label: 'Urgent', color: 'bg-rose-500' },
    { key: 'HIGH', label: 'High', color: 'bg-amber-500' },
    { key: 'MEDIUM', label: 'Medium', color: 'bg-blue-500' },
    { key: 'LOW', label: 'Low', color: 'bg-gray-400' },
  ];

  return (
    <div className="flex flex-col h-full gap-6 max-w-6xl mx-auto">
      <div className="flex items-center justify-between">
        <h2 className="text-xl font-semibold text-gray-900">Your Progress (Live Data)</h2>
      </div>

      {errorMsg && (
        <div role="alert" className="flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center p-12 text-sm text-gray-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Computing real analytics…
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            {stats.map((stat) => {
              const Icon = stat.icon;
              return (
                <div key={stat.title} className="bg-white p-6 rounded-2xl border border-gray-200 shadow-sm">
                  <div className="flex items-start justify-between mb-4">
                    <div className={cn('w-10 h-10 rounded-xl flex items-center justify-center', stat.bg, stat.color)}>
                      <Icon className="w-5 h-5" />
                    </div>
                  </div>
                  <h3 className="text-gray-500 text-sm font-medium mb-1">{stat.title}</h3>
                  <p className="text-3xl font-semibold text-gray-900 tabular-nums">{stat.value}</p>
                </div>
              );
            })}
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6 flex-1">
            <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-sm p-6 flex flex-col">
              <div className="flex items-center justify-between mb-6">
                <div>
                  <h3 className="text-lg font-semibold text-gray-900">Scheduled Hours by Weekday</h3>
                  <p className="text-xs text-gray-500 mt-0.5">Aggregated from your real planned work sessions.</p>
                </div>
              </div>

              <div className="flex-1 flex items-end justify-between gap-3 pt-6 px-2 min-h-[220px]">
                {metrics.orderedDays.map((day) => {
                  const pct = Math.round((day.hours / metrics.maxDayHours) * 100);
                  return (
                    <div key={day.label} className="flex-1 flex flex-col items-center gap-2">
                      <span className="text-xs font-medium text-gray-600 tabular-nums">{day.hours > 0 ? `${day.hours}h` : '—'}</span>
                      <div className="w-full max-w-[44px] h-44 bg-gray-100 rounded-lg flex items-end overflow-hidden">
                        <div
                          className="w-full bg-indigo-500 rounded-t-md transition-all duration-300"
                          style={{ height: `${day.hours > 0 ? Math.max(8, pct) : 0}%` }}
                        />
                      </div>
                      <span className="text-xs text-gray-500 font-medium">{day.label}</span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 flex flex-col">
              <h3 className="text-lg font-semibold text-gray-900 mb-1">Tasks by Priority</h3>
              <p className="text-xs text-gray-500 mb-6">Total: {metrics.totalTasks} task{metrics.totalTasks === 1 ? '' : 's'}</p>

              <div className="space-y-4 my-auto">
                {priorityRows.map((row) => {
                  const count = metrics.byPriority[row.key];
                  const pct = metrics.totalTasks > 0 ? Math.round((count / metrics.totalTasks) * 100) : 0;
                  return (
                    <div key={row.key} className="space-y-1.5">
                      <div className="flex items-center justify-between text-sm">
                        <div className="flex items-center gap-2">
                          <span className={cn('w-2.5 h-2.5 rounded-full', row.color)} />
                          <span className="text-gray-700 font-medium">{row.label}</span>
                        </div>
                        <span className="text-gray-900 font-semibold tabular-nums">{count} ({pct}%)</span>
                      </div>
                      <div className="h-2 w-full rounded-full bg-gray-100 overflow-hidden">
                        <div className={cn('h-full rounded-full transition-all', row.color)} style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
