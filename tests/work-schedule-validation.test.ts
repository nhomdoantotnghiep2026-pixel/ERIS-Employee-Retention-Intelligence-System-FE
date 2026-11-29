import test from 'node:test';
import assert from 'node:assert/strict';
import {validScheduleDefinition,validScheduleTimeline} from '../src/utils/scheduleTimeline.ts';
test('schedule create and edit use strict same-day boundaries without breaking historical overnight attendance',()=>{
 assert.equal(validScheduleDefinition('08:00','17:00','12:00','13:00'),true);
 assert.equal(validScheduleDefinition('08:00:00','12:00:00',null,null),true);
 assert.equal(validScheduleDefinition('09:00','18:00','12:00','13:00'),true);
 for(const args of [['22:00','06:00',null,null],['08:00','08:00',null,null],['08:00','17:00','08:00','09:00'],['08:00','17:00','16:00','17:00'],['08:00','17:00','13:00','12:00'],['08:00','17:00',null,'13:00'],['99:00','17:00',null,null]] as const)assert.equal(validScheduleDefinition(...args),false);
 assert.equal(validScheduleDefinition('08:00:00.500','17:00:00','12:00:00','13:00:00'),true);
 assert.equal(validScheduleTimeline('22:00','06:00','02:00','03:00'),true);
});
