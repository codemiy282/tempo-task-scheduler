import { useEffect, useState } from 'react';
import { Plus, CheckCircle2, Loader2, AlertTriangle } from 'lucide-react';
import { taskService } from '../services/taskService';
import type { ApiError } from '../services/apiClient';
import type { TaskInput, TaskStatus } from '../types/domain';
import CreateTaskModal from '../components/CreateTaskModal';
import { cn } from '../lib/cn';

const columns: { id: TaskStatus; title: string; dot: string }[] = [
  { id: 'TODO', title: 'To Do', dot: 'dot-muted' },
  { id: 'IN_PROGRESS', title: 'In Progress', dot: 'dot-primary' },
  { id: 'PAUSED', title: 'Paused', dot: 'dot-warning' },
  { id: 'DONE', title: 'Done', dot: 'dot-success' },
];

function getPriorityBadge(priority: string) {
  switch (priority) {
    case 'URGENT':
    case 'HIGH':
      return 'badge badge-danger';
    case 'MEDIUM':
      return 'badge badge-warning';
    case 'LOW':
    default:
      return 'badge badge-muted';
  }
}

export default function Kanban() {
  const [tasks, setTasks] = useState<TaskInput[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const data = await taskService.getTasks();
        setTasks(data);
      } catch (err) {
        const apiErr = err as ApiError;
        setErrorMsg(apiErr.message || 'Could not load tasks.');
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  const handleStatusChange = async (taskId: string, nextStatus: TaskStatus) => {
    setErrorMsg(null);
    const prev = tasks;
    setTasks((list) =>
      list.map((t) => (t.id === taskId ? { ...t, status: nextStatus, remainingMinutes: nextStatus === 'DONE' ? 0 : t.remainingMinutes } : t))
    );
    try {
      const updated = await taskService.updateTask(taskId, { status: nextStatus });
      setTasks((list) => list.map((t) => (t.id === taskId ? updated : t)));
    } catch (err) {
      setTasks(prev);
      const apiErr = err as ApiError;
      setErrorMsg(apiErr.message || 'Failed to update task stage.');
    }
  };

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
      setTasks((list) => [created, ...list]);
    } catch (err) {
      const apiErr = err as ApiError;
      setErrorMsg(apiErr.message || 'Failed to create task.');
    }
  };

  return (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between mb-6">
        <div>
          <h2 className="text-xl font-semibold text-text">My work</h2>
          <p className="text-sm text-muted-500 mt-0.5">
            {isLoading ? 'Loading…' : `${tasks.length} task${tasks.length === 1 ? '' : 's'} across stages`}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setIsCreateOpen(true)}
          className="bg-primary-500 hover:bg-primary-600 text-white px-4 py-2 rounded-lg flex items-center gap-2 text-sm font-medium transition-colors shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Create task
        </button>
      </div>

      {errorMsg && (
        <div role="alert" className="mb-4 flex items-center gap-2 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
          <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          <span>{errorMsg}</span>
        </div>
      )}

      {isLoading ? (
        <div className="flex-1 flex items-center justify-center text-sm text-gray-500">
          <Loader2 className="mr-2 h-4 w-4 animate-spin" />
          Loading Kanban board…
        </div>
      ) : (
        <div className="flex gap-6 flex-1 overflow-x-auto pb-4">
          {columns.map((column) => {
            const colTasks = tasks.filter((t) => t.status === column.id);
            return (
              <div key={column.id} className="flex-shrink-0 w-[300px] flex flex-col bg-gray-50/50 rounded-xl p-4 border border-gray-200/60">
                <div className="flex items-center justify-between mb-4">
                  <div className="flex items-center gap-2">
                    <span className={cn('badge-dot', column.dot)} />
                    <h3 className="font-semibold text-text text-sm">{column.title}</h3>
                    <span className="bg-gray-200 text-muted-600 text-xs font-medium px-2 py-0.5 rounded-full">{colTasks.length}</span>
                  </div>
                </div>

                <div className="flex flex-col gap-3 overflow-y-auto">
                  {colTasks.map((task) => (
                    <div key={task.id} className="bg-white border border-gray-200 p-4 rounded-xl shadow-sm hover:shadow-md transition-shadow">
                      <div className="flex items-center justify-between gap-2 mb-2">
                        <span className={getPriorityBadge(task.priority)}>{task.priority}</span>
                        <select
                          aria-label={`Change stage for ${task.title}`}
                          value={task.status}
                          onChange={(e) => handleStatusChange(task.id, e.target.value as TaskStatus)}
                          className="text-xs border border-gray-200 rounded-md px-2 py-1 bg-gray-50 text-gray-700 focus:outline-none focus:ring-1 focus:ring-primary-500"
                        >
                          {columns.map((c) => (
                            <option key={c.id} value={c.id}>{c.title}</option>
                          ))}
                        </select>
                      </div>

                      <h4 className={cn('text-sm font-medium text-text mb-3', task.status === 'DONE' && 'line-through text-gray-400')}>
                        {task.title}
                      </h4>

                      <div className="flex items-center justify-between mt-auto text-xs text-muted-500">
                        <span>{task.deadline ? new Date(task.deadline).toLocaleDateString() : 'No deadline'}</span>
                        <div className="flex items-center gap-1.5">
                          <span className="tabular-nums">{task.remainingMinutes}/{task.estimatedMinutes}m</span>
                          {task.status === 'DONE' && <CheckCircle2 className="w-4 h-4 text-success-500" />}
                        </div>
                      </div>
                    </div>
                  ))}

                  <button
                    type="button"
                    onClick={() => setIsCreateOpen(true)}
                    className="flex items-center justify-center gap-2 py-3 border-2 border-dashed border-gray-200 rounded-xl text-sm font-medium text-muted-500 hover:text-text hover:border-gray-300 hover:bg-gray-50 transition-colors"
                  >
                    <Plus className="w-4 h-4" />
                    Add task
                  </button>
                </div>
              </div>
            );
          })}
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
