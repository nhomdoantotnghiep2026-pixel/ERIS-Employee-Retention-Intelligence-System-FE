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
  context: ['Thông tin về thao tác','About this action'], batch: ['Mã đợt thao tác (để tra cứu)','Action batch reference'], emailsent: ['Gửi email thông báo','Notification email'], reason: ['Lý do thao tác','Reason'], auditreason: ['Lý do thay đổi','Change reason'],
  source: ['Nguồn thao tác','Source'], changesource: ['Nguồn thay đổi','Change source'], actorid: ['Người thực hiện','Actor ID'],
  employmentstatus: ['Trạng thái hồ sơ nhân viên','Employee profile status'], recordstatus: ['Trạng thái bản ghi','Record status'],
  workscheduleid: ['Lịch làm việc','Work schedule'], shiftid: ['Ca làm việc','Shift'], shifttype: ['Mã ca','Shift code'],
  starttime: ['Giờ bắt đầu ca','Shift start'], endtime: ['Giờ kết thúc ca','Shift end'], breakstart: ['Bắt đầu nghỉ giữa ca','Break start'], breakend: ['Kết thúc nghỉ giữa ca','Break end'],
  workingdays: ['Ngày làm việc','Working days'], workdate: ['Ngày chấm công','Work date'], checkin: ['Giờ vào','Check-in'], checkout: ['Giờ ra','Check-out'],
  workingminutes: ['Phút làm việc','Working minutes'], overtimeminutes: ['Phút tăng ca','Overtime minutes'], latemins: ['Phút đi muộn','Late minutes'], earlymins: ['Phút về sớm','Early minutes'],
  attendancestatus: ['Tình trạng chấm công','Attendance status'], cancellationreason: ['Lý do hủy','Cancellation reason'], cancelledby: ['Người hủy','Cancelled by'],
  employee: ['Hồ sơ nhân viên','Employee profile'], educations: ['Học vấn','Education'], initialjobhistory: ['Vị trí khi vào làm','Initial position'],
  educationlevel: ['Trình độ học vấn','Education level'], fieldofstudy: ['Ngành học','Field of study'], institution: ['Trường đào tạo','Institution'], graduationyear: ['Năm tốt nghiệp','Graduation year'],
  joblevel: ['Cấp bậc','Job level'], changetype: ['Loại thay đổi công việc','Job change type'], distancefromhomekm: ['Khoảng cách đến công ty','Distance to company'],
  code: ['Mã','Code'], note: ['Ghi chú','Note'], warning: ['Cảnh báo','Warning'], notice: ['Thông báo','Notice'], sourceid: ['Mã nguồn','Source ID'],
  question: ['Câu hỏi','Question'], questions: ['Các câu hỏi','Questions'], participants: ['Người tham gia','Participants'], employeeids: ['Nhân viên được chọn','Selected employees'],
  total: ['Tổng số','Total'], created: ['Đã tạo','Created'], failed: ['Không thành công','Failed'], rows: ['Các dòng dữ liệu','Data rows'],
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
  return fieldNames[key]?.[vi ? 0 : 1] ?? field.replace(/^_/, '').replace(/([a-z])([A-Z])/g, '$1 $2').replace(/_/g, ' ');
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

export function auditReasonText(value: string, vi: boolean) {
  const labels: Record<string,[string,string]> = {
    USER_REQUESTED_DEMO_ACCOUNT_SETUP: ['Chuẩn bị tài khoản cho bộ dữ liệu mẫu theo yêu cầu.','Accounts prepared for the sample dataset as requested.'],
    USER_REQUESTED_SYNC_WITH_INACTIVE_EMPLOYEE: ['Đồng bộ trạng thái tài khoản theo hồ sơ nhân viên đã ngừng hoạt động.','Account status synchronized with an inactive employee profile.'],
    MANUAL: ['Nhập thủ công','Manual entry'], IMPORT: ['Nhập từ tệp','File import'], SELF_SERVICE: ['Nhân viên tự cập nhật','Employee self-service'],
  };
  return labels[value]?.[vi?0:1] ?? value;
}
