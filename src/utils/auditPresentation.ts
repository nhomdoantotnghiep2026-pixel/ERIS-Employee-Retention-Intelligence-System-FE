export const auditActions = {
  CREATE: ["Tạo mới", "Create"],
  UPDATE: ["Cập nhật", "Update"],
  PUBLISH: ["Phát hành", "Publish"],
  IMPORT: ["Nhập tệp Excel", "Import Excel file"],
  DEACTIVATE: ["Vô hiệu hóa", "Deactivate"],
  CLOSE: ["Đóng", "Close"],
  DELETE: ["Xóa", "Delete"],
  OTHER: ["Hoạt động khác", "Other activity"],
} as const;

export type AuditAction = keyof typeof auditActions;

export const normalizeAuditText = (value: string) =>
  value.trim().toLocaleLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu, "").replace(/đ/g, "d");

const actionAliases = new Map<string, AuditAction>(Object.entries(auditActions).flatMap(([key, labels]) =>
  [key, ...labels].map(label => [normalizeAuditText(label), key as AuditAction] as const)));
for (const [alias, action] of [
  ["SOFT_DELETE", "DEACTIVATE"], ["LOCK", "DEACTIVATE"], ["UNLOCK", "UPDATE"],
  ["Nhập Excel", "IMPORT"], ["Khóa tài khoản", "DEACTIVATE"], ["Mở khóa", "UPDATE"],
] as const) actionAliases.set(normalizeAuditText(alias), action);

export function auditAction(value: string | null): AuditAction {
  return actionAliases.get(normalizeAuditText(value ?? "")) ?? "OTHER";
}

export const fieldKey = (field: string) => field.toLowerCase().replace(/[^a-z0-9]/g, "");
const fieldNames: Record<string, [string, string]> = {
  title: ["Tiêu đề", "Title"], description: ["Mô tả chi tiết", "Description"],
  status: ["Trạng thái", "Status"], startdate: ["Ngày bắt đầu", "Start date"], enddate: ["Ngày kết thúc", "End date"],
  createdat: ["Thời gian tạo bản ghi", "Created at"], updatedat: ["Thời gian cập nhật gần nhất", "Last updated"],
  createdby: ["Người tạo bản ghi", "Record creator"], id: ["Mã định danh (ID)", "Identifier (ID)"],
  name: ["Tên", "Name"], fullname: ["Họ và tên", "Full name"], email: ["Email", "Email"],
  employeeid: ["Mã hồ sơ nhân viên", "Employee record ID"], employeecode: ["Mã nhân viên", "Employee code"],
  userid: ["Mã tài khoản", "Account ID"], role: ["Vai trò", "Role"], roleid: ["Mã vai trò", "Role ID"],
  departmentid: ["Mã phòng ban", "Department ID"], positionid: ["Mã vị trí", "Position ID"],
  phone: ["Số điện thoại", "Phone"], address: ["Địa chỉ", "Address"], gender: ["Giới tính", "Gender"],
  dateofbirth: ["Ngày sinh", "Date of birth"], hiredate: ["Ngày vào làm", "Hire date"],
  employmenttype: ["Hình thức làm việc", "Employment type"], currentsalary: ["Lương hiện tại", "Current salary"],
  questiontext: ["Nội dung câu hỏi", "Question text"], questiontype: ["Loại câu hỏi", "Question type"],
  questioncount: ["Số câu hỏi", "Question count"], responsecount: ["Số phản hồi", "Response count"],
  options: ["Phương án", "Options"], label: ["Nhãn", "Label"], value: ["Giá trị", "Value"],
};

export function auditFieldName(field: string, index: number, survey: boolean, vi: boolean) {
  const key = fieldKey(field);
  if (key === "title" && survey) return vi ? "Tiêu đề khảo sát" : "Survey title";
  if (key === "status" && survey) return vi ? "Trạng thái khảo sát" : "Survey status";
  return fieldNames[key]?.[vi ? 0 : 1] ?? (vi ? `Trường dữ liệu ${index + 1}` : `Field ${index + 1}`);
}

export function auditFields(value: unknown): Record<string, unknown> {
  if (value == null) return {};
  return typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : { value };
}

export function auditDiff(oldValue: unknown, newValue: unknown) {
  const before = auditFields(oldValue), after = auditFields(newValue);
  const stable = (value: unknown) => JSON.stringify(value, (_key, item) =>
    item && typeof item === "object" && !Array.isArray(item)
      ? Object.fromEntries(Object.keys(item).sort().map(key => [key, item[key]]))
      : item);
  return [...new Set([...Object.keys(before), ...Object.keys(after)])].map((field, index) => ({
    field, index, before: before[field], after: after[field], changed: stable(before[field]) !== stable(after[field]),
  }));
}
