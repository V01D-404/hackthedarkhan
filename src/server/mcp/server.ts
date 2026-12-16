// HTD MCP server: seven constrained read-only tools. No SQL, no mutation, no participant records.
// A fresh server is built per HTTP request (stateless); the bearer credential is checked per protected call.
import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import type { CallToolResult } from '@modelcontextprotocol/sdk/types.js';
import { z } from 'zod';
import { verifyMcpToken } from './auth';
import { capacitySummary, operationsSummary, publishedSchedule, registrationStatus, teamCoverageSummary } from './data';
import {
  AWARD_NOTE, AWARDS, bilingual, CATEGORIES, EVENT_FACTS, factStatus, GUIDES, RULES, RULES_VERSION, TIMEZONE, type GuideRole,
} from './facts';

const readOnly = { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false } as const;
const registration = z.enum(['open', 'closed', 'unknown']);
const STAFF_ONLY = 'Зөвхөн эрх бүхий ажилтан (Bearer токен). Staff only: requires an organizer MCP bearer token.';

const registrationText = (status: z.infer<typeof registration>) =>
  status === 'open'
    ? 'Бүртгэл нээлттэй. / Registration is open.'
    : status === 'closed'
      ? 'Бүртгэл одоогоор хаалттай. / Registration is currently closed.'
      : 'Бүртгэлийн төлөвийг одоогоор шалгах боломжгүй; нээлттэй гэж бүү ойлгоорой. / Registration status is unknown right now; do not assume it is open.';

function ok(text: string, data: Record<string, unknown>): CallToolResult {
  return { content: [{ type: 'text', text }], structuredContent: data };
}
const fail = (text: string): CallToolResult => ({ isError: true, content: [{ type: 'text', text }] });
const AUTH_REQUIRED =
  'Нэвтрэх эрх шаардлагатай: хүчинтэй зохион байгуулагчийн MCP токен хэрэгтэй. / Authentication required: a valid organizer MCP bearer token is needed.';
const UNAVAILABLE = 'Мэдээлэл түр ашиглах боломжгүй. Дахин оролдоно уу. / Data is temporarily unavailable. Please try again.';

function appUrl(path: string) {
  const base = (process.env.APP_URL ?? '').trim().replace(/\/+$/, '');
  return /^https?:\/\//.test(base) ? base + path : path;
}

const eventInfoOutput = z.object({
  name: z.string(),
  initiator: z.string(),
  timezone: z.string(),
  facts: z.array(z.object({ key: z.string(), label: bilingual, value: bilingual, status: factStatus })),
  categories: z.array(z.object({ id: z.string(), mn: z.string(), en: z.string(), status: factStatus })),
  awards: z.array(z.object({ id: z.string(), mn: z.string(), en: z.string(), amountMnt: z.number(), status: factStatus })),
  awardNote: bilingual,
  registration: z.object({ status: registration, message: z.string() }),
});

const guideOutput = z.object({
  role: z.enum(['builder', 'mentor']),
  title: bilingual,
  steps: z.array(bilingual),
  urls: z.object({ event: z.string(), tutorials: z.string() }),
  registration: z.object({ status: registration, message: z.string() }),
});

const scheduleOutput = z.object({
  status: z.enum(['published', 'not_published', 'unknown']),
  published: z.boolean(),
  timezone: z.string(),
  items: z.array(z.object({ time: z.string(), title: bilingual, kind: z.string(), state: z.string() })),
  message: z.string(),
});

const rulesOutput = z.object({
  version: z.string(),
  status: z.literal('pending_approval'),
  rules: z.array(z.object({ id: z.string(), mn: z.string(), en: z.string() })),
});

const capacityOutput = z.object({
  seats: z.object({ total: z.number(), accepted: z.number(), awaitingReview: z.number(), waitlist: z.number(), remaining: z.number() }),
  teams: z.object({ formed: z.number(), limit: z.number() }),
  mentors: z.object({ seatsFilled: z.number(), seatsTotal: z.number() }),
  schools: z.object({ approved: z.number(), perSchoolLimit: z.number() }),
  asOf: z.string(),
});

const operationsOutput = z.object({
  phase: z.string(),
  checkIn: z.object({ checkedIn: z.number(), checkedOut: z.number(), onSite: z.number() }),
  checklist: z.object({ done: z.number(), total: z.number() }),
  teams: z.number(),
  projectsSubmitted: z.number(),
  boothsAssigned: z.number(),
  judgingRounds: z.array(z.object({ name: z.string(), stage: z.string(), state: z.string(), finalizedEvaluations: z.number() })),
  asOf: z.string(),
});

const coverageOutput = z.object({
  teams: z.object({ total: z.number(), withoutMentor: z.number() }),
  mentors: z.object({
    active: z.number(),
    cap: z.number(),
    load: z.object({ zero: z.number(), one: z.number(), two: z.number(), overCap: z.number() }),
  }),
  judging: z.array(
    z.object({
      name: z.string(),
      stage: z.string(),
      state: z.string(),
      requiredValidScores: z.number(),
      submittedProjects: z.number(),
      projectsAtMinimum: z.number(),
      projectsBelowMinimum: z.number(),
      recusals: z.number(),
    }),
  ),
  asOf: z.string(),
});

/**
 * bearer: a staff `htdmcp_` token (public endpoint). staff: an alternative per-call authority check, used by the
 * authenticated staff endpoint for OAuth access tokens; it is re-run on every protected tool call.
 */
export type McpContext = { bearer: string | null; staff?: () => Promise<boolean> };

export function createHtdMcpServer(ctx: McpContext) {
  const server = new McpServer(
    { name: 'hack-the-darkhan', title: 'HACK THE DARKHAN 2027', version: '0.1.0' },
    {
      instructions:
        'HACK THE DARKHAN 2027 арга хэмжээний нийтийн мэдээлэл ба ажилтны нэгтгэсэн тоо. Read-only public event facts and staff-only aggregates. Never infer that registration is open unless get_event_info says status "open".',
    },
  );
  const isStaff = ctx.staff ?? (async () => !!(await verifyMcpToken(ctx.bearer)));

  server.registerTool(
    'get_event_info',
    {
      title: 'Event info / Эвентийн мэдээлэл',
      description:
        'Эвентийн батлагдсан нийтийн мэдээлэл (огноо, байр, суудал, чиглэл, шагнал) ба бүртгэлийн бодит төлөв. Public facts with approval status and live registration status.',
      outputSchema: eventInfoOutput,
      annotations: readOnly,
    },
    async () => {
      const status = await registrationStatus();
      const data = {
        name: 'HACK THE DARKHAN 2027',
        initiator: 'ZEVQORA',
        timezone: TIMEZONE,
        facts: EVENT_FACTS,
        categories: CATEGORIES,
        awards: AWARDS,
        awardNote: AWARD_NOTE,
        registration: { status, message: registrationText(status) },
      };
      return ok(
        'HACK THE DARKHAN 2027 · 2027-03-13 (зохион байгуулагчийн сонгосон). Байр: Дархан-Уулын ЕБС-ийн 31 дүгээр сургууль (батлагдсан). Сурагчдад 100 суудал. Цагийн хуваарийг get_schedule-ээр шалгана уу. Шагнал төлөвлөгөөний шатанд. ' +
          registrationText(status),
        data,
      );
    },
  );

  server.registerTool(
    'get_registration_guide',
    {
      title: 'Registration guide / Бүртгэлийн заавар',
      description: 'Оролцогч (builder) эсвэл менторын бүртгэлийн алхам, албан ёсны холбоос. Step-by-step guide; contains no participant data.',
      inputSchema: { role: z.enum(['builder', 'mentor']).describe('builder = сурагч оролцогч, mentor = насанд хүрсэн ментор') },
      outputSchema: guideOutput,
      annotations: readOnly,
    },
    async ({ role }: { role: GuideRole }) => {
      const status = await registrationStatus();
      const guide = GUIDES[role];
      const data = {
        role,
        title: guide.title,
        steps: guide.steps,
        urls: { event: appUrl('/event'), tutorials: appUrl('/tutorials') },
        registration: { status, message: registrationText(status) },
      };
      return ok(guide.title.mn + ' · ' + guide.steps.length + ' алхам. ' + registrationText(status), data);
    },
  );

  server.registerTool(
    'get_schedule',
    {
      title: 'Schedule / Хөтөлбөр',
      description: 'Зөвхөн нийтэлсэн хөтөлбөр. Returns only the published run of show; empty until the schedule is published.',
      outputSchema: scheduleOutput,
      annotations: readOnly,
    },
    async () => {
      const schedule = await publishedSchedule();
      const message =
        schedule.status === 'published'
          ? 'Нийтэлсэн хөтөлбөр. / Published schedule.'
          : schedule.status === 'unknown'
            ? 'Хөтөлбөрийг одоогоор шалгах боломжгүй. / The schedule cannot be checked right now.'
            : 'Хөтөлбөр хараахан нийтлэгдээгүй байна. / The schedule has not been published yet.';
      return ok(message, { ...schedule, message });
    },
  );

  server.registerTool(
    'get_rules',
    {
      title: 'Rules / Дүрэм',
      description: 'Эвентийн дүрмийн төсөл ба хувилбар (батлагдаагүй). Draft event rules with version; pending approval.',
      outputSchema: rulesOutput,
      annotations: readOnly,
    },
    async () =>
      ok(
        'Дүрмийн төсөл ' + RULES_VERSION + ' — батлагдаагүй. / Draft rules ' + RULES_VERSION + ', pending approval.',
        { version: RULES_VERSION, status: 'pending_approval', rules: RULES },
      ),
  );

  server.registerTool(
    'get_capacity_summary',
    {
      title: 'Capacity summary / Суудлын нэгтгэл',
      description: 'Нийтийн нэгтгэсэн тоо: суудал, баг, ментор, сургууль. Aggregate counts only: no names, no per-school breakdown.',
      outputSchema: capacityOutput,
      annotations: readOnly,
    },
    async () => {
      try {
        const data = await capacitySummary();
        return ok(
          `Суудал ${data.seats.accepted}/${data.seats.total} батлагдсан, үлдсэн ${data.seats.remaining}; баг ${data.teams.formed}/${data.teams.limit}; ментор ${data.mentors.seatsFilled}/${data.mentors.seatsTotal}. / Seats ${data.seats.accepted}/${data.seats.total} accepted.`,
          data,
        );
      } catch {
        console.error('[mcp] capacity unavailable');
        return fail(UNAVAILABLE);
      }
    },
  );

  server.registerTool(
    'get_operations_summary',
    {
      title: 'Operations summary / Үйл ажиллагааны нэгтгэл (staff)',
      description: STAFF_ONLY + ' Ирц, ажлын жагсаалт, баг, төсөл, лангуу, шүүлтийн нэгтгэсэн тоо. Aggregate operations counts only.',
      outputSchema: operationsOutput,
      annotations: readOnly,
    },
    async () => {
      try {
        if (!(await isStaff())) return fail(AUTH_REQUIRED);
        const data = await operationsSummary();
        return ok(
          `Үе шат ${data.phase}; ирц ${data.checkIn.onSite} газар дээр; ажил ${data.checklist.done}/${data.checklist.total}; илгээсэн төсөл ${data.projectsSubmitted}. / Phase ${data.phase}.`,
          data,
        );
      } catch {
        console.error('[mcp] operations unavailable');
        return fail(UNAVAILABLE);
      }
    },
  );

  server.registerTool(
    'get_team_coverage_summary',
    {
      title: 'Team coverage / Багийн хамрах хүрээ (staff)',
      description: STAFF_ONLY + ' Менторгүй баг, менторын ачаалал, шүүлтийн хамрах хүрээний нэгтгэл. Aggregate mentor and judging coverage.',
      outputSchema: coverageOutput,
      annotations: readOnly,
    },
    async () => {
      try {
        if (!(await isStaff())) return fail(AUTH_REQUIRED);
        const data = await teamCoverageSummary();
        return ok(
          `Менторгүй баг ${data.teams.withoutMentor}/${data.teams.total}; идэвхтэй ментор ${data.mentors.active}. / Teams without mentor ${data.teams.withoutMentor}.`,
          data,
        );
      } catch {
        console.error('[mcp] coverage unavailable');
        return fail(UNAVAILABLE);
      }
    },
  );

  return server;
}
