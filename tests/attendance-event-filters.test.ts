import test from "node:test";
import assert from "node:assert/strict";
import { matchesEvent, needsAttendanceReview } from "../src/utils/attendanceEventFilters.ts";
const base = {record_status:"ACTIVE", attendance_status:"PRESENT", late_mins:0, early_mins:0, overtime_minutes:0, check_in:"08:00", check_out:"17:00"};
test("review counts four records once even when a record is both late and early",()=>{
 const rows=[{...base,late_mins:10},{...base,early_mins:15},{...base,late_mins:5,early_mins:20},{...base,attendance_status:"ABSENT",check_in:null,check_out:null}];
 assert.equal(rows.filter(needsAttendanceReview).length,4);
 const groups = ["LATE", "EARLY", "LATE_EARLY", "ABSENT"] as const;
 rows.forEach((row, index) => {
   assert.deepEqual(groups.filter(group => matchesEvent(row, group)), [groups[index]]);
 });
});
test("on time, overtime only, holidays, leave, missing punch and cancelled records are not review exceptions",()=>{
 for(const row of [base,{...base,overtime_minutes:60},{...base,attendance_status:"HOLIDAY",check_in:null,check_out:null},{...base,attendance_status:"ON_LEAVE",check_in:null,check_out:null},{...base,check_out:null},{...base,record_status:"CANCELLED",late_mins:20,early_mins:10}])assert.equal(needsAttendanceReview(row),false);
 assert.equal(matchesEvent({...base,record_status:"CANCELLED",late_mins:20,early_mins:10},"LATE_EARLY"),false);
});
