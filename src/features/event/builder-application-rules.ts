// Builder application steps, validation and payload (plain module: shared by the form and the tests).
// Field rules come from the server's own `learner` schema, so the client can never be looser than the server.
import { learner, sizes } from '@/lib/darkhan';

export type BuilderForm = {
  revision: number;
  policy: string;
  policies: readonly { kind: string; titleMn: string; bodyMn: string }[];
  schools: readonly string[];
};
export type BuilderPayload = {
  answers: Record<string, string>;
  discord?: string;
  adult: boolean;
  acceptedPolicy: true;
  revision: number;
};

export const AGE_UNDER = '18 хүрээгүй';
export const AGE_ADULT = '18 ба түүнээс дээш';
export const builderSteps = [
  'Үндсэн мэдээлэл',
  'Ур чадвар',
  'Миний танилцуулга',
  'Багийн сонголт',
  'Подволкны хэмжээ',
  'Дүрэм, зөвшөөрөл',
  'Нягтлах',
] as const;
export const REVIEW = builderSteps.length - 1;
export type Answers = Partial<Record<'name' | 'school' | 'age' | 'skill' | 'intro' | 'plan' | 'size' | 'discord' | 'rules' | 'guardian', string>>;
export type Errors = Partial<Record<keyof Answers, string>>;

/** Per-step validation with the server's own field schemas. Returns field → Mongolian message. */
export function validateBuilderStep(step: number, a: Answers, schools: readonly string[]): Errors {
  const e: Errors = {};
  if (step === 0) {
    if (!learner.shape.name.safeParse(a.name ?? '').success)
      e.name = 'Нэрээ 2–80 тэмдэгтээр, утас, холбоос оруулахгүйгээр бичнэ үү.';
    if (schools.length ? !schools.includes(a.school ?? '') : !learner.shape.school.safeParse(a.school ?? '').success)
      e.school = schools.length ? 'Батлагдсан жагсаалтаас сургуулиа сонгоно уу.' : 'Сургуулийнхаа нэрийг 2–80 тэмдэгтээр бичнэ үү.';
    if (a.age !== AGE_UNDER)
      e.age = a.age === AGE_ADULT
        ? 'Builder-ээр зөвхөн 18 нас хүрээгүй ерөнхий боловсролын сургуулийн сурагч бүртгүүлнэ. Насанд хүрсэн бол менторын хүсэлт гаргана уу.'
        : 'Насны ангиллаа сонгоно уу.';
  }
  if (step === 1 && !learner.shape.skill.safeParse(a.skill).success) e.skill = 'Үндсэн ур чадвараа сонгоно уу.';
  if (step === 2 && !learner.shape.intro.safeParse(a.intro ?? '').success)
    e.intro = 'Танилцуулгаа 10–300 тэмдэгтээр бичнэ үү.';
  if (step === 3 && !learner.shape.plan.safeParse(a.plan).success) e.plan = 'Багийн сонголтоо хийнэ үү.';
  if (step === 4) {
    if (!sizes.includes(a.size as (typeof sizes)[number])) e.size = 'Хэмжээ эсвэл “Шаардлагагүй” гэдгийг сонгоно уу.';
    if (a.discord && !/^[A-Za-z0-9_.]{2,32}$/.test(a.discord)) e.discord = 'Discord нэр 2–32 латин үсэг, тоо, _ . байна.';
  }
  if (step === 5) {
    if (a.rules !== '1') e.rules = 'Дүрэм, нууцлалын нөхцөлийг зөвшөөрнө үү.';
    if (a.guardian !== '1') e.guardian = 'Асран хамгаалагчийн зөвшөөрлийн шаардлагатай танилцсанаа баталгаажуулна уу.';
  }
  return e;
}

/** The exact request body the server has always accepted for a builder application. */
export function builderPayload(a: Answers, revision: number): BuilderPayload | null {
  const answers: Record<string, string> = {
    name: (a.name ?? '').trim(),
    school: a.school ?? '',
    skill: a.skill ?? '',
    intro: (a.intro ?? '').trim(),
    plan: a.plan ?? '',
    ...(a.size ? { size: a.size } : {}),
  };
  if (!learner.safeParse(answers).success) return null;
  return { answers, discord: a.discord || undefined, adult: a.age === AGE_ADULT, acceptedPolicy: true, revision };
}

