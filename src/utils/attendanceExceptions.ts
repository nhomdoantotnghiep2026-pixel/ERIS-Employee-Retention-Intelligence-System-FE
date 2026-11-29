import { fetchAttendance, type ImportedAttendance } from '../services/attendance';

export function attendanceExceptions(rows: ImportedAttendance[], employeeId: string, from: string, to: string) {
  return rows.filter(row => String(row.employee_id) === String(employeeId) && row.record_status === 'ACTIVE'
    && row.work_date >= from && row.work_date <= to && (Number(row.late_mins) > 0 || Number(row.early_mins) > 0))
    .sort((a,b) => b.work_date.localeCompare(a.work_date) || String(b.id).localeCompare(String(a.id), undefined, {numeric:true}));
}
export async function loadEmployeeAttendanceExceptions(employeeId: string, from: string, to: string, signal: AbortSignal) {
  const records: ImportedAttendance[] = [];
  let offset=0;
  for (;;) {
    signal.throwIfAborted();
    const response=await fetchAttendance({employee_id:employeeId,from,to,record_status:'ACTIVE',limit:200,offset},false,signal);
    records.push(...response.data);
    if (!response.data.length || response.data.length < (response.limit || 200)) break;
    offset += response.data.length;
  }
  return attendanceExceptions([...new Map(records.map(row=>[String(row.id),row])).values()],employeeId,from,to);
}
