import test from 'node:test';
import assert from 'node:assert/strict';
import {createServer} from 'vite';

test('employee attendance details use the selected employee and period, paginate, and exclude cancelled/on-time rows',async()=>{
 const server=await createServer({configFile:false,server:{middlewareMode:true,ws:false}});
 const original=globalThis.fetch,storage=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage');
 Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{getItem:()=>null}});
 const calls:URL[]=[];
 const base={employee_id:121,employee_code:'EMP121',full_name:'Employee',check_in:'2026-11-24 08:10:00',check_out:'2026-11-24 17:00:00',working_minutes:470,overtime_minutes:0,record_status:'ACTIVE',early_mins:0,late_mins:10};
 const pages=[[
  {...base,id:1,work_date:'2026-11-24'},
  {...base,id:2,work_date:'2026-11-25',late_mins:0,early_mins:15},
 ],[
  {...base,id:3,work_date:'2026-11-26',record_status:'CANCEL'},
  {...base,id:4,work_date:'2026-11-27',late_mins:0},
 ],[]];
 globalThis.fetch=async url=>{calls.push(new URL(String(url),'http://localhost'));return Response.json({data:pages[calls.length-1],limit:2,offset:(calls.length-1)*2});};
 try{
  const {loadEmployeeAttendanceExceptions,attendanceExceptions}=await server.ssrLoadModule('/src/utils/attendanceExceptions.ts');
  const result=await loadEmployeeAttendanceExceptions('121','2026-11-23','2026-11-29',new AbortController().signal);
  assert.deepEqual(result.map((r:{id:number})=>r.id),[2,1]);assert.equal(calls.length,3);
  for(const url of calls){assert.equal(url.pathname,'/api/v1/attendance');assert.equal(url.searchParams.get('employee_id'),'121');assert.equal(url.searchParams.get('from'),'2026-11-23');assert.equal(url.searchParams.get('to'),'2026-11-29');assert.equal(url.searchParams.get('record_status'),'ACTIVE');}
  assert.deepEqual(calls.map(u=>u.searchParams.get('offset')),['0','2','4']);
  assert.deepEqual(attendanceExceptions([{...base,id:1,work_date:'2026-11-22'},{...base,id:2,employee_id:999,work_date:'2026-11-24'}],'121','2026-11-23','2026-11-29'),[]);
  const aborted=new AbortController();aborted.abort();await assert.rejects(loadEmployeeAttendanceExceptions('121','2026-11-23','2026-11-29',aborted.signal));assert.equal(calls.length,3);
 }finally{globalThis.fetch=original;if(storage)Object.defineProperty(globalThis,'sessionStorage',storage);else Reflect.deleteProperty(globalThis,'sessionStorage');await server.close();}
});
