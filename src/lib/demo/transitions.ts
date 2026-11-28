// Immutable, pure state transitions. Each returns { state, ok, message } so the UI can give
// localized feedback. Messages and log lines are bilingual ({mn,en}); names typed by the presenter
// stay as typed. No network, no timers, no fake servers.
import { l, pick, type L, type Text } from '@/lib/i18n/core';
import { categoryById, EVENT, RUBRIC, TOUR_STEPS } from './config';
import { DEMO_APPLICANT, JUDGE_PAIRS, opaqueToken } from './seed';
import { byId, categorySeatsUsed, equipmentStock, scoreComplete, seatsUsed, teamOf } from './selectors';
import type {
  AgeBand,
  Affiliation,
  CategoryId,
  Condition,
  CriterionId,
  DemoState,
  Experience,
  LogKind,
  Outcome,
  ProjectDraft,
  Skill,
  TeamPreference,
} from './types';

export const nowHM = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

// Shorthands for interpolating bilingual names into bilingual messages.
const mn = (v: Text | null | undefined) => pick(v, 'mn');
const en = (v: Text | null | undefined) => pick(v, 'en');

const ok = (state: DemoState, message: Text): Outcome => ({ state, ok: true, message });
const fail = (state: DemoState, message: Text): Outcome => ({ state, ok: false, message });

function log(s: DemoState, kind: LogKind, message: Text): DemoState {
  const entry = { id: `log-${s.seq}`, at: nowHM(), kind, message };
  return { ...s, seq: s.seq + 1, log: [entry, ...s.log].slice(0, 60) };
}

const nextId = (s: DemoState, prefix: string): [string, DemoState] => [`${prefix}-${s.seq}`, { ...s, seq: s.seq + 1 }];

const teamFull = l(`Баг дүүрсэн (${EVENT.maxTeamSize}/${EVENT.maxTeamSize}).`, `Team is full (${EVENT.maxTeamSize}/${EVENT.maxTeamSize}).`);
const alreadyInTeam = l('Та аль хэдийн багтай байна.', 'You are already in a team.');
const inviteInactive = l('Урилга идэвхгүй байна.', 'This invite is no longer active.');
const httpsOnly = l('Холбоос https://-ээр эхлэх ёстой.', 'Links must start with https://.');

// ---------------- application ----------------
export interface ApplicationInput {
  displayName: string;
  ageBand: AgeBand;
  experience: Experience;
  skills: Skill[];
  category: CategoryId;
  affiliation: Affiliation;
  teamPreference: TeamPreference;
  openToTeam: boolean;
  consentExample: boolean;
  guardianExample: boolean;
}

export function validateApplication(input: ApplicationInput, step?: number): Record<string, L> {
  const e: Record<string, L> = {};
  if (step === undefined || step === 0) {
    if (!input.displayName) e.displayName = l('Жишээ нэрээс нэгийг сонгоно уу.', 'Choose one of the example names.');
    if (!input.ageBand) e.ageBand = l('Насны бүлгээ сонгоно уу.', 'Choose an age band.');
    if (!input.affiliation) e.affiliation = l('Хаанаас оролцохоо сонгоно уу.', 'Choose where you are joining from.');
  }
  if (step === undefined || step === 1) {
    if (input.skills.length === 0) e.skills = l('Дор хаяж нэг ур чадвар сонгоно уу.', 'Choose at least one skill.');
    if (input.skills.length > 4) e.skills = l('Хамгийн ихдээ 4 ур чадвар сонгоно уу.', 'Choose at most 4 skills.');
    if (!input.experience) e.experience = l('Туршлагаа сонгоно уу.', 'Choose your experience.');
  }
  if (step === undefined || step === 2) {
    if (!input.category) e.category = l('Чиглэлээ сонгоно уу.', 'Choose a track.');
    if (!input.teamPreference) e.teamPreference = l('Багийн сонголтоо хийнэ үү.', 'Choose a team option.');
  }
  if (step === undefined || step === 3) {
    if (!input.consentExample) e.consentExample = l('Жишээ дүрмийн зөвшөөрлийг тэмдэглэнэ үү.', 'Tick the example rules consent.');
    if (input.ageBand !== 'Open' && !input.guardianExample)
      e.guardianExample = l('18-аас доош насны жишээнд асран хамгаалагчийн жишээ зөвшөөрөл шаардлагатай.', 'Under-18 examples need the example guardian consent.');
  }
  return e;
}

export function submitApplication(s: DemoState, input: ApplicationInput): Outcome {
  const errors = validateApplication(input);
  if (Object.keys(errors).length) return fail(s, l('Маягтад дутуу хэсэг байна.', 'The form has missing parts.'));
  if (s.currentApplicantId)
    return fail(s, l('Энэ demo сешнд өргөдөл аль хэдийн илгээгдсэн. Дахин эхлэх бол Demo-г сэргээнэ үү.', 'An application was already sent in this demo session. Reset the demo to start again.'));
  const acceptedTotal = s.applicants.filter((a) => a.status === 'accepted').length;
  const cat = categoryById(input.category);
  const catFull = categorySeatsUsed(s, input.category) >= cat.proposedSeats;
  const status = acceptedTotal >= EVENT.targetBase || catFull ? 'waitlist' : 'accepted';
  const id = DEMO_APPLICANT.id;
  const token = input.displayName === 'Builder A' ? DEMO_APPLICANT.token : opaqueToken(`${input.displayName}-${s.seq}`);
  let next: DemoState = {
    ...s,
    currentApplicantId: id,
    applicants: [
      ...s.applicants,
      {
        id,
        displayName: input.displayName,
        ageBand: input.ageBand,
        experience: input.experience,
        skills: input.skills,
        category: input.category,
        affiliation: input.affiliation,
        teamPreference: input.teamPreference,
        openToTeam: input.openToTeam,
        status,
        ticketToken: token,
        teamId: null,
        consentExample: input.consentExample,
        origin: 'session',
        checkIn: { checkedInAt: null, checkedOutAt: null, merch: false, lunch: false, dinner: false },
      },
    ],
  };
  next = log(
    next,
    'apply',
    status === 'accepted'
      ? l(`${input.displayName} DEMO өргөдөл илгээсэн · жишээ хүлээн авалт`, `${input.displayName} sent a DEMO application · example acceptance`)
      : l(`${input.displayName} DEMO өргөдөл илгээсэн · хүлээлгийн жагсаалт`, `${input.displayName} sent a DEMO application · waitlist`),
  );
  return ok(
    next,
    status === 'accepted'
      ? l('Өргөдөл хүлээн авагдлаа (DEMO). QR тасалбар үүслээ.', 'Application accepted (DEMO). Your QR ticket is ready.')
      : l('Суудал дүүрсэн тул хүлээлгийн жагсаалтад орлоо (DEMO).', 'Seats are full, so you are on the waitlist (DEMO).'),
  );
}

// ---------------- teams ----------------
export function createTeam(s: DemoState, name: Text): Outcome {
  const me = byId(s.applicants, s.currentApplicantId);
  if (!me) return fail(s, l('Эхлээд бүртгэлийн загвар бөглөнө үү.', 'Fill in the application mock-up first.'));
  if (me.teamId) return fail(s, alreadyInTeam);
  if (!mn(name).trim()) return fail(s, l('Багийн нэр сонгоно уу.', 'Choose a team name.'));
  if (s.teams.some((t) => mn(t.name) === mn(name) || en(t.name) === en(name)))
    return fail(s, l('Ийм нэртэй баг байна. Өөр нэр сонгоно уу.', 'A team with this name exists. Choose another name.'));
  const [id, s1] = nextId(s, 'team');
  let next: DemoState = {
    ...s1,
    teams: [...s1.teams, { id, name, category: me.category, ageBand: me.ageBand, memberIds: [me.id], origin: 'session' }],
    applicants: s1.applicants.map((a) => (a.id === me.id ? { ...a, teamId: id } : a)),
  };
  next = log(next, 'team', l(`${me.displayName} “${mn(name)}” баг үүсгэсэн`, `${me.displayName} created team “${en(name)}”`));
  return ok(next, l(`“${mn(name)}” баг үүслээ. Одоо гишүүд урьж болно.`, `Team “${en(name)}” created. You can invite members now.`));
}

export function joinTeam(s: DemoState, teamId: string): Outcome {
  const me = byId(s.applicants, s.currentApplicantId);
  const team = byId(s.teams, teamId);
  if (!me || !team) return fail(s, l('Баг олдсонгүй.', 'Team not found.'));
  if (me.teamId) return fail(s, alreadyInTeam);
  if (team.ageBand !== me.ageBand) return fail(s, l('Насны бүлэг таарахгүй тул нэгдэх боломжгүй.', 'Age bands do not match, so you cannot join.'));
  if (seatsUsed(s, team) >= EVENT.maxTeamSize) return fail(s, teamFull);
  let next: DemoState = {
    ...s,
    teams: s.teams.map((t) => (t.id === teamId ? { ...t, memberIds: [...t.memberIds, me.id] } : t)),
    applicants: s.applicants.map((a) => (a.id === me.id ? { ...a, teamId } : a)),
  };
  next = log(next, 'team', l(`${me.displayName} “${mn(team.name)}” багт нэгдсэн`, `${me.displayName} joined “${en(team.name)}”`));
  return ok(next, l(`“${mn(team.name)}” багт нэгдлээ.`, `You joined “${en(team.name)}”.`));
}

export function leaveTeam(s: DemoState): Outcome {
  const me = byId(s.applicants, s.currentApplicantId);
  const team = teamOf(s, me);
  if (!me || !team) return fail(s, l('Та багт байхгүй байна.', 'You are not in a team.'));
  const remaining = team.memberIds.filter((id) => id !== me.id);
  const dissolve = team.origin === 'session' && remaining.length === 0;
  let next: DemoState = {
    ...s,
    teams: dissolve ? s.teams.filter((t) => t.id !== team.id) : s.teams.map((t) => (t.id === team.id ? { ...t, memberIds: remaining } : t)),
    applicants: s.applicants.map((a) => (a.id === me.id ? { ...a, teamId: null } : a)),
    invites: s.invites.map((i) => (i.teamId === team.id && i.status === 'pending' && dissolve ? { ...i, status: 'withdrawn' } : i)),
  };
  next = log(next, 'team', l(`${me.displayName} “${mn(team.name)}” багаас гарсан`, `${me.displayName} left “${en(team.name)}”`));
  return ok(next, dissolve ? l('Багаас гарлаа. Хоосон болсон баг устсан.', 'You left the team. The now-empty team was removed.') : l('Багаас гарлаа.', 'You left the team.'));
}

export function inviteBuilder(s: DemoState, applicantId: string): Outcome {
  const me = byId(s.applicants, s.currentApplicantId);
  const team = teamOf(s, me);
  const target = byId(s.applicants, applicantId);
  if (!me || !team) return fail(s, l('Урихын өмнө баг үүсгэх эсвэл багт нэгдэнэ үү.', 'Create or join a team before inviting.'));
  if (!target) return fail(s, l('Оролцогч олдсонгүй.', 'Participant not found.'));
  const who = target.displayName;
  if (!target.openToTeam) return fail(s, l(`${who} багийн санал авахыг зөвшөөрөөгүй.`, `${who} has not opted in to team invites.`));
  if (target.teamId) return fail(s, l(`${who} аль хэдийн багтай.`, `${who} is already in a team.`));
  if (target.ageBand !== team.ageBand)
    return fail(
      s,
      l(
        `Татгалзсан: насны бүлэг таарахгүй (${team.ageBand} ↔ ${target.ageBand}). Холимог насны багийг зөвхөн батлагдсан хяналтын дүрмээр зохион байгуулагч шийднэ.`,
        `Rejected: age bands do not match (${team.ageBand} ↔ ${target.ageBand}). Mixed-age teams are decided only by organizers under approved supervision rules.`,
      ),
    );
  if (s.invites.some((i) => i.teamId === team.id && i.applicantId === applicantId && i.status === 'pending'))
    return fail(s, l(`${who}-д урилга аль хэдийн илгээгдсэн.`, `${who} has already been invited.`));
  if (seatsUsed(s, team) >= EVENT.maxTeamSize)
    return fail(
      s,
      l(
        `Татгалзсан: баг ${EVENT.maxTeamSize} хүний дээд хязгаарт хүрсэн (гишүүд + хүлээгдэж буй урилга).`,
        `Rejected: the team has reached the ${EVENT.maxTeamSize}-person limit (members + pending invites).`,
      ),
    );
  const [id, s1] = nextId(s, 'inv');
  let next: DemoState = { ...s1, invites: [...s1.invites, { id, teamId: team.id, applicantId, status: 'pending' }] };
  next = log(next, 'team', l(`“${mn(team.name)}” → ${who} урилга илгээсэн`, `“${en(team.name)}” → invited ${who}`));
  return ok(next, l(`${who}-д урилга илгээлээ. Тэр өөрөө зөвшөөрөх ёстой.`, `Invite sent to ${who}. They must accept it themselves.`));
}

/** Simulates the invited builder's own decision (opt-in). Shown in the UI as a labelled DEMO control. */
export function respondInvite(s: DemoState, inviteId: string, accept: boolean): Outcome {
  const inv = byId(s.invites, inviteId);
  if (!inv || inv.status !== 'pending') return fail(s, inviteInactive);
  const team = byId(s.teams, inv.teamId);
  const target = byId(s.applicants, inv.applicantId);
  if (!team || !target) return fail(s, l('Урилга олдсонгүй.', 'Invite not found.'));
  const who = target.displayName;
  if (!accept) {
    let next: DemoState = { ...s, invites: s.invites.map((i) => (i.id === inviteId ? { ...i, status: 'declined' } : i)) };
    next = log(next, 'team', l(`${who} “${mn(team.name)}” урилгаас татгалзсан`, `${who} declined the “${en(team.name)}” invite`));
    return ok(next, l(`${who} урилгаас татгалзлаа. Суудал чөлөөлөгдсөн.`, `${who} declined. The seat is free again.`));
  }
  if (target.teamId) {
    const next: DemoState = { ...s, invites: s.invites.map((i) => (i.id === inviteId ? { ...i, status: 'withdrawn' } : i)) };
    return fail(next, l(`${who} өөр багт орсон тул урилга хүчингүй боллоо.`, `${who} joined another team, so the invite was cancelled.`));
  }
  if (team.memberIds.length >= EVENT.maxTeamSize) return fail(s, teamFull);
  let next: DemoState = {
    ...s,
    invites: s.invites.map((i) =>
      i.id === inviteId ? { ...i, status: 'accepted' } : i.applicantId === target.id && i.status === 'pending' ? { ...i, status: 'withdrawn' } : i,
    ),
    teams: s.teams.map((t) => (t.id === team.id ? { ...t, memberIds: [...t.memberIds, target.id] } : t)),
    applicants: s.applicants.map((a) => (a.id === target.id ? { ...a, teamId: team.id } : a)),
  };
  next = log(next, 'team', l(`${who} “${mn(team.name)}” багт нэгдсэн`, `${who} joined “${en(team.name)}”`));
  return ok(next, l(`${who} урилгыг зөвшөөрч багт нэгдлээ.`, `${who} accepted and joined the team.`));
}

export function withdrawInvite(s: DemoState, inviteId: string): Outcome {
  const inv = byId(s.invites, inviteId);
  if (!inv || inv.status !== 'pending') return fail(s, inviteInactive);
  return ok({ ...s, invites: s.invites.map((i) => (i.id === inviteId ? { ...i, status: 'withdrawn' } : i)) }, l('Урилгыг цуцаллаа.', 'Invite withdrawn.'));
}

export function dismissSuggestion(s: DemoState, applicantId: string): Outcome {
  const a = byId(s.applicants, applicantId);
  return ok(
    { ...s, dismissedSuggestions: [...new Set([...s.dismissedSuggestions, applicantId])] },
    a ? l(`${a.displayName}-ийг санал болголтоос хаслаа.`, `${a.displayName} removed from suggestions.`) : l('Саналыг хаслаа.', 'Suggestion removed.'),
  );
}

export function restoreSuggestions(s: DemoState): Outcome {
  return ok({ ...s, dismissedSuggestions: [] }, l('Хассан саналуудыг сэргээлээ.', 'Removed suggestions restored.'));
}

// ---------------- check-in ----------------
export const normalizeToken = (raw: string) => raw.trim().toUpperCase().replace(/\s+/g, '');

export function checkIn(s: DemoState, rawToken: string): Outcome {
  const token = normalizeToken(rawToken);
  if (!/^HTD-DEMO-[0-9A-F]{4}$/.test(token)) {
    return fail(
      log(s, 'invalid', l(`Буруу формат: ${token || '(хоосон)'}`, `Invalid format: ${token || '(empty)'}`)),
      l('Токены формат буруу. Жишээ: HTD-DEMO-A7F2', 'Invalid token format. Example: HTD-DEMO-A7F2'),
    );
  }
  const a = s.applicants.find((x) => x.ticketToken === token);
  if (!a) return fail(log(s, 'invalid', l(`Олдсонгүй: ${token}`, `Not found: ${token}`)), l('Ийм токен бүртгэлгүй байна.', 'This token is not registered.'));
  const who = a.displayName;
  if (a.status !== 'accepted')
    return fail(log(s, 'invalid', l(`${who} хүлээн авагдаагүй (${token})`, `${who} not accepted (${token})`)), l(`${who} хүлээн авагдсан жагсаалтад байхгүй.`, `${who} is not on the accepted list.`));
  if (a.checkIn.checkedInAt && !a.checkIn.checkedOutAt)
    return fail(
      log(s, 'duplicate', l(`Давхар оролт: ${who} (${token})`, `Duplicate entry: ${who} (${token})`)),
      l(`Давхар оролт татгалзлаа: ${who} ${a.checkIn.checkedInAt}-д бүртгэгдсэн.`, `Duplicate entry rejected: ${who} checked in at ${a.checkIn.checkedInAt}.`),
    );
  if (a.checkIn.checkedOutAt)
    return fail(
      log(s, 'duplicate', l(`Гарсан тасалбар дахин уншуулсан: ${who}`, `Checked-out ticket scanned again: ${who}`)),
      l(`${who} аль хэдийн check-out хийсэн. Дахин орох бол crew ахлагч шийднэ.`, `${who} has already checked out. Re-entry is decided by the crew lead.`),
    );
  const at = nowHM();
  let next: DemoState = {
    ...s,
    applicants: s.applicants.map((x) => (x.id === a.id ? { ...x, checkIn: { ...x.checkIn, checkedInAt: at } } : x)),
  };
  next = log(next, 'checkin', l(`${who} check-in хийсэн`, `${who} checked in`));
  return ok(next, l(`${who} амжилттай check-in хийлээ (${at}).`, `${who} checked in successfully (${at}).`));
}

export function checkOut(s: DemoState, applicantId: string): Outcome {
  const a = byId(s.applicants, applicantId);
  if (!a?.checkIn.checkedInAt) return fail(s, l('Check-in хийгээгүй оролцогч байна.', 'This participant has not checked in.'));
  if (a.checkIn.checkedOutAt) return fail(s, l('Аль хэдийн check-out хийсэн.', 'Already checked out.'));
  let next: DemoState = { ...s, applicants: s.applicants.map((x) => (x.id === a.id ? { ...x, checkIn: { ...x.checkIn, checkedOutAt: nowHM() } } : x)) };
  next = log(next, 'checkout', l(`${a.displayName} check-out хийсэн`, `${a.displayName} checked out`));
  return ok(next, l(`${a.displayName} check-out хийлээ.`, `${a.displayName} checked out.`));
}

export function setFulfillment(s: DemoState, applicantId: string, field: 'merch' | 'lunch' | 'dinner', value: boolean): Outcome {
  const a = byId(s.applicants, applicantId);
  if (!a) return fail(s, l('Оролцогч олдсонгүй.', 'Participant not found.'));
  if (value && !a.checkIn.checkedInAt) return fail(s, l('Эхлээд check-in хийнэ үү.', 'Check in first.'));
  const label = field === 'merch' ? l('Merch', 'Merch') : field === 'lunch' ? l('Өдрийн хоол', 'Lunch') : l('Оройн хоол', 'Dinner');
  let next: DemoState = { ...s, applicants: s.applicants.map((x) => (x.id === a.id ? { ...x, checkIn: { ...x.checkIn, [field]: value } } : x)) };
  next = log(
    next,
    field === 'merch' ? 'merch' : 'meal',
    l(`${a.displayName} · ${label.mn} ${value ? 'олгосон' : 'буцаасан'}`, `${a.displayName} · ${label.en} ${value ? 'given' : 'reverted'}`),
  );
  return ok(
    next,
    l(
      `${a.displayName}: ${label.mn} ${value ? 'олгосон гэж тэмдэглэлээ' : 'тэмдэглэгээг цуцаллаа'}.`,
      `${a.displayName}: ${label.en} ${value ? 'marked as given' : 'mark removed'}.`,
    ),
  );
}

// ---------------- equipment ----------------
export function lendEquipment(s: DemoState, itemId: string, teamId: string): Outcome {
  const item = equipmentStock(s).find((e) => e.id === itemId);
  const team = byId(s.teams, teamId);
  if (!item || !team) return fail(s, l('Төхөөрөмж эсвэл баг сонгоно уу.', 'Choose an item and a team.'));
  if (item.available <= 0) return fail(s, l(`${mn(item.name)} нөөц дууссан (0/${item.total}).`, `${en(item.name)} is out of stock (0/${item.total}).`));
  if (s.loans.some((x) => x.itemId === itemId && x.teamId === teamId && !x.returnedAt) && item.supervised)
    return fail(s, l(`${mn(team.name)} ${mn(item.name)}-ийг аль хэдийн авсан.`, `${en(team.name)} already has the ${en(item.name)}.`));
  const [id, s1] = nextId(s, 'loan');
  let next: DemoState = { ...s1, loans: [{ id, itemId, teamId, outAt: nowHM(), conditionOut: 'good', returnedAt: null, conditionIn: null }, ...s1.loans] };
  next = log(next, 'loan', l(`${mn(item.name)} олгосон · ${mn(team.name)}`, `${en(item.name)} lent · ${en(team.name)}`));
  return ok(next, l(`${mn(item.name)} → ${mn(team.name)}. Үлдэгдэл: ${item.available - 1}.`, `${en(item.name)} → ${en(team.name)}. Remaining: ${item.available - 1}.`));
}

export function returnEquipment(s: DemoState, loanId: string, condition: Condition): Outcome {
  const loan = byId(s.loans, loanId);
  if (!loan || loan.returnedAt) return fail(s, l('Идэвхтэй зээл олдсонгүй.', 'No active loan found.'));
  const item = byId(s.equipment, loan.itemId);
  const team = byId(s.teams, loan.teamId);
  let next: DemoState = {
    ...s,
    loans: s.loans.map((x) => (x.id === loanId ? { ...x, returnedAt: nowHM(), conditionIn: condition } : x)),
    equipment: s.equipment.map((e) => (e.id === loan.itemId && condition === 'damaged' ? { ...e, outOfService: e.outOfService + 1 } : e)),
  };
  const cond =
    condition === 'good'
      ? l('хэвийн', 'good')
      : condition === 'check'
        ? l('шалгах шаардлагатай', 'needs a check')
        : l('гэмтэлтэй — ашиглалтаас хассан', 'damaged — taken out of service');
  next = log(next, 'return', l(`${mn(item?.name)} буцаагдсан · ${mn(team?.name)} · ${cond.mn}`, `${en(item?.name)} returned · ${en(team?.name)} · ${cond.en}`));
  return ok(next, l(`${mn(item?.name)} буцаагдлаа (${cond.mn}).`, `${en(item?.name)} returned (${cond.en}).`));
}

// ---------------- submissions ----------------
const URL_RE = /^https?:\/\/[^\s/$.?#].[^\s]*$/i;

export function validateProject(d: ProjectDraft): Record<string, L> {
  const e: Record<string, L> = {};
  if (d.title.trim().length < 4) e.title = l('Төслийн нэр 4-өөс доошгүй тэмдэгт байна.', 'The project name needs at least 4 characters.');
  if (d.problem.trim().length < 20) e.problem = l('Асуудлаа 20-оос доошгүй тэмдэгтээр тайлбарлана уу.', 'Describe the problem in at least 20 characters.');
  if (d.solution.trim().length < 20) e.solution = l('Шийдлээ 20-оос доошгүй тэмдэгтээр тайлбарлана уу.', 'Describe the solution in at least 20 characters.');
  if (d.evidence.trim().length < 20)
    e.evidence = l('Прототипын нотолгоог (туршилт, зураг, хэмжилт) тайлбарлана уу.', 'Describe the prototype evidence (tests, photos, measurements).');
  if (d.kind === 'software' && !d.repoUrl.trim() && !d.demoUrl.trim())
    e.repoUrl = l('Програм хангамжийн төсөлд кодын эсвэл демо холбоос (жишээ) хэрэгтэй.', 'A software project needs a code or demo link (example).');
  if (d.repoUrl.trim() && !URL_RE.test(d.repoUrl.trim())) e.repoUrl = httpsOnly;
  if (d.demoUrl.trim() && !URL_RE.test(d.demoUrl.trim())) e.demoUrl = httpsOnly;
  if (d.aiUse !== 'none' && d.aiDetail.trim().length < 10) e.aiDetail = l('AI-г юунд ашигласнаа товч бичнэ үү.', 'Briefly say what AI was used for.');
  if (d.priorWork && d.priorWorkDetail.trim().length < 10) e.priorWorkDetail = l('Өмнө хийсэн хэсгээ тодорхой бичнэ үү.', 'Describe clearly what was built before.');
  return e;
}

function upsertProject(s: DemoState, d: ProjectDraft, status: 'draft' | 'submitted'): [DemoState, string] {
  const me = byId(s.applicants, s.currentApplicantId);
  const team = teamOf(s, me)!;
  const existing = s.projects.find((p) => p.teamId === team.id);
  const at = nowHM();
  if (existing) {
    return [
      { ...s, projects: s.projects.map((p) => (p.id === existing.id ? { ...p, ...d, status, updatedAt: at, submittedAt: status === 'submitted' ? at : p.submittedAt } : p)) },
      existing.id,
    ];
  }
  const [id, s1] = nextId(s, 'proj');
  return [{ ...s1, projects: [...s1.projects, { ...d, id, teamId: team.id, status, updatedAt: at, submittedAt: status === 'submitted' ? at : null, origin: 'session' }] }, id];
}

export function saveDraft(s: DemoState, d: ProjectDraft): Outcome {
  const me = byId(s.applicants, s.currentApplicantId);
  if (!teamOf(s, me)) return fail(s, l('Төсөл хадгалахын тулд багтай байх шаардлагатай.', 'You need a team to save a project.'));
  if (s.submissionsLocked) return fail(s, l('Илгээлтийн хугацаа дууссан (DEMO түгжээ).', 'The submission deadline has passed (DEMO lock).'));
  const existing = s.projects.find((p) => p.teamId === me!.teamId);
  if (existing?.status === 'submitted')
    return fail(s, l('Илгээсэн төслийг ноорог болгох боломжгүй. Илгээлтийг шинэчилнэ үү.', 'A submitted project cannot go back to draft. Update the submission instead.'));
  const [next] = upsertProject(s, d, 'draft');
  return ok(next, l('Ноорог хадгалагдлаа (энэ браузерт).', 'Draft saved (in this browser).'));
}

export function submitProject(s: DemoState, d: ProjectDraft): Outcome {
  const me = byId(s.applicants, s.currentApplicantId);
  const team = teamOf(s, me);
  if (!team) return fail(s, l('Төсөл илгээхийн тулд багтай байх шаардлагатай.', 'You need a team to submit a project.'));
  if (s.submissionsLocked)
    return fail(s, l('Илгээлт хаагдсан (DEMO хугацааны түгжээ). Шинэ илгээлт хүлээн авахгүй.', 'Submissions are closed (DEMO deadline lock). No new submissions are accepted.'));
  const errors = validateProject(d);
  if (Object.keys(errors).length) return fail(s, l('Шаардлагатай талбаруудыг бөглөнө үү.', 'Fill in the required fields.'));
  const [s1, projectId] = upsertProject(s, d, 'submitted');
  // Connectedness: a submission immediately becomes a judging task for two human reviewers.
  const pair = JUDGE_PAIRS[d.category];
  const existing = new Set(s1.assignments.filter((a) => a.projectId === projectId).map((a) => a.judgeId));
  const added = pair.filter((j) => !existing.has(j)).map((judgeId) => ({ id: `${projectId}:${judgeId}`, projectId, judgeId, conflict: null, status: 'open' as const }));
  let next: DemoState = { ...s1, assignments: [...s1.assignments, ...added] };
  next = log(next, 'submit', l(`“${d.title}” илгээгдсэн · ${mn(team.name)}`, `“${d.title}” submitted · ${en(team.name)}`));
  return ok(next, l('Төсөл илгээгдлээ (DEMO). Шүүгчдийн дараалалд нэмэгдсэн.', 'Project submitted (DEMO). Added to the judges’ queues.'));
}

export function setSubmissionsLocked(s: DemoState, locked: boolean): Outcome {
  const next = log(
    { ...s, submissionsLocked: locked },
    'deadline',
    locked ? l('Илгээлтийн хугацаа түгжигдсэн (DEMO)', 'Submission deadline locked (DEMO)') : l('Илгээлт дахин нээгдсэн (DEMO)', 'Submissions reopened (DEMO)'),
  );
  return ok(next, locked ? l('Илгээлт түгжигдлээ (DEMO хугацаа).', 'Submissions locked (DEMO deadline).') : l('Илгээлт дахин нээгдлээ (DEMO).', 'Submissions reopened (DEMO).'));
}

// ---------------- judging ----------------
const emptyCriteria = () => ({ prototype: null, innovation: null, value: null, feasibility: null, demo: null });

export function setCriterion(s: DemoState, projectId: string, judgeId: string, criterion: CriterionId, value: number | null): Outcome {
  const rule = RUBRIC.find((r) => r.id === criterion)!;
  const id = `${projectId}:${judgeId}`;
  const current = s.scores.find((x) => x.id === id);
  if (current?.status === 'locked') return fail(s, l('Түгжигдсэн оноог өөрчлөх боломжгүй.', 'A locked score cannot be changed.'));
  const asg = s.assignments.find((a) => a.id === id);
  if (!asg || asg.status === 'recused' || asg.conflict)
    return fail(s, l('Энэ төслийг үнэлэх эрхгүй (сонирхлын зөрчил / татгалзсан).', 'You may not score this project (conflict of interest / recused).'));
  if (value !== null && (!Number.isFinite(value) || value < 0 || value > rule.max || !Number.isInteger(value)))
    return fail(s, l(`${rule.label.mn}: 0–${rule.max} хооронд бүхэл тоо оруулна уу.`, `${rule.label.en}: enter a whole number from 0 to ${rule.max}.`));
  const base = current ?? { id, projectId, judgeId, criteria: emptyCriteria(), note: '', status: 'draft' as const, lockedAt: null };
  const updated = { ...base, criteria: { ...base.criteria, [criterion]: value } };
  return ok({ ...s, scores: current ? s.scores.map((x) => (x.id === id ? updated : x)) : [...s.scores, updated] }, '');
}

export function setScoreNote(s: DemoState, projectId: string, judgeId: string, note: string): Outcome {
  const id = `${projectId}:${judgeId}`;
  const current = s.scores.find((x) => x.id === id);
  if (current?.status === 'locked') return fail(s, l('Түгжигдсэн тэмдэглэлийг өөрчлөх боломжгүй.', 'A locked note cannot be changed.'));
  const base = current ?? { id, projectId, judgeId, criteria: emptyCriteria(), note: '', status: 'draft' as const, lockedAt: null };
  return ok({ ...s, scores: current ? s.scores.map((x) => (x.id === id ? { ...base, note } : x)) : [...s.scores, { ...base, note }] }, '');
}

export function lockScore(s: DemoState, projectId: string, judgeId: string): Outcome {
  const sc = s.scores.find((x) => x.projectId === projectId && x.judgeId === judgeId);
  if (!sc || !scoreComplete(sc)) return fail(s, l('5 шалгуурыг бүгдийг бөглөсний дараа түгжинэ.', 'Fill in all 5 criteria before locking.'));
  if (mn(sc.note).trim().length < 10) return fail(s, l('Түгжихээс өмнө 10-аас доошгүй тэмдэгттэй тайлбар бичнэ үү.', 'Write a note of at least 10 characters before locking.'));
  if (sc.status === 'locked') return fail(s, l('Аль хэдийн түгжигдсэн.', 'Already locked.'));
  const p = byId(s.projects, projectId);
  const j = byId(s.judges, judgeId);
  let next: DemoState = { ...s, scores: s.scores.map((x) => (x.id === sc.id ? { ...x, status: 'locked', lockedAt: nowHM() } : x)) };
  next = log(next, 'lock', l(`${mn(j?.name)} · ${mn(p?.title)} — оноо түгжигдсэн`, `${en(j?.name)} · ${en(p?.title)} — score locked`));
  return ok(next, l('Оноо түгжигдлээ. Зөвхөн зохион байгуулагч аудитын тэмдэглэлтэйгээр нээж чадна.', 'Score locked. Only an organizer can reopen it, with an audit note.'));
}

export function recuse(s: DemoState, assignmentId: string): Outcome {
  const a = byId(s.assignments, assignmentId);
  if (!a || a.status === 'recused') return fail(s, l('Даалгавар олдсонгүй.', 'Assignment not found.'));
  const p = byId(s.projects, a.projectId);
  const j = byId(s.judges, a.judgeId);
  let next: DemoState = {
    ...s,
    assignments: s.assignments.map((x) => (x.id === assignmentId ? { ...x, status: 'recused' } : x)),
    scores: s.scores.filter((x) => !(x.projectId === a.projectId && x.judgeId === a.judgeId && x.status === 'draft')),
  };
  // Reassign to the remaining judge not yet on this project (deterministic).
  const onProject = new Set(next.assignments.filter((x) => x.projectId === a.projectId).map((x) => x.judgeId));
  const replacement = next.judges.find((jj) => !onProject.has(jj.id));
  if (replacement) {
    next = { ...next, assignments: [...next.assignments, { id: `${a.projectId}:${replacement.id}`, projectId: a.projectId, judgeId: replacement.id, conflict: null, status: 'open' }] };
  }
  next = log(
    next,
    'recuse',
    l(
      `${mn(j?.name)} “${mn(p?.title)}” төслөөс татгалзсан${replacement ? ` → ${mn(replacement.name)} томилогдсон` : ''}`,
      `${en(j?.name)} recused from “${en(p?.title)}”${replacement ? ` → ${en(replacement.name)} assigned` : ''}`,
    ),
  );
  return ok(
    next,
    replacement
      ? l(`Татгалзлаа. ${mn(replacement.name)} шинээр томилогдлоо.`, `Recused. ${en(replacement.name)} has been assigned instead.`)
      : l('Татгалзлаа. Нэмэлт шүүгч хэрэгтэй.', 'Recused. Another judge is needed.'),
  );
}

export function unlockScore(s: DemoState, scoreId: string, reason: string): Outcome {
  const sc = byId(s.scores, scoreId);
  if (!sc || sc.status !== 'locked') return fail(s, l('Түгжигдсэн оноо олдсонгүй.', 'No locked score found.'));
  if (reason.trim().length < 10) return fail(s, l('Нээх шалтгааныг 10-аас доошгүй тэмдэгтээр бичнэ үү.', 'Write the unlock reason in at least 10 characters.'));
  const p = byId(s.projects, sc.projectId);
  const j = byId(s.judges, sc.judgeId);
  let next: DemoState = { ...s, scores: s.scores.map((x) => (x.id === scoreId ? { ...x, status: 'draft', lockedAt: null } : x)) };
  next = log(
    next,
    'unlock',
    l(`АУДИТ: ${mn(j?.name)} · ${mn(p?.title)} оноо нээгдсэн — “${reason.trim()}”`, `AUDIT: ${en(j?.name)} · ${en(p?.title)} score reopened — “${reason.trim()}”`),
  );
  return ok(next, l('Оноо аудитын тэмдэглэлтэйгээр нээгдлээ.', 'Score reopened with an audit note.'));
}

export function setJudge(s: DemoState, judgeId: string): Outcome {
  return byId(s.judges, judgeId) ? ok({ ...s, currentJudgeId: judgeId }, '') : fail(s, l('Шүүгч олдсонгүй.', 'Judge not found.'));
}

export function setResultsPublished(s: DemoState, published: boolean): Outcome {
  const next = log(
    { ...s, resultsPublished: published },
    'publish',
    published ? l('DEMO үр дүн нийтлэгдсэн', 'DEMO results published') : l('DEMO үр дүнг нуусан', 'DEMO results hidden'),
  );
  return ok(next, published ? l('DEMO үр дүн төслийн галерейд харагдана.', 'DEMO results now show in the project gallery.') : l('DEMO үр дүнг нуулаа.', 'DEMO results hidden.'));
}

// ---------------- tour ----------------
export function setTour(s: DemoState, active: boolean, step = 0): Outcome {
  const clamped = Math.max(0, Math.min(TOUR_STEPS.length - 1, step));
  return ok({ ...s, tour: { active, step: clamped } }, '');
}
