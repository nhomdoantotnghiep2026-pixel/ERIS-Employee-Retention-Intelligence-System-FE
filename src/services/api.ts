import type { UnifiedAnalyzeRequest, UnifiedAnalyzeResponse } from "../components/ai-workspace/unifiedContract";
const API_BASE_URL = (import.meta.env.VITE_API_BASE_URL || '/api').replace(/\/$/, '');
const BACKEND_ROOT_URL = API_BASE_URL.replace(/\/api$/, '');
const ADMIN_API_BASE_URL = (import.meta.env.VITE_ADMIN_API_BASE_URL || '').replace(/\/$/, '');
export const SESSION_EXPIRED_EVENT = 'eris:session-expired';
let lastExpiredAccessToken: string | null = null;

function notifySessionExpired(accessToken: string) {
  if (lastExpiredAccessToken === accessToken) return;
  lastExpiredAccessToken = accessToken;
  try {
    sessionStorage.removeItem?.('eris-user');
    sessionStorage.removeItem?.('eris-access-token');
  } catch {
    // Session cleanup must never replace the original API error.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(SESSION_EXPIRED_EVENT));
}

const isAdminAccount = (user?: ApiUser) => {
  const role = (typeof user?.role === 'string' ? user.role : user?.role?.name)?.trim().toUpperCase();
  return role ? role === 'ADMIN' || role === 'SYSTEM ADMINISTRATOR' : user?.roleId === 1;
};

export interface AttendanceLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number;
}

export interface AttendanceRecord {
  checkIn: string | null;
  checkOut: string | null;
  workDate: string;
  workingMinutes: number;
  overtimeMinutes: number;
  attendanceStatus: string;
}

export interface TodayAttendance {
  date: string;
  serverTime: string;
  timeZone: string;
  workday: boolean;
  checkedIn: boolean;
  checkedOut: boolean;
  checkedInAt: string | null;
  checkedOutAt: string | null;
  attendance: AttendanceRecord | null;
}

export interface AttendanceResult {
  status: 'INSIDE' | 'OUTSIDE' | 'LOW_ACCURACY';
  persisted: boolean;
  distanceMeters: number;
  accuracyMeters: number;
  allowedRadiusMeters: number;
  attendance?: AttendanceRecord;
}

export function getAttendanceConfig(signal?: AbortSignal) {
  return request<{
    companyLocation: { latitude: number; longitude: number };
    allowedRadiusMeters: number;
    maximumAccuracyMeters: number;
    timeZone: string;
    workStart: string;
    workEnd: string;
    lunchStart: string;
    lunchEnd: string;
    storage: string;
    mockMode: boolean;
  }>('/v1/attendance/config', { signal, cache: 'no-store' });
}

export interface CompanyLocation {
  address: string;
  latitude: number;
  longitude: number;
  source: 'env' | 'redis';
  updatedAt: string | null;
  updatedBy: number | null;
}

export interface CompanyLocationResponse {
  data: CompanyLocation;
  allowedRadiusMeters: number;
  message?: string;
}

export function getCompanyLocation(signal?: AbortSignal) {
  return request<CompanyLocationResponse>('/v1/attendance/company-location', {
    signal,
    cache: 'no-store',
  });
}

export function updateCompanyLocation(input: Pick<CompanyLocation, 'address' | 'latitude' | 'longitude'>) {
  return request<CompanyLocationResponse>('/v1/attendance/company-location', {
    method: 'PUT',
    body: JSON.stringify(input),
  });
}

export function getTodayAttendance(signal?: AbortSignal) {
  return request<TodayAttendance>('/v1/attendance/today', { signal, cache: 'no-store' });
}

export interface LeaveHistory { id: number; fromStatus: string | null; toStatus: string; note: string | null; actorName: string | null; actorRole: string | null; createdAt: string }
export interface LeaveRequest { id: number; employeeId: number; employeeCode?: string; fullName?: string; fromDate: string; toDate: string; reason: string; status: string; effectiveStatus: string | null; histories: LeaveHistory[] }
export interface AttendanceHoliday {
  id: number;
  name: string;
  start_date: string;
  end_date: string;
  status: string;
  description?: string | null;
  warnings?: Array<{ code: string }>;
  references?: { attendance: boolean; leave: boolean };
}
export type AttendanceHolidayInput = Pick<AttendanceHoliday, 'name' | 'start_date' | 'end_date' | 'description'>;
export function listLeaveRequests(own: boolean, signal?: AbortSignal) {
  return request<{data: LeaveRequest[]}>(`/v1/attendance/leave-requests${own ? '/me' : ''}`, { signal, cache: 'no-store' });
}
export function createLeaveRequest(input: {fromDate: string; toDate: string; reason: string}) {
  return request<{data: LeaveRequest}>('/v1/attendance/leave-requests', { method: 'POST', body: JSON.stringify(input) });
}
export function getLeaveHistory(id: number) {
  return request<{data: LeaveRequest}>(`/v1/attendance/leave-requests/${id}/history`, { cache: 'no-store' });
}
export function reviewLeaveRequest(id: number, decision: 'APPROVED' | 'REJECTED', reviewNote: string, cancellation = false) {
  return request(`/v1/attendance/leave-requests/${id}${cancellation ? '/cancellation' : ''}`, { method: 'PATCH', body: JSON.stringify({decision, reviewNote}) });
}
export function cancelLeaveRequest(id: number, reason: string) {
  return request(`/v1/attendance/leave-requests/${id}/cancellation`, { method: 'POST', body: JSON.stringify({reason}) });
}
export function listAttendanceHolidays(signal?: AbortSignal, filters?: {
  from: string; to: string; status: string; limit: number; offset: number;
}) {
  const params = new URLSearchParams();
  if (filters) {
    for (const [key, value] of Object.entries(filters)) {
      if (value !== '') params.set(key, String(value));
    }
  }
  const query = params.size ? `?${params}` : '';
  return request<{data: AttendanceHoliday[]}>(`/v1/attendance/holidays${query}`, { signal, cache: 'no-store' });
}
export function createAttendanceHoliday(input: AttendanceHolidayInput) {
  return request('/v1/attendance/holidays', { method: 'POST', body: JSON.stringify(input) });
}
export function updateAttendanceHoliday(id: number, input: AttendanceHolidayInput) {
  return request(`/v1/attendance/holidays/${id}`, { method: 'PUT', body: JSON.stringify(input) });
}
export function deleteAttendanceHoliday(id: number) {
  return request<void>(`/v1/attendance/holidays/${id}`, { method: 'DELETE' });
}

export function getBackendHealth(signal?: AbortSignal) {
  return request<{ status: string }>('/health', { signal, cache: 'no-store' }, BACKEND_ROOT_URL);
}

export interface RetentionPolicy { id: number | string; code: string; name: string; description: string | null; targetFactor: string | null; status: string; createdAt?: string | null }
export interface PolicyRecommendation { id: number; predictionResultId: number; employee: { id: number; employeeCode: string; fullName: string }; policy: RetentionPolicy; reason: string; priority: string; status: string; dataSource: string }
export interface PolicyPrediction { id: number; employee: PolicyRecommendation['employee']; attritionProbability: number; riskLevel: string; dataSource: string; explanationScale?: string; explanations: Array<{ id: number; featureName: string; impactValue: number | null; impactDirection: string }>; recommendations: PolicyRecommendation[] }
export function createPolicyDemo(employeeIds: number[]) { return request<{dataSource: string; modelInvoked: boolean; results: PolicyPrediction[]}>('/prediction-results/demo', {method:'POST', body:JSON.stringify({employeeIds})}); }
export function getPolicyPrediction(id: number) { return request<{data: PolicyPrediction}>(`/prediction-results/${id}`, {cache:'no-store'}); }
export function listRetentionPolicies() { return request<{data: RetentionPolicy[]}>('/retention-policies', {cache:'no-store'}); }
export type RetentionPolicyInput = { code: string; name: string; description: string; status?: 'ACTIVE' | 'INACTIVE' };
export function createRetentionPolicy(input: RetentionPolicyInput) {
  return request<{data: RetentionPolicy}>('/retention-policies', { method: 'POST', body: JSON.stringify(input) });
}
export function deleteRetentionPolicy(id: RetentionPolicy['id']) {
  return request<void>(`/retention-policies/${encodeURIComponent(id)}`, { method: 'DELETE' });
}
export function getRetentionPolicy(id: RetentionPolicy['id']) { return request<{data: RetentionPolicy}>(`/retention-policies/${id}`, {cache:'no-store'}); }
export function listPolicyRecommendations() { return request<{data: PolicyRecommendation[]}>('/policy-recommendations', {cache:'no-store'}); }
export function getPolicyRecommendation(id: number) { return request<{data: PolicyRecommendation}>(`/policy-recommendations/${id}`, {cache:'no-store'}); }

export interface EmployeeEducation {
  id: number;
  employeeId: number;
  educationLevel: string | null;
  fieldOfStudy: string | null;
  institution: string | null;
  graduationYear: number | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt: string;
  updatedAt: string;
}

export interface EducationInstitution {
  id: string;
  institution: string;
  country?: string | null;
  display?: string;
  address?: string | null;
  website?: string | null;
  source: 'ROR' | 'VIETMAP';
  levelFit?: string;
  levelWarning?: string | null;
}

export interface EmployeeJobHistory {
  id: number;
  employeeId: number;
  employeeCode?: string;
  employeeName?: string;
  departmentId: number | null;
  departmentName: string | null;
  positionId: number | null;
  positionName: string | null;
  jobLevel: number | null;
  managerId: number | null;
  changeType: 'HIRE' | 'PROMOTION' | 'ROLE_CHANGE';
  startDate: string;
  endDate: string | null;
  createdAt: string;
}

export interface EmployeeWorkExperience {
  id: number;
  employeeId: number;
  employeeCode?: string;
  fullName?: string;
  companyName: string;
  positionTitle: string;
  startDate: string;
  endDate: string | null;
  status: 'ACTIVE' | 'INACTIVE' | 'IN_PROCESS';
  createdAt: string;
  updatedAt: string;
}

export interface SurveySummary {
  id: number;
  title: string;
  description: string | null;
  startDate: string | null;
  endDate: string | null;
  status: 'DRAFT' | 'ACTIVE' | 'CLOSED';
  createdAt?: string;
  updatedAt?: string;
  createdBy?: number;
  createdByName?: string | null;
  questionCount?: number;
  responseCount?: number;
  invitedCount?: number;
  participantCount?: number;
  targetAudienceCount?: number;
}

export type SurveyQuestionType = 'TEXT' | 'SINGLE_CHOICE' | 'MULTIPLE_CHOICE' | 'RATING';
export type SurveyChoiceOption = { code: string; label: string };
export type SurveyAnswerConfig =
  | { min: 1; max: 5; labels: string[]; templateCode?: string }
  | { options: SurveyChoiceOption[] }
  | null;

export interface SurveyQuestion {
  id: number;
  surveyId?: number;
  questionText: string;
  categoryId: number;
  questionType: SurveyQuestionType;
  answerConfig: SurveyAnswerConfig;
  displayOrder: number;
  isRequired: boolean;
  isSatisfactionCore: boolean;
}

export interface AvailableSurvey extends SurveySummary {
  questionCount: number;
}

export type SurveyAnswerValue = number | string | { selectedCodes: string[] };

export interface SurveyResponse {
  responseId: number;
  surveyId: number;
  submittedAt: string;
  satisfactionScore: number;
}

export interface SurveyParticipant {
  responseId: number;
  employeeId: number;
  submittedAt: string | null;
  status: 'SUBMITTED' | 'NOT_SUBMITTED';
  satisfactionScore?: number | null;
  employeeCode: string;
  fullName: string;
  surveyId?: number;
  surveyTitle?: string;
  answerCount?: number;
  departmentName?: string | null;
}

export interface SurveyParticipantResponse extends SurveyParticipant {
  answers: Array<{
    questionId: number;
    answerValue: SurveyAnswerValue;
    comment: string | null;
    questionText?: string;
    questionType?: SurveyQuestionType;
    displayOrder?: number;
    categoryId?: number;
    categoryName?: string | null;
    answerConfig?: SurveyAnswerConfig;
    isSatisfactionCore?: boolean;
    displayAnswer?: string | number | null;
    selectedOptions?: SurveyChoiceOption[];
  }>;
}

export interface SurveyCatalogQuestion extends SurveyQuestionInput {
  catalogQuestionId: number;
  templateCode?: string;
  bankCode?: string;
}

export interface SurveyCategory {
  id: number;
  name: string;
  description: string | null;
  defaultQuestions: SurveyCatalogQuestion[];
  questionBank: SurveyCatalogQuestion[];
}

export interface SurveyResults {
  survey: SurveySummary;
  invitedCount: number;
  responseCount: number;
  completionRate: number | null;
  categoryScores: Array<{
    categoryId: number;
    name: string;
    description: string | null;
    responseCount: number;
    satisfactionScore: number | null;
  }>;
  questions: Array<SurveyQuestion & {
    answers?: Array<{
      responseId: number;
      questionId: number;
      answerValue: SurveyAnswerValue;
      comment: string | null;
    }>;
    answerCount: number;
    averageScore: number | null;
    options: Array<SurveyChoiceOption & { count: number }>;
  }>;
}

export interface SurveyQuestionInput {
  questionText: string;
  categoryId: number;
  questionType: SurveyQuestionType;
  answerConfig: SurveyAnswerConfig;
  displayOrder: number;
}

export function listSurveys(signal?: AbortSignal) {
  return request<{ data: SurveySummary[] }>('/surveys', { signal, cache: 'no-store' });
}

export function listAvailableSurveys(signal?: AbortSignal) {
  return request<{ data: AvailableSurvey[] }>('/surveys/available', { signal, cache: 'no-store' });
}

export function listSurveyCategories(signal?: AbortSignal) {
  return request<{ data: SurveyCategory[] }>('/surveys/categories', { signal, cache: 'no-store' });
}

export function getSurveyForEmployee(id: number, signal?: AbortSignal) {
  return request<{ data: SurveySummary & { questions: SurveyQuestion[] } }>(`/surveys/${id}`, { signal, cache: 'no-store' });
}

export interface SurveyInvitationFilters {
  search?: string;
  departmentId?: number;
  positionId?: number;
  employmentType?: 'FULL_TIME' | 'PART_TIME' | 'CONTRACT';
}
export type SurveyAudienceInput =
  | { mode: 'SELECTED'; employeeIds: number[] }
  | { mode: 'ALL'; filters?: SurveyInvitationFilters; excludedEmployeeIds?: number[] };
export interface SurveyInvitationCandidate {
  employeeId: number;
  employeeCode: string;
  fullName: string;
  email: string;
  departmentId: number | null;
  departmentName: string | null;
  positionId: number | null;
  positionName: string | null;
  employmentType: string | null;
  isInvited: boolean;
}
export interface SurveyInvitation extends Omit<SurveyInvitationCandidate, 'isInvited' | 'employmentType'> {
  responseId: number;
  employmentStatus: string;
  submittedAt: string | null;
  eligible: boolean;
}
export function listSurveyInvitationCandidates(
  filters: SurveyInvitationFilters & { limit?: number; offset?: number } = {},
  surveyId?: number,
  signal?: AbortSignal,
) {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters))
    if (value !== undefined && value !== '') query.set(key, String(value));
  const path = surveyId === undefined ? '/surveys/invitation-candidates' : `/surveys/${surveyId}/invitation-candidates`;
  return request<{ data: { items: SurveyInvitationCandidate[]; total: number; limit: number; offset: number } }>(
    `${path}${query.size ? '?' + query.toString() : ''}`, { signal, cache: 'no-store' },
  );
}
export function getSurveyInvitations(id: number, signal?: AbortSignal) {
  return request<{ data: { surveyId: number; status: SurveySummary['status']; invitedCount: number; items: SurveyInvitation[] } }>(
    `/surveys/${id}/invitations`, { signal, cache: 'no-store' },
  );
}
export function updateSurveyInvitations(id: number, audience: SurveyAudienceInput) {
  return request<{ data: { surveyId: number; invitedCount: number; employeeIds: number[] } }>(
    `/surveys/${id}/invitations`, { method: 'PUT', body: JSON.stringify(audience) },
  );
}

export function createSurvey(input: { title: string; description?: string | null; categoryIds: number[]; questions: SurveyQuestionInput[]; startDate: string; endDate: string; audience?: SurveyAudienceInput }) {
  return request<{ data: SurveySummary }>('/surveys', {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function publishSurvey(id: number) {
  return request<{ message: string; data: SurveySummary }>(`/surveys/${id}/publish`, { method: 'POST' });
}

export function updateSurvey(id: number, input: Partial<Pick<SurveySummary, 'title' | 'description' | 'startDate' | 'endDate'>>) {
  return request<{ data: SurveySummary }>(`/surveys/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function closeSurvey(id: number) {
  return request<{ data: SurveySummary }>(`/surveys/${id}/close`, { method: 'POST' });
}

export function getSurveyResponse(id: number, responseId: number, signal?: AbortSignal) {
  return request<{ data: SurveyParticipantResponse }>(`/surveys/${id}/responses/${responseId}`, { signal, cache: 'no-store' });
}

export function getSurveyResults(id: number, signal?: AbortSignal) {
  return request<{ data: SurveyResults }>(`/surveys/${id}/results`, { signal, cache: 'no-store' });
}

export function getSurveyParticipants(id: number, signal?: AbortSignal) {
  return request<{ data: SurveyParticipant[] }>(`/surveys/${id}/participants`, { signal, cache: 'no-store' });
}

export function getSurveyParticipant(id: number, employeeId: number, signal?: AbortSignal) {
  return request<{ data: SurveyParticipantResponse }>(`/surveys/${id}/participants/${employeeId}`, { signal, cache: 'no-store' });
}

export function getMySurveyResponse(id: number, signal?: AbortSignal) {
  return request<{ data: SurveyParticipantResponse }>(`/surveys/${id}/my-response`, { signal, cache: 'no-store' });
}

export function listMySurveyHistory(signal?: AbortSignal) {
  return request<{ data: Array<{ id: number; title: string; status: string; submittedAt: string }> }>('/surveys/my-history', { signal, cache: 'no-store' });
}

export function submitSurveyResponse(id: number, answers: Array<{ questionId: number; answerValue: SurveyAnswerValue; comment?: string | null }>) {
  return request<{ data: SurveyResponse }>(`/surveys/${id}/responses`, {
    method: 'POST',
    body: JSON.stringify({ answers }),
  });
}

export function addSurveyQuestion(id: number, input: SurveyQuestionInput) {
  return request<{ data: SurveyQuestion }>(`/surveys/${id}/questions`, { method: 'POST', body: JSON.stringify(input) });
}

export function updateSurveyQuestion(id: number, questionId: number, input: SurveyQuestionInput) {
  return request<{ data: SurveyQuestion }>(`/surveys/${id}/questions/${questionId}`, { method: 'PATCH', body: JSON.stringify(input) });
}

export function deleteSurveyQuestion(id: number, questionId: number) {
  return request<{ data: null }>(`/surveys/${id}/questions/${questionId}`, { method: 'DELETE' });
}

export function listEmployeeEducation(employeeId: number, signal?: AbortSignal) {
  return request<{ data: EmployeeEducation[] }>(`/employees/${employeeId}/educations`, { signal, cache: 'no-store' });
}

export function listOwnEducation(signal?: AbortSignal) {
  return request<{ data: EmployeeEducation[] }>('/employees/me/educations', { signal, cache: 'no-store' });
}

export function listAllEmployeeEducation(signal?: AbortSignal) {
  return request<{ data: Array<EmployeeEducation & { employeeCode: string; fullName: string }> }>('/employee-educations', { signal, cache: 'no-store' });
}

export function listEducationEmployees(signal?: AbortSignal) {
  return request<{ data: Array<{ id: number; employeeCode: string; fullName: string; dateOfBirth: string | null; employmentStatus: string }> }>('/employee-educations/employees', { signal, cache: 'no-store' });
}

export function searchEducationInstitutions(name: string, educationLevel?: string, signal?: AbortSignal) {
  const query = new URLSearchParams({ name });
  if (educationLevel !== undefined) query.set('educationLevel', String(educationLevel));
  return request<{ data: EducationInstitution[]; source: string; manualEntryAllowed: boolean }>(`/employee-educations/institutions?${query}`, { signal });
}

export function createEmployeeEducation(employeeId: number, input: {
  educationLevel: string;
  fieldOfStudy?: string | null;
  institution: string;
  institutionRefId: string;
  graduationYear?: number | null;
}) {
  return request<{ message: string; data: EmployeeEducation; warning?: string | null }>(`/employees/${employeeId}/educations`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function updateEmployeeEducation(employeeId: number, educationId: number, input: Partial<{
  educationLevel: string;
  fieldOfStudy: string | null;
  institution: string;
  institutionRefId: string;
  graduationYear: number | null;
}>) {
  return request<{ message: string; data: EmployeeEducation; warning?: string | null }>(`/employees/${employeeId}/educations/${educationId}`, {
    method: 'PATCH',
    body: JSON.stringify(input),
  });
}

export function deactivateEmployeeEducation(employeeId: number, educationId: number) {
  return request<{ message: string; data: EmployeeEducation }>(`/employees/${employeeId}/educations/${educationId}`, { method: 'DELETE' });
}

export function listEmployeeJobHistory(employeeId: number, signal?: AbortSignal) {
  return request<{ data: EmployeeJobHistory[] }>(`/employees/${employeeId}/job-histories`, { signal, cache: 'no-store' });
}

export function listOwnJobHistory(signal?: AbortSignal) {
  return request<{ data: EmployeeJobHistory[] }>('/employees/me/job-histories', { signal, cache: 'no-store' });
}

export function listAllJobHistory(signal?: AbortSignal) {
  return request<{ data: EmployeeJobHistory[] }>('/job-histories', { signal, cache: 'no-store' });
}

export function listAllEmployeeWorkExperiences(signal?: AbortSignal) {
  return request<{ data: EmployeeWorkExperience[] }>('/employee-work-experiences', { signal, cache: 'no-store' });
}

export function listEmployeeWorkExperiences(employeeId: number, signal?: AbortSignal) {
  return request<{
    employee: { id: number; employeeCode: string; fullName: string; employmentStatus: string };
    data: EmployeeWorkExperience[];
  }>(`/employees/${employeeId}/work-experiences`, { signal, cache: 'no-store' });
}

export function createEmployeeWorkExperience(employeeId: number, input: {
  companyName: string;
  positionTitle: string;
  startDate: string;
  endDate?: string | null;
}) {
  return request<{ message: string; data: EmployeeWorkExperience }>(`/employees/${employeeId}/work-experiences`, {
    method: 'POST',
    body: JSON.stringify(input),
  });
}

export function deactivateEmployeeWorkExperience(employeeId: number, experienceId: number) {
  return request<{ message: string; data: EmployeeWorkExperience }>(`/employees/${employeeId}/work-experiences/${experienceId}`, { method: 'DELETE' });
}

export interface ApiUser {
  id: number;
  email: string;
  fullName?: string | null;
  employeeId?: number | null;
  role?: string | { id?: number; name: string };
  roleName?: string;
  roleId?: number;
  status: string;
  createdAt?: string;
  activatedAt?: string | null;
  updatedAt?: string;
}

export interface ApiEmployee {
  id: number;
  employeeCode?: string | null;
  fullName?: string | null;
  employee_code?: string | null;
  full_name?: string | null;
  email?: string | null;
  employment_status?: string | null;
}

export interface EmployeeProfile {
  id: number; employeeCode: string; fullName: string; email: string;
  phone: string | null; dateOfBirth: string | null; gender: string | null;
  address: string | null; departmentId: number; positionId: number; hireDate: string;
  employmentType: string | null; employmentStatus: string; currentSalary: string | number | null; workScheduleId?: number | null;
  educations?: EmployeeEducation[];
  workExperiences?: EmployeeWorkExperience[];
  distanceFromHomeKm: number | null;
  distanceCalculation: { status: string; reason?: string | null };
  account?: { email: string; status: string }; emailDelivery?: string; warning?: string;
}
export interface EmployeeInput {
  fullName: string; email: string; hireDate: string; departmentId: number; positionId: number;
  phone?: string | null; dateOfBirth?: string | null; gender?: string | null;
  address?: string | null; addressRefId?: string | null; employmentType?: string | null; currentSalary?: number | null;
  educations?: Array<{
    educationLevel: number | string; fieldOfStudy?: string | null; institution: string;
    institutionRefId: string; graduationYear?: number | null;
  }>;
  workExperiences?: Array<{
    companyName: string; positionTitle: string; startDate: string; endDate?: string | null;
  }>;
}
export type EmployeeChanges = Partial<Omit<EmployeeInput, 'email' | 'hireDate' | 'dateOfBirth'>>;
export async function listEmployeeProfiles(options: { page?: number; limit?: number; search?: string; departmentId?: number; positionId?: number; employmentStatus?: string } = {}, signal?: AbortSignal) {
  const { page = 1, limit = 20, ...filters } = options;
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filters)) if (value !== undefined && value !== '') query.set(key, String(value));
  const suffix = query.size ? `?${query}` : '';
  const result = await request<{ data: EmployeeProfile[] }>(`/employees${suffix}`, { signal, cache: 'no-store' });
  const total = result.data.length;
  return { data: result.data.slice((page - 1) * limit, page * limit), pagination: { page, limit, total, totalPages: Math.ceil(total / limit) } };
}
export function getEmployeeProfile(id: number, signal?: AbortSignal) {
  return request<EmployeeProfile>(`/employees/${id}`, { signal });
}
export async function createEmployeeProfile(input: EmployeeInput & { employeeCode: string }) {
  return (await request<{ data: EmployeeProfile }>('/employees', { method: 'POST', body: JSON.stringify(input) })).data;
}
export async function updateEmployeeProfile(id: number, changes: EmployeeChanges) {
  return (await request<{ data: EmployeeProfile }>(`/employees/${id}`, { method: 'PATCH', body: JSON.stringify(changes) })).data;
}

export async function updateMyContact(changes: { phone?: string; address?: string }) {
  return (await request<{ data: EmployeeProfile }>('/employees/me', { method: 'PATCH', body: JSON.stringify(changes) })).data;
}
export function deactivateEmployeeProfile(id: number) {
  return request<{ data: { id: number; employmentStatus: string } }>(`/employees/${id}`, { method: 'DELETE' });
}

export interface CareerGoal {
  id: number; employeeId: number; careerAspiration: string; goalDescription: string;
  createdAt: string; updatedAt: string; goalChangeReason: string | null;
  status: 'ACTIVE' | 'ACHIEVED' | 'REPLACED' | 'CANCELLED';
}
export interface CareerGoals { currentGoal: CareerGoal | null; history: CareerGoal[] }
export const getOwnCareerGoals = () => request<CareerGoals>('/me/career-goals', { cache: 'no-store' });
export const getEmployeeCareerGoals = (employeeId: number) => request<CareerGoals & { employee: { id: number; employeeCode: string; fullName: string } }>(`/employees/${employeeId}/career-goals`, { cache: 'no-store' });
export const createCareerGoal = (careerAspiration: string, goalDescription: string) => request<CareerGoal>('/me/career-goals', { method: 'POST', body: JSON.stringify({ careerAspiration, goalDescription }) });
export const editCareerGoal = (id: number, goalDescription: string) => request<CareerGoal>(`/me/career-goals/${id}`, { method: 'PATCH', body: JSON.stringify({ goalDescription }) });
export const completeCareerGoal = (id: number) => request<{ id: number; status: 'ACHIEVED'; message: string }>(`/me/career-goals/${id}/complete`, { method: 'POST', body: JSON.stringify({}) });
export const cancelCareerGoal = (id: number, goalChangeReason: string | null) => request<CareerGoal>(`/me/career-goals/${id}/cancel`, { method: 'POST', body: JSON.stringify({ goalChangeReason }) });
export const replaceCareerGoal = (id: number, input: { newCareerAspiration: string; newGoalDescription: string; goalChangeReason: string }) => request<{ previousGoal: CareerGoal; currentGoal: CareerGoal }>(`/me/career-goals/${id}/replace`, { method: 'POST', body: JSON.stringify(input) });

interface LoginResponse {
  accessToken?: string;
  user?: ApiUser;
  message?: string;
  passwordChangeToken?: string;
}

export class ApiError extends Error {
  code?: string;
  status: number;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export function getApiErrorMessage(error: unknown, fallback: string) {
  if (!(error instanceof ApiError)) {
    if (!(error instanceof Error)) return fallback;
    if (/failed to fetch|network(error| request failed)|timed?\s*out|timeout|unexpected token|internal server error/i.test(error.message)) return fallback;
    return error.message;
  }
  const messages: Record<string, string> = {
    LOGIN_FAILED: 'Email hoặc mật khẩu không đúng. Vui lòng kiểm tra lại.',
    INACTIVE_USER: 'Tài khoản đang bị khóa hoặc chưa sẵn sàng sử dụng. Vui lòng liên hệ quản trị viên.',
    INVALID_SESSION: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
    INVALID_TOKEN: 'Phiên xác thực không hợp lệ hoặc đã hết hạn. Vui lòng thực hiện lại.',
    INVALID_OTP: 'Mã OTP không đúng hoặc đã hết hạn. Vui lòng kiểm tra email và nhập mã mới.',
    RATE_LIMITED: 'Bạn thao tác quá nhiều lần. Vui lòng chờ một lát rồi thử lại.',
    NETWORK_ERROR: 'Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.',
    EMAIL_EXISTS: 'Email này đã tồn tại trong hệ thống.',
    USER_ALREADY_EXISTS: 'Tài khoản hoặc nhân viên này đã được liên kết.',
    DEPARTMENT_EXISTS: 'Mã hoặc tên phòng ban đã tồn tại. Vui lòng kiểm tra lại.',
    DEPARTMENT_NOT_FOUND: 'Không tìm thấy phòng ban. Danh sách có thể đã thay đổi.',
    POSITION_NOT_FOUND: 'Không tìm thấy chức danh. Danh sách có thể đã thay đổi.',
    FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
    EMAIL_NOT_CONFIGURED: 'Hệ thống email chưa được cấu hình. Vui lòng liên hệ quản trị viên.',
    EMAIL_DELIVERY_FAILED: 'Không gửi được email. Vui lòng kiểm tra địa chỉ email hoặc thử lại sau.',
    VALIDATION_ERROR: 'Thông tin gửi lên chưa hợp lệ. Vui lòng kiểm tra lại các trường nhập.',
    USER_DIRECTORY_UNAVAILABLE: 'Backend hiện tại chưa cung cấp API danh sách tài khoản (GET /api/users). Cần người phụ trách BE bổ sung API này để tải và lọc danh sách HR.',
  };
  const knownMessage = messages[error.code || ''];
  if (knownMessage) return knownMessage;

  const technicalMessage = error.message.toLowerCase();
  if (error.status === 403 && /only update phone and address on your own profile/.test(technicalMessage)) {
    return 'Bạn chỉ có thể tự sửa số điện thoại và địa chỉ. Vui lòng nhờ một nhân sự khác sửa các thông tin còn lại.';
  }
  if (error.status === 409 && /số điện thoại|phone.*(?:already|duplicate|in use)/i.test(error.message)) {
    return 'Số điện thoại đã được sử dụng trong hồ sơ nhân viên khác. Vui lòng kiểm tra và nhập số khác.';
  }
  if (error.status === 409 && /inactive employees cannot be updated/.test(technicalMessage)) {
    return 'Không thể chỉnh sửa nhân viên đã ngừng hoạt động. Vui lòng tải lại hồ sơ.';
  }
  // These Vietnamese business conflicts explain why a change was rejected (for
  // example, same-day job changes). Do not replace them with an email error.
  if ((error.status === 409 || error.status === 422) && /[\u00c0-\u1ef9]/.test(error.message)) return error.message;
  if (error.status === 422 && /distance could not be calculated/.test(technicalMessage)) {
    return 'Chưa tính được khoảng cách từ địa chỉ mới. Vui lòng chọn địa chỉ từ danh sách gợi ý và thử lại. Hồ sơ chưa được cập nhật.';
  }
  if (error.status === 400 && /otp.*(invalid|expired)|one.time.password/.test(technicalMessage)) return messages.INVALID_OTP;
  if (error.status === 400 && error.message.trim() && !/^bad request$|^request failed with status \d+$/i.test(error.message.trim())) {
    return error.message;
  }
  if (error.status === 401 && /invalid email or password/.test(technicalMessage)) return messages.LOGIN_FAILED;
  if (error.status === 409 && /employee profile must be active/.test(technicalMessage)) {
    return 'The employee profile must be active to manage education.';
  }
  if (error.status === 409 && /email.*already in use|email.*already exists/.test(technicalMessage)) return messages.EMAIL_EXISTS;
  if (error.status === 409 && /profile.*already exists|already has a profile|already linked/.test(technicalMessage)) return messages.USER_ALREADY_EXISTS;
  if (error.status === 409 && /department.*already exists/.test(technicalMessage)) return messages.DEPARTMENT_EXISTS;
  if (error.status === 404 && /department.*not found/.test(technicalMessage)) return messages.DEPARTMENT_NOT_FOUND;
  if (error.status === 404 && /position.*not found/.test(technicalMessage)) return messages.POSITION_NOT_FOUND;

  const statusMessages: Record<number, string> = {
    400: messages.VALIDATION_ERROR,
    401: messages.INVALID_SESSION,
    403: messages.FORBIDDEN,
    404: 'Không tìm thấy thông tin cần thiết. Dữ liệu có thể đã thay đổi; vui lòng tải lại và thử lại.',
    409: 'Thông tin đã thay đổi hoặc bị trùng. Vui lòng tải lại dữ liệu và kiểm tra lại.',
    413: 'Tệp tải lên vượt quá dung lượng cho phép. Vui lòng chọn tệp nhỏ hơn.',
    422: messages.VALIDATION_ERROR,
    429: messages.RATE_LIMITED,
  };
  if (statusMessages[error.status]) return statusMessages[error.status];

  if (error.status >= 500) {
    // Preserve only known AI diagnostics; arbitrary server details stay hidden.
    const aiDiagnostics = [
      'Chưa cấu hình AI_SERVICE_KEY (ít nhất 24 ký tự).',
      'AI service chưa nạp model hoặc chưa sẵn sàng.',
      'Model đang chạy không khớp phiên bản được tích hợp.',
      'AI service từ chối yêu cầu; kiểm tra key và hợp đồng dữ liệu.',
      'Không kết nối được AI service hoặc đã quá thời gian chờ.',
    ];
    if (aiDiagnostics.includes(error.message)) return error.message;
    const serverMessages: Record<number, string> = {
      500: 'Hệ thống đang gặp sự cố khi xử lý yêu cầu. Vui lòng thử lại sau.',
      502: 'Máy chủ đang tạm thời không phản hồi. Vui lòng thử lại sau ít phút.',
      503: 'Dịch vụ hiện tạm thời không khả dụng. Vui lòng thử lại sau.',
      504: 'Yêu cầu mất quá nhiều thời gian để xử lý. Vui lòng thử lại.',
    };
    return serverMessages[error.status] || 'Hệ thống đang gặp sự cố. Vui lòng thử lại sau.';
  }

  if (/request failed with status \d+|bad request|unauthorized|forbidden|not found|conflict|unprocessable entity|payload too large/i.test(error.message)) {
    return fallback;
  }
  return error.message || fallback;
}

export interface ApiUserListResponse {
  data: ApiUser[];
  roleCounts?: { hr: number; employee: number };
  pagination: {
    page: number;
    limit: number;
    total: number;
    hasMore: boolean;
  };
}

function userWithRoleId(user: ApiUser): ApiUser {
  return { ...user, roleId: user.roleId ?? (typeof user.role === 'object' ? user.role?.id : undefined) };
}

export async function request<T>(path: string, init?: RequestInit, baseOverride?: string, responseType: 'json' | 'blob' = 'json'): Promise<T> {
  const adminSession = sessionStorage.getItem('eris-api-backend') === 'admin';
  const adminResource = /^\/(users(?:\/|\?|$)|roles(?:\/|\?|$)|audit-logs(?:\/|\?|$)|auth\/user_register$)/.test(path);
  if (!baseOverride && ADMIN_API_BASE_URL && adminResource && !adminSession) {
    throw new ApiError('Vui lòng đăng xuất và đăng nhập lại tài khoản admin để kết nối dịch vụ quản lý người dùng.', 401, 'ADMIN_SESSION_REQUIRED');
  }
  const base = baseOverride ?? (ADMIN_API_BASE_URL && adminSession ? ADMIN_API_BASE_URL : API_BASE_URL);
  const token = path === '/auth/login' ? null : sessionStorage.getItem('eris-access-token');
  const headers = new Headers(init?.headers);
  if (!(init?.body instanceof FormData)) headers.set('Content-Type', 'application/json');
  if (token) headers.set('Authorization', `Bearer ${token}`);

  let response: Response;
  try {
    response = await fetch(`${base}${path}`, {
      ...init,
      headers,
      credentials: 'include',
    });
  } catch (error) {
    if (init?.signal?.aborted) throw error;
    throw new ApiError('Không thể kết nối đến máy chủ. Vui lòng kiểm tra kết nối mạng và thử lại.', 0, 'NETWORK_ERROR');
  }

  if (response.ok && responseType === 'blob') return await response.blob() as T;
  const body = await response.json().catch(() => null) as { message?: string; code?: string; error?: { code?: string; message?: string } } | null;
  if (!response.ok) {
    if (response.status === 401 && token && path !== '/auth/logout') notifySessionExpired(token);
    throw new ApiError(body?.message || body?.error?.message || `Request failed with status ${response.status}.`, response.status, body?.code || body?.error?.code);
  }

  return body as T;
}

export interface AuditLogEntry {
  id: number;
  userId: number | null;
  entityType: string | null;
  entityId: number | string | null;
  action: string | null;
  createdAt: string;
  actor: { id: number; email: string; fullName: string | null; role?: string } | null;
}
export interface AuditLogDetail extends AuditLogEntry {
  oldValue: unknown;
  newValue: unknown;
  ipAddress?: string | null;
  userAgent?: string | null;
}
export const listAuditLogs = (signal?: AbortSignal) => request<{ data: AuditLogEntry[] }>('/audit-logs', { signal, cache: 'no-store' });
export const getAuditLog = (id: number, signal?: AbortSignal) => request<{ data: AuditLogDetail }>(`/audit-logs/${id}`, { signal, cache: 'no-store' });

export type AiEmployee = {
  id: number;
  employeeCode: string;
  fullName: string;
  departmentId?: number | null;
  departmentName?: string | null;
  positionId?: number | null;
  positionName?: string | null;
  hireDate?: string | null;
  employmentType?: string | null;
  employmentStatus?: string | null;
  currentSalary?: string | number | null;
};
export type AiSnapshot = { employee: AiEmployee; snapshotId: number | null; capturedAt: string; snapshotDate?: string; monthlySalaryVnd?: number | null; vndPerUsd?: number | null; fxRateDate?: string | null; period?: { start: string; end: string } | null; features: Record<string, string | number>; provenance: Record<string, string>; missingFeatures: string[]; invalidFeatures?: string[]; issues: string[]; ready: boolean; warning?: string };
export type AiModelOutput = { model_id: string; score: number; contributions: Record<string, number>; schema_version?: string; validation_status?: string; demo_mode?: boolean; base_value?: number; riskLevel?: string | null; risk_level?: string | null };
export type AiPolicyEvidence = { id?: string; source?: string; survey_id?: number; submitted_at?: string; question_text?: string; answer_value?: unknown; comment?: string | null; category?: string; month?: string; recordedDays?: number; statusCounts?: Record<string, number>; workingMinutes?: number; overtimeMinutes?: number; lateMinutes?: number; earlyMinutes?: number; feature?: string; value?: unknown; impact?: number; [key: string]: unknown };
export type AiUnifiedPolicyAnalysis = { provider: string; model?: string; generatedAt?: string; requiresHrReview: boolean; autoApplied: boolean; noRecommendationReason?: string | null; selection?: { employeeId: number; from: string; to: string; surveyIds?: number[]; includeAttendance?: boolean } | null; recommendations: Array<{ policy: { id: string | number; code?: string; name: string; description?: string | null }; reason: string; evidence: AiPolicyEvidence[]; hrVerification: string }> };
export type AiReportSelection = { predictionId: number; employeeCode: string };
export const downloadAiReport = (predictionId: number, signal?: AbortSignal) =>
  request<Blob>(`/ai/results/${predictionId}/pdf`, { cache: "no-store", signal }, undefined, "blob");
export type AiPrediction = { saved: boolean; predictionId?: number; snapshotId?: number; createdAt?: string; preview: AiSnapshot; model: AiModelOutput; warning: string; policyAnalysis?: AiUnifiedPolicyAnalysis };
type AiModelResponse = { data: { model_id: string; warning: string } };
let aiModelRequest: Promise<AiModelResponse> | null = null;
export const getAiModel = () => {
  if (!aiModelRequest) {
    aiModelRequest = request<AiModelResponse>('/ai/model').finally(() => {
      aiModelRequest = null;
    });
  }
  return aiModelRequest;
};
export const listAiEmployees = () => request<{ data: AiEmployee[] }>('/ai/employees');
export const listAiSnapshots = (id: number) => request<{ data: AiSnapshot[] }>(`/ai/employees/${id}/snapshots`);
export const getAiSnapshot = (id: number, snapshotId: number) => request<{ data: AiSnapshot }>(`/ai/employees/${id}/snapshots/${snapshotId}`);
export type AiBatchResult = { total: number; succeeded: number; failed: number; warning: string; results: Array<{ employeeId: number; success: boolean; data?: AiPrediction; status?: number; message?: string }> };
export const predictAiBatch = (employees: Array<{ employeeId: number; snapshotId: number; save: boolean }>) => request<{ data: AiBatchResult }>('/ai/predict-batch', { method: 'POST', body: JSON.stringify({ employees }) });
export const previewAiEmployee = (id: number, body: { periodStart?: string; periodEnd?: string; vndPerUsd?: number; supplementalFeatures?: Record<string, string | number> }) => request<{ data: AiSnapshot }>(`/ai/employees/${id}/preview`, { method: 'POST', body: JSON.stringify(body) });
export const predictAiEmployee = (id: number, snapshotId: number, save: boolean) => request<{ data: AiPrediction }>(`/ai/employees/${id}/predict`, { method: 'POST', body: JSON.stringify({ snapshotId, save }) });
export const analyzeAiEmployee = (id: number, body: UnifiedAnalyzeRequest) => request<{ data: UnifiedAnalyzeResponse }>(`/ai/employees/${id}/analyze`, { method: 'POST', body: JSON.stringify(body) });
export type AiResultHistoryItem = { predictionId: number; snapshotId: number; createdAt: string };
export const listAiEmployeeResults = (id: number, signal?: AbortSignal) => request<{ data: AiResultHistoryItem[] }>(`/ai/employees/${id}/results`, { signal, cache: 'no-store' });
export const getAiResult = (id: number, signal?: AbortSignal) => request<{ data: AiPrediction }>(`/ai/results/${id}`, { signal });
export interface AiPolicyRecommendations {
  predictionId: number;
  warning: string;
  saved: boolean;
  omittedCount: number;
  recommendations: Array<{ rank: number; status: string; reason: string; policy: { id: number; name: string; description: string | null } | null; policyDraft: { name: string; description: string } | null; signals: Array<{ feature: string; value: number; impactPercentagePoints: number; source: string }> }>;
  savedRecommendations?: Array<{ id: number; policyId: number; status: string; created: boolean }>;
  requiresPolicyApproval?: boolean;
}
export const generateAiPolicyRecommendations = (id: number, save: boolean, limit = 3) => request<{ data: AiPolicyRecommendations }>(`/ai/results/${id}/policy-recommendations`, { method: 'POST', body: JSON.stringify({ save, limit }) });

export async function login(email: string, password: string) {
  sessionStorage.setItem('eris-api-backend', 'primary');
  let result = await request<LoginResponse>('/auth/login', {
    method: 'POST',
    body: JSON.stringify({ email, password }),
  }, API_BASE_URL);
  if (ADMIN_API_BASE_URL && isAdminAccount(result.user)) {
    result = await request<LoginResponse>('/auth/login', {
      method: 'POST', body: JSON.stringify({ email, password }),
    }, ADMIN_API_BASE_URL);
    if (!isAdminAccount(result.user)) throw new ApiError('Admin account required.', 403, 'FORBIDDEN');
    sessionStorage.setItem('eris-api-backend', 'admin');
  }

  if (!result.accessToken && !result.passwordChangeToken) {
    throw new Error(result.message || 'Tài khoản cần hoàn tất đổi mật khẩu trước khi đăng nhập.');
  }

  if (result.accessToken) {
    lastExpiredAccessToken = null;
    sessionStorage.setItem('eris-access-token', result.accessToken);
  }
  return result;
}

export function changePassword(passwordChangeToken: string, currentPassword: string, otp: string, newPassword: string) {
  return request<{ message: string }>('/auth/change-password', {
    method: 'PATCH',
    headers: { Authorization: `Bearer ${passwordChangeToken}` },
    body: JSON.stringify({ currentPassword, otp, newPassword }),
  });
}

export function requestPasswordChangeOtp() {
  return request<{ message: string }>('/auth/change-password/otp', { method: 'POST' });
}

export async function getCurrentUser(signal?: AbortSignal) {
  const user = await request<ApiUser>('/auth/me', { signal, cache: 'no-store' });
  const adminSession = sessionStorage.getItem('eris-api-backend') === 'admin';
  if (ADMIN_API_BASE_URL && isAdminAccount(user) && !adminSession) {
    throw new ApiError('Vui lòng đăng nhập lại tài khoản admin.', 401, 'ADMIN_SESSION_REQUIRED');
  }
  return adminSession && isAdminAccount(user) && !user.role && !user.roleName
    ? { ...user, role: 'ADMIN' }
    : user;
}

export interface OwnEmployeeData {
  account: ApiUser;
  employee: EmployeeProfile | null;
  profileState: 'available' | 'unlinked' | 'unavailable';
}

export async function getOwnEmployeeData(signal?: AbortSignal): Promise<OwnEmployeeData> {
  const account = await getCurrentUser(signal);
  try {
    const result = await request<{ data: EmployeeProfile }>('/employees/me', { signal, cache: 'no-store' });
    const employee = result.data;
    return { account, employee, profileState: 'available' };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { account, employee: null, profileState: 'unlinked' };
    }
    if (error instanceof ApiError && (error.status === 403 || error.status === 400)) {
      return { account, employee: null, profileState: 'unavailable' };
    }
    throw error;
  }
}

export function logout() {
  return request<{ message: string }>('/auth/logout', { method: 'POST' });
}

export async function refreshSession() {
  const result = await request<{ accessToken: string }>('/auth/refresh', { method: 'POST' });
  sessionStorage.setItem('eris-access-token', result.accessToken);
  return result;
}

export async function restoreSession() {
  const accessToken = sessionStorage.getItem('eris-access-token');
  if (!accessToken) {
    await refreshSession();
    return getCurrentUser();
  }

  try {
    return await getCurrentUser();
  } catch (error) {
    if (!(error instanceof ApiError) || error.status !== 401) throw error;
    await refreshSession();
    return getCurrentUser();
  }
}

export function requestPasswordReset(email: string) {
  return request<{ message: string }>('/auth/forgot-password', {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

export function resetPassword(email: string, otp: string, newPassword: string) {
  return request<{ message: string }>('/auth/reset-password', {
    method: 'POST',
    body: JSON.stringify({ email, otp, newPassword }),
  });
}

export type EmployeeAccountCandidate = {
  id: number;
  employeeCode: string;
  fullName: string;
  email: string;
  departmentId?: number | null;
  departmentName?: string | null;
  positionName?: string | null;
  createdAt?: string | null;
};

export async function listEmployeeAccountCandidates(signal?: AbortSignal) {
  const result = await request<{ data: EmployeeAccountCandidate[] }>('/employees/account-candidates', { cache: 'no-store', signal });
  return result.data;
}

export async function provisionEmployeeAccount(employeeId: number) {
  const result = await request<{ data: { emailDelivery: 'SENT' | 'FAILED' } }>(`/employees/${employeeId}/account`, { method: 'POST' });
  return result.data;
}

export async function listUsers(params: { page?: number; limit?: number; search?: string; roleId?: number; status?: string } = {}, signal?: AbortSignal): Promise<ApiUserListResponse> {
  const query = new URLSearchParams({
    page: String(params.page ?? 1),
    limit: String(params.limit ?? 10),
  });
  if (params.search?.trim()) query.set('search', params.search.trim());
  if (params.roleId) query.set('roleId', String(params.roleId));
  if (params.status) query.set('status', params.status);
  try {
    const result = await request<Omit<ApiUserListResponse, 'pagination'> & { pagination?: ApiUserListResponse['pagination'] }>(`/users?${query.toString()}`, { signal, cache: 'no-store' });
    const users = result.data.map(userWithRoleId);
    if (result.pagination) return { ...result, data: users, pagination: result.pagination };
    const search = params.search?.trim().toLocaleLowerCase() || '';
    const filtered = users.filter(user =>
      (!search || `${user.email} ${user.fullName || ''}`.toLocaleLowerCase().includes(search)) &&
      (!params.roleId || Number(user.roleId) === params.roleId) &&
      (!params.status || user.status === params.status));
    const page = params.page ?? 1;
    const limit = params.limit ?? 10;
    const offset = (page - 1) * limit;
    const roleCounts = {hr: 0, employee: 0};
    for (const user of users) {
      const role = typeof user.role === 'string' ? user.role : user.role?.name;
      if (role === 'HR' || (!role && Number(user.roleId) === 2)) roleCounts.hr++;
      if (role === 'EMPLOYEE' || (!role && Number(user.roleId) === 3)) roleCounts.employee++;
    }
    return { data: filtered.slice(offset, offset + limit), pagination: { page, limit, total: filtered.length, hasMore: offset + limit < filtered.length }, roleCounts };
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      throw new ApiError('User directory is unavailable on the current backend. HR account creation is still available. Contact the backend maintainer to enable the directory API.', 404, 'USER_DIRECTORY_UNAVAILABLE');
    }
    throw error;
  }
}

export async function listEmployees(search = '') {
  const result = await request<{ data: ApiEmployee[] }>('/employees', { cache: 'no-store' });
  const keyword = search.trim().toLocaleLowerCase();
  const data = keyword ? result.data.filter(employee => `${employee.employee_code} ${employee.full_name} ${employee.email}`.toLocaleLowerCase().includes(keyword)) : result.data;
  return { data, pagination: { page: 1, limit: data.length, total: data.length, totalPages: data.length ? 1 : 0 } };
}

export async function getUserById(id: number) {
  const result = await request<ApiUser | { data: ApiUser }>(`/users/${id}`, { cache: 'no-store' });
  return userWithRoleId('data' in result ? result.data : result);
}

export async function createUser(input: { email: string; fullName: string; hireDate: string; roleId: number }) {
  const result = await request<(ApiUser & { emailDelivery?: string }) | { message: string; data: ApiUser & { emailDelivery?: string } }>('/auth/user_register', {
    method: 'POST',
    body: JSON.stringify({ email: input.email, full_name: input.fullName.trim(), hireDate: input.hireDate, roleId: input.roleId }),
  });
  const account = 'data' in result ? result.data : result;
  return { ...userWithRoleId(account), emailDelivery: account.emailDelivery };
}

export interface ApiRole { id: number; name: string; description?: string | null }

export function listRoles() {
  return request<{ data: ApiRole[] }>('/roles');
}

export async function updateUserStatus(id: number, status: string) {
  const result = await request<ApiUser | { data: ApiUser }>(`/users/${id}/status`, { method: 'PATCH', body: JSON.stringify({ status }) });
  return userWithRoleId('data' in result ? result.data : result);
}

export function updateUserRole(id: number, roleId: number) {
  return request<ApiUser>(`/users/${id}/role`, { method: 'PATCH', body: JSON.stringify({ roleId }) });
}

export interface ApiDepartment {
  hasActiveEmployees?: boolean;
  id: number;
  code?: string;
  name: string;
  description: string | null;
  status?: 'ACTIVE' | 'INACTIVE';
  created_at?: string;
  updated_at?: string;
}

export interface ApiDepartmentListResponse {
  data: ApiDepartment[];
  pagination?: { page: number; limit: number; has_more: boolean; total?: number };
}

export async function listDepartments(signal?: AbortSignal, options: { page?: number; limit?: number; search?: string } = {}) {
  // The current BE returns the whole department directory; paging/search are applied client-side.
  const result = await request<{ data: ApiDepartment[] }>('/departments', { signal });
  const page = options.page ?? 1;
  const limit = options.limit ?? 100;
  const search = options.search?.trim().toLocaleLowerCase() || '';
  const filtered = result.data.filter(item => item.status !== 'INACTIVE'
    && (!search || `${item.code || ''} ${item.name}`.toLocaleLowerCase().includes(search)));
  const offset = (page - 1) * limit;
  return { data: filtered.slice(offset, offset + limit), pagination: { page, limit, total: filtered.length, has_more: offset + limit < filtered.length } };
}

export async function createDepartment(input: Pick<ApiDepartment, 'name' | 'description'>) {
  await assertDepartmentNameAvailable(input.name);
  const result = await request<{ data: ApiDepartment }>('/departments', { method: 'POST', body: JSON.stringify(input) });
  return result.data;
}

export async function updateDepartment(id: number, input: Pick<ApiDepartment, 'name' | 'description'>) {
  await assertDepartmentNameAvailable(input.name, id);
  const result = await request<{ data: ApiDepartment }>(`/departments/${id}`, { method: 'PATCH', body: JSON.stringify(input) });
  return result.data;
}

async function assertDepartmentNameAvailable(name: string, excludedId?: number) {
  const result = await request<{ data: ApiDepartment[] }>('/departments');
  const normalized = name.trim().toLocaleLowerCase();
  if (result.data.some(item => item.id !== excludedId && item.name.trim().toLocaleLowerCase() === normalized)) {
    throw new ApiError('Department name already exists.', 409);
  }
}

export async function deactivateDepartment(id: number) {
  const result = await request<{ data: ApiDepartment }>(`/departments/${id}`, { method: 'DELETE' });
  return result.data;
}

export async function getDepartmentById(id: number, signal?: AbortSignal) {
  const result = await request<{ data: ApiDepartment[] }>('/departments', { signal, cache: 'no-store' });
  const department = result.data.find(item => item.id === id);
  if (!department) throw new ApiError('Department not found.', 404, 'DEPARTMENT_NOT_FOUND');
  return department;
}

export const POSITION_LEVELS = [
  { value: 1, label: 'Entry' }, { value: 2, label: 'Junior' },
  { value: 3, label: 'Intermediate' }, { value: 4, label: 'Senior' },
  { value: 5, label: 'Expert / Leadership' },
] as const;

export interface ApiPosition {
  hasActiveEmployees?: boolean;
  id: number;
  code: string;
  name: string;
  jobLevel: number;
  departmentId?: number | null;
  description: string | null;
  status: 'ACTIVE' | 'INACTIVE';
  createdAt?: string;
  updatedAt?: string;
}

export async function listPositions(signal?: AbortSignal, options: { page?: number; limit?: number; search?: string; departmentId?: number; jobLevel?: number } = {}) {
  const query = options.departmentId ? `?departmentId=${encodeURIComponent(options.departmentId)}` : '';
  const result = await request<{ data: ApiPosition[] }>(`/positions${query}`, { signal });
  const search = options.search?.trim().toLocaleLowerCase() || '';
  const filtered = result.data.filter(item => item.status !== 'INACTIVE' && (!options.jobLevel || Number(item.jobLevel) === options.jobLevel)
    && (!search || `${item.code} ${item.name}`.toLocaleLowerCase().includes(search)));
  const page = options.page ?? 1, limit = options.limit ?? 20, offset = (page - 1) * limit;
  return { data: filtered.slice(offset, offset + limit), pagination: { page, limit, total: filtered.length, has_more: offset + limit < filtered.length } };
}

export async function getPositionById(id: number, signal?: AbortSignal) {
  return (await request<{ data: ApiPosition }>(`/positions/${id}`, { signal })).data;
}

type PositionInput = Pick<ApiPosition, 'name' | 'jobLevel' | 'description'>;
export async function createPosition(input: PositionInput & { departmentId: number }) {
  return (await request<{ data: ApiPosition }>('/positions', { method: 'POST', body: JSON.stringify(input) })).data;
}

export async function updatePosition(id: number, input: Partial<PositionInput>) {
  return (await request<{ data: ApiPosition }>(`/positions/${id}`, { method: 'PATCH', body: JSON.stringify(input) })).data;
}

export async function deactivatePosition(id: number) {
  // Team BE exposes DELETE /:id; the spreadsheet's /:id/status is not implemented upstream.
  return (await request<{ data: ApiPosition }>(`/positions/${id}`, { method: 'DELETE' })).data;
}

export interface PlaceSuggestion {
  refId: string;
  name: string;
  address: string;
  display: string;
  resolvedAddress: string;
  isCompleteAddress: boolean;
  latitude: number;
  longitude: number;
}

export function searchPlaces(query: string, signal?: AbortSignal) {
  return request<{ places: PlaceSuggestion[] }>(`/distance/places?query=${encodeURIComponent(query.trim())}`, { signal });
}

export interface EmployeeImportResult {
  row: number;
  status: 'CREATED' | 'FAILED';
  warnings?: string[];
  statusCode?: number;
  message?: string;
  data?: EmployeeProfile;
}

export interface EmployeeImportResponse {
  total: number;
  created: number;
  failed: number;
  results: EmployeeImportResult[];
}

export interface EmployeeImportIssue {
  sheet?: string;
  row?: number;
  column?: string;
  cell?: string;
  field?: string;
  message: string;
}

export interface ImportInstitutionChoice { row: number; educationIndex: number; institutionRefId: string }
export interface ImportInstitutionReview {
  educationIndex: number; originalName: string;
  status: 'MATCHED' | 'NEEDS_SELECTION' | 'NOT_FOUND' | 'UNAVAILABLE';
  selectedId: string | null; candidates: EducationInstitution[]; warning?: string | null;
}
export interface EmployeeImportPreviewRow {
  row: number; status: 'VALID' | 'FAILED' | 'NEEDS_REVIEW';
  email?: string; message?: string; issue?: EmployeeImportIssue; institutions?: ImportInstitutionReview[];
  employee?: Record<string, unknown>;
}
export interface EmployeeImportPreview {
  total: number;
  valid: number;
  failed: number;
  fileIssues?: EmployeeImportIssue[];
  pending?: number;
  results: EmployeeImportPreviewRow[];
}

export function previewEmployeeImport(file: File) {
  const body = new FormData();
  body.append('file', file);
  return request<EmployeeImportPreview>('/employees/import/preview', { method: 'POST', body });
}

export function importEmployees(file: File, choices: ImportInstitutionChoice[] = []) {
  const body = new FormData();
  body.append('file', file);
  body.append('institutionChoices', JSON.stringify(choices));
  return request<EmployeeImportResponse>('/employees/import', {
    method: 'POST',
    body,
  });
}

export interface WorkSchedule { is_referenced?: boolean; id: number; name: string; shift_type: string | null; attendance_policy?: Record<string, number>; start_time: string; end_time: string; break_start: string | null; break_end: string | null; working_days: number[]; status: 'ACTIVE' | 'INACTIVE' }
export type WorkScheduleInput = Omit<WorkSchedule, 'id' | 'attendance_policy' | 'is_referenced'>;
export interface ScheduleAssignment extends Omit<WorkSchedule, 'id'> { employee_id: number; work_schedule_id: number }
export const listWorkSchedules = (signal?: AbortSignal) => request<{data: WorkSchedule[]}>('/work-schedules', {signal, cache: 'no-store'});
export const createWorkSchedule = (input: WorkScheduleInput) => request<{data: WorkSchedule}>('/work-schedules', {method: 'POST', body: JSON.stringify(input)});
export const createIndividualSchedule = (input: WorkScheduleInput & {employee_id: number}) => request('/work-schedules/individual', {method: 'POST', body: JSON.stringify(input)});
export const updateWorkSchedule = (id: number, input: Partial<WorkScheduleInput>) => request('/work-schedules/' + id, {method: 'PATCH', body: JSON.stringify(input)});
export const deleteWorkSchedule = (id: number) => request<{data: {id: number}}>('/work-schedules/' + id, {method: 'DELETE'});
export const listScheduleAssignments = (employeeId: number) => request<{data: ScheduleAssignment[]}>('/employees/' + employeeId + '/schedule-assignments', {cache: 'no-store'});
export const assignWorkSchedule = (employeeId: number, input: {work_schedule_id: number}) => request('/employees/' + employeeId + '/work-schedule', {method: 'PUT', body: JSON.stringify(input)});
export const deleteScheduleAssignment = (employeeId: number, id: number) => request('/employees/' + employeeId + '/schedule-assignments/' + id, {method: 'DELETE'});

export const downloadEmployeeImportTemplate = () => request<Blob>('/employees/import/template', { cache: 'no-store' }, undefined, 'blob');
