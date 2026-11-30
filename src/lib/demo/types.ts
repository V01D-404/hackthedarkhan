// Typed model for the HACK THE DARKHAN concept demo.
// Everything here is FICTIONAL and lives only in this browser's localStorage.
// `Text` fields are bilingual ({mn,en}) for seed content and plain strings for anything a presenter types.
import type { Text } from '@/lib/i18n/core';

export type { Text };

export type CategoryId = 'digital' | 'engineering' | 'open';
export type AgeBand = 'Junior' | 'Youth' | 'Open';
export type Experience = 'first' | 'some' | 'experienced';
export type Affiliation = 'school' | 'university' | 'independent' | 'province';
export type TeamPreference = 'find-team' | 'have-team' | 'solo';
export type Skill =
  | 'Frontend'
  | 'Backend'
  | 'Design'
  | 'AI'
  | 'Data'
  | 'Testing'
  | 'Pitch'
  | 'Research'
  | 'Hardware'
  | 'Electronics'
  | '3D'
  | 'Business'
  | 'Video';

export type ApplicantStatus = 'accepted' | 'waitlist' | 'review' | 'rejected';

export interface CheckInState {
  checkedInAt: string | null; // "HH:MM" local display time (demo only)
  checkedOutAt: string | null;
  merch: boolean;
  lunch: boolean;
  dinner: boolean;
}

export interface Applicant {
  id: string;
  displayName: string; // always a preset fictional label ("Builder A"), never a real name
  ageBand: AgeBand;
  experience: Experience;
  skills: Skill[];
  category: CategoryId;
  affiliation: Affiliation;
  teamPreference: TeamPreference;
  openToTeam: boolean; // explicit opt-in to appear in teammate suggestions
  status: ApplicantStatus;
  ticketToken: string; // opaque demo token, encoded in the QR — contains no identity
  teamId: string | null;
  checkIn: CheckInState;
  consentExample: boolean; // illustrative checkbox, not legally binding
  origin: 'seed' | 'session';
}

export interface Team {
  id: string;
  name: Text;
  category: CategoryId;
  ageBand: AgeBand;
  memberIds: string[];
  origin: 'seed' | 'session';
}

export type InviteStatus = 'pending' | 'accepted' | 'declined' | 'withdrawn';
export interface Invite {
  id: string;
  teamId: string;
  applicantId: string;
  status: InviteStatus;
}

export type ProjectKind = 'software' | 'physical' | 'hybrid';
export type AiUse = 'none' | 'assist' | 'significant';

export interface ProjectDraft {
  title: string;
  category: CategoryId;
  kind: ProjectKind;
  problem: string;
  solution: string;
  evidence: string;
  repoUrl: string;
  demoUrl: string;
  mockFiles: string[]; // names only — nothing is uploaded
  aiUse: AiUse;
  aiDetail: string;
  priorWork: boolean;
  priorWorkDetail: string;
  expoConsent?: boolean;
  /** Live-only additions (optional so demo data stays valid). */
  innovation?: string;
  videoUrl?: string;
  aiReviewConsent?: boolean;
}

/** Stored project: seed projects carry bilingual text; session projects carry what was typed. */
export interface Project extends Omit<ProjectDraft, 'title' | 'problem' | 'solution' | 'evidence' | 'aiDetail' | 'priorWorkDetail' | 'mockFiles'> {
  title: Text;
  problem: Text;
  solution: Text;
  evidence: Text;
  aiDetail: Text;
  priorWorkDetail: Text;
  mockFiles: Text[];
  id: string;
  teamId: string;
  expoApproved?: boolean;
  publicProject?: boolean;
  privateFiles?: { id: string; name: string; safetyStatus?: 'pending' | 'cleared' | 'rejected' }[];
  status: 'draft' | 'submitted';
  updatedAt: string;
  submittedAt: string | null;
  origin: 'seed' | 'session';
}

export type CriterionId = 'prototype' | 'innovation' | 'value' | 'feasibility' | 'demo';

export interface JudgeProfile {
  id: string;
  name: Text;
  focus: Text;
}

export interface Assignment {
  id: string;
  projectId: string;
  judgeId: string;
  conflict: Text | null; // declared relationship requiring recusal
  status: 'open' | 'recused';
}

export interface Score {
  id: string; // `${projectId}:${judgeId}`
  projectId: string;
  judgeId: string;
  criteria: Record<CriterionId, number | null>;
  note: Text;
  status: 'draft' | 'locked';
  lockedAt: string | null;
}

export type Condition = 'good' | 'check' | 'damaged';

export interface EquipmentItem {
  id: string;
  name: Text;
  total: number;
  outOfService: number;
  supervised: boolean;
  note: Text;
}

export interface Loan {
  id: string;
  itemId: string;
  teamId: string;
  outAt: string;
  conditionOut: Condition;
  returnedAt: string | null;
  conditionIn: Condition | null;
}

export type LogKind =
  | 'apply'
  | 'team'
  | 'checkin'
  | 'duplicate'
  | 'invalid'
  | 'checkout'
  | 'merch'
  | 'meal'
  | 'loan'
  | 'return'
  | 'submit'
  | 'score'
  | 'lock'
  | 'recuse'
  | 'unlock'
  | 'publish'
  | 'deadline'
  | 'review'
  | 'role'
  | 'lifecycle'
  | 'settings'
  | 'announce';

export interface LogEntry {
  id: string;
  at: string; // "HH:MM"
  kind: LogKind;
  message: Text;
}

export interface TourState {
  active: boolean;
  step: number; // 0-based index into TOUR_STEPS
}

export interface DemoState {
  version: number;
  currentApplicantId: string | null; // the presenter's builder (created by /apply)
  currentJudgeId: string;
  applicants: Applicant[];
  teams: Team[];
  invites: Invite[];
  dismissedSuggestions: string[];
  projects: Project[];
  judges: JudgeProfile[];
  assignments: Assignment[];
  scores: Score[];
  equipment: EquipmentItem[];
  loans: Loan[];
  log: LogEntry[];
  submissionsLocked: boolean;
  resultsPublished: boolean;
  tour: TourState;
  seq: number; // deterministic id counter for session-created records
}

export interface Outcome {
  state: DemoState;
  ok: boolean;
  message: Text;
  /** Extra result data from the server (live mode), e.g. the kind of a check-in result. */
  meta?: Record<string, unknown>;
}
