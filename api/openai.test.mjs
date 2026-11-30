import test from 'node:test';
import assert from 'node:assert/strict';
import { errorResponse, refused } from './_client.js';

test('OpenAI exhausted credit is actionable and distinct from transient rate limits',()=>{
  for(const error of [{status:429,code:'credit_balance_exhausted'},{status:429,type:'insufficient_quota'},{status:429,code:'insufficient_quota'}]){
    let status,payload;const res={status(s){status=s;return this},json(p){payload=p;return this}};
    errorResponse(res,error);assert.equal(status,429);assert.match(payload.error,/残高/);
  }
});
test('OpenAI refusal is detected without treating normal output as refusal',()=>{
  assert.equal(refused({output:[{type:'message',content:[{type:'refusal',refusal:'No'}]}]}),true);
  assert.equal(refused({output:[{type:'reasoning'},{type:'message',content:[{type:'output_text',text:'OK'}]}]}),false);
});
