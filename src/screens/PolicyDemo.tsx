import { useLanguage } from '../context/LanguageContext';
import { useAutoDismissState } from '../hooks/useAutoDismissState';
import { useEffect, useState, type FormEvent } from 'react';
import { Dialog } from 'radix-ui';
import { SelectControl } from '../components/ui/select-control';
import { AppShell } from '../components/AppShell';
import { Button, Card, SectionHeader } from '../components/ui';
import { ApiError, createRetentionPolicy, deleteRetentionPolicy, createPolicyDemo, getApiErrorMessage, getPolicyPrediction, getPolicyRecommendation, getRetentionPolicy, listEducationEmployees, listPolicyRecommendations, listRetentionPolicies, type PolicyPrediction, type PolicyRecommendation, type RetentionPolicy, type RetentionPolicyInput } from '../services/api';

const emptyPolicy: RetentionPolicyInput = { code: '', name: '', description: '', status: 'ACTIVE' };
const fieldClass = 'mt-1 w-full rounded-md border border-slate-300 px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-orange-600';

export default function PolicyDemo() {
  const { t, language } = useLanguage();
  const tr = (vi: string, en: string) => language === 'vi' ? vi : en;
  const [employees, setEmployees] = useState<Array<{id:number; employeeCode:string; fullName:string; employmentStatus:string}>>([]);
  const [selected, setSelected] = useState<number[]>([]);
  const [policies, setPolicies] = useState<RetentionPolicy[]>([]);
  const [recommendations, setRecommendations] = useState<PolicyRecommendation[]>([]);
  const [detail, setDetail] = useState<PolicyPrediction | null>(null);
  const [policy, setPolicy] = useState<RetentionPolicy | null>(null);
  const [error, setError] = useAutoDismissState();
  const [busy, setBusy] = useState(false);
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
  useEffect(() => { let active=true; setError(''); void Promise.all([listEducationEmployees(), listRetentionPolicies(), listPolicyRecommendations()]).then(([e,p,r]) => { if (active) {setEmployees(e.data.filter(x => x.employmentStatus === 'ACTIVE'));setPolicies(p.data);setRecommendations(r.data);} }).catch(e => { if (active) setError(getApiErrorMessage(e, 'Không tải được dữ liệu chính sách.')); }); return () => {active=false;}; }, [reload]);
  async function create() {
    if (!selected.length || busy || !window.confirm(t('Tạo kết quả minh họa cố định cho các nhân viên đã chọn? Thao tác này ghi một đợt mới vào hệ thống.'))) return;
    setBusy(true); setError('');
    try { const result=await createPolicyDemo(selected); setDetail(result.results[0] || null); setReload(x=>x+1); }
    catch(e) {setError(getApiErrorMessage(e, 'Không tạo được kết quả minh họa.'));} finally {setBusy(false);}
  }
  return <AppShell breadcrumb={['Retention', 'Policy demo']}><SectionHeader title={t("Minh họa đề xuất chính sách")} description={t("Kết quả cố định để kiểm thử giao diện, không phải dự đoán thực tế hoặc kết quả mô hình.")} />
    {error && <p role="alert" className="mb-4 rounded-xl bg-red-50 p-4 text-red-700">{t(error)}</p>}
    <Card className="mb-5 p-5"><h2 className="font-bold">{t("Chọn nhân viên để tạo kết quả minh họa")}</h2><p className="mt-2 text-sm text-slate-600">{t("Chỉ chọn nhân viên có hồ sơ đang hoạt động. Mỗi lần tạo sẽ ghi một đợt mới.")}</p><div className="mt-4 grid max-h-56 gap-2 overflow-auto sm:grid-cols-2">{employees.map(e=><label key={e.id} className="flex gap-2 text-sm"><input type="checkbox" checked={selected.includes(e.id)} onChange={event=>setSelected(v=>event.target.checked ? [...v,e.id] : v.filter(id=>id!==e.id))}/>{e.employeeCode} · {e.fullName}</label>)}</div><Button className="mt-4" disabled={busy || !selected.length || selected.length>100} onClick={()=>void create()}>{t("Tạo kết quả minh họa")}</Button></Card>
    {detail && <Card className="mb-5 p-5"><div className="flex justify-between"><h2 className="font-bold">{t("Kết quả:")}{detail.employee.fullName}</h2><Button variant="secondary" onClick={()=>setDetail(null)}>{t("Đóng")}</Button></div><p className="mt-2 text-sm">{t("Nguồn:")}{t(detail.dataSource)} {t("· Mức rủi ro:")}{t(detail.riskLevel)} · {(detail.attritionProbability*100).toFixed(1)}%</p>{detail.explanationScale && <p className="mt-2 text-sm text-amber-700">{t("Giải thích minh họa, không phải SHAP thực tế.")}</p>}{detail.explanations.map(e=><p key={e.id} className="mt-2 text-sm">{t(e.featureName)}: {e.impactValue ?? '—'} · {t(e.impactDirection)}</p>)}</Card>}
    {policy && <Card className="mb-5 p-5"><div className="flex justify-between"><h2 className="font-bold">{t(policy.name)}</h2><Button variant="secondary" onClick={()=>setPolicy(null)}>{t("Đóng")}</Button></div><p className="mt-2 text-sm">{t(policy.description)}</p></Card>}
    <Card className="mb-5 p-5"><h2 className="font-bold">{t("Đề xuất đã lưu")}</h2>{recommendations.map(r=><div key={r.id} className="mt-3 rounded-xl border border-slate-200 p-4"><p className="font-medium">{r.employee.fullName} · {t(r.policy.name)}</p><p className="mt-1 text-sm">{t(r.reason)} · {t(r.dataSource)}</p><div className="mt-3 flex gap-2"><Button size="sm" variant="info" onClick={()=>void getPolicyRecommendation(r.id).then(x=>setPolicy(x.data.policy)).catch(e=>setError(getApiErrorMessage(e, 'Could not load details.')))}>{t("Chi tiết đề xuất")}</Button><Button size="sm" variant="warning" onClick={()=>void getPolicyPrediction(r.predictionResultId).then(x=>setDetail(x.data)).catch(e=>setError(getApiErrorMessage(e, 'Could not load details.')))}>{t("Xem kết quả")}</Button></div></div>)}{!recommendations.length && <p className="mt-3 text-sm text-slate-500">{t("Chưa có đề xuất.")}</p>}</Card>
    <Card className="p-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-bold">{t('Danh mục chính sách')}</h2>
        <Button type="button" onClick={() => openPolicyAction('create')}>{tr('Tạo chính sách', 'Create policy')}</Button>
      </div>
      {policyNotice && <p role="status" className="mt-3 text-sm text-emerald-800">{policyNotice}</p>}
      {policies.map(item => <div key={item.id} className="mt-3 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="font-medium">{item.name}</p>
          <p className="text-sm text-slate-600">{item.code} · {item.status === 'ACTIVE' ? tr('Đang hoạt động', 'Active') : tr('Ngừng hoạt động', 'Inactive')}</p>
        </div>
        <div className="flex gap-2">
          <Button type="button" size="sm" variant="secondary" onClick={() => void getRetentionPolicy(item.id).then(result => setPolicy(result.data)).catch(cause => setError(getApiErrorMessage(cause, 'Could not load details.')))}>{t('Chi tiết')}</Button>
          <Button type="button" size="sm" variant="secondary" className="text-red-700" onClick={() => openPolicyAction(item)}>{tr('Xóa', 'Delete')}</Button>
        </div>
      </div>)}
      {!policies.length && <p className="mt-3 text-sm text-slate-600">{t('Chưa có chính sách.')}</p>}
    </Card>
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
              <label className="block text-sm font-medium">{tr('Trạng thái', 'Status')}
                <SelectControl className={fieldClass} disabled={policyBusy} value={draft.status} onChange={event => setDraft({ ...draft, status: event.target.value === 'INACTIVE' ? 'INACTIVE' : 'ACTIVE' })}>
                  <option value="ACTIVE">{tr('Đang hoạt động', 'Active')}</option>
                  <option value="INACTIVE">{tr('Ngừng hoạt động', 'Inactive')}</option>
                </SelectControl>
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
