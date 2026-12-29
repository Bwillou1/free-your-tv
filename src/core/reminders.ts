const REMINDERS_KEY = 'fytv_epg_reminders_v1';
const LEAD_TIME_MS = 2 * 60 * 1000;

export interface ProgrammeReminder {
  id: string;
  channelId: string;
  channelName: string;
  title: string;
  startMs: number;
  notified?: boolean;
}

type ReminderCallback = (reminder: ProgrammeReminder) => void;

let timer: ReturnType<typeof setInterval> | null = null;

export function loadReminders(): ProgrammeReminder[] {
  try {
    const raw = localStorage.getItem(REMINDERS_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const now = Date.now();
    return parsed.filter(
      (item): item is ProgrammeReminder =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as ProgrammeReminder).startMs === 'number' &&
        (item as ProgrammeReminder).startMs > now - 5 * 60 * 1000
    );
  } catch {
    return [];
  }
}

function saveReminders(items: ProgrammeReminder[]): void {
  try {
    localStorage.setItem(REMINDERS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota issues.
  }
}

export function addReminder(reminder: Omit<ProgrammeReminder, 'id' | 'notified'>): ProgrammeReminder {
  const id = `${reminder.channelId}:${reminder.startMs}`;
  const existing = loadReminders().filter((item) => item.id !== id);
  const created: ProgrammeReminder = { ...reminder, id, notified: false };
  saveReminders([...existing, created]);
  return created;
}

export function removeReminder(id: string): void {
  saveReminders(loadReminders().filter((item) => item.id !== id));
}

export function startReminderWatcher(onTrigger: ReminderCallback): void {
  if (timer) return;
  timer = setInterval(() => {
    const now = Date.now();
    const list = loadReminders();
    let changed = false;
    for (const item of list) {
      if (!item.notified && item.startMs - now <= LEAD_TIME_MS && item.startMs > now - 60_000) {
        item.notified = true;
        changed = true;
        onTrigger(item);
      }
    }
    if (changed) saveReminders(list);
  }, 15_000);
}

export function stopReminderWatcher(): void {
  if (!timer) return;
  clearInterval(timer);
  timer = null;
}
