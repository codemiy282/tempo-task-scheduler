import { useEffect, useState } from 'react';
import { Globe, CheckCircle2, AlertTriangle, Loader2, Save, Info } from 'lucide-react';
import { calendarService } from '../services/calendarService';
import type { ApiError } from '../services/apiClient';
import { cn } from '../lib/cn';

interface DaySchedule {
  dayOfWeek: number; // 0 = Sun, 1 = Mon, ... 6 = Sat
  name: string;
  enabled: boolean;
  startTime: string; // HH:mm
  endTime: string;   // HH:mm
}

const ORDERED_DAYS: Array<{ dayOfWeek: number; name: string }> = [
  { dayOfWeek: 1, name: 'Monday' },
  { dayOfWeek: 2, name: 'Tuesday' },
  { dayOfWeek: 3, name: 'Wednesday' },
  { dayOfWeek: 4, name: 'Thursday' },
  { dayOfWeek: 5, name: 'Friday' },
  { dayOfWeek: 6, name: 'Saturday' },
  { dayOfWeek: 0, name: 'Sunday' },
];

const TIME_OPTIONS = Array.from({ length: 33 }, (_, i) => {
  const totalMinutes = (6 * 60) + i * 30; // 06:00 to 22:00
  const hh = String(Math.floor(totalMinutes / 60)).padStart(2, '0');
  const mm = String(totalMinutes % 60).padStart(2, '0');
  return `${hh}:${mm}`;
});

function buildDefaultDays(): DaySchedule[] {
  return ORDERED_DAYS.map(({ dayOfWeek, name }) => ({
    dayOfWeek,
    name,
    enabled: false,
    startTime: '08:00',
    endTime: '17:00',
  }));
}

export default function Settings() {
  const [days, setDays] = useState<DaySchedule[]>(buildDefaultDays);
  const [timezone, setTimezone] = useState('Asia/Ho_Chi_Minh');
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(null);

  useEffect(() => {
    async function load() {
      setIsLoading(true);
      try {
        const res = await calendarService.getWorkingHours();
        setTimezone(res.timezone);
        const byDay = new Map(res.workingHours.map((slot) => [slot.dayOfWeek, slot]));
        setDays(
          ORDERED_DAYS.map(({ dayOfWeek, name }) => {
            const slot = byDay.get(dayOfWeek);
            return {
              dayOfWeek,
              name,
              enabled: Boolean(slot),
              startTime: slot?.startTime ?? '08:00',
              endTime: slot?.endTime ?? '17:00',
            };
          })
        );
      } catch (err) {
        const apiErr = err as ApiError;
        setFeedback({ tone: 'error', text: apiErr.message || 'Could not load working hours.' });
      } finally {
        setIsLoading(false);
      }
    }
    void load();
  }, []);

  const toggleDay = (dayOfWeek: number) => {
    setFeedback(null);
    setDays((prev) => prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, enabled: !d.enabled } : d)));
  };

  const updateTime = (dayOfWeek: number, field: 'startTime' | 'endTime', value: string) => {
    setFeedback(null);
    setDays((prev) => prev.map((d) => (d.dayOfWeek === dayOfWeek ? { ...d, [field]: value } : d)));
  };

  const handleSave = async () => {
    setFeedback(null);
    const enabledDays = days.filter((d) => d.enabled);
    for (const d of enabledDays) {
      if (d.startTime >= d.endTime) {
        setFeedback({ tone: 'error', text: `${d.name}: start time (${d.startTime}) must be earlier than end time (${d.endTime}).` });
        return;
      }
    }

    setIsSaving(true);
    try {
      await calendarService.updateWorkingHours(
        enabledDays.map(({ dayOfWeek, startTime, endTime }) => ({ dayOfWeek, startTime, endTime }))
      );
      setFeedback({ tone: 'success', text: 'Working hours saved. Auto-Schedule and Calendar now use these windows.' });
    } catch (err) {
      const apiErr = err as ApiError;
      setFeedback({ tone: 'error', text: apiErr.message || 'Failed to save working hours.' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto h-full pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div>
          <h2 className="text-2xl font-semibold text-gray-900">Working hours & availability</h2>
          <p className="text-gray-500 mt-1">Configure when Tempo is allowed to schedule your work sessions.</p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={isSaving || isLoading}
          className="inline-flex items-center gap-2 bg-primary-500 hover:bg-primary-600 disabled:opacity-60 text-white px-5 py-2.5 rounded-lg text-sm font-medium transition-colors shadow-sm"
        >
          {isSaving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
          {isSaving ? 'Saving…' : 'Save changes'}
        </button>
      </div>

      {feedback && (
        <div
          role="status"
          className={cn(
            'mb-6 flex items-center gap-2.5 rounded-xl border px-4 py-3 text-sm',
            feedback.tone === 'success'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : 'border-red-200 bg-red-50 text-red-800'
          )}
        >
          {feedback.tone === 'success' ? (
            <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertTriangle className="h-4 w-4 shrink-0 text-red-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-6 flex flex-wrap items-center justify-between gap-4">
            <div>
              <h3 className="text-sm font-semibold text-gray-900">Account Timezone</h3>
              <p className="text-xs text-gray-500 mt-0.5">Used by the scheduling engine to interpret your weekly working hours.</p>
            </div>
            <div className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-gray-200 bg-gray-50 text-sm font-medium text-gray-800">
              <Globe className="w-4 h-4 text-gray-500" />
              <span>{timezone}</span>
            </div>
          </div>

          <div className="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="p-6 border-b border-gray-100">
              <h3 className="text-sm font-semibold text-gray-900">Weekly working hours</h3>
              <p className="text-xs text-gray-500 mt-0.5">Toggle each weekday and pick your available hours (24-hour local time).</p>
            </div>

            {isLoading ? (
              <div className="p-8 text-center text-sm text-gray-500">
                <Loader2 className="mr-2 inline h-4 w-4 animate-spin" />
                Loading working hours…
              </div>
            ) : (
              <div className="divide-y divide-gray-100">
                {days.map((day) => (
                  <div key={day.dayOfWeek} className="p-4 px-6 flex flex-wrap items-center justify-between gap-4 hover:bg-gray-50/50 transition-colors">
                    <div className="flex items-center gap-4 w-40">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={day.enabled}
                        aria-label={`Toggle ${day.name}`}
                        onClick={() => toggleDay(day.dayOfWeek)}
                        className={cn(
                          'relative inline-flex h-5 w-9 flex-shrink-0 cursor-pointer rounded-full border-2 border-transparent transition-colors duration-200 ease-in-out focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500',
                          day.enabled ? 'bg-primary-500' : 'bg-gray-200'
                        )}
                      >
                        <span
                          className={cn(
                            'pointer-events-none inline-block h-4 w-4 transform rounded-full bg-white shadow ring-0 transition duration-200 ease-in-out',
                            day.enabled ? 'translate-x-4' : 'translate-x-0'
                          )}
                        />
                      </button>
                      <span className={cn('text-sm font-medium', day.enabled ? 'text-gray-900' : 'text-gray-400')}>
                        {day.name}
                      </span>
                    </div>

                    {day.enabled ? (
                      <div className="flex items-center gap-3">
                        <select
                          aria-label={`${day.name} start time`}
                          value={day.startTime}
                          onChange={(e) => updateTime(day.dayOfWeek, 'startTime', e.target.value)}
                          className="border border-gray-200 rounded-lg text-sm px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 w-28"
                        >
                          {TIME_OPTIONS.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                        <span className="text-gray-400 text-sm">to</span>
                        <select
                          aria-label={`${day.name} end time`}
                          value={day.endTime}
                          onChange={(e) => updateTime(day.dayOfWeek, 'endTime', e.target.value)}
                          className="border border-gray-200 rounded-lg text-sm px-3 py-2 bg-white focus:outline-none focus:ring-2 focus:ring-primary-500 w-28"
                        >
                          {TIME_OPTIONS.map((t) => (
                            <option key={t} value={t}>{t}</option>
                          ))}
                        </select>
                      </div>
                    ) : (
                      <div className="flex items-center justify-start flex-1 ml-4 text-sm text-gray-400 font-medium">
                        Unavailable
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="space-y-6">
          <div className="bg-white rounded-xl border border-gray-200 shadow-sm p-5">
            <h3 className="text-sm font-semibold text-gray-900 mb-2">Scheduling defaults</h3>
            <p className="text-xs text-gray-500 mb-4 leading-relaxed">
              Current Phase 1 engine parameters configured on the backend:
            </p>
            <dl className="space-y-3 text-sm">
              <div className="flex items-center justify-between">
                <dt className="text-gray-600">Session duration</dt>
                <dd className="font-medium text-gray-900">30 – 120 min</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-gray-600">Event safety buffer</dt>
                <dd className="font-medium text-gray-900">15 min</dd>
              </div>
              <div className="flex items-center justify-between">
                <dt className="text-gray-600">Planning horizon</dt>
                <dd className="font-medium text-gray-900">14 days</dd>
              </div>
            </dl>
          </div>

          <div className="bg-blue-50/70 rounded-xl border border-blue-100 p-5">
            <div className="flex items-start gap-2.5">
              <Info className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <div className="text-xs text-blue-900 leading-relaxed">
                <p className="font-semibold mb-1">Tip: Blocking time off</p>
                <p>
                  To block a specific meeting or day off right now, add a fixed event directly on the <strong>Calendar</strong> page — the scheduler automatically avoids all fixed events with a 15-minute buffer.
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
