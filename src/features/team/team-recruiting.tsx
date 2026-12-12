'use client';

import { ArrowRight, Check, Sparkles, X } from 'lucide-react';
import { useState } from 'react';
import { Button, Panel, SkillTag } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { A } from '@/lib/demo/actions';
import { SKILLS } from '@/lib/demo/config';
import { useDemo } from '@/lib/demo/store';
import type { Skill } from '@/lib/demo/types';
import { useLang } from '@/lib/i18n/lang';

export function SkillsEditor({ skills }: { skills: Skill[] }) {
  const { t } = useLang();
  const { act } = useToast();
  const [selected, setSelected] = useState(skills);
  const [saving, setSaving] = useState(false);
  const changed = selected.length !== skills.length || selected.some((item) => !skills.includes(item));
  async function save() {
    setSaving(true);
    try { await act(A.live('updateMySkills', { skills: selected })); }
    finally { setSaving(false); }
  }
  return (
    <Panel id="my-skills" title={t('Миний ур чадвар', 'My skills')}>
      <form onSubmit={(event) => { event.preventDefault(); void save(); }}>
        <fieldset disabled={saving}>
          <legend className="mb-2 text-sm text-muted">{t('Өөрийгөө илэрхийлэх 1–4 ур чадвар сонго.', 'Choose 1–4 skills that represent you.')} ({selected.length}/4)</legend>
          <div className="flex flex-wrap gap-2">
            {SKILLS.map((option) => (
              <Button key={option.id} type="button" variant={selected.includes(option.id) ? 'dark' : 'outline'} size="sm"
                aria-pressed={selected.includes(option.id)}
                disabled={selected.length >= 4 && !selected.includes(option.id)}
                onClick={() => setSelected((prior) => prior.includes(option.id) ? prior.filter((item) => item !== option.id) : [...prior, option.id])}>
                {t(option.label)}
              </Button>
            ))}
          </div>
        </fieldset>
        <Button type="submit" variant="primary" size="sm" className="mt-4" disabled={!selected.length || !changed || saving}>
          <Check className="size-4" aria-hidden /> {t('Ур чадвар хадгалах', 'Save skills')}
        </Button>
      </form>
    </Panel>
  );
}

export function TeamRecruiting() {
  const { extra } = useDemo();
  const match = extra?.teamRecruiting;
  return match ? <RecruitingPanel key={match.captain?.needs.join("|") ?? "participant"} match={match} /> : null;
}

function RecruitingPanel({ match }: { match: NonNullable<ReturnType<typeof useDemo>['extra']>['teamRecruiting'] & object }) {
  const { act } = useToast();
  const { t } = useLang();
  const [busy, setBusy] = useState(false);
  const [needs, setNeeds] = useState<Skill[]>(match.captain?.needs ?? []);
  async function run(type: string, payload: Record<string, unknown>) {
    setBusy(true);
    try { await act(A.live(type, payload)); }
    finally { setBusy(false); }
  }
  const captain = match.captain;
  if (captain) return (
    <Panel id="recruiting" title={t('Багтаа гишүүн хайх', 'Recruit for your team')}>
      <p className="text-sm leading-6 text-muted">
        {t('Нээвэл ижил чиглэл, насны бүлгийн баталгаажсан оролцогчдод багийн нэр, сул суудал харагдана. Урилгын код, холбоо барих мэдээлэл харагдахгүй.', 'If you open recruiting, approved participants in the same track and age band may see the team name and available seats. Invite codes and contact details stay private.')}
      </p>
      <fieldset disabled={busy} className="mt-3">
        <legend className="mb-2 text-sm text-muted">{t('Танай багт хэрэгтэй 1–4 ур чадвар', 'Choose up to 4 skills your team needs')} ({needs.length}/4)</legend>
        <div className="flex flex-wrap gap-2">
          {SKILLS.map((option) => <Button key={option.id} size="sm" variant={needs.includes(option.id) ? 'dark' : 'outline'}
            aria-pressed={needs.includes(option.id)} disabled={needs.length >= 4 && !needs.includes(option.id)}
            onClick={() => setNeeds((prior) => prior.includes(option.id) ? prior.filter((item) => item !== option.id) : [...prior, option.id])}>{t(option.label)}</Button>)}
        </div>
      </fieldset>
      {captain.recruiting && <Button className="mt-3 mr-2" size="sm" variant="primary"
        disabled={busy || !needs.length || !captain.canOpen || (needs.length === captain.needs.length && needs.every((skill) => captain.needs.includes(skill)))}
        onClick={() => void run('setTeamRecruiting', { recruiting: true, needs })}>{t('Ур чадварын хэрэгцээг хадгалах', 'Save needed skills')}</Button>}
      <Button className="mt-3" size="sm" variant={captain.recruiting ? 'outline' : 'primary'}
        disabled={busy || (!captain.recruiting && (!captain.canOpen || !needs.length))}
        onClick={() => void run('setTeamRecruiting', { recruiting: !captain.recruiting, needs })}>
        {captain.recruiting ? t('Гишүүн хайхыг хаах', 'Close recruiting') : t('Гишүүн хайхыг нээх', 'Open recruiting')}
      </Button>
      {!captain.recruiting && !captain.canOpen && <p className="mt-2 text-xs text-muted">{t('Сул суудалтай, төслөө илгээгээгүй баг гишүүн хайж болно.', 'Recruiting is available when your team has room and has not submitted a project.')}</p>}
      {captain.requests.length > 0 && (
        <ul className="mt-4 space-y-2">
          {captain.requests.map((request, i) => (
            <li key={request.requestId} className="rounded-sm border border-line p-3">
              <p className="text-sm font-semibold">{t(`Хүсэлт ${i + 1}`, `Request ${i + 1}`)}</p>
              <div className="my-2 flex flex-wrap gap-1">{request.skills.map((skill) => <SkillTag key={skill} skill={skill} />)}</div>
              <div className="flex flex-wrap gap-2">
                <Button size="sm" variant="dark" disabled={busy || !captain.canOpen} onClick={() => void run('respondTeamRequest', { requestId: request.requestId, invite: true })}>{t('Урилга илгээх', 'Send invitation')}</Button>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('respondTeamRequest', { requestId: request.requestId, invite: false })}>{t('Татгалзах', 'Decline')}</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Panel>
  );
  return (
    <Panel id="recommended-teams" title={t('Надад тохирох баг', 'Find my team')} eyebrow={t('Ур чадварын санал', 'Skill-based suggestions')}>
      <p className="mb-3 flex items-start gap-2 text-sm leading-6 text-muted">
        <Sparkles aria-hidden className="mt-1 size-4 shrink-0 text-cobalt" />
        {t('Ижил чиглэл, насны бүлэгт гишүүн хайж буй багуудаас таны ур чадвар нөхөх боломжтойг санал болгоно. Хүсэлт илгээхэд ахлагч таны ур чадварыг харна. Автоматаар багт оруулахгүй.', 'We suggest recruiting teams in your track and age band that your skills can complement. Sending a request shares your skills with the captain. You are never auto-assigned.')}
      </p>
      {match.suggestions.length === 0 ? <p className="text-sm text-muted">{t('Одоогоор ур чадварт тань тохирох, гишүүн хайж буй баг алга.', 'No currently recruiting team matches your skills.')}</p> : (
        <ul className="space-y-2">
          {match.suggestions.map((team) => (
            <li key={team.id} className="rounded-sm border border-line p-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <strong className="break-words">{team.name}</strong>
                <span className="text-xs text-muted">{t(`${team.openSeats} сул суудал`, `${team.openSeats} open seats`)}</span>
              </div>
              <p className="my-2 text-xs text-muted">{t('Таны нөхөх ур чадвар:', 'Skills you would add:')}</p>
              <div className="mb-3 flex flex-wrap gap-1">{team.brings.map((skill) => <SkillTag key={skill} skill={skill} highlight />)}</div>
              {!team.request || team.request === 'withdrawn' ? (
                <Button size="sm" variant="outline" disabled={busy} onClick={() => void run('requestTeamInvite', { teamId: team.id, send: true })}>
                  {t('Урилга хүсэх', 'Request invitation')} <ArrowRight className="size-4" aria-hidden />
                </Button>
              ) : <p className="text-xs text-muted">{team.request === 'pending' ? t('Хүсэлт хүлээгдэж байна', 'Request pending') : team.request === 'invited' ? t('Урилга илгээсэн', 'Invitation sent') : t('Хүсэлт хаагдсан', 'Request closed')}</p>}
            </li>
          ))}
        </ul>
      )}
      {match.myRequests.length > 0 && (
        <div className="mt-4 space-y-2 border-t border-line pt-3">
          <h3 className="text-sm font-semibold">{t('Илгээсэн хүсэлт', 'Sent requests')}</h3>
          {match.myRequests.map((request) => (
            <div key={request.id} className="flex flex-wrap items-center justify-between gap-2 text-sm">
              <span>{request.name}</span>
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void run('requestTeamInvite', { teamId: request.id, send: false })}>
                <X className="size-4" aria-hidden /> {t('Хүсэлт цуцлах', 'Withdraw request')}
              </Button>
            </div>
          ))}
        </div>
      )}
    </Panel>
  );
}
