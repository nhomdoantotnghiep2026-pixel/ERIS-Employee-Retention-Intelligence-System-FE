import assert from "node:assert/strict";
import test from "node:test";
import { auditReasonText, auditAction, auditDiff, auditFieldName } from "../src/utils/auditPresentation.ts";

test("audit actions group aliases under one localized action", () => {
  assert.equal(auditAction("DEACTIVATE"), auditAction("Vô hiệu hóa"));
  assert.equal(auditAction("SOFT_DELETE"), "DEACTIVATE");
  assert.equal(auditAction("Publish"), "PUBLISH");
  assert.equal(auditAction("Đóng"), "CLOSE");
  assert.equal(auditAction("Nhập Excel"), "IMPORT");
  assert.equal(auditAction("UNKNOWN_CODE"), "OTHER");
});

test("audit diff preserves unchanged fields and ignores object key order", () => {
  const old = { title: "Survey fixture", status: "DRAFT", options: { a: 1, b: 2 }, description: null };
  const next = { title: "Survey fixture", status: "ACTIVE", options: { b: 2, a: 1 } };
  const diff = auditDiff(old, next);
  assert.deepEqual(diff.filter(item => item.changed).map(item => item.field), ["status", "description"]);
  assert.equal(auditFieldName("status", 0, true, true), "Trạng thái khảo sát");
  assert.equal(auditFieldName("created_at", 0, true, true), "Thời gian tạo bản ghi");
  assert.equal(auditFieldName("createdBy", 0, true, true), "Người tạo bản ghi");
  assert.equal(auditFieldName("internalValue", 2, false, true), "internal Value");
});

test("audit diff keeps all initialized fields including null, empty and zero values", () => {
  const fields = auditDiff(null, { title: "New survey", description: "", startDate: null, responseCount: 0 });
  assert.equal(fields.length, 4);
  assert.ok(fields.every(field => field.changed && field.before === undefined));
  assert.deepEqual(fields.map(field => field.after), ["New survey", "", null, 0]);
});

test('audit labels identify changed business fields and explain old account synchronization codes', () => {
  assert.equal(auditFieldName('full_name',0,false,true),'Họ và tên');
  assert.equal(auditFieldName('address',0,false,true),'Địa chỉ');
  assert.equal(auditFieldName('phone',0,false,true),'Số điện thoại');
  assert.equal(auditFieldName('_context',0,false,true),'Thông tin về thao tác');
  assert.equal(auditFieldName('reason',0,false,true),'Lý do thao tác');
  assert.match(auditReasonText('USER_REQUESTED_SYNC_WITH_INACTIVE_EMPLOYEE',true),/hồ sơ nhân viên đã ngừng hoạt động/);
});

test('action context uses meaningful batch and email labels and explains sample-account setup', () => {
  assert.equal(auditFieldName('batch',0,false,true),'Mã đợt thao tác (để tra cứu)');
  assert.equal(auditFieldName('emailSent',0,false,true),'Gửi email thông báo');
  assert.equal(auditFieldName('_context',0,false,false),'About this action');
  assert.equal(auditReasonText('USER_REQUESTED_DEMO_ACCOUNT_SETUP',true),'Chuẩn bị tài khoản cho bộ dữ liệu mẫu theo yêu cầu.');
  assert.equal(auditReasonText('USER_REQUESTED_DEMO_ACCOUNT_SETUP',false),'Accounts prepared for the sample dataset as requested.');
  assert.equal(auditReasonText('Unknown source',true),'Unknown source');
});
