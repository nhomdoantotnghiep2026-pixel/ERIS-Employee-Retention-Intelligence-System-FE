type AttendanceEventRow = {
  record_status: string;
  attendance_status?: string | null;
  late_mins: number;
  early_mins: number;
  overtime_minutes: number;
  check_in?: string | null;
  check_out?: string | null;
};
export const eventFilters = ["ALL", "LATE", "EARLY", "LATE_EARLY", "OVERTIME", "ON_TIME", "ABSENT"] as const;
export type EventFilter = typeof eventFilters[number];
export function matchesEvent(row: AttendanceEventRow, filter: EventFilter) {
  if (filter === "ALL") return true;
  if (row.record_status !== "ACTIVE") return false;
  if (filter === "ABSENT") return row.attendance_status === "ABSENT";
  if (filter === "LATE_EARLY") return row.late_mins > 0 && row.early_mins > 0;
  if (filter === "LATE") return row.late_mins > 0;
  if (filter === "EARLY") return row.early_mins > 0;
  if (filter === "OVERTIME") return row.overtime_minutes > 0;
  return Boolean(row.check_in && row.check_out && !row.late_mins && !row.early_mins);
}
// Count records, not the number of exceptions on a record.
export function needsAttendanceReview(row: AttendanceEventRow) {
  return row.record_status === "ACTIVE" &&
    (row.late_mins > 0 || row.early_mins > 0 || row.attendance_status === "ABSENT");
}
