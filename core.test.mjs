import test from "node:test";
import assert from "node:assert/strict";
import {RULES,expected,validateGrid,score,eligibleModels,parseQuestion,parseAttempt,verifyKey,makeMessages,authoredResult} from "./core.mjs";
const good={name:"official/example",category:"text",paid_only:false,community:false,agent:false,alpha:false,supported_parameters:["response_format"],health:{status:"healthy",listed:true},input_modalities:["text"],output_modalities:["text"],max_completion_tokens:800};
test("all three authored patterns score correctly and transfer to a wider board",()=>{
  for(const rule of Object.keys(RULES)){assert.equal(score(rule,expected(rule,3,3)).percent,100);const first=authoredResult("attempt",rule);assert.equal(score(rule,first.grid).matches,15);const transfer=authoredResult("transfer",rule);assert.equal(score(rule,transfer.grid).total,20);assert.equal(score(rule,transfer.grid).percent,100);}
});
test("grid shape and palette are enforced",()=>{
  const grid=expected("checker",4,4);assert(validateGrid(grid,4,4,["A","B"]));for(const bad of [null,[],[...grid,grid[0]],grid.map(r=>[...r,"A"]),[["C"],...grid.slice(1)],grid.map(r=>r.map(()=>"C"))])assert.equal(validateGrid(bad,4,4,["A","B"]),false);
});
test("visible paid-only, community, agent, down, unsupported or insufficient output models are excluded",()=>{
  const invalids=[{paid_only:true},{paid_only:undefined},{community:true},{community:undefined},{agent:true},{alpha:true},{category:"image"},{supports_structured_output:false},{supported_parameters:undefined},{supported_parameters:[]},{supported_parameters:["temperature"]},{supported_parameters:"response_format"},{supported_parameters:null},{health:{status:"down"}},{health:{listed:false}},{output_modalities:["audio"]},{input_modalities:{}},{max_completion_tokens:50},{name:""},{pending_change:{paid_only:true,effective_at:"2001-01-01T00:00:00Z"}}];
  const explicit={...good,name:"official/explicit",supports_structured_output:true};
  assert.deepEqual(eligibleModels([good,explicit,...invalids.map(x=>({...good,...x})),null]),[good,explicit]);assert.throws(()=>eligibleModels({data:[good]}));
  assert.equal(eligibleModels([{...good,pending_change:{paid_only:true,effective_at:"2099-01-01T00:00:00Z"}}]).length,1);
});
test("normal / Quest-only keys and unlimited budgets are accepted; invalid or expired keys fail",()=>{
  for(const q of [true,false])for(const budget of [1,5,null])assert.doesNotThrow(()=>verifyKey({valid:true,type:"secret",questPollenOnly:q,pollenBudget:budget,expiresAt:null,expiresIn:null}));
  for(const extra of [{type:"publishable"},{valid:false},{pollenBudget:0},{pollenBudget:-1},{expiresIn:0},{expiresAt:"2000-01-01"},{expiresAt:"invalid"}])assert.throws(()=>verifyKey({valid:true,type:"secret",...extra}));
});
test("exactly one short question accepted, unsafe malformed data is rejected",()=>{
  assert.equal(parseQuestion('{"question":"Should I alternate rows?"}'),"Should I alternate rows?");
  for(const bad of [null,"{}",'{"question":7}','{"question":"Hi"}','{"question":"One? Two?"}','{"question":"One?\\nTwo?"}',"not JSON"])assert.throws(()=>parseQuestion(bad));
});
test("malformed output never becomes tiles",()=>{
  const grid=expected("checker",4,4);assert.deepEqual(parseAttempt(JSON.stringify({grid,explanation:"I tried."}),4,4,["A","B"]),{grid,explanation:"I tried."});
  for(const bad of [null,"not JSON",JSON.stringify({grid:[],explanation:"bad"}),JSON.stringify({grid,explanation:""}),JSON.stringify({grid:grid.map(r=>r.map(()=>"Z")),explanation:"bad"}),JSON.stringify({grid:expected("checker",4,5),explanation:"bad"})])assert.throws(()=>parseAttempt(bad,4,4,["A","B"]));
});
test("the private evaluator is never included in requests; transfer receives coaching and new target",()=>{
  const lesson={example:expected("checker",3,3),instruction:"My words",palette:["A","B"],question:"Why?",answer:"Because",previousTry:expected("checker",4,4),correction:{note:"A correction"},unusedGuide:"private signal"};
  for(const phase of ["question","attempt","transfer"]){const m=makeMessages(phase,lesson);assert(!JSON.stringify(m).includes("private signal"));assert(!JSON.stringify(m).includes("Checkerboard"));const u=JSON.parse(m[1].content);assert.equal(u.teacherExplanation,"My words");if(phase==="transfer"){assert.deepEqual(u.target,{rows:4,columns:5});assert.equal(u.teacherCorrection.note,"A correction");}else assert.equal(u.teacherCorrection,undefined);}
});
