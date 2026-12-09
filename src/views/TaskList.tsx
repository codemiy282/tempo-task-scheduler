import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  AlertTriangle,
  CalendarClock,
  Check,
  CheckCircle2,
  Link2,
  Loader2,
  Plus,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { taskService } from '../services/taskService';
import { calendarService } from '../services/calendarService';
import { schedulerService, type BackendSchedulerResponse } from '../services/schedulerService';
import type { ApiError } from '../services/apiClient';
import type { Priority, ScheduleWarning, TaskInput, TaskStatus } from '../types/domain';
import CreateTaskModal from '../components/CreateTaskModal';
import TaskDetails, { type TaskItem } from '../components/TaskDetails';
import { cn } from '../lib/cn';

type StatusFilter = 'ALL' | 'TODO' | 'IN_PROGRESS' | 'DONE';
type PriorityFilter = 'ALL' | Priority;

const PRIORITY_LABEL: Record<Priority, string> = { URGENT: 'Urgent', HIGH: 'High', MEDIUM: 'Medium', LOW: 'Low' };
const PRIORITY_BADGE: Record<Priority, string> = {
  URGENT: 'badge badge-danger',
  HIGH: 'badge badge-warning',
  MEDIUM: 'badge badge-warning',
  LOW: 'badge badge-muted',
};
const STATUS_LABEL: Record<TaskStatus, string> = {
  TODO: 'To Do',
  IN_PROGRESS: 'In Progress',
  PAUSED: 'Paused',
  DONE: 'Done',
  CANCELLED: 'Cancelled',
};
const STATUS_BADGE: Record<TaskStatus, string> = {
  TODO: 'bg-gray-100 text-gray-700',
  IN_PROGRESS: 'bg-blue-50 text-blue-700',
  PAUSED: 'bg-amber-50 text-amber-700',
  DONE: 'bg-emerald-50 text-emerald-700',
  CANCELLED: 'bg-gray-100 text-gray-500',
};

function formatDeadline(value?: string | null): string {
  if (!value) return 'No deadline';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, { month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' });
}

function progressFor(task: TaskItem): number {
  if (task.status === 'DONE') return 100;
  if (task.estimatedMinutes <= 0) return 0;
  return Math.max(0, Math.min(100, Math.round(((task.estimatedMinutes - task.remainingMinutes) / task.estimatedMinutes) * 100)));
}

export default function TaskList() {
  const navigate = useNavigate();
  const [tasks, setTasks] = useState<TaskItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [hasWorkingHours, setHasWorkingHours] = useState<boolean>(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [priorityFilter, setPriorityFilter] = useState<PriorityFilter>('ALL');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [isScheduling, setIsScheduling] = useState(false);
  const [scheduleResult, setScheduleResult] = useState<BackendSchedulerResponse | null>(null);
  const [isWarningsOpen, setIsWarningsOpen] = useState(false);

  const loadData = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    try {
      const [fetchedTasks, whRes] = await Promise.all([
        taskService.getTasks(),
        calendarService.getWorkingHours().catch(() => null),
      ]);
      setTasks(fetchedTasks);
      if (whRes) {
        setHasWorkingHours(whRes.workingHours.length > 0);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(apiErr.message || 'Could not load tasks from the server.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadData();
  }, []);

  const titleById = useMemo(() => new Map(tasks.map((task) => [task.id, task.title])), [tasks]);
  const warningByTaskId = useMemo(() => {
    const map = new Map<string, ScheduleWarning>();
    if (scheduleResult?.warnings) {
      for (const w of scheduleResult.warnings) {
        if (!map.has(w.taskId)) map.set(w.taskId, w);
      }
    }
    return map;
  }, [scheduleResult]);

  const selectedTask = tasks.find((task) => task.id === selectedTaskId) ?? null;
  const completedCount = tasks.filter((task) => task.status === 'DONE').length;

  const filteredTasks = tasks.filter((task) => {
    const matchesSearch = task.title.toLowerCase().includes(search.trim().toLowerCase());
    const matchesStatus = statusFilter === 'ALL' ? true : task.status === statusFilter;
    const matchesPriority = priorityFilter === 'ALL' ? true : task.priority === priorityFilter;
    return matchesSearch && matchesStatus && matchesPriority;
  });

  const handleCreateTask = async (newTask: TaskInput, projectId: string) => {
    setErrorMsg(null);
    const isUuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(projectId);
    try {
      const created = await taskService.createTask({
        title: newTask.title,
        estimatedMinutes: newTask.estimatedMinutes,
        priority: newTask.priority,
        deadline: newTask.deadline ?? undefined,
        earliestStart: newTask.earliestStart ?? undefined,
        projectId: isUuid ? projectId : undefined,
        dependencyIds: newTask.dependencyIds,
      });
      setTasks((previous) => [created, ...previous]);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(apiErr.message || 'Failed to save new task.');
    }
  };

  const handleAutoSchedule = async () => {
    if (isScheduling) return;
    setIsScheduling(true);
    setScheduleResult(null);
    setErrorMsg(null);
    try {
      const result = await schedulerService.autoSchedule({
        planningHorizonDays: 14,
        dailyMaxMinutes: 480,
      });
      setScheduleResult(result);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(apiErr.message || 'Auto-scheduling failed. Please verify your working hours in Settings.');
    } finally {
      setIsScheduling(false);
    }
  };

  const handleQuickSetupWorkingHours = async () => {
    setErrorMsg(null);
    try {
      const defaultHours = [1, 2, 3, 4, 5].map((dayOfWeek) => ({
        dayOfWeek,
        startTime: '08:00',
        endTime: '17:00',
      }));
      await calendarService.updateWorkingHours(defaultHours);
      setHasWorkingHours(true);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(apiErr.message || 'Could not configure default working hours.');
    }
  };

  const updateStatus = async (taskId: string, status: TaskStatus) => {
    setErrorMsg(null);
    const previousTasks = tasks;
    setTasks((prev) =>
      prev.map((task) =>
        task.id === taskId
          ? { ...task, status, remainingMinutes: status === 'DONE' ? 0 : task.estimatedMinutes }
          : task
      )
    );
    try {
      const updated = await taskService.updateTask(taskId, { status });
      setTasks((prev) => prev.map((task) => (task.id === taskId ? updated : task)));
    } catch (err) {
      setTasks(previousTasks);
      const apiErr = err as ApiError;
      setErrorMsg(apiErr.message || 'Failed to update task status.');
    }
  };

  const deleteTask = async (taskId: string) => {
    setErrorMsg(null);
    const previousTasks = tasks;
    setTasks((prev) => prev.filter((task) => task.id !== taskId));
    setSelectedTaskId(null);
    try {
      await taskService.deleteTask(taskId);
    } catch (err) {
      setTasks(previousTasks);
      const apiErr = err as ApiError;
      setErrorMsg(apiErr.message || 'Failed to delete task.');
    }
  };

  const headerCell = 'px-4 py-4 text-left text-xs font-semibold uppercase tracking-wider text-gray-500';
  const filters: { id: StatusFilter; label: string }[] = [
    { id: 'ALL', label: 'All' },
    { id: 'TODO', label: 'To Do' },
    { id: 'IN_PROGRESS', label: 'In Progress' },
    { id: 'DONE', label: 'Done' },
  ];

  return (
    <div className="relative flex h-full min-w-0">
      <div className={cn('min-w-0 flex-1 transition-[margin] duration-300', selectedTask ? 'mr-0 xl:mr-[420px]' : '')}>
        {errorMsg && (
          <div role="alert" className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
            <button type="button" onClick={() => setErrorMsg(null)} aria-label="Dismiss error" className="rounded p-1 hover:bg-red-100">
              <X className="h-4 w-4" />
            </button>
          </div>
        )}

        {!hasWorkingHours && !isLoading && (
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>You have no working hours configured yet, so Auto Schedule cannot place tasks.</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleQuickSetupWorkingHours}
                className="rounded-lg bg-amber-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-amber-700"
              >
                Use Mon–Fri 08:00–17:00
              </button>
              <button
                type="button"
                onClick={() => navigate('/settings')}
                className="rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-100"
              >
                Open Settings
              </button>
            </div>
          </div>
        )}

        <div className="mb-6 flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setIsCreateOpen(true)}
              className="flex items-center gap-2 rounded-lg bg-primary-500 px-4 py-2.5 text-sm font-medium text-white shadow-sm transition-colors hover:bg-primary-600"
            >
              <Plus className="h-4 w-4" />
              New Task
            </button>
            <button
              type="button"
              onClick={handleAutoSchedule}
              disabled={isScheduling || tasks.length === 0}
              className="flex items-center gap-2 rounded-lg border border-violet-200 bg-violet-50 px-4 py-2.5 text-sm font-semibold text-violet-800 shadow-sm transition-colors hover:bg-violet-100 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isScheduling ? <CalendarClock className="h-4 w-4 animate-pulse" /> : <Sparkles className="h-4 w-4" />}
              {isScheduling ? 'Scheduling…' : 'Auto Schedule'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-3">
            <label className="relative block">
              <span className="sr-only">Search tasks by title</span>
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                type="search"
                placeholder="Search tasks..."
                className="w-56 rounded-lg border border-gray-200 bg-white py-2 pl-9 pr-3 text-sm outline-none transition focus:border-primary-400 focus:ring-2 focus:ring-primary-100"
              />
            </label>
            <select
              aria-label="Filter by priority"
              value={priorityFilter}
              onChange={(event) => setPriorityFilter(event.target.value as PriorityFilter)}
              className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-700 outline-none focus:border-primary-400 focus:ring-2 focus:ring-primary-100"
            >
              <option value="ALL">All priorities</option>
              <option value="URGENT">Urgent</option>
              <option value="HIGH">High</option>
              <option value="MEDIUM">Medium</option>
              <option value="LOW">Low</option>
            </select>
          </div>
        </div>

        {scheduleResult && (
          <section role="status" aria-live="polite" className="mb-4 flex flex-col gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-start gap-3">
              <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-emerald-100 text-emerald-700">
                <CheckCircle2 className="h-5 w-5" />
              </span>
              <div>
                <p className="text-sm font-semibold text-emerald-950">Schedule saved to database</p>
                <p className="mt-1 text-sm text-emerald-800">
                  Scheduled {scheduleResult.plannedSessions.length} work session{scheduleResult.plannedSessions.length === 1 ? '' : 's'} in {scheduleResult.runtimeMs} ms.{' '}
                  {scheduleResult.warnings.length} warning{scheduleResult.warnings.length === 1 ? '' : 's'} detected.
                </p>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap gap-2">
              <button
                type="button"
                onClick={() => navigate('/calendar')}
                className="rounded-lg border border-emerald-300 bg-white px-3 py-2 text-sm font-medium text-emerald-800 hover:bg-emerald-100"
              >
                View on Calendar
              </button>
              <button
                type="button"
                onClick={() => setIsWarningsOpen(true)}
                className="rounded-lg bg-emerald-700 px-3 py-2 text-sm font-medium text-white hover:bg-emerald-800"
              >
                View Warnings ({scheduleResult.warnings.length})
              </button>
              <button
                type="button"
                aria-label="Dismiss schedule result"
                onClick={() => setScheduleResult(null)}
                className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </section>
        )}

        <div className="mb-4 flex flex-wrap gap-1 border-b border-gray-200" role="tablist" aria-label="Filter tasks by status">
          {filters.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={statusFilter === item.id}
              onClick={() => setStatusFilter(item.id)}
              className={cn(
                'border-b-2 px-4 py-3 text-sm font-medium transition-colors',
                statusFilter === item.id ? 'border-primary-500 text-primary-700' : 'border-transparent text-gray-500 hover:text-gray-800'
              )}
            >
              {item.label}
              <span className="ml-2 rounded-full bg-gray-100 px-2 py-0.5 text-xs text-gray-600">
                {item.id === 'ALL' ? tasks.length : tasks.filter((task) => task.status === item.id).length}
              </span>
            </button>
          ))}
        </div>

        <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white shadow-sm">
          <table className="min-w-[860px] w-full divide-y divide-gray-200">
            <thead className="bg-gray-50/80">
              <tr>
                <th scope="col" className={cn(headerCell, 'w-12')}>Done</th>
                <th scope="col" className={headerCell}>Task title</th>
                <th scope="col" className={headerCell}>Priority</th>
                <th scope="col" className={headerCell}>Duration</th>
                <th scope="col" className={headerCell}>Deadline</th>
                <th scope="col" className={headerCell}>Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {isLoading ? (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-500">
                    <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                    Loading your tasks…
                  </td>
                </tr>
              ) : (
                filteredTasks.map((task) => {
                  const warning = warningByTaskId.get(task.id);
                  const atRisk =
                    (warning?.code === 'DEADLINE_RISK' || warning?.code === 'PARTIALLY_SCHEDULED') &&
                    task.status !== 'DONE' &&
                    task.status !== 'CANCELLED';
                  const progress = progressFor(task);
                  const prerequisiteNames = (task.dependencyIds ?? []).map((id) => titleById.get(id) ?? id);
                  return (
                    <tr
                      key={task.id}
                      onClick={() => setSelectedTaskId(task.id)}
                      className={cn('group cursor-pointer transition-colors hover:bg-gray-50', selectedTaskId === task.id && 'bg-primary-50/40')}
                    >
                      <td className="px-4 py-4" onClick={(event) => event.stopPropagation()}>
                        <button
                          type="button"
                          aria-label={task.status === 'DONE' ? `Reopen ${task.title}` : `Mark ${task.title} done`}
                          onClick={() => updateStatus(task.id, task.status === 'DONE' ? 'TODO' : 'DONE')}
                          className={cn(
                            'flex h-5 w-5 items-center justify-center rounded border transition-colors',
                            task.status === 'DONE'
                              ? 'border-emerald-600 bg-emerald-600 text-white'
                              : 'border-gray-300 bg-white text-transparent hover:border-primary-500'
                          )}
                        >
                          {task.status === 'DONE' && <Check className="h-3.5 w-3.5" />}
                        </button>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <span className={cn('text-sm font-medium', task.status === 'DONE' || task.status === 'CANCELLED' ? 'text-gray-400 line-through' : 'text-gray-900')}>
                            {task.title}
                          </span>
                          {atRisk && (
                            <span title="Deadline risk" className="inline-flex items-center gap-1 rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                              <AlertTriangle className="h-3 w-3" />
                              Risk
                            </span>
                          )}
                          {prerequisiteNames.length > 0 && (
                            <span title={`Prerequisites: ${prerequisiteNames.join(', ')}`} className="text-gray-400">
                              <Link2 className="h-3.5 w-3.5" />
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className={PRIORITY_BADGE[task.priority]}>{PRIORITY_LABEL[task.priority]}</span>
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <div className="flex items-center gap-3">
                          <span className="w-28 text-xs font-medium tabular-nums text-gray-700">
                            {task.remainingMinutes} / {task.estimatedMinutes} min
                          </span>
                          <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className={cn('h-full rounded-full', atRisk ? 'bg-red-500' : task.status === 'DONE' ? 'bg-emerald-500' : 'bg-primary-500')}
                              style={{ width: `${progress}%` }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className={cn('whitespace-nowrap px-4 py-4 text-sm', atRisk ? 'font-medium text-red-600' : 'text-gray-600')} title={task.deadline ?? undefined}>
                        {formatDeadline(task.deadline)}
                      </td>
                      <td className="px-4 py-4 whitespace-nowrap">
                        <span className={cn('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium', STATUS_BADGE[task.status])}>
                          <span className="h-1.5 w-1.5 rounded-full bg-current" />
                          {STATUS_LABEL[task.status]}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
              {!isLoading && filteredTasks.length === 0 && (
                <tr>
                  <td colSpan={6} className="px-6 py-12 text-center text-sm text-gray-500">
                    {tasks.length === 0
                      ? 'No tasks yet. Click "+ New Task" to create your first task.'
                      : 'No tasks match your search and filter.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <div className="flex items-center justify-between border-t border-gray-100 px-5 py-4 text-xs text-gray-500">
            <span>{filteredTasks.length} shown · {tasks.length} tasks · {completedCount} completed</span>
            <span><CheckCircle2 className="mr-1 inline h-3.5 w-3.5 text-emerald-600" />Connected to live database</span>
          </div>
        </div>
      </div>

      {selectedTask && (
        <TaskDetails
          task={selectedTask}
          tasks={tasks}
          warning={warningByTaskId.get(selectedTask.id)}
          onClose={() => setSelectedTaskId(null)}
          onStatusChange={updateStatus}
          onDelete={deleteTask}
        />
      )}

      {isWarningsOpen && scheduleResult && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onMouseDown={(event) => {
            if (event.target === event.currentTarget) setIsWarningsOpen(false);
          }}
        >
          <section role="dialog" aria-modal="true" aria-labelledby="schedule-warnings-title" className="max-h-[80vh] w-full max-w-xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <header className="flex items-center justify-between border-b border-gray-100 px-5 py-4">
              <div>
                <h2 id="schedule-warnings-title" className="text-base font-semibold text-gray-900">Scheduling warnings</h2>
                <p className="mt-1 text-sm text-gray-500">Constraints that prevented placing all remaining work.</p>
              </div>
              <button type="button" onClick={() => setIsWarningsOpen(false)} aria-label="Close warnings" className="rounded-lg p-2 text-gray-400 hover:bg-gray-100 hover:text-gray-700">
                <X className="h-5 w-5" />
              </button>
            </header>
            <div className="max-h-[60vh] space-y-3 overflow-y-auto p-5">
              {scheduleResult.warnings.length === 0 ? (
                <p className="rounded-lg bg-emerald-50 p-4 text-sm text-emerald-800">No scheduling warnings detected.</p>
              ) : (
                scheduleResult.warnings.map((warning, index) => {
                  const task = tasks.find((item) => item.id === warning.taskId);
                  return (
                    <article key={`${warning.taskId}-${warning.code}-${index}`} className="rounded-xl border border-red-100 bg-red-50/70 p-4">
                      <div className="flex items-start gap-2">
                        <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" />
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-red-900">{task?.title ?? warning.taskId}</p>
                          <p className="mt-1 text-xs font-semibold uppercase tracking-wide text-red-700">{warning.code.replaceAll('_', ' ')}</p>
                          <p className="mt-2 text-sm text-red-800">{warning.message}</p>
                        </div>
                      </div>
                    </article>
                  );
                })
              )}
              {scheduleResult.unscheduledTasks.length > 0 && (
                <div className="pt-1">
                  <h3 className="mb-2 text-sm font-semibold text-gray-800">Unscheduled work</h3>
                  <ul className="space-y-2">
                    {scheduleResult.unscheduledTasks.map((item) => (
                      <li key={item.taskId} className="flex items-center justify-between gap-3 rounded-lg bg-gray-50 px-3 py-2 text-sm">
                        <span className="text-gray-700">{titleById.get(item.taskId) ?? item.taskId}</span>
                        <span className="shrink-0 font-medium tabular-nums text-gray-600">{item.remainingMinutes} min left</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
            <footer className="flex justify-end border-t border-gray-100 px-5 py-4">
              <button type="button" onClick={() => setIsWarningsOpen(false)} className="rounded-lg bg-gray-900 px-4 py-2 text-sm font-medium text-white hover:bg-gray-800">
                Close
              </button>
            </footer>
          </section>
        </div>
      )}

      <CreateTaskModal
        isOpen={isCreateOpen}
        onClose={() => setIsCreateOpen(false)}
        onSubmit={handleCreateTask}
        projects={[]}
        existingTasks={tasks}
      />
    </div>
  );
}
