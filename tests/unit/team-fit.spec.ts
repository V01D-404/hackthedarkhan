import { expect, test } from '@playwright/test';
import { rankTeamFits, type TeamFitCandidate } from '@/lib/team-fit';

const viewer = { ageBand: 'Youth', trackId: 'digital', skills: ['Design', 'Frontend'] as const };
const team: TeamFitCandidate = {
  id: 'test-team', name: 'Test team', ageBand: 'Youth', trackId: 'digital', recruiting: true,
  activeCaptain: true, submitted: false, seatsUsed: 2, neededSkills: ['Design', 'Frontend'],
};

test('only eligible explicitly recruiting teams with declared matching skills are recommended', () => {
  const input = [
    { ...team, id: 'other-age', ageBand: 'Open' },
    { ...team, id: 'other-track', trackId: 'open' },
    { ...team, id: 'full', seatsUsed: 4 },
    { ...team, id: 'closed', recruiting: false },
    { ...team, id: 'owner-left', activeCaptain: false },
    { ...team, id: 'submitted', submitted: true },
    { ...team, id: 'no-match', neededSkills: ['Pitch'] as const },
    team,
  ];
  expect(rankTeamFits(viewer, input, 4)).toEqual([{ id: team.id, name: team.name, openSeats: 2, brings: ['Design', 'Frontend'] }]);
  expect(rankTeamFits(viewer, input, 2)).toEqual([]);
  expect(rankTeamFits({ ...viewer, skills: [] }, input, 4)).toEqual([]);
});

test('ranking favors matching skill count, deduplicates, caps results and omits private context', () => {
  const lower = Array.from({ length: 9 }, (_, i) => ({ ...team, id: `id-${i}`, name: `A team ${i}`, neededSkills: ['Design'] as const }));
  const result = rankTeamFits({ ...viewer, skills: ['Design', 'Design', 'Frontend'] }, [...lower, team], 4);
  expect(result.map(({ id }) => id)).toEqual([team.id, 'id-0', 'id-1', 'id-2', 'id-3']);
  expect(Object.keys(result[0]).sort()).toEqual(['brings', 'id', 'name', 'openSeats']);
});
