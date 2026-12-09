import { useEffect, useMemo, useState } from 'react';
import { Play, SkipForward, Pause, RefreshCcw, CheckCircle2, Loader2 } from 'lucide-react';
import { taskService } from '../services/taskService';
import type { TaskInput } from '../types/domain';
import { cn } from '../lib/cn';

const PRESET_MINUTES = [25, 45, 60] as const;

function formatTimer(totalSeconds: number): string {
  const m = Math.floor(totalSeconds / 60);
  const s = totalSeconds % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export default function Focus() {
  const [tasks, setTasks] = useState<TaskInput[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);
  const [durationMins, setDurationMins] = useState<number>(25);
  const [secondsLeft, setSecondsLeft] = useState<number>(25 * 60);
  const [isRunning, setIsRunning] = useState(false);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const data = await taskService.getTasks();
        const active = data.filter((t) => t.status !== 'DONE' && t.status !== 'CANCELLED');
        setTasks(active);
        if (active.length > 0) setSelectedTaskId(active[0].id);
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  useEffect(() => {
    if (!selectedTaskId) {
      setNotes('');
      return;
    }
    try {
      setNotes(localStorage.getItem(`tempo_notes_${selectedTaskId}`) ?? '');
    } catch {
      setNotes('');
    }
  }, [selectedTaskId]);

  useEffect(() => {
    if (!isRunning) return;
    const id = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setIsRunning(false);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [isRunning]);

  const currentTask = useMemo(
    () => tasks.find((t) => t.id === selectedTaskId) ?? tasks[0] ?? null,
    [tasks, selectedTaskId]
  );

  const upNextTasks = useMemo(
    () => tasks.filter((t) => t.id !== currentTask?.id).slice(0, 5),
    [tasks, currentTask]
  );

  const handleSelectPreset = (mins: number) => {
    setIsRunning(false);
    setDurationMins(mins);
    setSecondsLeft(mins * 60);
  };

  const handleReset = () => {
    setIsRunning(false);
    setSecondsLeft(durationMins * 60);
  };

  const handleSkipNext = () => {
    if (tasks.length <= 1 || !currentTask) return;
    const idx = tasks.findIndex((t) => t.id === currentTask.id);
    const next = tasks[(idx + 1) % tasks.length];
    setSelectedTaskId(next.id);
    handleReset();
  };

  const handleMarkDone = async () => {
    if (!currentTask) return;
    setIsRunning(false);
    try {
      await taskService.updateTask(currentTask.id, { status: 'DONE' });
      const remaining = tasks.filter((t) => t.id !== currentTask.id);
      setTasks(remaining);
      setSelectedTaskId(remaining[0]?.id ?? null);
      setSecondsLeft(durationMins * 60);
    } catch {
      // Keep current state on error
    }
  };

  const handleNotesChange = (value: string) => {
    setNotes(value);
    if (currentTask) {
      try {
        localStorage.setItem(`tempo_notes_${currentTask.id}`, value);
      } catch {
        // Ignore storage error
      }
    }
  };

  const progressRatio = durationMins > 0 ? 1 - secondsLeft / (durationMins * 60) : 0;
  const dashOffset = 283 * (1 - Math.max(0, Math.min(1, progressRatio)));

  return (
    <div className="flex flex-col lg:flex-row gap-8 h-full max-w-6xl mx-auto">
      <div className="flex-1 flex flex-col items-center justify-center relative py-6">
        <div className="flex items-center gap-2 mb-8">
          {PRESET_MINUTES.map((mins) => (
            <button
              key={mins}
              type="button"
              onClick={() => handleSelectPreset(mins)}
              className={cn(
                'px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-colors',
                durationMins === mins
                  ? 'bg-indigo-600 text-white border-indigo-600'
                  : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50'
              )}
            >
              {mins} min
            </button>
          ))}
        </div>

        <div className="w-[340px] h-[340px] rounded-full flex items-center justify-center relative bg-white shadow-sm">
          <svg viewBox="0 0 100 100" className="w-full h-full -rotate-90 absolute inset-0">
            <circle cx="50" cy="50" r="45" fill="transparent" stroke="#f3f4f6" strokeWidth="5" />
            <circle
              cx="50"
              cy="50"
              r="45"
              fill="transparent"
              stroke="#4f46e5"
              strokeWidth="5"
              strokeLinecap="round"
              strokeDasharray="283"
              strokeDashoffset={dashOffset}
              className="transition-[stroke-dashoffset] duration-500"
            />
          </svg>
          <div className="flex flex-col items-center z-10">
            <span className="text-6xl font-light text-gray-900 tracking-tight tabular-nums">{formatTimer(secondsLeft)}</span>
            <span className="text-xs font-medium text-gray-400 mt-2 uppercase tracking-widest">
              {isRunning ? 'Focusing…' : secondsLeft === 0 ? 'Session Complete' : 'Ready'}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-6 mt-10">
          <button
            type="button"
            onClick={handleReset}
            aria-label="Reset timer"
            className="w-12 h-12 flex items-center justify-center rounded-full bg-white text-gray-500 border border-gray-200 hover:bg-gray-50 shadow-sm transition-all"
          >
            <RefreshCcw className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => setIsRunning((r) => !r)}
            aria-label={isRunning ? 'Pause timer' : 'Start timer'}
            className="w-20 h-20 flex items-center justify-center rounded-full bg-indigo-600 text-white shadow-lg hover:bg-indigo-700 hover:scale-105 transition-all"
          >
            {isRunning ? <Pause className="w-8 h-8 fill-current" /> : <Play className="w-8 h-8 fill-current ml-1" />}
          </button>
          <button
            type="button"
            onClick={handleSkipNext}
            disabled={tasks.length <= 1}
            aria-label="Next task"
            className="w-12 h-12 flex items-center justify-center rounded-full bg-white text-gray-500 border border-gray-200 hover:bg-gray-50 disabled:opacity-40 shadow-sm transition-all"
          >
            <SkipForward className="w-5 h-5" />
          </button>
        </div>
      </div>

      <div className="w-full lg:w-[400px] flex flex-col gap-6">
        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200">
          <div className="flex items-center justify-between mb-4">
            <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider">Current Task</h3>
            {currentTask && (
              <button
                type="button"
                onClick={handleMarkDone}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-2.5 py-1 rounded-full transition-colors"
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                Mark Done
              </button>
            )}
          </div>

          {isLoading ? (
            <p className="text-sm text-gray-500"><Loader2 className="mr-2 inline h-4 w-4 animate-spin" />Loading tasks…</p>
          ) : currentTask ? (
            <>
              <h2 className="text-xl font-semibold text-gray-900 mb-3 leading-tight">{currentTask.title}</h2>
              <div className="flex items-center gap-3 text-xs text-gray-600 mb-5">
                <span className="font-semibold uppercase px-2 py-0.5 rounded bg-gray-100">{currentTask.priority}</span>
                <span>{currentTask.remainingMinutes} min remaining</span>
                {currentTask.deadline && <span>Due {new Date(currentTask.deadline).toLocaleDateString()}</span>}
              </div>

              <div className="p-4 bg-gray-50 rounded-xl border border-gray-100">
                <h4 className="text-xs font-semibold text-gray-500 mb-2 uppercase tracking-wider">Notes / Scratchpad</h4>
                <textarea
                  value={notes}
                  onChange={(e) => handleNotesChange(e.target.value)}
                  className="w-full bg-transparent border-none resize-none focus:ring-0 focus:outline-none text-sm text-gray-700 placeholder-gray-400 p-0"
                  rows={4}
                  placeholder="Jot down quick thoughts for this task…"
                />
              </div>
            </>
          ) : (
            <p className="text-sm text-gray-500">All tasks are complete or no active tasks exist yet.</p>
          )}
        </div>

        <div className="bg-white rounded-2xl p-6 shadow-sm border border-gray-200 flex-1">
          <h3 className="text-sm font-semibold text-gray-500 uppercase tracking-wider mb-4">Up Next</h3>
          {upNextTasks.length === 0 ? (
            <p className="text-sm text-gray-400">No other active tasks queued.</p>
          ) : (
            <div className="space-y-3">
              {upNextTasks.map((task) => (
                <button
                  key={task.id}
                  type="button"
                  onClick={() => {
                    setSelectedTaskId(task.id);
                    handleReset();
                  }}
                  className="w-full text-left p-3 border border-gray-100 rounded-xl hover:bg-gray-50 transition-colors flex items-center justify-between group"
                >
                  <div className="flex flex-col gap-0.5 overflow-hidden pr-4">
                    <span className="text-sm font-medium text-gray-900 truncate">{task.title}</span>
                    <span className="text-xs text-gray-400">{task.priority} · {task.remainingMinutes}m left</span>
                  </div>
                  <span className="w-8 h-8 rounded-full bg-white border border-gray-200 flex items-center justify-center text-gray-400 group-hover:text-indigo-600 group-hover:border-indigo-200 shadow-sm flex-shrink-0">
                    <Play className="w-3.5 h-3.5 fill-current" />
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
