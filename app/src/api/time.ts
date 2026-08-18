// Date/time helpers for appointment UIs (job-4 §Task 6). Pure Intl/Date — no date
// library (D11 reuse). All wire timestamps are UTC ISO strings; these render them
// in the device's local timezone.
import type { AppointmentDto } from './types';

/** Join window opens this long before a scheduled slot's start (job-4 §Q3). */
const JOIN_WINDOW_MS = 10 * 60 * 1000;

/** "Wed, 15 Jul, 09:00" — local date + time for a UTC ISO instant. */
export function formatLocal(iso: string): string {
  return new Date(iso).toLocaleString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/** "09:00" — just the local time part, for slot-picker chips. */
export function formatLocalTime(iso: string): string {
  return new Date(iso).toLocaleTimeString(undefined, {
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Whether the "Join call" button should be enabled right now:
 * - scheduled: from 10 min before `startsAt` until `endsAt`;
 * - instant_video: while the appointment is `booked`.
 * Only `booked` appointments are ever joinable.
 */
export function isWithinJoinWindow(appt: AppointmentDto): boolean {
  if (appt.status !== 'booked') return false;
  if (appt.kind === 'instant_video') return true;
  if (!appt.slot) return false;
  const now = Date.now();
  const opens = new Date(appt.slot.startsAt).getTime() - JOIN_WINDOW_MS;
  const closes = new Date(appt.slot.endsAt).getTime();
  return now >= opens && now <= closes;
}

/**
 * Local-formatted instant at which a scheduled appointment's join window opens,
 * for the "Opens {…}" hint. Null when there is nothing to wait for
 * (instant video, or a slotless appointment).
 */
export function joinOpensAt(appt: AppointmentDto): string | null {
  if (appt.kind === 'instant_video' || !appt.slot) return null;
  const opensMs = new Date(appt.slot.startsAt).getTime() - JOIN_WINDOW_MS;
  return formatLocal(new Date(opensMs).toISOString());
}
