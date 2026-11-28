import assert from "node:assert/strict";
import test from "node:test";
import { auditAction, auditDiff, auditFieldName } from "../src/utils/auditPresentation.ts";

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
  assert.equal(auditFieldName("internalValue", 2, false, true), "Trường dữ liệu 3");
});

test("audit diff keeps all initialized fields including null, empty and zero values", () => {
  const fields = auditDiff(null, { title: "New survey", description: "", startDate: null, responseCount: 0 });
  assert.equal(fields.length, 4);
  assert.ok(fields.every(field => field.changed && field.before === undefined));
  assert.deepEqual(fields.map(field => field.after), ["New survey", "", null, 0]);
});
