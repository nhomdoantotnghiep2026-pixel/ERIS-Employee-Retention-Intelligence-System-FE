import test from 'node:test';
import assert from 'node:assert/strict';
import { emptyAudience, audienceSize, audienceHas, toggleAudienceEmployee, selectAllMatching } from '../src/features/surveys/surveyAudience.ts';
import { createServer } from 'vite';

test('individual recipients remain selected across pages and toggling does not mutate drafts', () => {
  const original = emptyAudience();
  const first = toggleAudienceEmployee(original, 11);
  const second = toggleAudienceEmployee(first, 205);
  assert.equal(audienceSize(second, 10), 2);
  assert.equal(audienceHas(second, 11), true);
  assert.equal(audienceHas(second, 205), true);
  assert.deepEqual(original, { mode: 'SELECTED', employeeIds: [] });
  assert.deepEqual(toggleAudienceEmployee(second, 11), { mode: 'SELECTED', employeeIds: [205] });
});
test('select all covers the whole filtered population, supports exclusions and copies filters', () => {
  const filters = { departmentId: 3 };
  const all = selectAllMatching(filters);
  filters.departmentId = 9;
  assert.equal(audienceSize(all, 106), 106);
  const excluded = toggleAudienceEmployee(all, 205);
  assert.equal(audienceSize(excluded, 106), 105);
  assert.equal(audienceHas(excluded, 205), false);
  assert.deepEqual(toggleAudienceEmployee(excluded, 205), all);
  assert.deepEqual(all, { mode: 'ALL', filters: { departmentId: 3 }, excludedEmployeeIds: [] });
});
test('invitation APIs preserve selection, filters and pagination in their dedicated contracts', async () => {
  const server = await createServer({ configFile: false, server: { middlewareMode: true, ws: false } });
  const original = globalThis.fetch;
  const storage = Object.getOwnPropertyDescriptor(globalThis, "sessionStorage");
  Object.defineProperty(globalThis, "sessionStorage", { configurable: true, value: { getItem: () => null } });
  const calls: {url: string; init?: RequestInit}[] = [];
  globalThis.fetch = async (url, init) => { calls.push({url: String(url), init}); return Response.json({data: {items: [], total: 0}}); };
  try {
    const api = await server.ssrLoadModule('/src/services/api.ts');
    await api.listSurveyInvitationCandidates({ departmentId: 3, search: 'An & B', offset: 20, limit: 10 });
    const url = new URL(calls[0].url, 'http://localhost');
    assert.equal(url.pathname.endsWith('/surveys/invitation-candidates'), true);
    assert.equal(url.searchParams.get('search'), 'An & B');
    assert.equal(url.searchParams.get('offset'), '20');
    await api.getSurveyInvitations(42);
    assert.match(calls[1].url, /\/surveys\/42\/invitations$/);
    const audience = {mode: 'SELECTED', employeeIds: [11, 205]};
    await api.updateSurveyInvitations(42, audience);
    assert.equal(calls[2].init?.method, 'PUT');
    assert.deepEqual(JSON.parse(String(calls[2].init?.body)), audience);
    await api.createSurvey({title:'Survey',categoryIds:[1],questions:[],startDate:'2026-12-01',endDate:'2026-12-10',audience});
    assert.deepEqual(JSON.parse(String(calls[3].init?.body)).audience, audience);
  } finally { globalThis.fetch = original; if (storage) Object.defineProperty(globalThis, "sessionStorage", storage); else Reflect.deleteProperty(globalThis, "sessionStorage"); await server.close(); }
});
