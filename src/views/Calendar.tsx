import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import FullCalendar from '@fullcalendar/react';
import dayGridPlugin from '@fullcalendar/daygrid';
import timeGridPlugin from '@fullcalendar/timegrid';
import interactionPlugin from '@fullcalendar/interaction';
import type {
  BusinessHoursInput,
  DatesSetArg,
  EventClickArg,
  EventContentArg,
  EventInput,
  EventMountArg,
  FormatterInput,
} from '@fullcalendar/core';
import {
  CalendarPlus,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CircleDashed,
  Loader2,
  Lock,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import type { CalendarEvent, ISODateString, WorkSession } from '../types/domain';
import { PLANNED_PROGRESS, SESSION_STATUS_LABEL, isSessionStatus } from '../types/sessionProgress';
import type { SessionProgress, SessionStatus } from '../types/sessionProgress';
import type { CalendarTimeZone } from '../lib/sessionTime';
import { calendarService } from '../services/calendarService';
import { workSessionService } from '../services/workSessionService';
import { schedulerService } from '../services/schedulerService';
import type { ApiError } from '../services/apiClient';
import SessionDetailModal from '../components/SessionDetailModal';
import CalendarEventPopup from '../components/CalendarEventPopup';
import { cn } from '../lib/cn';
import '../styles/calendar.css';

const VIEW_OPTIONS = [
  { type: 'timeGridWeek', label: 'Week', unit: 'week' },
  { type: 'timeGridDay', label: 'Day', unit: 'day' },
  { type: 'dayGridMonth', label: 'Month', unit: 'month' },
] as const;

type ViewType = (typeof VIEW_OPTIONS)[number]['type'];

function isViewType(value: string): value is ViewType {
  return VIEW_OPTIONS.some((option) => option.type === value);
}

interface Notice {
  tone: 'success' | 'warning' | 'error';
  text: string;
}

const NOTICE_CLASS: Record<Notice['tone'], string> = {
  success: 'text-success-700',
  warning: 'text-warning-700',
  error: 'text-danger-600',
};

const NOTICE_VISIBLE_MS = 8000;

type FormatterFn = Extract<FormatterInput, (...args: never[]) => string>;
type FormatterArg = Parameters<FormatterFn>[0];

const SHORT_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'] as const;
const LONG_WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'] as const;

type Clock = FormatterArg['date'];

function formatClock(time: Pick<Clock, 'hour' | 'minute'>, alwaysMinutes: boolean, withMeridiem: boolean): string {
  const hour12 = time.hour % 12 === 0 ? 12 : time.hour % 12;
  const minutes = time.minute === 0 && !alwaysMinutes ? '' : `:${String(time.minute).padStart(2, '0')}`;
  return `${hour12}${minutes}${withMeridiem ? (time.hour < 12 ? ' AM' : ' PM') : ''}`;
}

const formatSlotLabel: FormatterFn = (arg) => formatClock(arg.date, false, true);

const formatEventTime: FormatterFn = (arg) => {
  if (!arg.end) return formatClock(arg.start, true, true);
  const sameHalfOfDay = (arg.start.hour < 12) === (arg.end.hour < 12);
  return `${formatClock(arg.start, true, !sameHalfOfDay)}–${formatClock(arg.end, true, true)}`;
};

interface TempoEventProps {
  kind: 'session' | 'event';
  isLocked: boolean;
  recordId: string | null;
  status: SessionStatus;
}

function readEventProps(extended: Readonly<Record<string, unknown>>): TempoEventProps {
  return {
    kind: extended.kind === 'session' ? 'session' : 'event',
    isLocked: extended.isLocked === true,
    recordId: typeof extended.recordId === 'string' ? extended.recordId : null,
    status: isSessionStatus(extended.status) ? extended.status : 'PLANNED',
  };
}

const STATUS_CLASS: Record<SessionStatus, string | null> = {
  PLANNED: null,
  COMPLETED: 'tempo-event--completed',
  PARTIAL: 'tempo-event--partial',
  MISSED: 'tempo-event--missed',
};

function toEventInputs(
  sessions: readonly WorkSession[],
  events: readonly CalendarEvent[],
  progressById: Readonly<Record<string, SessionProgress>>
): EventInput[] {
  const sessionInputs = sessions.map((session): EventInput => {
    const status = progressById[session.id]?.status ?? PLANNED_PROGRESS.status;
    const statusClass = STATUS_CLASS[status];
    return {
      id: `session-${session.id}`,
      title: session.taskTitle,
      start: session.startAt,
      end: session.endAt,
      classNames: [
        'tempo-event--session',
        ...(session.isLocked ? ['tempo-event--locked'] : []),
        ...(statusClass ? [statusClass] : []),
      ],
      extendedProps: { kind: 'session', isLocked: session.isLocked, recordId: session.id, status, taskId: session.taskId },
    };
  });

  const eventInputs = events.map(
    (event): EventInput => ({
      id: `event-${event.id}`,
      title: event.title,
      start: event.startAt,
      end: event.endAt,
      classNames: ['tempo-event--event'],
      extendedProps: { kind: 'event', isLocked: false, recordId: event.id, status: 'PLANNED' },
    })
  );

  return [...eventInputs, ...sessionInputs];
}

function LockIcon() {
  return <Lock className="w-3 h-3 flex-shrink-0" role="img" aria-label="Locked" />;
}

function StatusIcon({ status }: { status: SessionStatus }) {
  const label = SESSION_STATUS_LABEL[status];
  switch (status) {
    case 'COMPLETED':
      return <CheckCircle2 className="w-3 h-3 flex-shrink-0" role="img" aria-label={label} />;
    case 'PARTIAL':
      return <CircleDashed className="w-3 h-3 flex-shrink-0" role="img" aria-label={label} />;
    case 'MISSED':
      return <XCircle className="w-3 h-3 flex-shrink-0" role="img" aria-label={label} />;
    case 'PLANNED':
      return null;
  }
}

function renderEventContent(arg: EventContentArg) {
  const { isLocked, status } = readEventProps(arg.event.extendedProps);
  const titleClass = status === 'MISSED' ? 'line-through' : '';

  if (arg.view.type === 'dayGridMonth') {
    return (
      <div className="flex items-center gap-1 min-w-0 px-1.5 text-xs">
        {isLocked && <LockIcon />}
        <StatusIcon status={status} />
        {arg.timeText && <span className="opacity-70 flex-shrink-0">{arg.timeText}</span>}
        <span className={`font-medium truncate ${titleClass}`}>{arg.event.title}</span>
      </div>
    );
  }

  return (
    <div className="px-1.5 py-0.5 leading-tight overflow-hidden">
      <div className="flex items-center gap-1 text-xs font-semibold">
        {isLocked && <LockIcon />}
        <StatusIcon status={status} />
        <span className={`truncate ${titleClass}`}>{arg.event.title}</span>
      </div>
      {arg.timeText && <div className="text-[11px] opacity-80 truncate">{arg.timeText}</div>}
    </div>
  );
}

function tagSessionElement(arg: EventMountArg) {
  const { kind, recordId } = readEventProps(arg.event.extendedProps);
  if (kind === 'session' && recordId) arg.el.dataset.sessionId = recordId;
}

function withoutKey<T>(record: Readonly<Record<string, T>>, key: string): Record<string, T> {
  return Object.fromEntries(Object.entries(record).filter(([entryKey]) => entryKey !== key));
}

function toLocalDateTimeInput(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export interface CalendarProps {
  initialDate?: ISODateString | null;
  now?: ISODateString | null;
  timeZone?: CalendarTimeZone;
}

type Selection = { kind: 'session'; id: string } | { kind: 'event'; id: string } | null;

export default function Calendar({
  initialDate = null,
  now = null,
  timeZone = 'local',
}: CalendarProps) {
  const calendarRef = useRef<FullCalendar>(null);
  const regionRef = useRef<HTMLDivElement>(null);
  const [title, setTitle] = useState('');
  const [viewType, setViewType] = useState<ViewType>('timeGridWeek');

  const [sessions, setSessions] = useState<WorkSession[]>([]);
  const [events, setEvents] = useState<CalendarEvent[]>([]);
  const [businessHours, setBusinessHours] = useState<BusinessHoursInput>(false);
  const [isLoading, setIsLoading] = useState(true);
  const [progressById, setProgressById] = useState<Record<string, SessionProgress>>({});
  const [selection, setSelection] = useState<Selection>(null);
  const [isRescheduling, setIsRescheduling] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  // Add fixed event modal state
  const [isAddEventOpen, setIsAddEventOpen] = useState(false);
  const [eventTitle, setEventTitle] = useState('');
  const [eventStart, setEventStart] = useState(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    d.setHours(d.getHours() + 1);
    return toLocalDateTimeInput(d);
  });
  const [eventEnd, setEventEnd] = useState(() => {
    const d = new Date();
    d.setMinutes(0, 0, 0);
    d.setHours(d.getHours() + 2);
    return toLocalDateTimeInput(d);
  });
  const [eventError, setEventError] = useState('');
  const [isSavingEvent, setIsSavingEvent] = useState(false);

  const loadCalendarData = useCallback(async () => {
    setIsLoading(true);
    try {
      const [fetchedSessions, fetchedEvents, whRes] = await Promise.all([
        workSessionService.getSessions(),
        calendarService.getEvents(),
        calendarService.getWorkingHours(),
      ]);
      setSessions(fetchedSessions);
      setEvents(fetchedEvents);

      const initialProgress: Record<string, SessionProgress> = {};
      for (const s of fetchedSessions) {
        if (s.status && s.status !== 'PLANNED') {
          initialProgress[s.id] = { status: s.status, actualMinutes: null };
        }
      }
      setProgressById(initialProgress);

      if (whRes.workingHours.length > 0) {
        setBusinessHours(
          whRes.workingHours.map((slot) => ({
            daysOfWeek: [slot.dayOfWeek],
            startTime: slot.startTime,
            endTime: slot.endTime,
          }))
        );
      } else {
        setBusinessHours(false);
      }
    } catch (err) {
      const apiErr = err as ApiError;
      setNotice({ tone: 'error', text: apiErr.message || 'Could not load calendar data from backend.' });
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCalendarData();
  }, [loadCalendarData]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), NOTICE_VISIBLE_MS);
    return () => clearTimeout(timer);
  }, [notice]);

  const formatWeekHeader: FormatterFn = useCallback(
    (arg) => {
      const idx = timeZone === 'local' ? arg.date.marker.getDay() : arg.date.marker.getUTCDay();
      return `${SHORT_WEEKDAYS[idx]} ${arg.date.day}`;
    },
    [timeZone]
  );

  const formatDayHeader: FormatterFn = useCallback(
    (arg) => {
      const idx = timeZone === 'local' ? arg.date.marker.getDay() : arg.date.marker.getUTCDay();
      return `${LONG_WEEKDAYS[idx]} ${arg.date.day}`;
    },
    [timeZone]
  );

  const isFixed = (session: WorkSession) => session.isLocked || progressById[session.id] !== undefined;
  const freeSessions = sessions.filter((session) => !isFixed(session));
  const lockedCount = sessions.filter((session) => session.isLocked).length;
  const statusText = `${sessions.length} Total Session${sessions.length === 1 ? '' : 's'} (${lockedCount} Locked)`;

  const eventInputs = useMemo(() => toEventInputs(sessions, events, progressById), [sessions, events, progressById]);
  const currentUnit = VIEW_OPTIONS.find((option) => option.type === viewType)?.unit ?? 'week';

  const selectedSession = selection?.kind === 'session' ? sessions.find((s) => s.id === selection.id) : undefined;
  const selectedEvent = selection?.kind === 'event' ? events.find((e) => e.id === selection.id) : undefined;

  const handleDatesSet = (arg: DatesSetArg) => {
    setTitle(arg.view.title);
    if (isViewType(arg.view.type)) setViewType(arg.view.type);
  };

  const handleEventClick = (arg: EventClickArg) => {
    arg.jsEvent.preventDefault();
    if (isRescheduling) return;
    const { kind, recordId } = readEventProps(arg.event.extendedProps);
    if (!recordId) return;
    setSelection({ kind, id: recordId });
  };

  const handleLockChange = async (sessionId: string, isLocked: boolean) => {
    setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, isLocked } : s)));
    try {
      await workSessionService.setLocked(sessionId, isLocked);
    } catch (err) {
      // Rollback optimistic update on server failure
      setSessions((prev) => prev.map((s) => (s.id === sessionId ? { ...s, isLocked: !isLocked } : s)));
      const apiErr = err as ApiError;
      setNotice({ tone: 'error', text: apiErr.message || 'Could not update session lock state.' });
    }
  };

  const handleProgressSave = (sessionId: string, progress: SessionProgress) =>
    setProgressById((prev) =>
      progress.status === 'PLANNED' ? withoutKey(prev, sessionId) : { ...prev, [sessionId]: progress }
    );

  const handleDeleteSession = (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    setProgressById((prev) => withoutKey(prev, sessionId));
  };

  const closeDialog = () => setSelection(null);

  const handleReschedule = async () => {
    if (isRescheduling) return;
    setIsRescheduling(true);
    setNotice(null);
    try {
      const response = await schedulerService.reschedule({ mode: 'MINIMAL_DISRUPTION' });
      const refreshed = await workSessionService.getSessions();
      setSessions(refreshed);
      const { moved, retained, cancelled } = response.summary;
      setNotice({
        tone: response.warnings.length > 0 ? 'warning' : 'success',
        text: `Rescheduled in ${response.runtimeMs} ms: ${moved} moved · ${retained} kept · ${cancelled} cancelled${response.warnings.length > 0 ? ` · ${response.warnings.length} warning(s)` : ''}`,
      });
    } catch (err) {
      const apiErr = err as ApiError;
      setNotice({ tone: 'error', text: apiErr.message || 'Rescheduling failed.' });
    } finally {
      setIsRescheduling(false);
    }
  };

  const handleAddEventSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setEventError('');
    const startIso = new Date(eventStart).toISOString();
    const endIso = new Date(eventEnd).toISOString();
    if (!eventTitle.trim()) {
      setEventError('Title is required.');
      return;
    }
    if (new Date(endIso).getTime() <= new Date(startIso).getTime()) {
      setEventError('End time must be after start time.');
      return;
    }

    setIsSavingEvent(true);
    try {
      const created = await calendarService.createEvent({
        title: eventTitle.trim(),
        startAt: startIso,
        endAt: endIso,
      });
      setEvents((prev) => [...prev, created]);
      setEventTitle('');
      setIsAddEventOpen(false);
      setNotice({ tone: 'success', text: `Fixed event "${created.title}" added. Click "Reschedule Free Sessions" to adjust around it.` });
    } catch (err) {
      const apiErr = err as ApiError;
      setEventError(apiErr.message || 'Failed to create event.');
    } finally {
      setIsSavingEvent(false);
    }
  };

  const navButton =
    'p-1.5 rounded-lg border border-gray-200 bg-white text-muted-600 hover:bg-gray-50 hover:text-text transition-colors ' +
    'focus:outline-none focus-visible:ring-2 focus-visible:ring-primary-500';

  return (
    <div className="flex flex-col h-full min-h-[600px] bg-white rounded-xl shadow-sm border border-gray-200 overflow-hidden">
      <div className="px-4 py-3 border-b border-gray-200 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <h2 className="text-lg font-semibold text-text min-w-[12rem]" aria-live="polite">
            {title}
          </h2>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => calendarRef.current?.getApi().prev()} aria-label={`Previous ${currentUnit}`} className={navButton}>
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button type="button" onClick={() => calendarRef.current?.getApi().next()} aria-label={`Next ${currentUnit}`} className={navButton}>
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={() => calendarRef.current?.getApi().today()}
            className="px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm font-medium text-muted-600 hover:bg-gray-50 hover:text-text transition-colors"
          >
            Today
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setIsAddEventOpen(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-gray-200 bg-white text-sm font-medium text-gray-700 hover:bg-gray-50 transition-colors"
          >
            <CalendarPlus className="w-4 h-4 text-emerald-600" />
            Add Event
          </button>
          <div role="group" aria-label="Calendar view" className="inline-flex items-center bg-gray-100 p-1 rounded-lg">
            {VIEW_OPTIONS.map((option) => {
              const active = viewType === option.type;
              return (
                <button
                  key={option.type}
                  type="button"
                  aria-pressed={active}
                  onClick={() => calendarRef.current?.getApi().changeView(option.type)}
                  className={cn(
                    'px-3 py-1.5 text-sm font-medium rounded-md transition-colors',
                    active ? 'bg-white text-text shadow-sm' : 'text-muted-500 hover:text-text'
                  )}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      <div className="px-4 py-2.5 border-b border-gray-200 bg-gray-50/60 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 min-w-0">
          <p className="flex items-center gap-2 text-sm font-medium text-text">
            {isLoading ? (
              <Loader2 className="w-4 h-4 animate-spin text-primary-600" />
            ) : (
              <Lock className="w-4 h-4 text-primary-600" aria-hidden="true" />
            )}
            {isLoading ? 'Loading schedule…' : statusText}
          </p>
          <div aria-live="polite" className="min-w-0">
            {notice && <p className={cn('text-xs font-medium', NOTICE_CLASS[notice.tone])}>{notice.text}</p>}
          </div>
        </div>

        <button
          type="button"
          onClick={handleReschedule}
          disabled={isRescheduling || isLoading || freeSessions.length === 0}
          aria-busy={isRescheduling}
          className={cn(
            'inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-violet-600 text-white text-sm font-medium shadow-sm transition-colors',
            'hover:bg-violet-700 disabled:opacity-60 disabled:cursor-not-allowed'
          )}
        >
          {isRescheduling ? <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" /> : <Sparkles className="w-4 h-4" aria-hidden="true" />}
          {isRescheduling ? 'Rescheduling...' : 'Reschedule Free Sessions'}
        </button>
      </div>

      <div
        ref={regionRef}
        role="region"
        aria-label="Calendar"
        aria-busy={isRescheduling}
        tabIndex={-1}
        className={cn('tempo-calendar flex-1 min-h-0 outline-none transition-opacity', isRescheduling && 'pointer-events-none opacity-60')}
      >
        <FullCalendar
          ref={calendarRef}
          plugins={[dayGridPlugin, timeGridPlugin, interactionPlugin]}
          initialView="timeGridWeek"
          initialDate={initialDate ?? undefined}
          now={now ?? undefined}
          timeZone={timeZone}
          headerToolbar={false}
          titleFormat={{ year: 'numeric', month: 'long' }}
          firstDay={1}
          height="100%"
          expandRows
          slotDuration="00:30:00"
          slotMinTime="07:00:00"
          slotMaxTime="22:00:00"
          scrollTime="08:00:00"
          slotLabelFormat={formatSlotLabel}
          eventTimeFormat={formatEventTime}
          nowIndicator
          allDaySlot={false}
          businessHours={businessHours}
          fixedWeekCount={false}
          dayMaxEvents={3}
          navLinks
          views={{
            timeGridWeek: { dayHeaderFormat: formatWeekHeader },
            timeGridDay: { dayHeaderFormat: formatDayHeader },
            dayGridMonth: { dayHeaderFormat: { weekday: 'short' }, eventDisplay: 'block' },
          }}
          events={eventInputs}
          eventContent={renderEventContent}
          eventMinHeight={22}
          eventInteractive
          eventClick={handleEventClick}
          eventDidMount={tagSessionElement}
          datesSet={handleDatesSet}
        />
      </div>

      <div className="px-4 py-2.5 border-t border-gray-200 flex items-center gap-4 text-xs text-muted-500">
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm bg-success-500" aria-hidden="true" /> Event
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-2.5 h-2.5 rounded-sm border border-primary-500 bg-primary-50" aria-hidden="true" /> Work Session
        </span>
        <span className="flex items-center gap-1.5">
          <Lock className="w-3 h-3 text-primary-600" aria-hidden="true" /> Locked
        </span>
      </div>

      {selectedSession && (
        <SessionDetailModal
          session={selectedSession}
          progress={progressById[selectedSession.id] ?? PLANNED_PROGRESS}
          timeZone={timeZone}
          onClose={closeDialog}
          onLockChange={handleLockChange}
          onProgressSave={handleProgressSave}
          onDelete={handleDeleteSession}
          getFallbackFocus={() => regionRef.current}
        />
      )}

      {selectedEvent && (
        <CalendarEventPopup
          event={selectedEvent}
          timeZone={timeZone}
          onClose={closeDialog}
          getFallbackFocus={() => regionRef.current}
        />
      )}

      {isAddEventOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
          role="presentation"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setIsAddEventOpen(false);
          }}
        >
          <form onSubmit={handleAddEventSubmit} className="w-full max-w-md rounded-2xl bg-white shadow-2xl border border-gray-200 overflow-hidden">
            <header className="flex items-center justify-between px-5 py-4 border-b border-gray-100">
              <h3 className="text-base font-semibold text-gray-900">Add Fixed Calendar Event</h3>
              <button type="button" onClick={() => setIsAddEventOpen(false)} aria-label="Close" className="p-1.5 rounded-lg text-gray-400 hover:bg-gray-100">
                <X className="w-5 h-5" />
              </button>
            </header>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">Event title</label>
                <input
                  type="text"
                  required
                  value={eventTitle}
                  onChange={(e) => setEventTitle(e.target.value)}
                  placeholder="e.g., Team meeting or Lecture"
                  className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                />
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">Start</label>
                  <input
                    type="datetime-local"
                    required
                    value={eventStart}
                    onChange={(e) => setEventStart(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-gray-700 mb-1">End</label>
                  <input
                    type="datetime-local"
                    required
                    value={eventEnd}
                    onChange={(e) => setEventEnd(e.target.value)}
                    className="w-full rounded-lg border border-gray-200 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-primary-500"
                  />
                </div>
              </div>
              {eventError && <p role="alert" className="text-sm text-red-600">{eventError}</p>}
            </div>
            <footer className="flex justify-end gap-2 px-5 py-4 border-t border-gray-100 bg-gray-50/50">
              <button type="button" onClick={() => setIsAddEventOpen(false)} className="px-4 py-2 rounded-lg text-sm font-medium text-gray-700 hover:bg-gray-100">
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSavingEvent}
                className="px-4 py-2 rounded-lg bg-primary-500 hover:bg-primary-600 disabled:opacity-60 text-white text-sm font-medium"
              >
                {isSavingEvent ? 'Saving…' : 'Save Event'}
              </button>
            </footer>
          </form>
        </div>
      )}
    </div>
  );
}
