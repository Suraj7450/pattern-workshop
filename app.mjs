import {RULES,expected,validateGrid,score,eligibleModels,parseQuestion,parseAttempt,verifyKey,makeMessages,authoredResult} from "./core.mjs";
const $=id=>document.getElementById(id);
const GEN="https://gen.pollinations.ai",ENTER="https://enter.pollinations.ai",OAUTH="patternWorkshop.oauth";
const redirectUri=location.origin+location.pathname;
const phases=["teach","question","coach","transfer"];
const names={A:"Ochre",B:"Teal",C:"Rose"};
let mode="demo",rule="checker",phase="teach",colour="A",example=[],first=null,final=null,question="",answer="",instruction="",correction="",selectedTile=null;
let token=null,models=[],chosenModel="",busy=false,connectionBusy=false,epoch=0,controller=null;
function text(id,value){$(id).textContent=value;}
function hide(id,hidden=true){$(id).classList.toggle("hidden",hidden);}
function alert(message){text("alert",message||"");hide("alert",!message);}
function bounded(el){return el.value.trim();}
function makeButton(label,classes=""){const b=document.createElement("button");b.type="button";b.textContent=label;b.className=classes;return b;}
function clearConsent(){for(const id of ["teach","attempt","transfer"]){const box=$("allow-"+id);if(box)box.checked=false;}}
function cancel(){epoch++;controller?.abort();controller=null;busy=false;connectionBusy=false;clearConsent();}
function freshSignal(){controller=new AbortController();return controller.signal;}
function show(stage,scroll=false){phase=stage;const active=phases.indexOf(stage);for(const p of phases){hide(p+"-stage",p!==stage);$("step-"+p).classList.toggle("active",p===stage);$("step-"+p).classList.toggle("past",phases.indexOf(p)<active);if(p===stage)$("step-"+p).setAttribute("aria-current","step");else $("step-"+p).removeAttribute("aria-current");}
  updateControls();if(scroll){const section=$(stage+"-stage");section.scrollIntoView({block:"start",behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"});section.querySelector("h2").setAttribute("tabindex","-1");section.querySelector("h2").focus({preventScroll:true});}}
function resetLesson(scroll=false){
  text("ask","Ask apprentice →");text("attempt","Watch the first attempt →");text("transfer","Test a new board →");
  cancel();alert("");first=final=null;selectedTile=null;question=answer=correction="";colour="A";
  example=mode==="demo"?expected(rule,3,3):Array.from({length:3},()=>["","",""]);
  $("instruction").value=mode==="demo"?RULES[rule].lesson:"";instruction=bounded($("instruction"));
  $("answer").value="";$("correction").value="";text("tile-hint","Select a tile to see the rule-based correction.");
  text("question","");text("first-score","—");text("final-score","—");text("first-explanation","");text("final-explanation","");text("comparison","");
  for(const b of document.querySelectorAll("[data-rule]")){const selected=b.dataset.rule===rule;b.classList.toggle("selected",selected);b.setAttribute("aria-pressed",selected);}
  text("rule-title",RULES[rule].title);text("rule-guide",RULES[rule].guide);renderPalette();renderTeacherBoard();show("teach",scroll);updateMode();
}
function updateMode(){
  text("mode-label",mode==="demo"?"Offline rehearsal":"Live apprentice");
  text("connection-status",mode==="demo"?"A scripted apprentice for practice. No requests or credits.":token?"Connected to Pollinations. Every live studio step requires separate consent.":"Connect your Pollinations account to reveal the eligible model list.");
  for(const v of ["demo","live"]){const b=$(v+"-mode"),selected=v===mode;b.classList.toggle("selected",selected);b.setAttribute("aria-pressed",selected);}
  text("connect",token?"Disconnect Pollinations":connectionBusy?"Connecting…":"Connect Pollinations");
  $("connect").disabled=connectionBusy;hide("models",mode!=="live");updateControls();
}
function switchMode(next){if(next===mode)return;mode=next;resetLesson();if(mode==="live"&&token&&models.length===0)refreshModels();}
function renderPalette(){
  const palette=$("palette");palette.replaceChildren();
  for(const value of [...RULES[rule].palette,""]){const selected=colour===value;const b=makeButton("", "colour"+(selected?" selected":""));const swatch=document.createElement("span");swatch.className="swatch "+value.toLowerCase();const title=document.createElement("span");title.textContent=value?value+" · "+names[value]:"Erase";b.append(swatch,title);b.setAttribute("aria-pressed",selected);b.setAttribute("aria-label",value?"Select tile "+value:"Erase tile");b.disabled=busy;b.addEventListener("click",()=>{colour=value;renderPalette();});palette.append(b);}
}
function createBoard(id,rows,cols,grid,click,options={}){
  const board=$(id);board.replaceChildren();board.style.setProperty("--cols",cols);
  const tiles=[];
  for(let r=0;r<rows;r++)for(let c=0;c<cols;c++){
    const val=grid?.[r]?.[c]??"";const tile=makeButton(val||"·","tile");tile.dataset.value=val;tile.dataset.row=r;tile.dataset.col=c;
    tile.setAttribute("aria-label",`Row ${r+1}, column ${c+1}, ${val?"tile "+val:"empty"}`);
    tile.disabled=!click||!!options.disabled;
    if(click)tile.addEventListener("click",()=>click(r,c,tile));
    board.append(tile);tiles.push(tile);
  }
  return tiles;
}
function renderTeacherBoard(){
  createBoard("teacher-board",3,3,example,(r,c,tile)=>{
    if(busy)return;example[r][c]=colour;tile.dataset.value=colour;tile.textContent=colour||"·";tile.setAttribute("aria-label",`Row ${r+1}, column ${c+1}, ${colour?"tile "+colour:"empty"}`);clearConsent();updateControls();
  });
  updateControls();
}
function renderModels(){
  const select=$("model-select");select.replaceChildren();
  if(!models.length){const option=document.createElement("option");option.textContent="No eligible model available";option.value="";select.append(option);chosenModel="";}
  else{for(const model of models){const option=document.createElement("option");option.value=model.name;option.textContent=(typeof model.title==="string"?model.title:model.name)+" · "+model.name;select.append(option);}if(!models.some(m=>m.name===chosenModel))chosenModel=models[0].name;select.value=chosenModel;}
  select.disabled=!token||!models.length||busy||connectionBusy;
  $("refresh-models").disabled=!token||busy||connectionBusy;
  text("models-note",models.length?`${models.length} verified official model${models.length===1?"":"s"} accepting Quest Pollen. Only the selected model is used. Paid-only models are blocked.`:"No eligible, structured-output model selected. Offline rehearsal is always available.");
}
function consentBox(id){
  const wrapper=$("consent-"+id);let check=$("allow-"+id);if(!check){const label=document.createElement("label");check=document.createElement("input");check.type="checkbox";check.id="allow-"+id;
  const span=document.createElement("span");span.id="consent-copy-"+id;label.append(check,span);wrapper.append(label);check.addEventListener("change",updateControls);}
  hide("consent-"+id,mode!=="live");
  const selected=chosenModel||"an eligible model";
  text("consent-copy-"+id,`I approve this one live request with ${selected}, using my own Pollinations balance. Quest-eligible is not zero-cost; an ordinary key may use paid balance if Quest credit is insufficient. No automatic retry.`);
  check.disabled=busy||connectionBusy||!token||!chosenModel;
  return mode==="demo"||Boolean(token&&chosenModel&&check.checked);
}
function updateControls(){
  const full=validateGrid(example,3,3,RULES[rule].palette);
  const good=full&&score(rule,example).percent===100;
  const filled=example.flat().filter(Boolean).length;
  const validation=$("board-check");validation.classList.toggle("invalid",full&&!good);
  text("board-check",good?"✓ The example matches your checking guide.":full?"Some tiles do not match the guide. Fix the example to continue.":`${filled} of 9 teaching tiles placed.`);
  $("ask").disabled=phase!=="teach"||!good||!bounded($("instruction"))||busy||connectionBusy||!consentBox("teach");
  $("attempt").disabled=phase!=="question"||!bounded($("answer"))||busy||connectionBusy||!consentBox("attempt");
  $("transfer").disabled=phase!=="coach"||!first||!bounded($("correction"))||busy||connectionBusy||!consentBox("transfer");
  for(const id of ["answer","instruction","correction","fill-example"])$(id).disabled=busy;
  for(const b of document.querySelectorAll("[data-rule],#palette button,#teacher-board button"))b.disabled=busy;
  $("model-select").disabled=!token||!models.length||busy||connectionBusy;
  $("refresh-models").disabled=!token||busy||connectionBusy;
  // Each button gets the consent wording even when its other requirements are missing.
  for(const id of ["teach","attempt","transfer"])consentBox(id);
}
function random64(){return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32)))).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");}
async function challengeFor(verifier){return btoa(String.fromCharCode(...new Uint8Array(await crypto.subtle.digest("SHA-256",new TextEncoder().encode(verifier))))).replaceAll("+","-").replaceAll("/","_").replaceAll("=","");}
async function connect(){
  if(token){cancel();token=null;models=[];chosenModel="";sessionStorage.removeItem(OAUTH);mode="demo";resetLesson();renderModels();return;}
  if(!crypto.subtle||!["https:","http:"].includes(location.protocol)||location.protocol==="http:"&&!["127.0.0.1","localhost","[::1]"].includes(location.hostname)){alert("Live connections need an HTTPS site or local development server. Rehearsal still works.");return;}
  cancel();const v=random64(),state=random64();connectionBusy=true;updateMode();
  try{const challenge=await challengeFor(v);sessionStorage.setItem(OAUTH,JSON.stringify({state,v,created:Date.now(),uri:redirectUri}));const params=new URLSearchParams({response_type:"code",redirect_uri:redirectUri,state,code_challenge:challenge,code_challenge_method:"S256",models:"text",budget:"1",expiry:"1"});location.assign(ENTER+"/authorize?"+params);}
  catch{connectionBusy=false;updateMode();alert("Unable to begin a secure Pollinations connection.");}
}
async function fetchJSON(url,init,kind){
  let response;
  try{response=await fetch(url,{credentials:"omit",cache:"no-store",...init});}
  catch(error){if(error?.name==="AbortError")throw error;throw new Error(kind+" is unavailable. No automatic retries.");}
  if(!response.ok){if(response.status===401||response.status===403)throw new Error("Pollinations refused this request. Check the connection and permissions.");if(response.status===402)throw new Error("The connected key has insufficient balance or budget. No fallback was sent.");if(response.status===429)throw new Error("Pollinations rate limit reached. Wait before choosing to try again.");throw new Error(kind+" failed ("+response.status+"). No automatic retry.");}
  try{return await response.json();}catch(error){if(error?.name==="AbortError")throw error;throw new Error(kind+" returned invalid JSON.");}
}
async function catalogAndKey(key,signal){
  const auth={headers:{Authorization:"Bearer "+key},signal};
  const info=await fetchJSON(GEN+"/account/key",auth,"Key check");
  verifyKey(info);
  return eligibleModels(await fetchJSON(GEN+"/text/models?source=official",auth,"Model catalog"));
}
async function refreshModels(){
  if(!token||busy||connectionBusy)return;cancel();const id=epoch,signal=freshSignal();connectionBusy=true;clearConsent();updateMode();
  const timeout=setTimeout(()=>{if(id===epoch)controller?.abort();},30000);
  try{const list=await catalogAndKey(token,signal);if(id!==epoch)return;models=list;renderModels();alert(models.length?"":"No compatible Quest-eligible model is available. No live generation was sent.");}
  catch(error){if(id!==epoch)return;models=[];chosenModel="";renderModels();alert(error?.name==="AbortError"?"Model check timed out. No live generation was sent.":error.message);}
  finally{clearTimeout(timeout);if(id===epoch){connectionBusy=false;controller=null;updateMode();}}
}
async function callback(){
  const params=new URLSearchParams(location.search),code=params.get("code"),error=params.get("error");
  if(!code&&!error)return;
  // Clear the authorization code even for a failed state check; never put keys in URLs.
  history.replaceState(null,"",location.pathname);
  let pending;try{pending=JSON.parse(sessionStorage.getItem(OAUTH)||"null");sessionStorage.removeItem(OAUTH);}catch{}
  if(!pending||pending.state!==params.get("state")||pending.uri!==redirectUri||typeof pending.v!=="string"||!Number.isFinite(pending.created)||Date.now()-pending.created>10*60*1000||pending.created>Date.now()){alert("Connection response did not match this tab. Please connect again.");return;}
  if(error){alert("Pollinations authorization was cancelled. No live request was sent.");return;}
  if(!code)return;
  cancel();const id=epoch,signal=freshSignal();connectionBusy=true;updateMode();
  const timeout=setTimeout(()=>{if(id===epoch)controller?.abort();},30000);
  try{
    const body=new URLSearchParams({grant_type:"authorization_code",code,redirect_uri:redirectUri,code_verifier:pending.v});
    const result=await fetchJSON(ENTER+"/api/oauth/token",{method:"POST",headers:{"Content-Type":"application/x-www-form-urlencoded"},body,signal},"Token exchange");
    if(id!==epoch)return;
    if(typeof result?.access_token!=="string"||!/^sk_[A-Za-z0-9_-]+$/.test(result.access_token))throw new Error("Pollinations did not issue an eligible secret key.");
    token=result.access_token;mode="live";resetLesson();await refreshModels();
  }catch(e){if(id!==epoch)return;token=null;models=[];chosenModel="";alert(e?.name==="AbortError"?"Secure connection timed out.":e.message);}
  finally{clearTimeout(timeout);if(id===epoch){connectionBusy=false;controller=null;updateMode();}}
}
function currentLesson(){
  return {example, instruction, palette:RULES[rule].palette,question,answer,previousTry:first?.grid,correction:selectedTile?{note:correction,tile:selectedTile}: {note:correction}};
}
async function request(what,id,signal){
  if(mode==="demo")return authoredResult(what,rule);
  const key=token,model=chosenModel;
  if(!key||!model)throw new Error("Connect and select an eligible model.");
  const list=await catalogAndKey(key,signal);
  if(id!==epoch||signal.aborted)throw new DOMException("Cancelled","AbortError");
  if(!list.some(x=>x.name===model)){
    models=list;renderModels();throw new Error("The approved model is no longer eligible. Select and approve another model before any generation.");
  }
  const data=await fetchJSON(GEN+"/v1/chat/completions",{method:"POST",headers:{Authorization:"Bearer "+key,"Content-Type":"application/json"},signal,body:JSON.stringify({model,messages:makeMessages(what,currentLesson()),response_format:{type:"json_object"},max_tokens:800})},"Live lesson");
  const choice=data?.choices?.[0];
  if(!choice||["length","content_filter"].includes(choice.finish_reason))throw new Error("The response was incomplete. No result was applied.");
  return what==="question"?{question:parseQuestion(choice.message?.content)}:parseAttempt(choice.message?.content,4,what==="transfer"?5:4,RULES[rule].palette);
}
async function run(what,buttonId){
  const consentId=what==="question"?"teach":what;
  if($(buttonId).disabled||busy||connectionBusy||mode==="live"&&!consentBox(consentId))return;
  instruction=bounded($("instruction"));if(what==="attempt")answer=bounded($("answer"));if(what==="transfer")correction=bounded($("correction"));
  const id=++epoch,signal=freshSignal();
  clearConsent();busy=true;updateControls();alert("");
  const label=$(buttonId).textContent;$(buttonId).textContent=mode==="live"?"Waiting for Pollinations…":"Preparing rehearsal…";
  const timeout=setTimeout(()=>{if(id===epoch)controller?.abort();},60000);
  try{
    const result=await request(what,id,signal);
    if(id!==epoch)return;if(signal.aborted)throw new DOMException("Cancelled","AbortError");clearTimeout(timeout);
    if(what==="question"){question=result.question;text("question",question);show("question",true);}
    else if(what==="attempt"){first=result;selectedTile=null;show("coach",true);await reveal(result,false,id,signal);}
    else{final=result;show("transfer",true);await reveal(result,true,id,signal);}
  }catch(error){if(id!==epoch)return;alert(error?.name==="AbortError"?"The live request timed out or was cancelled. Pollinations may still charge any completed request. Choose again to retry.":error.message);}
  finally{clearTimeout(timeout);if(id===epoch){busy=false;controller=null;$(buttonId).textContent=label;updateControls();}}
}
async function reveal(result,transfer,id,signal){
  const boardId=transfer?"transfer-board":"attempt-board",countId=transfer?"transfer-count":"attempt-count",scoreId=transfer?"final-score":"first-score",explanationId=transfer?"final-explanation":"first-explanation";
  const rows=4,cols=transfer?5:4;
  const select=(r,c,tile)=>{
    if(transfer||busy)return;
    selectedTile={row:r+1,column:c+1,observed:result.grid[r][c],target:RULES[rule].at(r,c)};
    for(const el of $(boardId).querySelectorAll(".chosen"))el.classList.remove("chosen");tile.classList.add("chosen");
    const correct=selectedTile.observed===selectedTile.target;
    text("tile-hint",`Row ${r+1}, column ${c+1}: ${correct?"correct — keep "+selectedTile.target:"placed "+selectedTile.observed+"; expected "+selectedTile.target}.`);
    if(!$("correction").value.trim())$("correction").value=correct?`Keep ${selectedTile.target} at row ${r+1}, column ${c+1}.`:`At row ${r+1}, column ${c+1}, use ${selectedTile.target} instead of ${selectedTile.observed}. Follow the repeating rule on every row.`;
    clearConsent();updateControls();
  };
  const tiles=createBoard(boardId,rows,cols,null,transfer?null:select,{disabled:true});
  text(scoreId,"—");text(explanationId,"The tiles are being placed…");text(countId,`0 / ${rows*cols}`);
  const delay=matchMedia("(prefers-reduced-motion: reduce)").matches?0:85;
  for(let i=0;i<tiles.length;i++){if(id!==epoch||signal.aborted)return;const r=Math.floor(i/cols),c=i%cols,val=result.grid[r][c],tile=tiles[i];tile.dataset.value=val;tile.textContent=val;tile.setAttribute("aria-label",`Row ${r+1}, column ${c+1}, tile ${val}`);text(countId,`${i+1} / ${rows*cols}`);if(delay)await new Promise(resolve=>setTimeout(resolve,delay));}
  if(id!==epoch||signal.aborted)return;
  const report=score(rule,result.grid);
  for(let i=0;i<tiles.length;i++){const r=Math.floor(i/cols),c=i%cols,ok=report.correct[r][c];tiles[i].classList.add(ok?"correct":"incorrect");tiles[i].setAttribute("aria-label",tiles[i].getAttribute("aria-label")+(ok?", matches rule":", needs coaching"));tiles[i].disabled=transfer;}
  text(scoreId,report.percent+"%");text(explanationId,result.explanation);
  if(transfer){const previous=score(rule,first.grid);const delta=report.percent-previous.percent;text("comparison",`${previous.matches}/${previous.total} before → ${report.matches}/${report.total} transferred · ${delta>=0?"+":""}${delta} percentage points`);}
}
for(const b of document.querySelectorAll("[data-rule]"))b.addEventListener("click",()=>{if(b.dataset.rule!==rule){rule=b.dataset.rule;resetLesson();}});
$("fill-example").addEventListener("click",()=>{if(!busy){example=expected(rule,3,3);clearConsent();renderTeacherBoard();}});
for(const id of ["instruction","answer","correction"])$(id).addEventListener("input",()=>{clearConsent();updateControls();});
$("connect").addEventListener("click",connect);
$("demo-mode").addEventListener("click",()=>switchMode("demo"));$("live-mode").addEventListener("click",()=>switchMode("live"));
$("refresh-models").addEventListener("click",refreshModels);
$("model-select").addEventListener("change",e=>{chosenModel=e.target.value;clearConsent();updateControls();});
$("ask").addEventListener("click",()=>run("question","ask"));$("attempt").addEventListener("click",()=>run("attempt","attempt"));$("transfer").addEventListener("click",()=>run("transfer","transfer"));
$("reset").addEventListener("click",()=>resetLesson(true));$("new-lesson").addEventListener("click",()=>resetLesson(true));
window.addEventListener("pagehide",()=>{controller?.abort();token=null;});
resetLesson();renderModels();callback();
