'use client';

// Live mode, no team yet: create one with your own name, or answer invitations addressed to you.
import { Check, Users, X } from 'lucide-react';
import { useState } from 'react';
import { Button, Panel, StatusTag, TrackTag } from '@/components/ui/primitives';
import { useToast } from '@/components/ui/toast';
import { A } from '@/lib/demo/actions';
import { EVENT } from '@/lib/demo/config';
import { byId } from '@/lib/demo/selectors';
import { useDemo } from '@/lib/demo/store';
import type { Applicant } from '@/lib/demo/types';
import { useLang } from '@/lib/i18n/lang';

export function LiveNoTeam({ me }: { me: Applicant }) {
  const { state } = useDemo();
  const { act } = useToast();
  const { t } = useLang();
  const [name, setName] = useState('');
  const incoming = state.invites.filter((i) => i.applicantId === me.id && i.status === 'pending');
  return (
    <>
      {incoming.length > 0 && (
        <Panel id="incoming" title={t('Танд ирсэн урилга', 'Invitations for you')} eyebrow={t(`${incoming.length} урилга`, `${incoming.length} pending`)}>
          <ul className="space-y-2">
            {incoming.map((inv) => {
              const team = byId(state.teams, inv.teamId);
              return (
                <li key={inv.id} className="anim-rise rounded-sm border border-dashed border-cobalt bg-cobalt-soft/50 p-3">
                  <p className="font-semibold">{team ? t(team.name) : '—'}</p>
                  {team && (
                    <p className="mt-1 flex items-center gap-2 text-xs text-muted">
                      <TrackTag id={team.category} /> {team.memberIds.length}/{EVENT.maxTeamSize}
                    </p>
                  )}
                  <div className="mt-3 grid grid-cols-2 gap-2">
                    <Button size="sm" variant="dark" onClick={() => void act(A.respondInvite(inv.id, true))}>
                      <Check className="size-4" aria-hidden /> {t('Нэгдэх', 'Join')}
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => void act(A.respondInvite(inv.id, false))}>
                      <X className="size-4" aria-hidden /> {t('Татгалзах', 'Decline')}
                    </Button>
                  </div>
                </li>
              );
            })}
          </ul>
        </Panel>
      )}
      <Panel id="create" title={t('Баг үүсгэх', 'Create a team')} actions={<StatusTag tone="neutral">{me.ageBand}</StatusTag>}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void act(A.createTeam(name.trim()));
          }}
        >
          <label htmlFor="team-name" className="field-label text-sm">
            {t('Багийн нэр', 'Team name')}
          </label>
          <input id="team-name" className="input mt-1" required minLength={2} maxLength={40} value={name} onChange={(e) => setName(e.target.value)} />
          <p className="field-hint mt-1">{t(`Хамгийн ихдээ ${EVENT.maxTeamSize} хүн, ижил насны бүлэг.`, `Up to ${EVENT.maxTeamSize} people, same age band.`)}</p>
          <Button type="submit" variant="primary" className="mt-4 w-full">
            <Users className="size-4" aria-hidden /> {t('Баг үүсгэх', 'Create team')}
          </Button>
        </form>
      </Panel>
    </>
  );
}
