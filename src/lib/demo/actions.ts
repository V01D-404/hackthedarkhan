// Named actions. Each one knows how to run locally (demo mode: pure transition on browser state)
// and what to send to the server (live mode: POST /api/actions { type, payload }).
import type { Text } from '@/lib/i18n/core';
import * as T from './transitions';
import type { Condition, CriterionId, DemoState, Outcome, ProjectDraft } from './types';

export interface Action {
  /** Server action name, or 'local' for things that only exist in the browser (tour, demo judge switch). */
  type: string;
  payload: Record<string, unknown>;
  local: (s: DemoState) => Outcome;
}

const mk = (type: string, payload: Record<string, unknown>, local: (s: DemoState) => Outcome): Action => ({ type, payload, local });
const noop = (s: DemoState): Outcome => ({ state: s, ok: true, message: '' });

export type ApplicationForm = T.ApplicationInput & { guardianName?: string; guardianContact?: string };

export const A = {
  submitApplication: (input: ApplicationForm) => mk('submitApplication', { input }, (s) => T.submitApplication(s, input)),
  createTeam: (name: Text) => mk('createTeam', { name }, (s) => T.createTeam(s, name)),
  joinTeam: (teamId: string) => mk('local', {}, (s) => T.joinTeam(s, teamId)),
  leaveTeam: () => mk('leaveTeam', {}, T.leaveTeam),
  inviteBuilder: (applicantId: string) => mk('inviteBuilder', { applicantId }, (s) => T.inviteBuilder(s, applicantId)),
  respondInvite: (inviteId: string, accept: boolean) => mk('respondInvite', { inviteId, accept }, (s) => T.respondInvite(s, inviteId, accept)),
  withdrawInvite: (inviteId: string) => mk('withdrawInvite', { inviteId }, (s) => T.withdrawInvite(s, inviteId)),
  dismissSuggestion: (applicantId: string) => mk('dismissSuggestion', { applicantId }, (s) => T.dismissSuggestion(s, applicantId)),
  restoreSuggestions: () => mk('restoreSuggestions', {}, T.restoreSuggestions),
  checkIn: (token: string) => mk('checkIn', { token }, (s) => T.checkIn(s, token)),
  checkOut: (applicantId: string) => mk('checkOut', { applicantId }, (s) => T.checkOut(s, applicantId)),
  setFulfillment: (applicantId: string, field: 'merch' | 'lunch' | 'dinner', value: boolean) => mk('setFulfillment', { applicantId, field, value }, (s) => T.setFulfillment(s, applicantId, field, value)),
  lendEquipment: (itemId: string, teamId: string) => mk('lendEquipment', { itemId, teamId }, (s) => T.lendEquipment(s, itemId, teamId)),
  returnEquipment: (loanId: string, condition: Condition) => mk('returnEquipment', { loanId, condition }, (s) => T.returnEquipment(s, loanId, condition)),
  saveDraft: (draft: ProjectDraft) => mk('saveDraft', { draft }, (s) => T.saveDraft(s, draft)),
  submitProject: (draft: ProjectDraft) => mk('submitProject', { draft }, (s) => T.submitProject(s, draft)),
  setSubmissionsLocked: (locked: boolean) => mk('setSubmissionsLocked', { locked }, (s) => T.setSubmissionsLocked(s, locked)),
  setCriterion: (projectId: string, judgeId: string, criterion: CriterionId, value: number | null) => mk('setCriterion', { projectId, criterion, value }, (s) => T.setCriterion(s, projectId, judgeId, criterion, value)),
  setScoreNote: (projectId: string, judgeId: string, note: string) => mk('setScoreNote', { projectId, note }, (s) => T.setScoreNote(s, projectId, judgeId, note)),
  lockScore: (projectId: string, judgeId: string) => mk('lockScore', { projectId }, (s) => T.lockScore(s, projectId, judgeId)),
  recuse: (assignmentId: string) => mk('recuse', { assignmentId }, (s) => T.recuse(s, assignmentId)),
  unlockScore: (scoreId: string, reason: string) => mk('unlockScore', { scoreId, reason }, (s) => T.unlockScore(s, scoreId, reason)),
  setJudge: (judgeId: string) => mk('local', {}, (s) => T.setJudge(s, judgeId)),
  approveExpoProject: (projectId: string, approved: boolean) => mk('approveExpoProject', { projectId, approved }, noop),
  requestSupport: (kind: string, message: string) => mk('requestSupport', { kind, message }, noop),
  resolveSupport: (requestId: string, answer: string) => mk('resolveSupport', { requestId, answer }, noop),
  markNoticeRead: (notificationId: string) => mk('markNoticeRead', { notificationId }, noop),
  setGuide: (enabled: boolean) => mk('setGuide', { enabled }, noop),
  setResultsPublished: (published: boolean) => mk('setResultsPublished', { published }, (s) => T.setResultsPublished(s, published)),
  setTour: (active: boolean, step = 0) => mk('local', {}, (s) => T.setTour(s, active, step)),

  // Live-only operations (no demo equivalent).
  verifyGuardian: (applicantId: string) => mk('verifyGuardian', { applicantId }, noop),
  declareConflict: (projectId: string, reason: string) => mk('declareConflict', { projectId, reason }, noop),
  assignJudge: (projectId: string, judgeId: string) => mk('assignJudge', { projectId, judgeId }, noop),
  createAnnouncement: (title: string, body: string, audience: 'all' | 'builders' | 'crew' | 'judges') => mk('createAnnouncement', { title, body, audience }, noop),
  updateSettings: (patch: { capacity?: number; trackCapacity?: Record<'digital' | 'engineering' | 'open', number>; merchTotal?: number; submissionDeadline?: string | null }) => mk('updateSettings', patch, noop),
  setRole: (userId: string, role: 'crew' | 'judge' | 'organizer' | 'admin', grant: boolean) => mk('setRole', { userId, role, grant }, noop),
  setLifecycle: (to: string) => mk('setLifecycle', { to }, noop),
  purgeFixtures: () => mk('purgeFixtures', { confirm: 'DELETE FIXTURES' }, noop),
  /** Any live-only server action by name (operations, judging, organizer console). No demo equivalent. */
  live: (type: string, payload: Record<string, unknown> = {}) => mk(type, payload, noop),
};
