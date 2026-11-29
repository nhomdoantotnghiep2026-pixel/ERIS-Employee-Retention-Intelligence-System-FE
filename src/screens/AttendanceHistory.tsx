import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Ellipsis, LockKeyhole, Plus } from 'lucide-react';
import { Dialog, DropdownMenu } from 'radix-ui';
import { AppShell } from '../components/AppShell';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { useLanguage } from '../context/LanguageContext';
import { useAutoDismissState } from '../hooks/useAutoDismissState';
import {
  createAttendanceHoliday, deleteAttendanceHoliday, getApiErrorMessage,
  listAttendanceHolidays, updateAttendanceHoliday, type AttendanceHoliday,
} from '../services/api';
import AttendanceWorkspace from './AttendanceWorkspace';

const pageSize = 10;
const initialFilters = { from: '', to: '', status: 'ACTIVE' };
const emptyHoliday = { name: '', start_date: '', end_date: '', description: '' };
const dateInputClass = 'relative pr-10 [&::-webkit-calendar-picker-indicator]:absolute [&::-webkit-calendar-picker-indicator]:right-3 [&::-webkit-calendar-picker-indicator]:cursor-pointer';
const vnDate = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
});
const displayDate = (date: string) => date.split('-').reverse().join('/');
function addDays(date: string, days: number) {
  const time = Date.parse(date);
  return Number.isFinite(time) ? new Date(time + days * 86_400_000).toISOString().split('T')[0] : undefined;
}
const menuItem = 'cursor-pointer rounded-md px-3 py-2 text-sm outline-none focus:bg-slate-100';

function HolidayManagement() {
  const { t, language } = useLanguage();
  const [filters, setFilters] = useState(initialFilters);
  const [query, setQuery] = useState({ ...initialFilters, offset: 0 });
  const [reload, setReload] = useState(0);
  const [holidays, setHolidays] = useState<AttendanceHoliday[]>([]);
  const [loadError, setLoadError] = useState('');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useAutoDismissState();
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [dialog, setDialog] = useState<{ mode: 'edit' | 'delete'; holiday: AttendanceHoliday } | { mode: 'create' } | null>(null);
  const [form, setForm] = useState(emptyHoliday);
  const addButton = useRef<HTMLButtonElement>(null);
  const actionButton = useRef<string | null>(null);
  const today = vnDate.format(new Date());
  const firstAllowed = addDays(today, 1);
  const rows = holidays.slice(0, pageSize);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setLoadError('');
    void listAttendanceHolidays(controller.signal, { ...query, limit: pageSize + 1 })
      .then(({ data }) => {
        if (controller.signal.aborted) return;
        if (!data.length && query.offset > 0) {
          setQuery(current => ({ ...current, offset: Math.max(0, current.offset - pageSize) }));
        } else {
          setHolidays(data);
        }
      })
      .catch(cause => {
        if (!controller.signal.aborted) setLoadError(getApiErrorMessage(cause, 'Không tải được ngày lễ.'));
      })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [query, reload]);

  function openForm(holiday?: AttendanceHoliday) {
    actionButton.current = holiday ? `holiday-actions-${holiday.id}` : null;
    setError('');
    setForm(holiday ? {
      name: holiday.name, start_date: holiday.start_date, end_date: holiday.end_date,
      description: holiday.description ?? '',
    } : emptyHoliday);
    setDialog(holiday ? { mode: 'edit', holiday } : { mode: 'create' });
  }

  async function submitHoliday(event: FormEvent) {
    event.preventDefault();
    if (saving || !dialog) return;
    setError('');
    setNotice('');
    setSaving(true);
    try {
      if (dialog.mode === 'delete') {
        await deleteAttendanceHoliday(dialog.holiday.id);
        setNotice('Đã xóa ngày lễ.');
      } else {
        const input = { ...form, name: form.name.trim(), description: form.description.trim() || null };
        if (dialog.mode === 'edit') await updateAttendanceHoliday(dialog.holiday.id, input);
        else await createAttendanceHoliday(input);
        setNotice('Đã lưu ngày lễ.');
      }
      setDialog(null);
      setReload(value => value + 1);
    } catch (cause) {
      setError(getApiErrorMessage(cause, dialog.mode === 'delete' ? 'Không xóa được ngày lễ.' : 'Không lưu được ngày lễ.'));
    } finally {
      setSaving(false);
    }
  }

  function applyFilters(event: FormEvent) {
    event.preventDefault();
    setQuery({ ...filters, offset: 0 });
  }

  const deleting = dialog?.mode === 'delete';
  return <AppShell breadcrumb={['Workforce', 'Holidays']}>
    <header className="mb-5 flex flex-wrap items-center justify-between gap-4">
      <div>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900">{t('Holidays')}</h1>
        <p className="mt-1.5 text-sm text-slate-600">{t('Manage company holidays.')}</p>
      </div>
      <Button ref={addButton} type="button" className="h-10 bg-orange-700 px-4 text-white hover:bg-orange-800" onClick={() => openForm()}>
        <Plus aria-hidden="true" />{t('Thêm ngày lễ')}
      </Button>
    </header>
    {notice && <p role="status" className="mb-4 rounded-md bg-emerald-50 p-3 text-sm text-emerald-800">{t(notice)}</p>}
    <section aria-labelledby="holiday-list-title" className="min-w-0 rounded-xl border border-slate-200 bg-white p-4 sm:p-6">
      <h2 id="holiday-list-title" className="text-lg font-semibold text-slate-900">{t('Danh sách ngày lễ')}</h2>
      <form onSubmit={applyFilters} className="mt-5 grid items-end gap-3 sm:grid-cols-2 lg:grid-cols-[1fr_1fr_1fr_auto]">
        <label className="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
          {t('From date')}
          <Input type="date" className={dateInputClass} max={filters.to || undefined} value={filters.from} onChange={event => setFilters({ ...filters, from: event.target.value })} />
        </label>
        <label className="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">
          {t('To date')}
          <Input type="date" className={dateInputClass} min={filters.from || undefined} value={filters.to} onChange={event => setFilters({ ...filters, to: event.target.value })} />
        </label>
        <label className="grid gap-1.5 text-sm font-medium text-slate-700">
          {t('Status')}
          <select className="h-10 w-full rounded-md border border-slate-300 bg-white px-3 outline-none focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-100"
            value={filters.status} onChange={event => setFilters({ ...filters, status: event.target.value })}>
            <option value="ALL">{t('All')}</option>
            <option value="ACTIVE">{t('Đang áp dụng')}</option>
            <option value="INACTIVE">{t('Ngừng áp dụng')}</option>
          </select>
        </label>
        <Button type="submit" variant="outline" className="h-10 border-orange-300 px-6 text-orange-800 hover:bg-orange-50">{t('Filter')}</Button>
      </form>
      <div className="mt-5 overflow-x-auto rounded-md border border-slate-200" aria-busy={loading}>
        <table className="w-full min-w-[640px] text-left text-sm" aria-label={t('Danh sách ngày lễ')}>
          <thead className="bg-slate-50 text-slate-900">
            <tr>
              {['Tên ngày lễ', 'Ngày bắt đầu', 'Ngày kết thúc', 'Status', 'Actions'].map(label =>
                <th key={label} scope="col" className="px-4 py-3 font-semibold">{t(label)}</th>
              )}
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200 text-slate-700">
            {(loading || loadError || !rows.length) ? <tr><td colSpan={5} className="px-4 py-8 text-center">
              {loading ? <p role="status">{t('Đang tải ngày lễ...')}</p> : loadError ? <>
                <p role="alert" className="mb-3 text-red-700">{t(loadError)}</p>
                <Button type="button" variant="outline" onClick={() => setReload(value => value + 1)}>{t('Tải lại')}</Button>
              </> : t('Chưa có ngày lễ.')}
            </td></tr> : rows.map(day => {
              const active = day.status === 'ACTIVE';
              const attendanceReference = day.references?.attendance;
              const leaveReference = day.references?.leave;
              const lockedBy = attendanceReference && leaveReference ? 'Đã dùng trong chấm công và nghỉ phép'
                : attendanceReference ? 'Đã dùng trong chấm công' : leaveReference ? 'Đã dùng trong nghỉ phép' : '';
              const editable = active && day.start_date > today && !lockedBy;
              return <tr key={day.id} className="border-t border-slate-200">
                <th scope="row" className="max-w-xs break-words px-4 py-3 text-slate-900">
                  {day.name}
                  {day.description && <p className="mt-1 text-xs font-normal text-slate-600">{day.description}</p>}
                  {day.warnings?.length ? <p className="mt-1 text-xs font-normal text-amber-800">{t('Có giờ làm vào ngày lễ. HR cần kiểm tra.')}</p> : null}
                </th>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums"><time dateTime={day.start_date}>{displayDate(day.start_date)}</time></td>
                <td className="whitespace-nowrap px-4 py-3 tabular-nums"><time dateTime={day.end_date}>{displayDate(day.end_date)}</time></td>
                <td className="px-4 py-3"><span className={`inline-flex whitespace-nowrap rounded-md px-2 py-1 text-xs font-semibold ${active ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-100 text-slate-700'}`}>
                  {t(active ? 'Đang áp dụng' : 'Ngừng áp dụng')}
                </span></td>
                <td className="px-4 py-2">
                  {editable ? <DropdownMenu.Root>
                    <DropdownMenu.Trigger asChild>
                      <Button id={`holiday-actions-${day.id}`} type="button" variant="ghost" size="icon" aria-label={`${t('Actions')} · ${day.name}`}><Ellipsis className="rotate-90" aria-hidden="true" /></Button>
                    </DropdownMenu.Trigger>
                    <DropdownMenu.Portal>
                      <DropdownMenu.Content align="end" sideOffset={4} className="z-[80] min-w-32 rounded-md border border-slate-200 bg-white p-1 shadow-md motion-safe:animate-in motion-safe:fade-in-0 duration-150">
                        <DropdownMenu.Item className={menuItem} onSelect={() => openForm(day)}>{t('Chỉnh sửa')}</DropdownMenu.Item>
                        <DropdownMenu.Item className={`${menuItem} text-red-700`} onSelect={() => {
                          actionButton.current = `holiday-actions-${day.id}`;
                          setError('');
                          setDialog({ mode: 'delete', holiday: day });
                        }}>{t('Xóa')}</DropdownMenu.Item>
                      </DropdownMenu.Content>
                    </DropdownMenu.Portal>
                  </DropdownMenu.Root> : <span className="inline-flex items-center gap-2 text-xs text-slate-600">
                    <LockKeyhole size={15} className="shrink-0" aria-label={lockedBy ? undefined : t('Không thể sửa hoặc xóa')} aria-hidden={lockedBy ? true : undefined} />
                    {lockedBy && t(lockedBy)}
                  </span>}
                </td>
              </tr>;
            })}
          </tbody>
        </table>
      </div>
      {!loading && !loadError && rows.length > 0 && <div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600">
        <span>{language === 'vi' ? `Hiển thị ${query.offset + 1}–${query.offset + rows.length}` : `Showing ${query.offset + 1}–${query.offset + rows.length}`}</span>
        {(query.offset > 0 || holidays.length > pageSize) && <div className="flex gap-2">
          <Button type="button" variant="outline" disabled={!query.offset} onClick={() => setQuery({ ...query, offset: query.offset - pageSize })}>{t('Previous')}</Button>
          <Button type="button" variant="outline" disabled={holidays.length <= pageSize} onClick={() => setQuery({ ...query, offset: query.offset + pageSize })}>{t('Next')}</Button>
        </div>}
      </div>}
    </section>
    <p className="mt-4 flex items-center gap-2 text-sm text-slate-600">
      <LockKeyhole size={15} className="shrink-0" aria-hidden="true" />{t('Chỉ có thể sửa hoặc xóa ngày lễ chưa bắt đầu và chưa được dùng trong chấm công hoặc nghỉ phép.')}
    </p>
    <Dialog.Root open={dialog !== null} onOpenChange={open => { if (!open && !saving) setDialog(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-slate-950/40 motion-safe:animate-in motion-safe:fade-in-0 duration-150" />
        <Dialog.Content
          onInteractOutside={event => event.preventDefault()}
          onCloseAutoFocus={event => {
            event.preventDefault();
            const trigger = actionButton.current && document.getElementById(actionButton.current);
            (trigger || addButton.current)?.focus();
          }}
          className="fixed top-1/2 left-1/2 z-[91] max-h-[calc(100dvh-2rem)] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-auto rounded-xl border border-slate-200 bg-white p-5 shadow-xl sm:p-6 motion-safe:animate-in motion-safe:fade-in-0 duration-150">
          <Dialog.Title className="text-lg font-semibold text-slate-900">
            {t(deleting ? 'Xóa ngày lễ' : dialog?.mode === 'edit' ? 'Chỉnh sửa ngày lễ' : 'Thêm ngày lễ')}
          </Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-slate-600">
            {deleting ? t('Xóa ngày lễ này? Ngày lễ sẽ không còn được áp dụng.') : t('Nếu nghỉ một ngày, hãy chọn ngày bắt đầu và kết thúc giống nhau.')}
          </Dialog.Description>
          <form onSubmit={submitHoliday} className="mt-4">
            {deleting ? <p className="font-medium break-words text-slate-900">{dialog.holiday.name}</p> :
              <fieldset disabled={saving} className="grid gap-3 sm:grid-cols-2">
                <label className="grid gap-1.5 text-sm font-medium text-slate-700 sm:col-span-2">{t('Tên ngày lễ')}
                  <Input required maxLength={150} value={form.name} onChange={event => setForm({ ...form, name: event.target.value })} />
                </label>
                <label className="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">{t('Ngày bắt đầu')}
                  <Input required type="date" className={dateInputClass} min={firstAllowed} value={form.start_date} onChange={event => setForm({ ...form, start_date: event.target.value })} />
                </label>
                <label className="grid min-w-0 gap-1.5 text-sm font-medium text-slate-700">{t('Ngày kết thúc')}
                  <Input required type="date" className={dateInputClass} min={form.start_date || firstAllowed}
                    max={addDays(form.start_date, 365)}
                    value={form.end_date} onChange={event => setForm({ ...form, end_date: event.target.value })} />
                </label>
                <label className="grid gap-1.5 text-sm font-medium text-slate-700 sm:col-span-2">{t('Description')}
                  <textarea rows={3} maxLength={4000} value={form.description} onChange={event => setForm({ ...form, description: event.target.value })}
                    className="rounded-md border border-slate-300 p-2 outline-none focus-visible:border-blue-500 focus-visible:ring-2 focus-visible:ring-blue-100" />
                </label>
              </fieldset>}
            {error && <p role="alert" className="mt-3 rounded-md bg-red-50 p-3 text-sm text-red-800">{t(error)}</p>}
            <div className="mt-5 flex justify-end gap-2">
              <Dialog.Close asChild><Button type="button" variant="outline" disabled={saving}>{t('Hủy')}</Button></Dialog.Close>
              <Button type="submit" disabled={saving || (!deleting && !form.name.trim())}
                className={deleting ? 'bg-red-700 text-white hover:bg-red-800' : 'bg-orange-700 text-white hover:bg-orange-800'}>
                {t(deleting ? 'Xóa' : dialog?.mode === 'edit' ? 'Lưu thay đổi' : 'Lưu ngày lễ')}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </AppShell>;
}

export default function AttendanceHistory({ holidaysPage = false }: { holidaysPage?: boolean }) {
  return holidaysPage ? <HolidayManagement /> : <AttendanceWorkspace />;
}
