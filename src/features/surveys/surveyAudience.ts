import type { SurveyAudienceInput, SurveyInvitationFilters } from '../../services/api';

export const emptyAudience = (): SurveyAudienceInput => ({ mode: 'SELECTED', employeeIds: [] });
export function audienceSize(value: SurveyAudienceInput, matchedTotal: number) {
  return value.mode === 'SELECTED' ? value.employeeIds.length : Math.max(0, matchedTotal - (value.excludedEmployeeIds?.length ?? 0));
}
export function audienceHas(value: SurveyAudienceInput, id: number) {
  return value.mode === 'SELECTED' ? value.employeeIds.includes(id) : !(value.excludedEmployeeIds ?? []).includes(id);
}
export function toggleAudienceEmployee(value: SurveyAudienceInput, id: number): SurveyAudienceInput {
  if (value.mode === 'SELECTED') {
    return { mode: 'SELECTED', employeeIds: value.employeeIds.includes(id) ? value.employeeIds.filter(item => item !== id) : [...value.employeeIds, id] };
  }
  const excluded = value.excludedEmployeeIds ?? [];
  return { ...value, excludedEmployeeIds: excluded.includes(id) ? excluded.filter(item => item !== id) : [...excluded, id] };
}
export function selectAllMatching(filters: SurveyInvitationFilters): SurveyAudienceInput {
  return { mode: 'ALL', filters: { ...filters }, excludedEmployeeIds: [] };
}
