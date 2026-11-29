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
function attendanceReviewGroup(row: AttendanceEventRow) {
  if (row.record_status !== "ACTIVE") return null;
  if (row.attendance_status === "ABSENT") return "ABSENT";

  const late = row.late_mins > 0;
  const early = row.early_mins > 0;
  if (late && early) return "LATE_EARLY";
  if (late) return "LATE";
  if (early) return "EARLY";
  return null;
}

export function matchesEvent(row: AttendanceEventRow, filter: EventFilter) {
  if (filter === "ALL") return true;
  if (row.record_status !== "ACTIVE") return false;
  if (filter === "OVERTIME") return row.overtime_minutes > 0;
  if (filter === "ON_TIME") return Boolean(row.check_in && row.check_out && !row.late_mins && !row.early_mins);
  return attendanceReviewGroup(row) === filter;
}

export function needsAttendanceReview(row: AttendanceEventRow) {
  return attendanceReviewGroup(row) !== null;
}
