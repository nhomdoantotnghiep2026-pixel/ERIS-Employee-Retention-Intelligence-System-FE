import { useDeferredValue, useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronLeft, ChevronRight, Clock, Eye, FileSpreadsheet, Info, Lock, Pencil, Plus, Radio, Search, Trash2, X } from "lucide-react";
import { Dialog } from "radix-ui";
import { AppShell } from "../components/AppShell";
import { Card, SectionHeader } from "../components/ui";
import { Button } from "../components/ui/button";
import { FilterMenu } from "../components/ui/filter-menu";
import { SelectControl } from "../components/ui/select-control";
import { useLanguage } from "../context/LanguageContext";
import { listAuditLogs, getAuditLog, getApiErrorMessage, type AuditLogEntry, type AuditLogDetail } from "../services/api";
import { auditDateMatches } from "../utils/auditDateFilter";
import { employeeDate } from "../utils/employeeDates";

import { auditReasonText, auditAction, auditActions, auditDiff, auditFieldName, auditFields, fieldKey, normalizeAuditText as normalize, type AuditAction } from "../utils/auditPresentation";

const badges = {
  CREATE: [Plus, "border-emerald-200 bg-emerald-50 text-emerald-700"],
  UPDATE: [Pencil, "border-amber-200 bg-amber-50 text-amber-800"],
  PUBLISH: [Radio, "border-blue-200 bg-blue-50 text-blue-700"],
  IMPORT: [FileSpreadsheet, "border-cyan-200 bg-cyan-50 text-cyan-800"],
  DEACTIVATE: [Lock, "border-purple-200 bg-purple-50 text-purple-700"],
  CLOSE: [Lock, "border-purple-200 bg-purple-50 text-purple-700"],
  DELETE: [Trash2, "border-rose-200 bg-rose-50 text-rose-700"],
  OTHER: [null, "border-slate-200 bg-slate-50 text-slate-700"],
} as const;
const entities: Record<string, [string, string]> = {
  users: ["Tài khoản", "Account"], employees: ["Hồ sơ nhân viên", "Employee profile"], surveys: ["Khảo sát", "Survey"],
  survey_responses: ["Phản hồi khảo sát", "Survey response"],
  departments: ["Phòng ban", "Department"], positions: ["Vị trí", "Position"],
  employee_educations: ["Học vấn", "Education"], employee_work_experiences: ["Kinh nghiệm làm việc", "Work experience"],
  work_schedules: ["Lịch làm việc", "Work schedule"], employee_schedule_assignments: ["Phân ca", "Shift assignment"],
  ai_input: ["Hồ sơ phân tích rủi ro", "Risk analysis profile"], demo_dataset: ["Tập dữ liệu thử nghiệm", "Demo dataset"],
  prediction_results: ["Đánh giá nguy cơ", "Risk assessment"], employee_imports: ["Nhập hồ sơ nhân viên", "Employee import"],
};
type Translate = (vi: string, en: string) => string;
const optionKeys = (values: (string | null)[]) => [...new Set(values.filter((value): value is string => Boolean(value)))].sort();
const initials = (name: string) => name.trim().split(/\s+/).slice(-2).map(part => part[0]).join("").toUpperCase();

export default function AdminAuditLogs() {
  const { t, language } = useLanguage();
  const tr: Translate = (vi, en) => language === "vi" ? vi : en;
  const [entries, setEntries] = useState<AuditLogEntry[]>([]);
  const [search, setSearch] = useState("");
  const query = useDeferredValue(search);
  const [action, setAction] = useState("");
  const [entity, setEntity] = useState("");
  const [period, setPeriod] = useState("");
  const [fromDate, setFromDate] = useState("");
  const [toDate, setToDate] = useState("");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);
  const [revision, setRevision] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState<AuditLogEntry | null>(null);
  const [detail, setDetail] = useState<AuditLogDetail | null>(null);
  const [detailError, setDetailError] = useState("");
  const [detailRevision, setDetailRevision] = useState(0);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError("");
    void listAuditLogs(controller.signal).then(result => {
      if (!controller.signal.aborted) setEntries(result.data);
    }).catch(cause => {
      if (!controller.signal.aborted) setError(getApiErrorMessage(cause, "Could not load audit logs."));
    }).finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [revision]);

  const selectedId = selected?.id;
  useEffect(() => {
    if (selectedId == null) return;
    const controller = new AbortController();
    void getAuditLog(selectedId, controller.signal).then(result => {
      if (!controller.signal.aborted) setDetail(result.data);
    }).catch(cause => {
      if (!controller.signal.aborted) setDetailError(getApiErrorMessage(cause, "Could not load audit log details."));
    });
    return () => controller.abort();
  }, [selectedId, detailRevision]);

  const actionLabel = (value: AuditAction) => tr(auditActions[value][0], auditActions[value][1]);
  const entityLabel = (value: string | null) => entities[value?.toLowerCase() ?? ""]?.[language === "vi" ? 0 : 1] ?? tr("Đối tượng khác", "Other entity");
  const actorName = (entry: AuditLogEntry) => entry.actor?.fullName || entry.actor?.email || (entry.userId === null ? t("System") : t("User") + " #" + entry.userId);

  const indexed = useMemo(() => entries.map(entry => ({
    entry,
    day: employeeDate(entry.createdAt),
    searchable: normalize([entry.id, entry.userId, entry.entityId, entry.actor?.fullName, entry.actor?.email, entry.actor?.role, entry.action, entry.entityType,
      auditActions[auditAction(entry.action)][language === "vi" ? 0 : 1], entities[entry.entityType?.toLowerCase() ?? ""]?.[language === "vi" ? 0 : 1]].join(" ")),
  })), [entries, language]);
  const hasOtherActions = useMemo(() => entries.some(entry => auditAction(entry.action) === "OTHER"), [entries]);
  const availableActions = (Object.keys(auditActions) as AuditAction[]).filter(value => value !== "OTHER" || hasOtherActions);
  const availableEntities = useMemo(() => optionKeys(entries.map(item => item.entityType?.toLowerCase() ?? null)), [entries]);
  const today = employeeDate(new Date().toISOString());
  const periodStart = (days: number) => {
    const date = new Date(today + "T00:00:00Z");
    date.setUTCDate(date.getUTCDate() - days + 1);
    return date.toISOString().slice(0, 10);
  };
  const start = period === "custom" ? fromDate : period ? periodStart(Number(period)) : "";
  const end = period === "custom" ? toDate : period ? today : "";
  const invalidRange = Boolean(start && end && start > end);
  const filtered = useMemo(() => {
    const needle = normalize(query);
    return indexed.filter(({ entry, searchable, day }) =>
      (!needle || searchable.includes(needle)) &&
      (!action || auditAction(entry.action) === action) &&
      (!entity || entry.entityType?.toLowerCase() === entity) &&
      auditDateMatches(day, start, end),
    ).map(item => item.entry);
  }, [indexed, query, action, entity, start, end]);
  const lastPage = Math.max(1, Math.ceil(filtered.length / pageSize));
  const currentPage = Math.min(page, lastPage);
  const offset = (currentPage - 1) * pageSize;
  const rows = filtered.slice(offset, offset + pageSize);
  const pageNumbers = [...new Set([1, currentPage - 1, currentPage, currentPage + 1, lastPage].filter(n => n >= 1 && n <= lastPage))].sort((a, b) => a - b);
  const formatter = useMemo(() => new Intl.DateTimeFormat("en-GB", {
    day: "2-digit", month: "2-digit", year: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit", hour12: false, timeZone: "Asia/Ho_Chi_Minh",
  }), []);
  const formatTime = (value: string) => {
    const date = new Date(value);
    return Number.isFinite(date.getTime()) ? formatter.format(date).replace(",", "") : value;
  };
  const resetPage = (update: () => void) => { update(); setPage(1); };
  const open = (entry: AuditLogEntry, button: HTMLButtonElement) => {
    trigger.current = button; setDetail(null); setDetailError(""); setSelected(entry);
  };


  return <AppShell breadcrumb={["System", "Activity"]}>
    <SectionHeader title={t("System audit logs")} description={tr("Tra cứu thao tác hệ thống và đối chiếu thay đổi theo từng sự kiện.", "Find system activity and review changes by event.")}>
    </SectionHeader>
    <p className="mb-3 text-sm text-slate-600">{tr("Entity ID là ID bản ghi bị tác động trong bảng tương ứng; không phải mã tài khoản người thực hiện. User ID là người thực hiện thao tác.", "Entity ID identifies the affected record in its table; User ID identifies the actor.")}</p>
    <Card className="overflow-hidden p-0">
      <div className="grid gap-3 border-b border-slate-200 p-4 sm:grid-cols-2 xl:grid-cols-[minmax(14rem,1.8fr)_1fr_1fr_1fr_auto]">
        <label className="flex h-10 min-w-0 items-center gap-2 rounded-md border border-slate-200 bg-white px-3 focus-within:ring-2 focus-within:ring-orange-500/40">
          <Search aria-hidden="true" className="size-4 shrink-0 text-slate-600" />
          <input type="search" aria-label={tr("Tìm nhật ký", "Search audit logs")} value={search} onChange={e => resetPage(() => setSearch(e.target.value))} placeholder={tr("Tìm người thực hiện, đối tượng, mã ID…", "Search actor, object, or ID…")} className="w-full min-w-0 bg-transparent text-sm outline-none" />
        </label>
        <FilterMenu label={tr("Hành động", "Action")} value={action} onChange={value => resetPage(() => setAction(value))}
          options={[{ value: "", label: tr("Tất cả hành động", "All actions") }, ...availableActions.map(value => ({ value, label: actionLabel(value) }))]}
          renderLabel={(value, label) => value ? <AuditActionBadge action={value as AuditAction} label={label} /> : label} />
        <SelectControl aria-label={tr("Thực thể", "Entity")} className="h-10" value={entity} onChange={e => resetPage(() => setEntity(e.target.value))}>
          <option value="">{tr("Tất cả thực thể", "All entities")}</option>{availableEntities.map(value => <option key={value} value={value}>{entityLabel(value)}</option>)}
        </SelectControl>
        <SelectControl aria-label={tr("Thời gian", "Time range")} className="h-10" value={period} onChange={e => resetPage(() => setPeriod(e.target.value))}>
          <option value="">{tr("Mọi thời điểm", "All dates")}</option><option value="1">{t("Today")}</option>
          <option value="7">{tr("7 ngày qua", "Last 7 days")}</option><option value="30">{tr("30 ngày qua", "Last 30 days")}</option>
          <option value="custom">{tr("Tùy chọn ngày", "Custom dates")}</option>
        </SelectControl>
        <Button type="button" variant="outline" className="h-10" disabled={loading} onClick={() => setRevision(v => v + 1)}>{t("Refresh")}</Button>
        {period === "custom" && <div className="flex flex-wrap gap-3 sm:col-span-2 xl:col-span-5">
          <label className="text-sm text-slate-600">{t("From date")} <input type="date" value={fromDate} max={toDate || undefined} onChange={e => resetPage(() => setFromDate(e.target.value))} className="rounded-md border border-slate-200 p-2" /></label>
          <label className="text-sm text-slate-600">{t("To date")} <input type="date" value={toDate} min={fromDate || undefined} onChange={e => resetPage(() => setToDate(e.target.value))} className="rounded-md border border-slate-200 p-2" /></label>
        </div>}
      </div>
      {loading ? <p role="status" className="p-6 text-sm text-slate-600">{t("Loading audit logs...")}</p>
        : error || invalidRange ? <p role="alert" className="m-4 rounded-lg bg-rose-50 p-3 text-sm text-rose-800">{error ? t(error) : t("The end date must be on or after the start date.")}</p>
        : <>
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                <tr>{[t("Time"), tr("Người thực hiện", "Actor"), t("Action"), tr("Đối tượng", "Entity"), t("Details")].map(label => <th scope="col" className="px-4 py-3" key={label}>{label}</th>)}</tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {rows.map(entry => <tr key={entry.id} className="align-middle hover:bg-slate-50/65">
                  <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-600">{formatTime(entry.createdAt)}</td>
                  <td className="px-4 py-3">
                    {entry.userId === null && !entry.actor ? <span className="rounded-full bg-slate-100 px-2 py-1 text-xs text-slate-700">{t("System")}</span> :
                      <div className="flex items-center gap-2"><span aria-hidden="true" className="grid size-8 shrink-0 place-items-center rounded-full bg-slate-100 text-xs font-semibold text-slate-700">{initials(actorName(entry))}</span>
                        <div className="min-w-0"><p className="font-medium text-slate-900">{actorName(entry)}</p>
                          {(entry.actor?.fullName && entry.actor.email || entry.actor?.role) && <p className="text-xs text-slate-600 [overflow-wrap:anywhere]">{[entry.actor.fullName ? entry.actor.email : "", entry.actor.role].filter(Boolean).join(" · ")}</p>}
                        </div>
                      </div>}
                  </td>
                  <td className="px-4 py-3"><AuditActionBadge action={auditAction(entry.action)} label={actionLabel(auditAction(entry.action))} /></td>
                  <td className="px-4 py-3 text-slate-700">{entityLabel(entry.entityType)} {entry.entityId != null && <code className="ml-1 rounded bg-slate-100 px-1.5 py-0.5 text-xs">#{entry.entityId}</code>}</td>
                  <td className="px-4 py-3"><Button type="button" variant="ghost" size="sm" aria-haspopup="dialog" onClick={e => open(entry, e.currentTarget)}><Eye aria-hidden="true" />{tr("Xem chi tiết", "View details")}</Button></td>
                </tr>)}
              </tbody>
            </table>
          </div>
          {!rows.length && <p className="px-4 py-8 text-center text-sm text-slate-600">{t(entries.length ? "No audit logs match these filters." : "No audit logs have been recorded.")}</p>}
          <footer className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 px-4 py-3 text-xs text-slate-600">
            <p role="status">{tr(`Hiển thị ${rows.length ? offset + 1 : 0}–${offset + rows.length} trên tổng số ${filtered.length} bản ghi`, `Showing ${rows.length ? offset + 1 : 0}–${offset + rows.length} of ${filtered.length} records`)}</p>
            <div className="flex flex-wrap items-center gap-2">
              <SelectControl aria-label={tr("Số dòng mỗi trang", "Rows per page")} className="h-8" value={pageSize} onChange={e => resetPage(() => setPageSize(Number(e.target.value)))}>
                {[10, 20, 50].map(size => <option key={size} value={size}>{size} / {tr("trang", "page")}</option>)}
              </SelectControl>
              <nav className="flex flex-wrap items-center gap-1" aria-label={tr("Phân trang nhật ký", "Audit log pages")}>
                <Button type="button" variant="outline" size="icon" disabled={currentPage <= 1} aria-label={tr("Trang trước", "Previous page")} onClick={() => setPage(currentPage - 1)}><ChevronLeft /></Button>
                {pageNumbers.map((number, index) => <span key={number} className="inline-flex items-center gap-1">
                  {index > 0 && number - pageNumbers[index - 1] > 1 && <span aria-hidden="true">…</span>}
                  <Button type="button" variant={number === currentPage ? "secondary" : "ghost"} size="sm" aria-current={number === currentPage ? "page" : undefined} onClick={() => setPage(number)}>{number}</Button>
                </span>)}
                <Button type="button" variant="outline" size="icon" disabled={currentPage >= lastPage} aria-label={tr("Trang sau", "Next page")} onClick={() => setPage(currentPage + 1)}><ChevronRight /></Button>
              </nav>
            </div>
          </footer>
        </>}
    </Card>
    <Dialog.Root open={selected !== null} onOpenChange={isOpen => { if (!isOpen) setSelected(null); }}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-[90] bg-slate-950/45" />
        <Dialog.Content className="fixed inset-y-0 right-0 z-[91] flex w-full max-w-3xl flex-col bg-white shadow-2xl motion-safe:animate-in motion-safe:slide-in-from-right duration-200"
          onCloseAutoFocus={e => { e.preventDefault(); trigger.current?.focus(); }}>
          <header className="flex shrink-0 items-start justify-between gap-2 border-b border-slate-200 p-5">
            <div><Dialog.Title className="font-semibold text-slate-900">{tr("Chi tiết nhật ký thao tác", "Audit log details")} #{selected?.id}</Dialog.Title>
              <Dialog.Description className="mt-1 text-sm text-slate-600">{tr("Thông tin sự kiện và dữ liệu trước/sau.", "Event information and before/after values.")}</Dialog.Description></div>
            <Dialog.Close asChild><Button type="button" variant="ghost" size="icon" aria-label={t("Close")}><X /></Button></Dialog.Close>
          </header>
          {selected && <div className="shrink-0 px-4 pt-4 sm:px-5">
            <AuditEventSummary entry={selected} detail={detail?.id === selectedId ? detail : null} tr={tr}
              label={entityLabel(selected.entityType)} actor={actorName(selected)} />
          </div>}
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-5">
            {(detail?.ipAddress || detail?.userAgent) && <div className="space-y-1 text-xs text-slate-600 [overflow-wrap:anywhere]">
              {detail.ipAddress && <p>{tr("Địa chỉ IP", "IP address")}: {detail.ipAddress}</p>}
              {detail.userAgent && <p>{tr("Thiết bị hoặc trình duyệt", "Device or browser")}: {detail.userAgent}</p>}
            </div>}
            {detailError ? <div role="alert" className="space-y-2 rounded-lg bg-rose-50 p-3 text-sm text-rose-800"><p>{t(detailError)}</p><Button type="button" variant="outline" onClick={() => { setDetailError(""); setDetailRevision(v => v + 1); }}>{t("Retry")}</Button></div>
              : detail && detail.id === selectedId ? <AuditChanges key={detail.id} detail={detail} tr={tr} vi={language === "vi"} />
              : <p role="status" className="text-sm text-slate-600">{t("Loading audit log details...")}</p>}
          </div>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  </AppShell>;
}

function AuditActionBadge({ action, label }: { action: AuditAction; label: string }) {
  const [Icon, tone] = badges[action];
  return <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2.5 py-1 text-xs font-medium ${tone}`}>
    {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0" />}{label}
  </span>;
}

const auditZone = "Asia/Ho_Chi_Minh";
const shortDate = new Intl.DateTimeFormat("en-GB", { timeZone: auditZone, day: "2-digit", month: "2-digit", year: "numeric" });
const shortTime = new Intl.DateTimeFormat("en-GB", { timeZone: auditZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" });
const exactTime = new Intl.DateTimeFormat("en-GB", { timeZone: auditZone, hour: "2-digit", minute: "2-digit", second: "2-digit", hourCycle: "h23" });

function AuditEventSummary({ entry, detail, label, actor, tr }: {
  entry: AuditLogEntry; detail: AuditLogDetail | null; label: string; actor: string; tr: Translate;
}) {
  const action = auditAction(entry.action);
  const previous = auditFields(detail?.oldValue), current = auditFields(detail?.newValue);
  const name = current.title ?? previous.title ?? current.fullName ?? previous.fullName ?? current.full_name ?? previous.full_name ?? current.name ?? previous.name;
  const entity = [label + (entry.entityId != null ? ` #${entry.entityId}` : ""), typeof name === "string" ? name.trim() : ""].filter(Boolean).join(" · ");
  const date = new Date(entry.createdAt);
  const formatted = Number.isFinite(date.getTime())
    ? `${exactTime.format(date)} · ${shortDate.format(date)}`
    : tr("Chưa có thời gian ghi nhận", "No recorded timestamp");
  const actorEmail = entry.actor?.email && entry.actor.email !== actor ? entry.actor.email : null;
  return <dl className="grid grid-cols-2 gap-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-4 [overflow-wrap:anywhere]">
    <div className="min-w-0">
      <dt className="text-xs text-slate-600">{tr("Thời gian ghi nhận", "Recorded time")}</dt>
      <dd className="mt-1 flex items-start gap-1.5 text-sm font-semibold tabular-nums text-slate-900" title={tr("Giờ Việt Nam", "Vietnam time")}>
        <Clock aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-slate-600" />
        <time dateTime={Number.isFinite(date.getTime()) ? date.toISOString() : undefined}>{formatted}</time>
      </dd>
    </div>
    <div className="min-w-0">
      <dt className="text-xs text-slate-600">{tr("Người thực hiện", "Actor")}</dt>
      <dd className="mt-1 text-sm font-semibold text-slate-900">{actor}{actorEmail && <span className="mt-0.5 block font-mono text-xs font-normal text-slate-600">{actorEmail}</span>}</dd>
    </div>
    <div className="min-w-0">
      <dt className="text-xs text-slate-600">{tr("Loại thao tác", "Action type")}</dt>
      <dd className="mt-1"><AuditActionBadge action={action} label={tr(auditActions[action][0], auditActions[action][1])} /></dd>
    </div>
    <div className="min-w-0">
      <dt className="text-xs text-slate-600">{tr("Đối tượng tác động", "Affected entity")}</dt>
      <dd className="mt-1 text-sm font-semibold text-slate-900">{entity}</dd>
    </div>
  </dl>;
}

const statuses: Record<string, [string, string, string]> = {
  DRAFT: ["Bản nháp", "Draft", "border-slate-200 bg-slate-100 text-slate-700"],
  ACTIVE: ["Đang hoạt động", "Active", "border-emerald-200 bg-emerald-50 text-emerald-800"],
  INACTIVE: ["Ngừng hoạt động", "Inactive", "border-rose-200 bg-rose-50 text-rose-800"],
  IN_PROCESS: ["Chờ kích hoạt", "Pending activation", "border-amber-200 bg-amber-50 text-amber-800"],
  CLOSED: ["Đã đóng", "Closed", "border-purple-200 bg-purple-50 text-purple-800"],
};

const isEmptyAuditValue = (value: unknown) => value == null || (typeof value === "string" && !value.trim());

function AuditValue({ value, field, vi, survey, tr }: { value: unknown; field: string; vi: boolean; survey: boolean; tr: Translate }) {
  if (isEmptyAuditValue(value)) return <span className="text-sm italic text-slate-600">{value === undefined ? tr("(Chưa có dữ liệu)", "(No data yet)") : tr("(Trống)", "(Empty)")}</span>;
  if (fieldKey(field) === 'emailsent' && typeof value === 'boolean') return <span>{value ? tr('Đã gửi email thông báo.', 'Notification email was sent.') : tr('Không gửi email thông báo trong thao tác này.', 'No notification email was sent for this action.')}</span>;
  if (typeof value === "boolean") return <span>{value ? tr("Có", "Yes") : tr("Không", "No")}</span>;
  if (typeof value === "number") return <span>{value}</span>;
  if (typeof value === "string") {
    if (fieldKey(field) === "status") {
      const status = statuses[value.toUpperCase()];
      if (status) return <span className={`inline-flex rounded-md border px-2 py-0.5 text-xs font-medium ${status[2]}`}>{tr(status[0], status[1])}</span>;
      if (/^[A-Z_]+$/.test(value)) return <span className="text-slate-600">{tr("Trạng thái khác", "Other status")}</span>;
    }
    if (/^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2})?(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})?)?$/.test(value)) {
      const date = new Date(value.length === 10 ? value + "T00:00:00Z" : /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? value : value + "+07:00");
      if (Number.isFinite(date.getTime())) return <span>{value.length === 10 ? shortDate.format(date) : `${shortTime.format(date)} · ${shortDate.format(date)}`}</span>;
    }
    return <span className="whitespace-pre-wrap [overflow-wrap:anywhere]">{auditReasonText(value,vi)}</span>;
  }
  if (Array.isArray(value)) return value.length
    ? <ul className="list-disc space-y-1 pl-4">{value.map((item, index) => <li key={index}><AuditValue value={item} field={field} vi={vi} survey={survey} tr={tr} /></li>)}</ul>
    : <span className="text-slate-600">{tr("Danh sách trống", "Empty list")}</span>;
  const fields = Object.entries(auditFields(value));
  return fields.length ? <dl className="space-y-2 border-l border-slate-200 pl-2">
    {fields.map(([key, item], index) => <div key={key}>
      <dt className="text-xs font-medium text-slate-600">{auditFieldName(key, index, survey, vi)}</dt>
      <dd><AuditValue value={item} field={key} vi={vi} survey={survey} tr={tr} /></dd>
    </div>)}
  </dl> : <span className="text-slate-600">{tr("Không có thông tin", "No information")}</span>;
}

function AuditChanges({ detail, tr, vi }: { detail: AuditLogDetail; tr: Translate; vi: boolean }) {
  const fields = useMemo(() => auditDiff(detail.oldValue, detail.newValue), [detail.oldValue, detail.newValue]);
  const isCreate = auditAction(detail.action) === "CREATE";
  const survey = detail.entityType?.toLowerCase() === "surveys";
  return <section className="space-y-3">
    <h3 className="font-semibold text-slate-900">{tr("Chi tiết thay đổi", "Changes")}</h3>
    {isCreate && fields.length > 0 && <p className="flex items-start gap-2 rounded-xl border border-sky-200 bg-sky-50/60 p-3 text-sm text-slate-700">
      <Info aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-sky-700" />
      {tr("Sự kiện tạo mới hoàn toàn. Các giá trị dưới đây được thiết lập lần đầu.", "This event created a record. The values below were set for the first time.")}
    </p>}
    {fields.map(item => {
      const label = auditFieldName(item.field, item.index, survey, vi);
      if (fieldKey(item.field) === 'context') return <article key={item.field} className="space-y-3 rounded-xl border border-slate-200 bg-slate-50/60 p-3.5">
        <h4 className="text-sm font-semibold text-slate-900">{label}</h4>
        <p className="text-xs leading-5 text-slate-600">{tr('Thông tin giải thích nguồn thực hiện và việc gửi email. Đây không phải trường của hồ sơ bị chỉnh sửa. Mã đợt thao tác dùng để tìm các sự kiện cùng đợt.', 'This explains how the action originated and whether an email was sent. It is not an edited profile field. The batch reference links events from the same operation.')}</p>
        {item.before !== undefined && <div className="rounded-md border border-slate-200 bg-white p-3"><p className="mb-2 text-xs font-semibold text-slate-600">{tr('Thông tin trước đó', 'Previous action information')}</p><AuditValue value={item.before} field={item.field} vi={vi} survey={survey} tr={tr}/></div>}
        <div className="rounded-md border border-slate-200 bg-white p-3"><AuditValue value={item.after} field={item.field} vi={vi} survey={survey} tr={tr}/></div>
      </article>;
      const created = isCreate && item.after !== undefined;
      const changed = created || item.changed;
      const badge = created ? "bg-emerald-100 text-emerald-800" : changed ? "bg-amber-100 text-amber-800" : "border border-slate-200/60 bg-slate-100 text-slate-600";
      return <article key={item.field} className={`space-y-2 rounded-xl border p-3.5 ${changed ? "border-amber-300 bg-amber-50/25 shadow-xs" : "border-slate-200/60 bg-white"}`}>
        <header className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="text-sm font-semibold text-slate-900">{!isCreate && item.changed && !["context","reason","auditreason"].includes(fieldKey(item.field)) ? tr(`Cập nhật ${label.toLocaleLowerCase()}`, `Update ${label.toLocaleLowerCase()}`) : label}</h4>
          <span className={`rounded px-2 py-0.5 text-[11px] font-medium ${badge}`}>
            {created ? tr("+ Khởi tạo mới", "+ Initialized") : changed ? tr("Đã thay đổi", "Changed") : tr("Không thay đổi", "Unchanged")}
          </span>
        </header>
        {changed ? <div className="grid grid-cols-[minmax(0,1fr)_auto_minmax(0,1fr)] items-start gap-2 text-sm text-slate-800 sm:gap-3">
          <div className={`min-w-0 rounded-lg border border-slate-200 p-2.5 ${isEmptyAuditValue(item.before) ? "border-dashed bg-slate-50/70" : "bg-white"}`}>
            <p className="mb-1 text-xs font-medium text-slate-600">{tr("Trước khi đổi", "Before change")}</p>
            <AuditValue value={item.before} field={item.field} vi={vi} survey={survey} tr={tr} />
          </div>
          <ArrowRight aria-hidden="true" className="mt-5 size-4 text-amber-700" />
          <div className="min-w-0 rounded-lg border border-slate-200 bg-white p-2.5 font-medium">
            <p className="mb-1 text-xs text-slate-600">{tr("Sau khi đổi", "After change")}</p>
            <AuditValue value={item.after} field={item.field} vi={vi} survey={survey} tr={tr} />
          </div>
        </div> : <div className="flex flex-wrap items-start gap-x-2 text-sm text-slate-700">
          <span className="text-slate-600">{tr("Giá trị", "Value")}:</span>
          <div className="min-w-0"><AuditValue value={item.after} field={item.field} vi={vi} survey={survey} tr={tr} /></div>
        </div>}
      </article>;
    })}
    {!fields.length && <p className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-sm text-slate-600">{tr("Không có giá trị được ghi nhận.", "No recorded value.")}</p>}
  </section>;
}
