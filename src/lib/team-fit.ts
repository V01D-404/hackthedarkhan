import type { Skill } from '@/lib/demo/types';

export type TeamFitCandidate = {
  id: string;
  name: string;
  ageBand: string;
  trackId: string;
  recruiting: boolean;
  activeCaptain: boolean;
  submitted: boolean;
  seatsUsed: number;
  neededSkills: readonly Skill[];
};

export function teamCanRecruit(team: TeamFitCandidate, viewer: { ageBand: string; trackId: string }, max: number) {
  return team.recruiting && team.activeCaptain && !team.submitted &&
    team.seatsUsed > 0 && team.seatsUsed < max && team.ageBand === viewer.ageBand && team.trackId === viewer.trackId;
}

export function rankTeamFits(viewer: { ageBand: string; trackId: string; skills: readonly Skill[] }, teams: readonly TeamFitCandidate[], max: number) {
  if (!viewer.skills.length) return [];
  return teams.flatMap((team) => {
    if (!teamCanRecruit(team, viewer, max)) return [];
    // Match only against needs the captain intentionally listed, not private member skill profiles.
    const needs = new Set(team.neededSkills);
    const brings = [...new Set(viewer.skills)].filter((skill) => needs.has(skill));
    return brings.length ? [{ id: team.id, name: team.name, openSeats: max - team.seatsUsed, brings }] : [];
  }).sort((a, b) => b.brings.length - a.brings.length || a.name.localeCompare(b.name, 'mn') || a.id.localeCompare(b.id)).slice(0, 5);
}
