'use client';

// Organizer control center (live). One page, dense operational tabs, the same brand language as the rest
// of the platform: charcoal rules, orange accents, mono numerals — no decorative motion inside forms.
import { useState } from 'react';
import { PageHeader } from '@/components/layout/platform-shell';
import { StoreGate } from '@/components/ui/store-gate';
import { useDemo } from '@/lib/demo/store';
import { useLang } from '@/lib/i18n/lang';
import { OpsState, Tabs, useOps, useRun } from '@/features/ops/kit';
import { CommunityTab } from './community';
import { FinanceTab, PartnersTab } from './partners-finance';
import { JudgingTab } from './judging';
import { MatchingTab } from './matching';
import { OperationsTab } from './operations';
import { AccountsTab } from './accounts';
import { EvidenceReview } from './evidence-review';
import { PeopleTab } from './people';
import { SettingsTab } from './settings';

type TabId = 'matching' | 'accounts' | 'people' | 'judging' | 'ops' | 'partners' | 'finance' | 'community' | 'settings';

export function ControlCenter({ adminOnly = false }: { adminOnly?: boolean }) {
  const { t } = useLang();
  return (
    <>
      <PageHeader eyebrow={adminOnly ? t('Администратор', 'Administration') : t('Зохион байгуулагч', 'Organizer')} title={adminOnly ? t('Системийн удирдлага', 'System administration') : t('Удирдлагын төв', 'Control center')} />
      <StoreGate><Center adminOnly={adminOnly} /></StoreGate>
    </>
  );
}

function Center({ adminOnly }: { adminOnly: boolean }) {
  const { t } = useLang();
  const { user } = useDemo();
  const ops = useOps('organizer', 20_000);
  const run = useRun(ops.reload);
  const [tab, setTab] = useState<TabId>(adminOnly ? 'accounts' : 'matching');
  const d = ops.data;
  const pendingGuardians = d?.guardians?.filter((g: { verified: boolean; withdrawn: boolean }) => !g.verified && !g.withdrawn).length ?? 0;
  const openIncidents = d?.incidents?.filter((i: { status: string }) => i.status === 'open').length ?? 0;
  const pendingQa = d?.qa?.filter((q: { status: string; reports: string[] }) => q.status === 'pending' || q.reports.length).length ?? 0;
  const tabs: { id: TabId; label: string; badge?: number }[] = [
    { id: 'matching', label: t('Баг бүрдүүлэлт', 'Team formation') },
    { id: 'accounts', label: t('Хэрэглэгчид ба эрхийн удирдлага', 'Users and access') },
    { id: 'people', label: t('Оролцогч, зөвшөөрөл', 'People & consent'), badge: pendingGuardians },
    { id: 'judging', label: t('Шүүлт, шагнал', 'Judging & awards') },
    { id: 'ops', label: t('Үйл ажиллагаа', 'Operations'), badge: openIncidents },
    { id: 'partners', label: t('Түнш, сургууль', 'Partners & schools') },
    { id: 'finance', label: t('Төсөв', 'Budget') },
    { id: 'community', label: t('Олон нийт', 'Community'), badge: pendingQa },
    { id: 'settings', label: t('Тохиргоо', 'Settings') },
  ];
  return (
    <div className="space-y-5">
      <Tabs tabs={adminOnly ? tabs.filter((entry) => entry.id === 'accounts' || entry.id === 'settings' || entry.id === 'ops') : tabs} current={tab} onChange={setTab} label={t('Удирдлагын хэсгүүд', 'Control sections')} />
      <OpsState error={ops.error} loading={!d}>
        {d && (
          <div role="tabpanel" className="anim-rise">
            {tab === 'matching' && <MatchingTab d={d} run={run} />}
            {tab === 'accounts' && <AccountsTab run={run} />}
            {tab === 'people' && <PeopleTab d={d} run={run} />}
            {tab === 'judging' && <JudgingTab d={d} run={run} />}
            {tab === 'ops' && <><OperationsTab d={d} run={run} />{user?.roles.includes('admin') && <EvidenceReview files={d.evidence} schedulePublished={d.settings.schedulePublished} run={run} />}</>}
            {tab === 'partners' && <PartnersTab d={d} run={run} />}
            {tab === 'finance' && <FinanceTab d={d} run={run} />}
            {tab === 'community' && <CommunityTab d={d} run={run} />}
            {tab === 'settings' && <SettingsTab d={d} run={run} isAdmin={!!user?.roles.includes('admin')} />}
          </div>
        )}
      </OpsState>
    </div>
  );
}
