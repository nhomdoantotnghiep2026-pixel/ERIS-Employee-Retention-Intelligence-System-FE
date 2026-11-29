import { useEffect, useState } from 'react';
import { Dialog } from 'radix-ui';
import { CalendarDays, Clock3, LoaderCircle, RefreshCw, X } from 'lucide-react';
import { Button } from './ui';
import { useLanguage } from '../context/LanguageContext';
import { attendanceMessage, type ImportedAttendance } from '../services/attendance';
import { displayTime } from './AttendanceDetail';
import { loadEmployeeAttendanceExceptions } from '../utils/attendanceExceptions';

export interface AttendanceReviewEmployee { employeeId:string; employeeCode:string; fullName:string }
export default function AttendanceReviewDrawer({employee,from,to,onClose,trigger}: {
  employee:AttendanceReviewEmployee; from:string; to:string; onClose:()=>void; trigger:HTMLButtonElement|null;
}) {
  const {language}=useLanguage();const tr=(vi:string,en:string)=>language==='vi'?vi:en;
  const [rows,setRows]=useState<ImportedAttendance[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[retry,setRetry]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();setLoading(true);setError('');setRows([]);
    void loadEmployeeAttendanceExceptions(employee.employeeId,from,to,controller.signal)
      .then(data=>{if(!controller.signal.aborted)setRows(data);})
      .catch(cause=>{if(!controller.signal.aborted)setError(attendanceMessage(cause,tr('Không tải được chi tiết chấm công.','Could not load attendance details.')));})
      .finally(()=>{if(!controller.signal.aborted)setLoading(false);});
    return ()=>controller.abort();
  },[employee.employeeId,from,to,retry,language]);
  const formatDate=(date:string)=>date.split('-').reverse().join('/');
  const late=rows.reduce((sum,row)=>sum+(Number(row.late_mins)||0),0),early=rows.reduce((sum,row)=>sum+(Number(row.early_mins)||0),0);
  return <Dialog.Root open onOpenChange={open=>{if(!open)onClose();}}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-[80] bg-slate-950/40 data-[state=open]:animate-in data-[state=open]:fade-in duration-200 motion-reduce:animate-none"/>
    <Dialog.Content onCloseAutoFocus={event=>{event.preventDefault();trigger?.focus();}} className="fixed inset-y-0 right-0 z-[81] flex w-full max-w-2xl flex-col border-l border-slate-200 bg-white shadow-2xl outline-none data-[state=open]:animate-in data-[state=open]:slide-in-from-right duration-200 motion-reduce:animate-none">
      <header className="flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 p-5">
        <div className="min-w-0"><Dialog.Title className="text-lg font-semibold text-slate-950">{tr('Chi tiết đi muộn / về sớm','Late arrival / early-leave details')}</Dialog.Title>
          <p className="mt-2 break-words text-sm font-semibold text-slate-900">{employee.fullName} <span className="font-normal text-slate-600">· {employee.employeeCode}</span></p>
          <Dialog.Description className="mt-1 text-sm text-slate-600">{tr('Kỳ chấm công','Attendance period')}: {formatDate(from)} – {formatDate(to)}</Dialog.Description></div>
        <Dialog.Close asChild><Button type="button" variant="secondary" aria-label={tr('Đóng chi tiết','Close details')} className="size-11 shrink-0 p-0"><X size={20}/></Button></Dialog.Close>
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto p-4 sm:p-5">
        {loading?<p role="status" className="flex items-center gap-2 py-8 text-sm text-slate-600"><LoaderCircle size={18} className="animate-spin"/>{tr('Đang tải dữ liệu chấm công…','Loading attendance records…')}</p>
          :error?<div role="alert" className="rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"><p>{error}</p><Button type="button" variant="secondary" className="mt-3" onClick={()=>setRetry(n=>n+1)}><RefreshCw size={15}/>{tr('Thử lại','Retry')}</Button></div>
          :<><div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-200 bg-slate-50 p-3 text-sm"><div><p className="text-xs text-slate-600">{tr('Ngày phát sinh','Affected days')}</p><p className="mt-1 font-semibold text-slate-950">{new Set(rows.map(r=>r.work_date)).size}</p></div><div><p className="text-xs text-slate-600">{tr('Tổng đi muộn','Total late')}</p><p className="mt-1 font-semibold text-amber-800">{late} {tr('phút','min')}</p></div><div><p className="text-xs text-slate-600">{tr('Tổng về sớm','Total early leave')}</p><p className="mt-1 font-semibold text-amber-800">{early} {tr('phút','min')}</p></div></div>
          <p className="my-3 text-xs leading-5 text-slate-600">{tr('Chỉ hiển thị bản ghi chấm công còn hiệu lực, có đi muộn hoặc về sớm. Số phút lấy từ dữ liệu đã lưu trong hệ thống.','Only active attendance records with late arrivals or early departures are shown. Minutes come from the stored attendance records.')}</p>
          {!rows.length?<p className="rounded-xl border border-dashed border-slate-300 p-6 text-center text-sm text-slate-600">{tr('Không còn bản ghi đi muộn/về sớm trong kỳ này. Dữ liệu có thể đã được cập nhật hoặc hủy.','No late or early-leave records remain in this period. Records may have been updated or cancelled.')}</p>
            :<ol className="space-y-3">{rows.map(row=><li key={row.id} className="rounded-xl border border-slate-200 p-4"><h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950"><CalendarDays size={16}/>{formatDate(row.work_date)}</h3>
              <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm"><div><dt className="text-xs text-slate-600">{tr('Giờ vào','Check-in')}</dt><dd className="mt-1 font-medium text-slate-900">{displayTime(row.check_in)}</dd></div><div><dt className="text-xs text-slate-600">{tr('Giờ ra','Check-out')}</dt><dd className="mt-1 font-medium text-slate-900">{displayTime(row.check_out)}</dd></div><div><dt className="text-xs text-slate-600">{tr('Đi muộn','Late arrival')}</dt><dd className="mt-1 font-semibold text-amber-800">{Number(row.late_mins)||0} {tr('phút','min')}</dd></div><div><dt className="text-xs text-slate-600">{tr('Về sớm','Early leave')}</dt><dd className="mt-1 font-semibold text-amber-800">{Number(row.early_mins)||0} {tr('phút','min')}</dd></div></dl>
              {row.scheduled_shift&&<p className="mt-3 flex flex-wrap items-center gap-1.5 border-t border-slate-100 pt-3 text-xs text-slate-600"><Clock3 size={14}/>{tr('Ca đối chiếu','Reference shift')}: {row.scheduled_shift.shift_type??'—'} · {displayTime(row.scheduled_shift.start_time)}–{displayTime(row.scheduled_shift.end_time)}</p>}
            </li>)}</ol>}</>}
      </div>
      <footer className="flex shrink-0 justify-end border-t border-slate-200 p-4"><Dialog.Close asChild><Button type="button" variant="secondary">{tr('Đóng','Close')}</Button></Dialog.Close></footer>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
