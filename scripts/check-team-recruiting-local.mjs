import assert from 'node:assert/strict';
import { request } from '@playwright/test';
const baseURL = 'http://127.0.0.1:3138';
const name = 'Skill Match Test';
async function login(local) {
  const ctx=await request.newContext({baseURL});
  const res=await ctx.post('/api/auth/login',{data:{email:`builder-${local}@fixtures.htd.test`,password:'fixture-test-password'}});
  assert.equal(res.status(),200, await res.text());
  return ctx;
}
async function state(ctx) {
  const res=await ctx.get('/api/state');
  assert.equal(res.status(),200, await res.text());
  return res.json();
}
async function act(ctx,type,payload,status=200) {
  const res=await ctx.post('/api/actions',{data:{type,payload}});
  const doc=await res.json();
  assert.equal(res.status(),status,`${type}: ${JSON.stringify({code:doc.code,message:doc.message})}`);
  if(status===200) assert.equal(doc.ok,true);
  return doc;
}
const [captain,builder,crossBand,pending,otherTrack,guest]=await Promise.all([
  login('c'),login('b'),login('e'),login('j'),login('f'),request.newContext({baseURL})
]);
const me=(doc)=>doc.state.applicants.find(a=>a.id===doc.state.currentApplicantId);
assert.equal((await captain.get('/builder/team')).status(),200);
assert.equal((await state(guest)).extra.teamRecruiting,undefined);
assert.equal((await state(pending)).extra.teamRecruiting,undefined);
assert.equal((await act(guest,'updateMySkills',{skills:['Frontend']},401)).ok,false);
await act(pending,'updateMySkills',{skills:['Testing']});
assert.deepEqual(me(await state(pending)).skills,['Testing']);
console.log('PASS application profile self-service also works for pending review, without team access');
const initial=await act(captain,'createTeam',{name});
const team=initial.state.teams.find(t=>t.name===name);
assert.ok(team);
assert.equal(initial.extra.teamRecruiting.captain.recruiting,false);
assert.deepEqual((await state(builder)).extra.teamRecruiting.suggestions,[]);
await act(captain,'setTeamRecruiting',{recruiting:true,needs:['Frontend']});
assert.deepEqual((await state(builder)).extra.teamRecruiting.suggestions,[]);
assert.deepEqual((await state(crossBand)).extra.teamRecruiting.suggestions,[]);
assert.deepEqual((await state(otherTrack)).extra.teamRecruiting.suggestions,[]);
await act(builder,'updateMySkills',{skills:['Frontend','Testing']});
await act(builder,'updateMySkills',{skills:['Frontend','Frontend']},400);
await act(builder,'updateMySkills',{skills:['unknown']},400);
assert.deepEqual(me(await state(builder)).skills,['Frontend','Testing']);
const view=(await state(builder)).extra.teamRecruiting;
assert.deepEqual(view.suggestions.map(t=>({name:t.name, brings:t.brings})),[{name,brings:['Frontend']}]);
assert.ok(!JSON.stringify(view).includes('@'));
assert.ok(!JSON.stringify(view).includes('Builder C'));
assert.ok(!JSON.stringify(view).includes('joinCode'));
console.log('PASS captain opt-in, eligible-only recommendation after skill edit and reload, no contact/codes or member profiles');
await act(builder,'requestTeamInvite',{teamId:team.id,send:true});
await act(builder,'requestTeamInvite',{teamId:team.id,send:true});
assert.equal((await state(captain)).extra.teamRecruiting.captain.requests.length,1);
assert.deepEqual((await state(captain)).extra.teamRecruiting.captain.requests[0].skills,['Frontend','Testing']);
assert.equal(me(await state(builder)).teamId,null);
await act(builder,'requestTeamInvite',{teamId:team.id,send:false});
assert.equal((await state(captain)).extra.teamRecruiting.captain.requests.length,0);
await act(builder,'requestTeamInvite',{teamId:team.id,send:true});
const join=(await state(captain)).extra.teamRecruiting.captain.requests[0];
await act(captain,'respondTeamRequest',{requestId:join.requestId,invite:true});
const before=await state(builder);
assert.equal(me(before).teamId,null);
assert.equal(before.extra.teamRecruiting.suggestions.length,0);
const inv=before.state.invites.find(i=>i.teamId===team.id && i.status==='pending');
assert.ok(inv);
await act(builder,'respondInvite',{inviteId:inv.id,accept:true});
assert.equal(me(await state(builder)).teamId,team.id);
await act(builder,'setTeamRecruiting',{recruiting:false,needs:[]},403);
await act(captain,'setTeamRecruiting',{recruiting:false,needs:['Frontend']});
assert.equal((await state(captain)).extra.teamRecruiting.captain.recruiting,false);
console.log('PASS duplicate suppression, interest withdrawal, captain invite, explicit participant acceptance, captain-only close');
console.log('PASS anchored actual /builder/team route and authenticated API');
await Promise.all([captain,builder,crossBand,pending,otherTrack,guest].map(c=>c.dispose()));
