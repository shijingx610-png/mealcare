import assert from 'node:assert/strict';
import { randomBytes } from 'node:crypto';
import test from 'node:test';
import { PGlite } from '@electric-sql/pglite';
import handler from '../../api/group.js';
import { initializeGroupDatabase } from '../../server/group-db.js';
import { groupToday } from '../../server/group-data.js';

test('a coach sees synced records, participants see only opted-in progress', async () => {
  const database = await initializeGroupDatabase(await PGlite.create());
  const coachKey = randomBytes(32).toString('base64url');
  process.env.MEALCARE_COACH_KEY = coachKey;
  const origin = 'https://mealcare.example';
  const client = () => {
    let cookie;
    return async (action, body = {}, requestOrigin = origin) => {
      let status;
      let result;
      const headers = { host:'mealcare.example', origin:requestOrigin, 'content-type':'application/json',cookie };
      await handler({
        method:'POST',headers,body:{ action,...body },mealcareDevDatabase:database,
      },{
        setHeader(name,value) {
          if (name==='Set-Cookie') {
            assert.match(value,/HttpOnly; SameSite=Strict; Max-Age=[0-9]+; Secure/);
            cookie = value.split(';')[0];
          }
          if (name==='Cache-Control') assert.equal(value,'private, no-store');
        },
        status(code) { status=code; return this; },
        json(value) { result=value; },
      });
      return { status,...result };
    };
  };

  try {
    const coach = client(), alice = client(), bob = client(), signedOut = client(), otherDevice = client();
    assert.equal((await signedOut('community')).status,401);
    assert.equal((await coach('login',{ code:coachKey },'https://foreign.example')).status,403);
    assert.equal((await coach('login',{ code:coachKey })).account.role,'coach');

    const invite=(await coach('invite')).code;
    assert.equal((await alice('join',{ code:invite })).status,400);
    const joined=await alice('join',{ code:invite,consent:true });
    assert.equal(joined.account.role,'member');
    assert.doesNotMatch(JSON.stringify(joined.account),new RegExp(joined.loginCode));
    assert.equal((await bob('join',{ code:invite,consent:true })).status,400);
    assert.equal((await alice('invite')).status,403);
    const inviteBob=(await coach('invite')).code;
    assert.equal((await bob('join',{ code:inviteBob,consent:true })).status,200);
    assert.equal((await alice('members')).status,403);

    const date=groupToday();
    assert.equal(groupToday(new Date('2026-12-04T16:30:00Z')),'2026-12-05');
    const data={
      profile:{name:'非公開の氏名',age:'30',gender:'male',height:'177',weight:'80',goal:'diet',targetWeight:'75',activityLevel:'moderate',monthlyLoss:'1',
        goals:{cal:2611,p:160,f:73.9,c:326.4}},
      meals:{[date]:{lunch:[{id:'ai1',uid:'unique1',n:'非公開の食事',cal:500,p:20,f:15,c:50,qty:1.2}]}},
      weights:[{date,weight:78,fat:20}],water:{[date]:1000},
    };
    assert.equal((await alice('save',{ data,version:0 })).version,1);
    assert.equal((await alice('save',{ data,version:0 })).status,409);
    assert.equal((await alice('save',{ data:{...data,profile:{...data.profile,weight:'78'}},version:1 })).version,2);
    const members = (await coach('members')).members;
    assert.equal(members.find(member=>member.id===joined.account.id).weightProgress,40);
    const detail=await coach('detail',{ id:joined.account.id });
    assert.equal(detail.record.meals[date].lunch[0].uid,'unique1');
    assert.equal(detail.record.meals[date].lunch[0].n,'非公開の食事');
    assert.equal(detail.record.water[date],1000);
    assert.equal(detail.record.startWeight,80);
    assert.equal((await bob('detail',{ id:joined.account.id })).status,403);
    assert.equal((await bob('save',{ id:joined.account.id,data,version:2 })).status,409);
    assert.equal((await bob('community')).entries.length,0);

    assert.equal((await alice('sharing',{ enabled:true,alias:'みどり' })).alias,'みどり');
    assert.deepEqual((await bob('community')).entries,[{alias:'みどり',weightProgress:40,recordedDays:1}]);
    assert.equal((await otherDevice('login',{ code:joined.loginCode })).account.data.profile.name,'非公開の氏名');
    assert.equal((await otherDevice('logout')).status,200);
    assert.equal((await otherDevice('community')).status,401);
    await alice('sharing',{ enabled:false });
    assert.deepEqual((await bob('community')).entries,[]);
    await coach('revoke',{ id:joined.account.id });
    assert.equal((await alice('session')).account,null);
    assert.equal((await alice('login',{ code:joined.loginCode })).status,401);
    assert.equal((await coach('detail',{ id:joined.account.id })).status,404);
    const nextCoachKey = randomBytes(32).toString('base64url');
    process.env.MEALCARE_COACH_KEY = nextCoachKey;
    assert.equal((await coach('session')).account,null);
    assert.equal((await coach('login',{ code:coachKey })).status,401);
    assert.equal((await coach('login',{ code:nextCoachKey })).account.role,'coach');
    assert.equal((await bob('session')).account.role,'member');
  } finally {
    delete process.env.MEALCARE_COACH_KEY;
    await database.close();
  }
});
