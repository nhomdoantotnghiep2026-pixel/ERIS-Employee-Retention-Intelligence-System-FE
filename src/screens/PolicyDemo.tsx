import { useLanguage } from '../context/LanguageContext';
import { useAutoDismissState } from '../hooks/useAutoDismissState';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { Dialog } from 'radix-ui';
import { Plus, ScrollText, Search, X } from 'lucide-react';
import { Button as IconButton } from '../components/ui/button';
import { SelectControl } from '../components/ui/select-control';
import { AppShell } from '../components/AppShell';
import { Button, Card, Pagination, SectionHeader } from '../components/ui';
import { SurveyKpiCard } from '../features/surveys/SurveyKpiCard';
import { ApiError, createRetentionPolicy, deleteRetentionPolicy, getApiErrorMessage, getRetentionPolicy, listRetentionPolicies, type RetentionPolicy, type RetentionPolicyInput } from '../services/api';

type PolicyOrder = 'newest' | 'oldest' | 'name';
const pageSize = 25;

function searchKey(value: string) {
  return value.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/đ/g, 'd');
}

const emptyPolicy: RetentionPolicyInput = { code: '', name: '', description: '' };
const fieldClass = 'mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-orange-600';

export default function PolicyDemo() {
  const { t, language } = useLanguage();
  const tr = (vi: string, en: string) => language === 'vi' ? vi : en;
  const [policies, setPolicies] = useState<RetentionPolicy[]>([]);
  const [loaded, setLoaded] = useState(false);
  const [catalogueUnavailable, setCatalogueUnavailable] = useState(false);
  const [search, setSearch] = useState('');
  const [order, setOrder] = useState<PolicyOrder>('newest');
  const [page, setPage] = useState(1);
  const [policy, setPolicy] = useState<RetentionPolicy | null>(null);
  const detailTrigger = useRef<HTMLButtonElement | null>(null);
  const detailTitle = useRef<HTMLHeadingElement | null>(null);
  const [error, setError] = useAutoDismissState();
  const [reload, setReload] = useState(0);
  const [policyAction, setPolicyAction] = useState<'create' | RetentionPolicy | null>(null);
  const [draft, setDraft] = useState(emptyPolicy);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [policyError, setPolicyError] = useState('');
  const [policyNotice, setPolicyNotice] = useAutoDismissState();

  function openPolicyAction(action: 'create' | RetentionPolicy | null) {
    setPolicyError('');
    if (action === 'create') setDraft(emptyPolicy);
    setPolicyAction(action);
  }

  async function submitPolicy(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!policyAction || policyBusy) return;

    const input = { ...draft, code: draft.code.trim().toUpperCase(), name: draft.name.trim(), description: draft.description.trim() };
    if (policyAction === 'create') {
      if (!/^[A-Z0-9][A-Z0-9_-]{0,99}$/.test(input.code)) {
        setPolicyError(tr('Mã phải bắt đầu bằng chữ Latin hoặc số và có tối đa 100 ký tự. Chỉ dùng chữ Latin, số, dấu gạch ngang hoặc gạch dưới.', 'Use up to 100 Latin letters, digits, hyphens or underscores. Start with a letter or digit.'));
        return;
      }
      if (!input.name || Array.from(input.name.normalize('NFC')).length > 150 || !input.description || Array.from(input.description.normalize('NFC')).length > 10000) {
        setPolicyError(tr('Tên cần 1–150 ký tự và nội dung cần 1–10.000 ký tự.', 'Name must have 1–150 characters and content must have 1–10,000 characters.'));
        return;
      }
    }

    setPolicyBusy(true);
    setPolicyError('');
    try {
      if (policyAction === 'create') {
        await createRetentionPolicy(input);
        setPolicyNotice(tr('Đã tạo chính sách.', 'Policy created.'));
      } else {
        await deleteRetentionPolicy(policyAction.id);
        setPolicy(current => current?.id === policyAction.id ? null : current);
        setPolicyNotice(tr('Đã xóa chính sách.', 'Policy deleted.'));
      }
      setPolicyAction(null);
      setReload(value => value + 1);
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) {
        setPolicyError(policyAction === 'create'
          ? tr('Mã chính sách đã tồn tại. Hãy dùng mã khác.', 'This policy code already exists. Choose another code.')
          : tr('Chính sách đã được dùng trong đề xuất và không thể xóa.', 'This policy is referenced by a recommendation and cannot be deleted.'));
      } else {
        setPolicyError(getApiErrorMessage(cause, tr('Không thể lưu thao tác. Vui lòng thử lại.', 'The action could not be saved. Try again.')));
      }
    } finally {
      setPolicyBusy(false);
    }
  }
  useEffect(() => {
    let active = true;
    setError('');
    setCatalogueUnavailable(false);
    void listRetentionPolicies().then(({ data }) => {
      if (!active) return;
      setPolicies(data);
      setLoaded(true);
    }).catch(cause => {
      if (!active) return;
      setCatalogueUnavailable(true);
      setError(getApiErrorMessage(cause, 'Không tải được danh mục chính sách.'));
    });
    return () => { active = false; };
  }, [reload, setError]);

  const title = tr('Chính sách giữ chân', 'Retention policies');
  const locale = language === 'vi' ? 'vi-VN' : 'en-US';
  const count = new Intl.NumberFormat(locale);
  const dateFormat = new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'Asia/Ho_Chi_Minh' });
  const query = searchKey(search.trim());
  const filtersChanged = Boolean(query || order !== 'newest');
  const visible = policies
    .filter(item => !query || searchKey(item.name).includes(query) || searchKey(item.code).includes(query))
    .sort((first, second) => {
      if (order === 'name') return first.name.localeCompare(second.name, locale) || first.code.localeCompare(second.code, locale);
      const firstDate = Date.parse(first.createdAt ?? '');
      const secondDate = Date.parse(second.createdAt ?? '');
      if (!Number.isFinite(firstDate) && Number.isFinite(secondDate)) return 1;
      if (Number.isFinite(firstDate) && !Number.isFinite(secondDate)) return -1;
      const byDate = (firstDate - secondDate) || String(first.id).localeCompare(String(second.id), locale, { numeric: true });
      return order === 'newest' ? -byDate : byDate;
    });
  const pageCount = Math.max(1, Math.ceil(visible.length / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageRows = visible.slice((currentPage - 1) * pageSize, currentPage * pageSize);
  useEffect(() => { setPage(current => Math.min(current, pageCount)); }, [pageCount]);

  const metricValue = (value: number) => loaded ? count.format(value) : '—';

  return <AppShell breadcrumb={['Retention', title]}>
    <SectionHeader title={title} description={tr('Tạo, tra cứu và quản lý danh mục chính sách.', 'Create, find and manage retention policies.')}>
      <Button type="button" onClick={() => openPolicyAction('create')}><Plus size={16} aria-hidden="true" />{tr('Tạo chính sách', 'Create policy')}</Button>
    </SectionHeader>
    <div className="mb-6 sm:max-w-xs">
      <SurveyKpiCard label={tr('Tổng chính sách', 'Total policies')} value={metricValue(policies.length)} note={tr('Toàn bộ danh mục', 'Entire catalogue')} icon={<ScrollText size={19} aria-hidden="true" />} tone="blue" />
    </div>
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-red-700">{t(error)}</p>}
    <section aria-label={tr('Danh mục chính sách', 'Policy catalogue')}>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-xl font-bold text-slate-950">{tr('Danh mục chính sách', 'Policy catalogue')}</h2>
          <p className="mt-1 text-sm text-slate-600">{tr('Tìm, xem chi tiết và quản lý các chính sách đã tạo.', 'Find, review and manage existing policies.')}</p>
        </div>
        {loaded && <p role="status" className="text-sm font-medium text-slate-700">{count.format(visible.length)} / {count.format(policies.length)} {tr('chính sách', 'policies')}</p>}
      </div>
      <Card className="mb-4 p-4">
        <div className="flex flex-col gap-3 sm:flex-row">
          <div className="relative min-w-0 flex-1">
            <Search size={17} aria-hidden="true" className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" />
            <input type="search" value={search} onChange={event => { setSearch(event.target.value); setPage(1); }}
              aria-label={tr('Tìm theo tên hoặc mã chính sách', 'Search by policy name or code')}
              placeholder={tr('Tìm theo tên hoặc mã chính sách…', 'Search by policy name or code…')}
              className="h-11 w-full rounded-md border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 focus-visible:outline-2 focus-visible:outline-orange-600" />
          </div>
          <SelectControl aria-label={tr('Sắp xếp chính sách', 'Sort policies')} className="w-full sm:w-44" value={order} onChange={event => { setOrder(event.target.value as PolicyOrder); setPage(1); }}>
            <option value="newest">{tr('Mới nhất', 'Newest')}</option>
            <option value="oldest">{tr('Cũ nhất', 'Oldest')}</option>
            <option value="name">{tr('Tên A–Z', 'Name A–Z')}</option>
          </SelectControl>
          {filtersChanged && <Button type="button" variant="secondary" onClick={() => { setSearch(''); setOrder('newest'); setPage(1); }}>{tr('Đặt lại', 'Reset')}</Button>}
        </div>
      </Card>
      <Card className="overflow-hidden">
        {policyNotice && <p role="status" className="px-5 py-3 text-sm text-emerald-800">{policyNotice}</p>}
        <div className="overflow-x-auto">
          <table aria-label={tr('Danh mục chính sách', 'Policy catalogue')} className="w-full min-w-[580px] text-left text-sm">
            <thead className="bg-slate-100/80 text-xs font-semibold uppercase tracking-wider text-slate-700">
              <tr>
                <th scope="col" className="px-5 py-4">{tr('Chính sách', 'Policy')}</th>
                <th scope="col" className="px-5 py-4">{tr('Mã chính sách', 'Policy code')}</th>
                <th scope="col" className="whitespace-nowrap px-5 py-4">{tr('Ngày tạo', 'Created on')}</th>
                <th scope="col" className="px-5 py-4">{tr('Thao tác', 'Actions')}</th>
              </tr>
            </thead>
            <tbody>
              {pageRows.map(item => <tr key={item.id} className="even:bg-slate-50 hover:bg-orange-50/40">
                <th scope="row" className="px-5 py-4 font-semibold text-slate-900">
                  <span className="flex items-center gap-3">
                    <span aria-hidden="true" className="grid size-9 shrink-0 place-items-center rounded-full bg-orange-100 text-orange-800"><ScrollText size={16} /></span>
                    <span className="break-words">{item.name}</span>
                  </span>
                </th>
                <td className="px-5 py-4"><span className="break-all rounded-md bg-sky-50 px-2 py-1 text-xs font-semibold text-sky-800">{item.code}</span></td>
                <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                  {item.createdAt && Number.isFinite(Date.parse(item.createdAt))
                    ? <time dateTime={item.createdAt}>{dateFormat.format(new Date(item.createdAt))}</time>
                    : '—'}
                </td>
                <td className="px-5 py-4">
                  <div className="flex flex-wrap gap-2">
                    <Button type="button" size="sm" variant="secondary" onClick={event => {
                      detailTrigger.current = event.currentTarget;
                      void getRetentionPolicy(item.id)
                        .then(result => setPolicy(result.data))
                        .catch(cause => setError(getApiErrorMessage(cause, tr('Không tải được chi tiết chính sách.', 'Could not load policy details.'))));
                    }}>{tr('Xem chi tiết', 'View details')}</Button>
                    <Button type="button" size="sm" variant="secondary" className="text-red-700" onClick={() => openPolicyAction(item)}>{tr('Xóa', 'Delete')}</Button>
                  </div>
                </td>
              </tr>)}
              {!visible.length && <tr><td colSpan={4} className="px-5 py-8 text-center text-sm text-slate-600">
                {!loaded
                  ? catalogueUnavailable ? tr('Danh mục chưa tải được.', 'Catalogue unavailable.') : tr('Đang tải danh mục…', 'Loading policies…')
                  : policies.length ? tr('Không tìm thấy chính sách phù hợp.', 'No matching policies.') : tr('Chưa có chính sách.', 'No policies yet.')}
              </td></tr>}
            </tbody>
          </table>
        </div>
        {visible.length > 0 && <div className="border-t border-slate-100 px-5 pb-4">
          <Pagination page={currentPage} total={visible.length} perPage={pageSize} onChange={setPage} />
        </div>}
      </Card>
    </section>
    <Dialog.Root open={policy !== null} onOpenChange={open => { if (!open) setPolicy(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-slate-950/40 backdrop-blur-sm data-[state=open]:animate-in data-[state=open]:fade-in motion-safe:duration-[180ms]" />
        <Dialog.Content
          onOpenAutoFocus={event => { event.preventDefault(); detailTitle.current?.focus(); }}
          onCloseAutoFocus={event => { event.preventDefault(); detailTrigger.current?.focus(); }}
          className="fixed left-1/2 top-1/2 z-[91] flex max-h-[90dvh] w-[calc(100%-2rem)] max-w-[42rem] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl data-[state=open]:animate-in data-[state=open]:fade-in data-[state=open]:zoom-in-95 motion-safe:duration-[180ms]"
        >
          <header className="flex shrink-0 items-start gap-3.5 border-b border-orange-100 bg-linear-to-br from-orange-50 to-white px-5 py-5 sm:px-6">
            <span aria-hidden="true" className="grid size-11 shrink-0 place-items-center rounded-xl bg-white text-orange-700 ring-1 ring-orange-200"><ScrollText size={21} /></span>
            <div className="min-w-0 flex-1">
              <Dialog.Description className="text-xs font-semibold uppercase tracking-wide text-orange-800">{tr('Chi tiết chính sách', 'Policy details')}</Dialog.Description>
              <Dialog.Title ref={detailTitle} tabIndex={-1} className="mt-1 break-words text-lg font-semibold leading-snug tracking-tight text-slate-950 outline-none sm:text-xl">{policy?.name}</Dialog.Title>
            </div>
            <Dialog.Close asChild>
              <IconButton type="button" variant="ghost" size="icon-sm" className="text-slate-600 hover:bg-orange-100 hover:text-slate-950" aria-label={tr('Đóng chi tiết', 'Close details')}>
                <X size={17} aria-hidden="true" />
              </IconButton>
            </Dialog.Close>
          </header>
          {policy && <dl className="grid min-h-0 grid-cols-2 gap-3 overflow-y-auto px-5 py-5 text-sm sm:px-6">
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3">
              <dt className="text-xs font-medium text-slate-600">{tr('Mã chính sách', 'Policy code')}</dt>
              <dd className="mt-1 break-all font-mono font-semibold text-slate-950">{policy.code}</dd>
            </div>
            <div className="rounded-lg border border-slate-200 bg-slate-50/70 px-3.5 py-3">
              <dt className="text-xs font-medium text-slate-600">{tr('Ngày tạo', 'Created on')}</dt>
              <dd className="mt-1 font-semibold text-slate-950">
                {policy.createdAt && Number.isFinite(Date.parse(policy.createdAt))
                  ? <time dateTime={policy.createdAt}>{dateFormat.format(new Date(policy.createdAt))}</time>
                  : '—'}
              </dd>
            </div>
            <div className="col-span-2 mt-2 min-w-0">
              <dt className="font-semibold text-slate-900">{tr('Nội dung chính sách', 'Policy content')}</dt>
              <dd className="mt-2 whitespace-pre-wrap break-words rounded-r-lg border-l-2 border-orange-400 bg-slate-50 px-4 py-3.5 leading-relaxed text-slate-700">{policy.description?.trim() || '—'}</dd>
            </div>
          </dl>}
          <footer className="flex shrink-0 justify-end border-t border-slate-100 bg-white px-5 py-3 sm:px-6">
            <Dialog.Close asChild><Button type="button" variant="secondary" size="sm">{tr('Đóng', 'Close')}</Button></Dialog.Close>
          </footer>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <Dialog.Root open={policyAction !== null} onOpenChange={open => { if (!open && !policyBusy) openPolicyAction(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-slate-950/45 data-[state=open]:animate-in data-[state=open]:fade-in" />
        <Dialog.Content className="fixed left-1/2 top-1/2 z-[91] max-h-[90vh] w-[calc(100%-2rem)] max-w-lg -translate-x-1/2 -translate-y-1/2 overflow-y-auto rounded-xl bg-white p-6 shadow-xl data-[state=open]:animate-in data-[state=open]:fade-in">
          <Dialog.Title className="text-lg font-semibold">{policyAction === 'create' ? tr('Tạo chính sách giữ chân', 'Create retention policy') : tr('Xóa chính sách', 'Delete policy')}</Dialog.Title>
          <Dialog.Description className="mt-2 text-sm text-slate-600">
            {policyAction === 'create'
              ? tr('Nhập mã, tên và nội dung của chính sách.', 'Enter the policy code, name, and content.')
              : tr('Chỉ có thể xóa chính sách chưa được dùng trong đề xuất.', 'Only policies without recommendations can be deleted.')}
          </Dialog.Description>
          <form className="mt-4 space-y-4" onSubmit={submitPolicy}>
            {policyAction === 'create' ? <>
              <label className="block text-sm font-medium">{tr('Mã chính sách', 'Policy code')}
                <input className={fieldClass} required disabled={policyBusy} value={draft.code} onChange={event => setDraft({ ...draft, code: event.target.value })} />
              </label>
              <label className="block text-sm font-medium">{tr('Tên chính sách', 'Policy name')}
                <input className={fieldClass} required disabled={policyBusy} value={draft.name} onChange={event => setDraft({ ...draft, name: event.target.value })} />
              </label>
              <label className="block text-sm font-medium">{tr('Nội dung chính sách', 'Policy content')}
                <textarea className={fieldClass} rows={4} required disabled={policyBusy} value={draft.description} onChange={event => setDraft({ ...draft, description: event.target.value })} />
              </label>
            </> : policyAction && <p className="break-words text-sm"><strong>{policyAction.name}</strong> · {policyAction.code}</p>}
            {policyError && <p role="alert" className="text-sm text-red-700">{policyError}</p>}
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" disabled={policyBusy} onClick={() => openPolicyAction(null)}>{tr('Hủy', 'Cancel')}</Button>
              <Button type="submit" disabled={policyBusy} className={policyAction === 'create' ? undefined : 'bg-red-700 hover:bg-red-800'}>
                {policyAction === 'create' ? tr('Tạo chính sách', 'Create policy') : tr('Xác nhận xóa', 'Confirm deletion')}
              </Button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </AppShell>;
}
