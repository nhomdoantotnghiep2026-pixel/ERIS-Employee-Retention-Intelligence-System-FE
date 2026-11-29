import { useState, type FormEvent } from 'react';
import { Dialog } from 'radix-ui';
import { X } from 'lucide-react';
import { Button } from './ui';
import { useLanguage } from '../context/LanguageContext';
import { updateWorkSchedule, getApiErrorMessage, type WorkSchedule, type WorkScheduleInput } from '../services/api';
import { validScheduleDefinition } from '../utils/scheduleTimeline';

const control = 'mt-1.5 h-11 w-full rounded-md border border-slate-300 bg-white px-3 text-sm text-slate-800 outline-none focus:border-orange-500 focus:ring-2 focus:ring-orange-100';
const week = ['Monday','Tuesday','Wednesday','Thursday','Friday','Saturday','Sunday'];
export default function ScheduleImportSettings({schedule,onClose,onSaved}: {schedule:WorkSchedule;onClose:()=>void;onSaved:()=>void}) {
  const {language}=useLanguage();
  const tr=(vi:string,en:string)=>language==='vi'?vi:en;
  // Copy only supported fields; never forward response metadata/import-policy defaults.
  const [form,setForm]=useState<WorkScheduleInput>(()=>({name:schedule.name,shift_type:schedule.shift_type,
    start_time:schedule.start_time,end_time:schedule.end_time,break_start:schedule.break_start,break_end:schedule.break_end,
    working_days:[...schedule.working_days],status:schedule.status}));
  const [busy,setBusy]=useState(false),[error,setError]=useState('');
  function set<K extends keyof WorkScheduleInput>(key:K,value:WorkScheduleInput[K]){setForm(current=>({...current,[key]:value}));setError('');}
  const timeField=(key:'start_time'|'end_time'|'break_start'|'break_end',label:string)=><label className="text-sm font-semibold text-slate-700">{label}<input required type="time" step="any" className={control} value={form[key]??''} onChange={e=>set(key,e.target.value)}/></label>;
  async function submit(event:FormEvent){
    event.preventDefault();if(busy)return;
    const code=(form.shift_type??'').normalize('NFKC').trim().toUpperCase();
    if(!form.name.trim()||Array.from(form.name.trim()).length>150){setError(tr('Tên lịch phải từ 1–150 ký tự.','Schedule name must contain 1–150 characters.'));return;}
    if(!/^[A-Z0-9][A-Z0-9_-]{0,49}$/.test(code)){setError(tr('Mã ca gồm 1–50 chữ, số, dấu gạch dưới hoặc gạch ngang.','Shift code must contain 1–50 letters, digits, underscores or hyphens.'));return;}
    if(!validScheduleDefinition(form.start_time,form.end_time,form.break_start,form.break_end)){setError(tr('Giờ bắt đầu phải trước giờ kết thúc trong cùng ngày. Giờ nghỉ phải nằm hoàn toàn trong ca và bắt đầu nghỉ trước kết thúc nghỉ.','Start must precede end on the same day. Break times must be strictly within the shift.'));return;}
    if(!form.working_days.length){setError(tr('Chọn ít nhất một ngày làm việc.','Select at least one working day.'));return;}
    setBusy(true);setError('');
    try{await updateWorkSchedule(schedule.id,{...form,name:form.name.trim(),shift_type:code});onSaved();}
    catch(e){setError(getApiErrorMessage(e,tr('Không thể cập nhật lịch làm việc.','Could not update work schedule.')));}
    finally{setBusy(false);}
  }
  return <Dialog.Root open onOpenChange={open=>{if(!open&&!busy)onClose();}}><Dialog.Portal>
    <Dialog.Overlay className="fixed inset-0 z-[70] bg-slate-950/40 data-[state=open]:animate-in data-[state=open]:fade-in duration-200 motion-reduce:animate-none"/>
    <Dialog.Content onInteractOutside={e=>e.preventDefault()} onEscapeKeyDown={e=>{if(busy)e.preventDefault();}} className="fixed left-1/2 top-1/2 z-[71] max-h-[90dvh] w-[calc(100%_-_2rem)] max-w-2xl -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl outline-none sm:p-6 data-[state=open]:animate-in data-[state=open]:fade-in duration-200 motion-reduce:animate-none">
      <div className="flex items-start justify-between gap-3"><div><Dialog.Title className="text-lg font-semibold text-slate-950">{tr('Sửa lịch làm việc','Edit work schedule')}</Dialog.Title><Dialog.Description className="mt-1 text-sm leading-5 text-slate-600">{tr('Cập nhật thông tin ca để đối chiếu file chấm công mới. Bản ghi chấm công đã lưu không được tính lại.','Update the shift used to validate new attendance imports. Saved attendance is not recalculated.')}</Dialog.Description></div><Dialog.Close asChild><button type="button" disabled={busy} aria-label={tr('Đóng','Close')} className="flex size-11 shrink-0 items-center justify-center rounded-md hover:bg-slate-100 focus-visible:outline-2 focus-visible:outline-orange-500 disabled:opacity-50"><X size={20}/></button></Dialog.Close></div>
      <form onSubmit={submit} className="mt-5"><fieldset disabled={busy} className="space-y-4">
        {error&&<p role="alert" className="rounded-md bg-rose-50 p-3 text-sm text-rose-800">{error}</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-sm font-semibold text-slate-700">{tr('Tên lịch','Schedule name')}<input autoFocus required maxLength={150} className={control} value={form.name} onChange={e=>set('name',e.target.value)}/></label>
          <label className="text-sm font-semibold text-slate-700">{tr('Mã ca','Shift code')}<input required maxLength={50} className={control} value={form.shift_type??''} onChange={e=>set('shift_type',e.target.value)}/><span className="mt-1 block text-xs font-normal text-slate-600">{tr('Duy nhất, không phân biệt chữ hoa/thường.','Unique, case-insensitive.')}</span></label>
          {timeField('start_time',tr('Giờ bắt đầu','Start time'))}{timeField('end_time',tr('Giờ kết thúc','End time'))}
        </div>
        <label className="flex min-h-11 items-center gap-2 text-sm font-semibold text-slate-700"><input type="checkbox" className="size-4 accent-orange-600" checked={form.break_start!==null} onChange={e=>{setForm(current=>({...current,break_start:e.target.checked?'12:00':null,break_end:e.target.checked?'13:00':null}));setError('');}}/>{tr('Có giờ nghỉ giữa ca','Include a break')}</label>
        {form.break_start!==null&&<div className="grid gap-4 sm:grid-cols-2">{timeField('break_start',tr('Bắt đầu nghỉ','Break starts'))}{timeField('break_end',tr('Kết thúc nghỉ','Break ends'))}</div>}
        <fieldset><legend className="text-sm font-semibold text-slate-700">{tr('Ngày làm việc','Working days')}</legend><div className="mt-2 flex flex-wrap gap-2">{week.map((name,i)=><label key={name} className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-slate-200 px-2.5 text-sm text-slate-700"><input type="checkbox" className="size-4 accent-orange-600" checked={form.working_days.includes(i+1)} onChange={e=>set('working_days',e.target.checked?[...form.working_days,i+1].sort((a,b)=>a-b):form.working_days.filter(d=>d!==i+1))}/>{tr(i===6?'CN':`T${i+2}`,name.slice(0,3))}</label>)}</div></fieldset>
        <label className="block text-sm font-semibold text-slate-700">{tr('Trạng thái','Status')}<select className={control} value={form.status} onChange={e=>set('status',e.target.value as WorkScheduleInput['status'])}><option value="ACTIVE">{tr('Hoạt động','Active')}</option><option value="INACTIVE">{tr('Ngừng hoạt động','Inactive')}</option></select></label>
        <div className="flex justify-end gap-2 border-t border-slate-100 pt-4"><Button type="button" variant="secondary" onClick={onClose}>{tr('Hủy','Cancel')}</Button><Button type="submit" disabled={busy}>{busy?tr('Đang lưu…','Saving…'):tr('Lưu thay đổi','Save changes')}</Button></div>
      </fieldset></form>
    </Dialog.Content>
  </Dialog.Portal></Dialog.Root>;
}
