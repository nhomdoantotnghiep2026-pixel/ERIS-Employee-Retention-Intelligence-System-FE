import { SelectControl } from "../components/ui/select-control"
import { RefreshCw, X } from 'lucide-react';
import { Dialog } from 'radix-ui';
import { useSearchParams } from 'react-router-dom';
import { Button as AccountButton } from '../components/ui/button';
import { useEffect, useRef, useState } from 'react';
import { AppShell } from '../components/AppShell';
import { Button, Card, ConfirmationDialog, SectionHeader } from '../components/ui';
import { ApiError, createUser, getApiErrorMessage, getUserById, listUsers, updateUserStatus, type ApiUser, type ApiUserListResponse } from '../services/api';
import { useLanguage } from '../context/LanguageContext';
import { useAutoDismissFeedback } from '../hooks/useAutoDismissState';

const CREATE_ROLE_OPTIONS = [{ id: 2, name: 'HR' }];
const control = 'mt-2 w-full rounded-xl border border-slate-300 bg-white p-3 text-sm';
let initialDirectory: { token: string; loadedAt: number; result: ApiUserListResponse } | undefined;

export default function ErdAccounts() {
  const { t, language } = useLanguage();
  const [searchParams] = useSearchParams();
  const token = sessionStorage.getItem('eris-access-token');
  const [cachedDirectory] = useState(() => {
    if (initialDirectory?.token !== token || (initialDirectory && Date.now() - initialDirectory.loadedAt > 60_000)) initialDirectory = undefined;
    return searchParams.get('status') === 'IN_PROCESS' ? undefined : initialDirectory?.result;
  });
  const tr = (vi: string, en: string) => language === 'vi' ? vi : en;
  const roleLabel = (role?: ApiUser['role'], id?: number) => {
    const name = typeof role === 'string' ? role : role?.name;
    const labels: Record<string, string> = { ADMIN: 'System Administrator', HR: 'HR', EMPLOYEE: 'Employee / ESS', ANALYST: 'Data / AI Analyst' };
    return t(labels[name || ''] || name || 'Role') + (!name && id ? ` #${id}` : '');
  };
  const statusLabel = (status: string) => t(({ ACTIVE: 'Active', INACTIVE: 'Inactive', IN_PROCESS: 'In process' } as Record<string, string>)[status] || status);
  const [users, setUsers] = useState<ApiUser[]>(cachedDirectory?.data ?? []);
  const [query, setQuery] = useState('');
  const [email, setEmail] = useState('');
  const [fullName, setFullName] = useState('');
  const [hireDate, setHireDate] = useState('');
  const [roleId, setRoleId] = useState(2);
  const [confirmLock, setConfirmLock] = useState<{ user: ApiUser; next: 'ACTIVE' | 'INACTIVE' } | null>(null);
  const [details, setDetails] = useState<ApiUser | null>(null);
  const [loading, setLoading] = useState(!cachedDirectory);
  const [directoryUnavailable, setDirectoryUnavailable] = useState(false);
  const { error, message, setError, setMessage } = useAutoDismissFeedback();
  const [page, setPage] = useState(1);
  const [searchInput, setSearchInput] = useState('');
  const [filterRoleId, setFilterRoleId] = useState<number | undefined>();
  const [filterStatus, setFilterStatus] = useState(() => searchParams.get('status') === 'IN_PROCESS' ? 'IN_PROCESS' : '');
  const [roleCounts, setRoleCounts] = useState(cachedDirectory?.roleCounts);
  const [pagination, setPagination] = useState(cachedDirectory?.pagination ?? { page: 1, limit: 10, total: 0, hasMore: false });
  const [showCreate, setShowCreate] = useState(false);
  const [busy, setBusy] = useState(false);
  const listRevision = useRef(0);
  const listRequest = useRef<AbortController | null>(null);
  const detailTrigger = useRef<HTMLElement | null>(null);
  const detailRevision = useRef(0);

  async function refreshUsers(background = false) {
    listRequest.current?.abort();
    const controller = new AbortController();
    listRequest.current = controller;
    const revision = ++listRevision.current;
    setLoading(!background);
    setError('');
    try {
      const result = await listUsers({ page, limit: 10, search: query, roleId: filterRoleId, status: filterStatus || undefined }, controller.signal);
      if (revision !== listRevision.current) return;
      setDirectoryUnavailable(false);
      setUsers(result.data);
      setPagination(result.pagination);
      setRoleCounts(result.roleCounts);
      if (token && token === sessionStorage.getItem('eris-access-token') && page === 1 && !query && !filterRoleId && !filterStatus) {
        initialDirectory = {token, result, loadedAt: Date.now()};
      }
    }
    catch (cause) { if (!controller.signal.aborted && revision === listRevision.current) { setUsers([]); setDirectoryUnavailable(cause instanceof ApiError && cause.code === 'USER_DIRECTORY_UNAVAILABLE'); setError(getApiErrorMessage(cause, 'Không tải được danh sách tài khoản. Vui lòng thử tải lại.')); } }
    finally { if (revision === listRevision.current) setLoading(false); }
  }

  useEffect(() => {
    const background = Boolean(cachedDirectory && page === 1 && !query && !filterRoleId && !filterStatus && pagination === cachedDirectory.pagination);
    void refreshUsers(background);
    return () => { listRevision.current++; listRequest.current?.abort(); };
  }, [page, query, filterRoleId, filterStatus, token]);

  function openCreate() {
    setShowCreate(true);
    setError('');
    setMessage('');
  }

  async function handleCreate(event: React.FormEvent) {
    event.preventDefault(); if (busy) return;
    if (!fullName.trim()) { setError(t('Please enter a full name.')); return; }
    setBusy(true); setError(''); setMessage('');
    try { const created = await createUser({ email: email.trim(), fullName: fullName.trim(), hireDate, roleId }); initialDirectory = undefined; setDetails(created); setEmail(''); setFullName(''); setHireDate(''); setShowCreate(false); if (!directoryUnavailable) await refreshUsers(); if (created.emailDelivery === 'FAILED') setError('Đã tạo tài khoản nhưng không gửi được email. Không tạo lại tài khoản; vui lòng liên hệ quản trị viên.'); else setMessage('Đã tạo tài khoản HR.'); }
    catch (cause) { setError(getApiErrorMessage(cause, 'Tạo tài khoản thất bại. Vui lòng kiểm tra thông tin và thử lại.')); }
    finally { setBusy(false); }
  }

  const canManageStatus = (user: ApiUser) => ['HR','EMPLOYEE'].includes(typeof user.role === 'string' ? user.role : user.role?.name ?? '');
  async function viewDetails(user: ApiUser, trigger: HTMLElement) {
    setError(''); setMessage('');
    const revision = ++detailRevision.current;
    detailTrigger.current = trigger;
    try {
      const account = await getUserById(user.id);
      if (revision === detailRevision.current) setDetails(account);
    } catch (cause) {
      if (revision === detailRevision.current) setError(getApiErrorMessage(cause, 'Không tải được chi tiết tài khoản. Vui lòng thử lại.'));
    }
  }

  function requestStatusChange(user: ApiUser) {
    if (busy || !canManageStatus(user) || !['ACTIVE', 'INACTIVE'].includes(user.status)) return;
    setError(''); setMessage('');
    setConfirmLock({ user, next: user.status === 'INACTIVE' ? 'ACTIVE' : 'INACTIVE' });
  }

  async function confirmStatusChange() {
    if (!confirmLock || busy) return;
    const { user, next } = confirmLock;
    setConfirmLock(null);
    setBusy(true);
    setError(''); setMessage('');
    try {
      const updated = await updateUserStatus(user.id, next);
      initialDirectory = undefined;
      setDetails(current => current?.id === updated.id ? { ...current, ...updated } : current);
      await refreshUsers();
      setMessage(next === 'ACTIVE' ? tr('Đã mở khóa tài khoản.', 'Account unlocked.') : tr('Đã khóa tài khoản.', 'Account locked.'));
    } catch (cause) {
      setError(getApiErrorMessage(cause, tr('Không thể thay đổi trạng thái tài khoản.', 'Could not update the account status.')));
    } finally { setBusy(false); }
  }

  useEffect(() => {
    const id = Number(searchParams.get('accountId'));
    if (!Number.isSafeInteger(id) || id < 1) return;
    let live = true;
    void getUserById(id).then(result => { if (live) setDetails(result); })
      .catch(cause => { if (live) setError(getApiErrorMessage(cause, tr('Không tải được tài khoản.', 'Could not load account.'))); });
    return () => { live = false; };
  }, [searchParams]);

  const unlock = confirmLock?.next === 'ACTIVE';
  const showDate = (value?: string | null) => {
    const date = value ? new Date(value) : null;
    return date && Number.isFinite(date.getTime()) ? date.toLocaleString(language === 'vi' ? 'vi-VN' : 'en-GB', { timeZone: 'Asia/Ho_Chi_Minh' }) : '—';
  };

  return <AppShell breadcrumb={['Users Management', 'System accounts']}>
    <SectionHeader title="System accounts" description="Quản lý thông tin tài khoản, phân quyền và trạng thái truy cập hệ thống." />
    <Dialog.Root open={Boolean(details)} onOpenChange={open => { if (!open) setDetails(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[80] bg-slate-950/45" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-[81] w-full max-w-lg overflow-y-auto border-l border-slate-200 bg-white p-6 shadow-2xl motion-safe:animate-in motion-safe:slide-in-from-right"
          onCloseAutoFocus={event => { event.preventDefault(); detailTrigger.current?.focus(); }}>
          <header className="flex items-start justify-between gap-3">
            <div><Dialog.Title className="text-lg font-semibold text-slate-900">{t("Chi tiết tài khoản")}</Dialog.Title><Dialog.Description className="mt-1 text-sm text-slate-600">{tr('Thông tin tài khoản và quyền truy cập.', 'Account and access information.')}</Dialog.Description></div>
            <Dialog.Close asChild><AccountButton type="button" variant="ghost" size="icon" aria-label={t("Đóng")}><X /></AccountButton></Dialog.Close>
          </header>
          {details && <dl className="mt-5 grid gap-4 rounded-xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-2">
            {[[t("Họ tên"), details.fullName || '—'], ['Email', details.email], [t("Role"), roleLabel(details.role, details.roleId)], [t("Trạng thái"), statusLabel(details.status)], [tr('Ngày tạo', 'Created'), showDate(details.createdAt)], [tr('Ngày kích hoạt', 'Activated'), showDate(details.activatedAt)]].map(([label, value]) => <div key={label} className="min-w-0"><dt className="text-xs text-slate-600">{label}</dt><dd className="mt-1 break-words text-sm font-semibold text-slate-900">{value}</dd></div>)}
          </dl>}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
    <Card className="mb-5 p-5 sm:p-6"><div className="flex flex-wrap items-center justify-between gap-3"><div><h2 className="text-lg font-bold text-slate-900">{t("Tài khoản trong hệ thống")}</h2><p className="mt-1 text-sm text-slate-600">{t("Quản lý danh sách tài khoản và quyền truy cập")}</p></div><div className="flex items-center gap-3">{!directoryUnavailable && <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">{t("{count} accounts", { count: pagination.total })}</span>}<Button type="button" onClick={openCreate}>{t("Tạo tài khoản")}</Button></div></div>
      <form className="my-4" onSubmit={event => { event.preventDefault(); if (page === 1 && query === searchInput.trim()) void refreshUsers(); else { setPage(1); setQuery(searchInput.trim()); } }}><fieldset disabled={loading || busy} className="grid gap-3 items-center sm:grid-cols-2 xl:grid-cols-[minmax(180px,1fr)_180px_180px_auto] disabled:opacity-60"><input disabled={directoryUnavailable} className="h-12 w-full rounded-xl border border-slate-300 bg-white px-3 text-sm text-slate-900 outline-none focus:ring-2 focus:ring-orange-200" value={searchInput} onChange={event => setSearchInput(event.target.value)} placeholder={t("Tìm theo email hoặc họ tên...")} /><SelectControl disabled={directoryUnavailable} className={control.replace('mt-2 ', '')} value={filterRoleId ?? ''} onChange={event => { setFilterRoleId(event.target.value ? Number(event.target.value) : undefined); setPage(1); }}><option value="">{t("Tất cả vai trò")}</option><option value="1">{roleLabel("ADMIN")}</option><option value="2">HR{roleCounts ? ' (' + roleCounts.hr + ')' : ''}</option><option value="3">{tr("Nhân viên", "Employee")}{roleCounts ? ' (' + roleCounts.employee + ')' : ''}</option></SelectControl><SelectControl disabled={directoryUnavailable} className={control.replace('mt-2 ', '')} value={filterStatus} onChange={event => { setFilterStatus(event.target.value); setPage(1); }}><option value="">{t("Tất cả trạng thái")}</option><option value="ACTIVE">{statusLabel("ACTIVE")}</option><option value="IN_PROCESS">{statusLabel("IN_PROCESS")}</option><option value="INACTIVE">{statusLabel("INACTIVE")}</option></SelectControl><div className="flex items-center gap-2 sm:col-span-2 xl:col-span-1"><AccountButton type="submit" variant="outline" className="h-12 rounded-lg border-orange-500 bg-orange-500 px-5 text-sm font-bold text-white hover:border-orange-600 hover:bg-orange-600" disabled={busy || directoryUnavailable}>{t("Tìm kiếm")}</AccountButton><AccountButton type="button" variant="outline" title={t("Retry account directory")} className="h-12 gap-2 rounded-lg border-slate-200 bg-white px-4 text-sm font-medium text-slate-700 hover:bg-slate-50" disabled={loading || busy} onClick={() => void refreshUsers()}><RefreshCw aria-hidden="true" className="size-4" />{t("Tải lại")}</AccountButton></div></fieldset></form>
      {loading && <p className="mt-4 text-sm text-slate-500">{t("Đang tải...")}</p>}{error && !showCreate && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}{message && <p role="status" className="mt-4 rounded-lg bg-emerald-50 p-3 text-sm text-emerald-700">{t(message)}</p>}
      {!loading && !directoryUnavailable && <div className="mt-4 overflow-x-auto"><table className="w-full min-w-[1200px] table-fixed text-left text-sm"><colgroup><col className="w-[28%]" /><col className="w-[18%]" /><col className="w-[17%]" /><col className="w-[12%]" /><col className="w-[25%]" /></colgroup><thead><tr className="border-b text-slate-500"><th className="px-6 py-3 break-words [overflow-wrap:anywhere]">Email</th><th className="px-6 py-3 break-words [overflow-wrap:anywhere]">{t("Họ tên")}</th><th className="px-6 py-3 break-words [overflow-wrap:anywhere]">{t("Role")}</th><th className="px-6 py-3 break-words [overflow-wrap:anywhere]">{t("Trạng thái")}</th><th className="px-6 py-3">{t("Thao tác")}</th></tr></thead><tbody>{users.map(user => <tr key={user.id} className="border-b border-slate-100"><td className="px-6 py-3 break-words [overflow-wrap:anywhere]">{user.email}</td><td className="px-6 py-3 break-words [overflow-wrap:anywhere]">{user.fullName || '—'}</td><td className="px-6 py-3 break-words [overflow-wrap:anywhere]">{roleLabel(user.role, user.roleId)}</td><td className="px-6 py-3 break-words [overflow-wrap:anywhere]"><span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ${user.status === 'ACTIVE' ? 'bg-emerald-50 text-emerald-700' : user.status === 'INACTIVE' ? 'bg-slate-100 text-slate-700' : 'bg-amber-50 text-amber-800'}`}><span aria-hidden="true" className={`size-1.5 rounded-full ${user.status === 'ACTIVE' ? 'bg-emerald-500' : user.status === 'INACTIVE' ? 'bg-slate-500' : 'bg-amber-500'}`} />{statusLabel(user.status)}</span></td><td className="px-6 py-3"><div className="flex items-center justify-start gap-2 whitespace-nowrap"><AccountButton size="sm" variant="outline" className="h-auto rounded-lg border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-50" onClick={event => void viewDetails(user, event.currentTarget)}>{t("Xem chi tiết")}</AccountButton>{canManageStatus(user) && ['ACTIVE', 'INACTIVE'].includes(user.status) && <AccountButton size="sm" variant="outline" className={`h-auto rounded-lg px-3 py-1.5 text-xs font-medium ${user.status === 'INACTIVE' ? 'border-emerald-200 bg-emerald-50 text-emerald-800' : 'border-rose-200 bg-rose-50 text-rose-800'}`} disabled={busy} onClick={() => requestStatusChange(user)}>{user.status === 'INACTIVE' ? tr('Mở khóa', 'Unlock') : t("Khóa")}</AccountButton>}</div></td></tr>)}</tbody></table>{!users.length && <p className="py-5 text-sm text-slate-500">{t("Không tìm thấy tài khoản.")}</p>}<div className="mt-4 flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600"><span>{t("Account page {page} · {total} accounts", { page: pagination.page, total: pagination.total })}</span><div className="flex gap-2"><AccountButton type="button" variant="outline" className="h-10 rounded-lg border-slate-200 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50" disabled={page <= 1 || loading} onClick={() => setPage(current => current - 1)}>{t("Trước")}</AccountButton><AccountButton type="button" variant="outline" className="h-10 rounded-lg border-slate-200 bg-white px-4 text-sm text-slate-700 hover:bg-slate-50" disabled={!pagination.hasMore || loading} onClick={() => setPage(current => current + 1)}>{t("Next account page")}</AccountButton></div></div></div>}
    </Card>
    {showCreate && <div className="fixed inset-0 z-[70] flex items-center justify-center bg-slate-950/45 px-4 backdrop-blur-[1px]" role="dialog" aria-modal="true" aria-labelledby="create-hr-title" onMouseDown={event => { if (!busy && event.target === event.currentTarget) setShowCreate(false); }}><Card className="w-full max-w-2xl p-6 shadow-2xl"><div className="flex items-center justify-between"><h2 id="create-hr-title" className="font-bold text-slate-900">{t("Thêm tài khoản HR")}</h2><Button type="button" size="sm" variant="secondary" disabled={busy} onClick={() => setShowCreate(false)}>{t("Đóng")}</Button></div>{error && <p role="alert" className="mt-4 rounded-lg bg-red-50 p-3 text-sm text-red-700">{t(error)}</p>}<form onSubmit={handleCreate} className="mt-4 grid gap-4 sm:grid-cols-2"><label className="text-sm text-slate-600">{t("Full name")}<input required maxLength={150} className={control} value={fullName} onChange={event => setFullName(event.target.value)} /></label><label className="text-sm text-slate-600">{t("Hire date")}<input required type="date" className={control} value={hireDate} onChange={event => setHireDate(event.target.value)} /></label><label className="text-sm text-slate-600">Email<input required type="email" className={control} value={email} onChange={event => setEmail(event.target.value)} /></label><label className="text-sm text-slate-600">{t("Vai trò")}<SelectControl className={control} value={roleId} onChange={event => setRoleId(Number(event.target.value))}>{CREATE_ROLE_OPTIONS.map(role => <option key={role.id} value={role.id}>{roleLabel(role.name)}</option>)}</SelectControl></label><div className="flex items-end"><Button type="submit" disabled={busy}>{t("Thêm tài khoản")}</Button></div></form><p className="mt-3 text-xs text-slate-500">{t("Mật khẩu tạm sẽ được gửi qua email.")}</p></Card></div>}<ConfirmationDialog open={Boolean(confirmLock)} title={unlock ? tr("Mở khóa tài khoản", "Unlock account") : "Lock account"} description={unlock ? tr("Khôi phục quyền đăng nhập cho " + confirmLock?.user.email + "?", "Restore sign-in for " + confirmLock?.user.email + "?") : t('Lock account {email}? The user will no longer be able to sign in.', { email: confirmLock?.user.email || '' })} confirmLabel={unlock ? tr("Mở khóa", "Unlock") : "Lock"} tone={unlock ? "default" : "danger"} onConfirm={() => void confirmStatusChange()} onCancel={() => setConfirmLock(null)} />
  </AppShell>;
}
