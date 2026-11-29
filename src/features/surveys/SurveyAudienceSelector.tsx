import { useEffect, useRef, useState } from 'react';
import { AlertCircle, ChevronLeft, ChevronRight, LoaderCircle, Search, Users } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext';
import { getApiErrorMessage, listSurveyInvitationCandidates, type ApiDepartment, type SurveyAudienceInput, type SurveyInvitation, type SurveyInvitationCandidate, type SurveyInvitationFilters } from '../../services/api';
import { audienceHas, audienceSize, emptyAudience, selectAllMatching, toggleAudienceEmployee } from './surveyAudience';

interface Props {
  value: SurveyAudienceInput;
  count: number;
  onChange: (value: SurveyAudienceInput, count: number) => void;
  onReadyChange: (ready: boolean) => void;
  departments: ApiDepartment[];
  surveyId?: number;
  disabled?: boolean;
  unavailable?: SurveyInvitation[];
}
const field = 'mt-1.5 h-10 w-full rounded-lg border border-slate-300 bg-white px-2.5 text-sm text-slate-800 outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 disabled:bg-slate-50 disabled:text-slate-500';
const pageSize = 10;

export function SurveyAudienceSelector({ value, count, onChange, onReadyChange, departments, surveyId, disabled = false, unavailable = [] }: Props) {
  const { language } = useLanguage();
  const tr = (vi: string, en: string) => language === 'vi' ? vi : en;
  const [filters, setFilters] = useState<SurveyInvitationFilters>(() => value.mode === 'ALL' ? value.filters ?? {} : {});
  const [search, setSearch] = useState(filters.search ?? '');
  const [offset, setOffset] = useState(0);
  const [data, setData] = useState<{ items: SurveyInvitationCandidate[]; total: number } | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const bulk = useRef<HTMLInputElement>(null);
  const latest = useRef({ value, count, onChange });
  latest.current = { value, count, onChange };
  const allSelected = value.mode === 'ALL';
  const blocked = unavailable.filter(item => value.mode === 'SELECTED' && value.employeeIds.includes(item.employeeId));
  const searching = !allSelected && search.trim() !== (filters.search ?? '');
  const busy = loading || searching;
  const ready = count > 0 && !busy && !error && blocked.length === 0;
  useEffect(() => { onReadyChange(Boolean(ready)); }, [ready, onReadyChange]);
  useEffect(() => {
    if (bulk.current) bulk.current.indeterminate = count > 0 && !(value.mode === 'ALL' && !(value.excludedEmployeeIds?.length));
  }, [count, value]);
  useEffect(() => {
    if (allSelected) return;
    const timer = setTimeout(() => {
      const next = search.trim();
      setFilters(current => current.search === (next || undefined) ? current : { ...current, search: next || undefined });
      setOffset(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [search, allSelected]);
  useEffect(() => {
    const controller = new AbortController();
    setLoading(true); setError('');
    void listSurveyInvitationCandidates({ ...filters, limit: pageSize, offset }, surveyId, controller.signal)
      .then(({ data: result }) => {
        if (controller.signal.aborted) return;
        setData(result);
        if (offset > 0 && offset >= result.total) setOffset(Math.max(0, Math.floor((result.total - 1) / pageSize) * pageSize));
        const current = latest.current;
        if (current.value.mode === 'ALL') {
          const nextCount = audienceSize(current.value, result.total);
          if (nextCount !== current.count) current.onChange(current.value, nextCount);
        }
      })
      .catch(cause => {
        if (!controller.signal.aborted) {
          setData(null);
          setError(getApiErrorMessage(cause, tr('Không thể tải danh sách nhân sự. Vui lòng thử lại.', 'Could not load employees. Please try again.')));
        }
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, offset, retry, surveyId, language]);
  const changeFilter = (changes: Partial<SurveyInvitationFilters>) => { setLoading(true); setFilters(current => ({ ...current, ...changes })); setOffset(0); };
  const toggle = (id: number) => {
    const next = toggleAudienceEmployee(value, id);
    onChange(next, audienceSize(next, data?.total ?? 0));
  };
  return <section aria-label={tr('Chọn người nhận khảo sát', 'Select survey recipients')} className="rounded-xl border border-slate-200 bg-white p-3 shadow-sm sm:col-span-2">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h3 className="flex items-center gap-2 text-sm font-semibold text-slate-950"><Users size={17} className="text-orange-600" />{tr('Phạm vi khảo sát', 'Survey audience')}</h3>
      <span aria-live="polite" className="rounded-full bg-orange-50 px-2.5 py-1 text-xs font-semibold text-orange-800">{tr(`Đã chọn ${count} người`, `${count} selected`)}</span>
    </div>
    <p className="mt-1 text-xs leading-5 text-slate-600">{tr('Chọn nhân viên sẽ nhận lời mời sau khi phát hành khảo sát.', 'Choose who will be invited when the survey is published.')}</p>
    <label className="mt-3 block text-xs font-medium text-slate-700">{tr('Tìm nhân viên', 'Search employees')}
      <span className="relative block"><Search size={14} className="pointer-events-none absolute left-2.5 top-4 text-slate-400" /><input type="search" value={search} onChange={event => setSearch(event.target.value)} disabled={disabled || allSelected} placeholder={tr('Tên, mã nhân viên hoặc email', 'Name, employee code or email')} className={field + ' pl-8'} /></span>
    </label>
    <div className="mt-2 grid grid-cols-1 gap-2 min-[400px]:grid-cols-2">
      <label className="text-xs font-medium text-slate-700">{tr('Phòng ban', 'Department')}
        <select value={filters.departmentId ?? ''} onChange={event => changeFilter({ departmentId: event.target.value ? Number(event.target.value) : undefined })} disabled={disabled || allSelected} className={field}>
          <option value="">{tr('Tất cả phòng ban', 'All departments')}</option>{departments.filter(d => d.status !== 'INACTIVE').map(d => <option key={d.id} value={d.id}>{d.name}</option>)}
        </select>
      </label>
      <label className="text-xs font-medium text-slate-700">{tr('Hình thức làm việc', 'Employment type')}
        <select value={filters.employmentType ?? ''} onChange={event => changeFilter({ employmentType: event.target.value as SurveyInvitationFilters['employmentType'] || undefined })} disabled={disabled || allSelected} className={field}>
          <option value="">{tr('Tất cả hình thức', 'All types')}</option><option value="FULL_TIME">{tr('Toàn thời gian', 'Full time')}</option><option value="PART_TIME">{tr('Bán thời gian', 'Part time')}</option><option value="CONTRACT">{tr('Hợp đồng', 'Contract')}</option>
        </select>
      </label>
    </div>
    {allSelected && <p className="mt-2 text-xs leading-5 text-slate-600">{tr('Đang chọn tất cả trong phạm vi này. Bỏ chọn tất cả để thay đổi bộ lọc.', 'All matching employees are selected. Clear the selection to change filters.')}</p>}
    <div className="mt-3 flex items-start justify-between gap-2 border-y border-slate-100 py-2.5">
      <label className="flex min-h-8 cursor-pointer items-center gap-2 text-xs font-semibold text-slate-800">
        <input ref={bulk} type="checkbox" className="size-4 shrink-0 accent-orange-600" checked={allSelected && !(value.excludedEmployeeIds?.length)} disabled={disabled || busy || Boolean(error) || !data?.total} onChange={() => { const next = allSelected && !value.excludedEmployeeIds?.length ? emptyAudience() : selectAllMatching(filters); onChange(next, audienceSize(next, data?.total ?? 0)); }} />
        {tr(`Chọn tất cả ${data?.total ?? 0} kết quả lọc`, `Select all ${data?.total ?? 0} matching employees`)}
      </label>
      {count > 0 && <button type="button" disabled={disabled || busy} className="min-h-8 shrink-0 rounded-md px-1 text-xs font-semibold text-slate-600 underline-offset-2 hover:underline disabled:opacity-50" onClick={() => onChange(emptyAudience(), 0)}>{tr('Bỏ chọn', 'Clear')}</button>}
    </div>
    {blocked.length > 0 && <div role="alert" className="mt-2 rounded-lg bg-amber-50 p-2 text-xs leading-5 text-amber-900"><p>{tr('Một số người đã chọn không còn đủ điều kiện:', 'Some selected employees are no longer eligible:')} {blocked.map(x => x.fullName).join(', ')}.</p><button type="button" disabled={disabled} className="mt-1 min-h-8 font-semibold underline" onClick={() => { const remove = new Set(blocked.map(x => x.employeeId)); const next: SurveyAudienceInput = { mode: 'SELECTED', employeeIds: value.mode === 'SELECTED' ? value.employeeIds.filter(id => !remove.has(id)) : [] }; onChange(next, next.employeeIds.length); }}>{tr('Bỏ những người không đủ điều kiện', 'Remove unavailable employees')}</button></div>}
    {error ? <div role="alert" className="mt-3 rounded-lg bg-rose-50 p-3 text-xs text-rose-800"><p className="flex gap-2"><AlertCircle size={15} className="shrink-0" />{error}</p><button type="button" className="mt-2 min-h-8 font-semibold underline" onClick={() => setRetry(current => current + 1)}>{tr('Thử lại', 'Retry')}</button></div>
      : loading ? <p role="status" className="flex items-center gap-2 py-5 text-xs text-slate-600"><LoaderCircle size={15} className="animate-spin" />{tr('Đang tải nhân sự…', 'Loading employees…')}</p>
      : !data?.items.length ? <p className="py-5 text-xs text-slate-600">{tr('Không có nhân sự đủ điều kiện khớp bộ lọc.', 'No eligible employees match these filters.')}</p>
      : <ul className="max-h-64 divide-y divide-slate-100 overflow-y-auto" aria-label={tr('Danh sách nhân viên', 'Employee list')}>
        {data.items.map(employee => <li key={employee.employeeId}><label className="flex cursor-pointer items-start gap-2.5 rounded-lg px-1 py-2.5 hover:bg-orange-50/50">
          <input type="checkbox" className="mt-1 size-4 shrink-0 accent-orange-600" checked={audienceHas(value, employee.employeeId)} disabled={disabled || busy} onChange={() => toggle(employee.employeeId)} aria-label={`${employee.employeeCode} · ${employee.fullName}`} />
          <span className="min-w-0"><span className="block text-sm font-medium text-slate-900">{employee.fullName}</span><span className="mt-0.5 block text-xs text-slate-600">{employee.employeeCode} · {employee.departmentName || '—'}</span><span className="block break-all text-xs text-slate-500">{employee.email}</span></span>
        </label></li>)}
      </ul>}
    {data && <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-xs text-slate-600"><span>{data.total ? `${offset + 1}–${Math.min(offset + pageSize, data.total)} / ${data.total}` : '0 / 0'}</span><div className="flex gap-1"><button type="button" aria-label={tr('Trang nhân sự trước', 'Previous employee page')} className="flex size-8 items-center justify-center rounded-full border border-slate-200 disabled:opacity-40" disabled={disabled || busy || offset === 0} onClick={() => setOffset(current => Math.max(0, current - pageSize))}><ChevronLeft size={15} /></button><button type="button" aria-label={tr('Trang nhân sự sau', 'Next employee page')} className="flex size-8 items-center justify-center rounded-full border border-slate-200 disabled:opacity-40" disabled={disabled || busy || offset + pageSize >= data.total} onClick={() => setOffset(current => current + pageSize)}><ChevronRight size={15} /></button></div></div>}
    <p className="mt-2 text-xs leading-5 text-slate-500">{tr('Chỉ hiện hồ sơ và tài khoản nhân viên đang hoạt động. Lựa chọn từng người được giữ khi đổi bộ lọc hoặc chuyển trang.', 'Only active employee profiles with active accounts are listed. Individual selections persist across filters and pages.')}</p>
  </section>;
}
