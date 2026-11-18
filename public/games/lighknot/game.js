'use strict';
(()=>{const modules=Object.create(null);
// src/core/Math.js
modules["src/core/Math.js"]=(()=>{
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const lerp=(a,b,t)=>a+(b-a)*t;
const smooth=t=>{t=clamp(t,0,1);return t*t*(3-2*t)};
const distance=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y);
const normalize=v=>{const n=Math.hypot(v.x,v.y)||1;return {x:v.x/n,y:v.y/n}};
const overlap=(a,b)=>a.x<b.x+b.w&&a.x+a.w>b.x&&a.y<b.y+b.h&&a.y+a.h>b.y;
function raySegment(o,d,a,b){
  const vx=b.x-a.x,vy=b.y-a.y,den=d.x*vy-d.y*vx;if(Math.abs(den)<1e-8)return null;
  const ax=a.x-o.x,ay=a.y-o.y,t=(ax*vy-ay*vx)/den,u=(ax*d.y-ay*d.x)/den;
  return t>.05&&u>=-1e-7&&u<=1+1e-7?t:null;
}
function rayRect(o,d,r){
  const a={x:r.x,y:r.y},b={x:r.x+r.w,y:r.y},c={x:r.x+r.w,y:r.y+r.h},e={x:r.x,y:r.y+r.h};
  return Math.min(...[[a,b],[b,c],[c,e],[e,a]].map(([p,q])=>raySegment(o,d,p,q)??Infinity));
}
function pointSegment(p,a,b){const dx=b.x-a.x,dy=b.y-a.y,t=clamp(((p.x-a.x)*dx+(p.y-a.y)*dy)/(dx*dx+dy*dy||1),0,1);return Math.hypot(p.x-a.x-t*dx,p.y-a.y-t*dy)}
const reflect=(d,n)=>{const k=2*(d.x*n.x+d.y*n.y);return {x:d.x-k*n.x,y:d.y-k*n.y}};
function bezier(a,b,c,d,t){const s=1-t;return {x:s*s*s*a.x+3*s*s*t*b.x+3*s*t*t*c.x+t*t*t*d.x,y:s*s*s*a.y+3*s*s*t*b.y+3*s*t*t*c.y+t*t*t*d.y}}

return {clamp,lerp,smooth,distance,normalize,overlap,raySegment,rayRect,pointSegment,reflect,bezier};})();

// src/core/Geometry.js
modules["src/core/Geometry.js"]=(()=>{
// A single segment describes both the rendered panel and its light occluder.
function panelSurface(o){
 const center={x:o.x+(o.pivot?.x??o.w/2),y:o.y+(o.pivot?.y??o.h/2)};
 const angle=o.angle??-Math.PI/4,length=o.length??118;
 const dx=Math.cos(angle)*length/2,dy=Math.sin(angle)*length/2;
 return {center,a:{x:center.x-dx,y:center.y-dy},b:{x:center.x+dx,y:center.y+dy},normal:{x:-Math.sin(angle),y:Math.cos(angle)}};
}

// Shared bridge profile for drawing, walking and safe-position restoration.
function bridgePoint(a,b,t){return {x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t+Math.sin(t*Math.PI)*8}}

return {panelSurface,bridgePoint};})();

// src/systems/CircuitRules.js
modules["src/systems/CircuitRules.js"]=(()=>{
function requiredPuzzles(l,region){return (l.areas||[]).filter(a=>a.regionId===region&&a.requiredForRegion)}
function areaProgress(l,id){
 const a=(l.areas||[]).find(a=>a.areaId===id),ids=a?.requiredPuzzleIds||[],puzzles=ids.map(id=>l.areaPuzzles.find(p=>p.puzzleId===id)),valid=ids.length>0&&new Set(ids).size===ids.length&&puzzles.every(p=>p&&p.areaId===id),completed=puzzles.filter(p=>p?.completed);
 return {valid,total:ids.length,completed:completed.length,ready:valid&&completed.length===ids.length,missing:puzzles.filter(p=>p&&!p.completed)};
}
function circuitProgress(l,region){const areas=requiredPuzzles(l,region),active=areas.filter(a=>areaProgress(l,a.areaId).ready&&l.receivers.find(r=>r.id===a.areaReceiverId)?.lit);return {total:areas.length,active:active.length,ready:areas.length>0&&active.length===areas.length,missing:areas.filter(a=>!active.includes(a))}}
function regionReady(l,region){return circuitProgress(l,region).ready}
function regionalStatus(l,region){const r=l.receivers.find(r=>r.finalPower===({a:'ruins',b:'garden',c:'core'}[region]));return !regionReady(l,region)?'LOCKED':r?.lit?'ACTIVE':'READY'}
function regionalSummary(l,region){const p=circuitProgress(l,region);return ({a:'폐허',b:'정원',c:'중심부'}[region])+' 구역 수신기 '+p.active+'/'+p.total+' · 최종 '+regionalStatus(l,region)}
function areaSummary(l,id){const a=l.areas.find(a=>a.areaId===id),p=areaProgress(l,id);return a.label+' · 퍼즐 '+p.completed+'/'+p.total+' · '+(a.areaReceiverState==='ACTIVE'?'수신기 자동 활성화 완료':a.areaReceiverState==='ACTIVATING'?'수신기 자동 빛 주입 중':'수신기 잠김')}

return {requiredPuzzles,areaProgress,circuitProgress,regionReady,regionalStatus,regionalSummary,areaSummary};})();

// src/level/PuzzleState.js
modules["src/level/PuzzleState.js"]=(()=>{
const {regionReady,areaProgress}=modules["src/systems/CircuitRules.js"];
// Shared state predicates: devices consume environmental facts, never puzzle scores.
function conditionMet(level,c){
 if(!c)return true;
 if(c.ftue)return !!level.ftue?.done.includes(c.ftue);
 if(c.ftueA1)return !!level.ftueA1?.done.includes(c.ftueA1);
 if(c.tutorialComplete)return !!level.tutorialCompleted;
 if(c.campaignReady)return ['ruins','garden'].every(id=>level.stageCompletions?.includes(id));
 if(c.lesson)return !!level.learning?.done.includes(c.lesson);
 if(c.areaComplete)return areaProgress(level,c.areaComplete).ready;
 if(c.regionCircuits)return regionReady(level,c.regionCircuits);
 if(c.fact)return !!level.puzzleFacts?.[c.fact];
 if(c.thread)return level.threads.some(t=>c.thread.every(id=>t.ids.includes(id)));
 if(c.flow)return !!level.flows?.[c.flow];
 if(c.all)return c.all.every(x=>conditionMet(level,x));
 if(c.any)return c.any.some(x=>conditionMet(level,x));
 if(c.object){const o=level.objects.find(o=>o.id===c.object);return !!o&&o[c.axis]>=c.min&&o[c.axis]<=c.max}
 if(c.seed)return level.seeds.find(x=>x.id===c.seed)?.growth>=.98;
 if(c.shadow)return !!level.shadows.find(x=>x.id===c.shadow)?.active;
 if(c.receiver){const r=level.receivers.find(x=>x.id===c.receiver);return !!r?.lit&&(!r.finalPower||regionReady(level,level.stageMode?level.definition.region:r.finalPower==='ruins'?'a':r.finalPower==='garden'?'b':'c'))}
 if(c.powered)return !!level.rings.find(x=>x.id===c.powered)?.powered;
 if(c.switch)return !!level.switches?.find(x=>x.id===c.switch)?.active;
 if(c.gate)return !!level.gates.find(x=>x.id===c.gate)?.open;
 if(c.device)return !!level.devices?.find(x=>x.id===c.device)?.active;
 return false;
}
function nearbyInteraction(level,player){
 const choices=[];
 for(const s of level.switches||[])if(!s.auto&&!s.active&&conditionMet(level,s.enabledBy)){const distance=Math.hypot(player.x-s.x,player.y-32-s.y);if(distance<72)choices.push({target:s,distance})}
 for(const lift of level.lifts||[]){const dock=lift.stops.findIndex(y=>Math.abs(player.y-y)<55);if(dock<0||Math.abs(player.x-lift.x)>110||lift.state==='BLOCKED'||!conditionMet(level,lift.enabledBy))continue;choices.push({target:lift,distance:Math.hypot(player.x-lift.x,player.y-lift.stops[dock])})}
 return choices.sort((a,b)=>a.distance-b.distance)[0]||null;
}
function interactNearby(level,player){
 const target=nearbyInteraction(level,player)?.target;if(!target)return null;
 if(!target.stops){target.active=true;return target}
 const dock=target.stops.findIndex(y=>Math.abs(player.y-y)<55),o=level.objects.find(o=>o.id===target.object);
 target.target=Math.abs(o.y-player.y)>30?target.stops[dock]:target.stops[(dock+1)%target.stops.length];return target;
}

return {conditionMet,nearbyInteraction,interactNearby};})();

// src/level/PuzzleLibrary.js
modules["src/level/PuzzleLibrary.js"]=(()=>{
const {panelSurface}=modules["src/core/Geometry.js"];
const {conditionMet}=modules["src/level/PuzzleState.js"];
function ringPosition(level,r){
 if(r.seed){const s=level.seeds.find(s=>s.id===r.seed),t=s?.growth||0;return {x:r.from.x+(r.to.x-r.from.x)*t,y:r.from.y+(r.to.y-r.from.y)*t}}
 if(!r.object)return {x:r.x,y:r.y};
 const o=level.objects.find(o=>o.id===r.object);
 if(o.axis==='angle')return panelSurface(o).b;
 const offset=r.offset?{x:r.offset.x*(o.scale||1),y:r.offset.y*(o.scale||1)}:o.ring;return {x:o.x+offset.x,y:o.y+offset.y};
}
function ringAvailable(level,r){return r.revealed&&conditionMet(level,r.enabledBy)&&(!r.seed||level.seeds.find(s=>s.id===r.seed)?.growth>=.98)}
function grownPlatforms(level){return (level.seeds||[]).flatMap(s=>s.growth>=.98?(s.platforms||[]).map((p,i)=>({...p,id:s.id+'-leaf-'+i,plant:true})):[])}
function dockingPlatforms(level){return level.world?(level.lifts||[]).flatMap(l=>{const o=level.objects.find(o=>o.id===l.object);return (l.docks||l.stops).filter(y=>Math.abs(o.y-y)>40).map(y=>({id:l.id+'-dock-'+y,x:o.x,y,w:o.w,h:12,oneWay:true,dock:true}))}):[]}
function colliders(level,ignore=null){return [...dockingPlatforms(level),...level.solids,...grownPlatforms(level),...level.gates.filter(g=>!g.open),...level.objects.filter(o=>o.id!==ignore&&o.collision!==false)]}

return {ringPosition,ringAvailable,grownPlatforms,dockingPlatforms,colliders};})();

// src/level/LevelData.js
modules["src/level/LevelData.js"]=(()=>{
const {ringPosition,ringAvailable,grownPlatforms,colliders}=modules["src/level/PuzzleLibrary.js"];

function createLevel(){throw Error('Only the Stage 1 world is supported')}

return {createLevel,ringPosition,ringAvailable,grownPlatforms,colliders};})();

// src/systems/ObjectMotion.js
modules["src/systems/ObjectMotion.js"]=(()=>{
const {overlap,clamp}=modules["src/core/Math.js"];
const {colliders}=modules["src/level/LevelData.js"];
const EPS=.001;
function moveObject(level,o,delta,player){
 const axis=o.axis;if(!['x','y'].includes(axis)||o.fixed)return false;
 const old=o[axis],before=player?{x:player.x,y:player.y}:null,bounds=o.movementBounds||{min:o.min,max:o.max},obstacles=colliders(level,o.id).filter(r=>!r.oneWay);
 delta=clamp(old+delta,bounds.min??-Infinity,bounds.max??Infinity)-old;
 // Sweep the moving face to the first obstacle instead of rejecting an entire frame step.
 for(const r of obstacles){const parallel=axis==='x'?o.y<r.y+r.h-EPS&&o.y+o.h>r.y+EPS:o.x<r.x+r.w-EPS&&o.x+o.w>r.x+EPS;if(!parallel)continue;const a=axis==='x'?o.x:o.y,b=axis==='x'?r.x:r.y,size=axis==='x'?o.w:o.h,extent=axis==='x'?r.w:r.h;
  if(delta>0&&a+size<=b+EPS)delta=Math.min(delta,Math.max(0,b-a-size));
  if(delta<0&&a>=b+extent-EPS)delta=Math.max(delta,Math.min(0,b+extent-a));
 }
 if(Math.abs(delta)<1e-8){o.lastMove=0;return false}o[axis]=old+delta;
 if(obstacles.some(r=>overlap(o,r))){o[axis]=old;o.lastMove=0;return false}
 if(player){if(player.support===o.id)player[axis]+=delta;
  else if(overlap(player.rect,o)){if(axis==='x')player.x=delta>0?o.x+o.w+player.w/2:o.x-player.w/2;else player.y=o.y}
  if(obstacles.some(r=>overlap(player.rect,r))){o[axis]=old;Object.assign(player,before);o.lastMove=0;return false}
 }
 o.lastMove=delta;return true;
}
function pushTarget(level,p,dir){
 if(!dir||!p.grounded)return null;
 return level.objects.filter(o=>o.isPushable&&o.axis==='x'&&!o.fixed&&Math.min(p.y,o.y+o.h)-Math.max(p.y-p.h,o.y)>8).map(o=>({o,gap:dir>0?o.x-(p.x+p.w/2):p.x-p.w/2-(o.x+o.w)})).filter(({o,gap})=>gap>=-1.5&&gap<=3&&(dir>0?p.x<o.x+o.w/2:p.x>o.x+o.w/2)).sort((a,b)=>Math.abs(a.gap)-Math.abs(b.gap))[0]?.o||null;
}
function updatePush(level,p,input,threads,dt){
 p.pushing=false;p.pushTarget=null;p.pushBlocked=false;
 if(dt<=0||threads.selected?.kind==='tension'||threads.pushRearm||!input.held('KeyE'))return;
 const dir=(input.held('KeyD')||input.held('ArrowRight')?1:0)-(input.held('KeyA')||input.held('ArrowLeft')?1:0),o=pushTarget(level,p,dir);
 if(!o)return;const speed=100/Math.max(.5,Math.sqrt(o.weight||1)*(o.friction||1)),old=o.x;
 p.pushTarget=o.id;p.pushSpeed=speed;p.facing=dir;
 if(moveObject(level,o,dir*speed*dt,p)){p.x=dir>0?o.x-p.w/2-EPS:o.x+o.w+p.w/2+EPS;o.pushedDistance=(o.pushedDistance||0)+Math.abs(o.x-old);p.pushing=true;p.pushSynchronized=true;p.vx=(o.x-old)/dt;level.stats.pushSeconds=(level.stats.pushSeconds||0)+dt;}
 else {p.pushBlocked=true;p.vx=0;p.pushFeedback='상자가 레일 끝이나 장애물에 막혀 있습니다 · 반대편에서 밀어보세요'}
}

return {moveObject,pushTarget,updatePush};})();

// src/core/GameplayAction.js
modules["src/core/GameplayAction.js"]=(()=>{
const {pushTarget}=modules["src/systems/ObjectMotion.js"];
// One owner per E hold. A consumed tension hold never falls through to another action.
function resolveGameplayAction(g,input){
 const held=input.held('KeyE'),fresh=input.hit('KeyE'),threads=g.threads;
 if(fresh)g.eAction=null;
 if(!held&&!fresh){g.eAction=null;return 'idle'}
 if(!g.eAction){
  const selected=threads.selected;
  if(selected&&threads.validTension(selected))g.eAction={kind:'tension',id:selected.id};
  else {
   const direction=(input.held('KeyD')||input.held('ArrowRight')?1:0)-(input.held('KeyA')||input.held('ArrowLeft')?1:0);
   g.eAction={kind:direction?'push':fresh?'interact':'push'};
   // E may precede A/D at a box; reserve this press before any general interaction.
   if(pushTarget(g.level,g.player,direction||g.player.facing)||pushTarget(g.level,g.player,-g.player.facing))g.eAction.kind='push';
  }
 }
 const action=g.eAction;
 if(action.kind==='tension'&&(!threads.selected||threads.selected.id!==action.id||!threads.validTension(threads.selected)))action.kind='blocked';
 if(action.kind==='push'&&threads.selected)action.kind='blocked';
 return action.kind;
}
function actionInput(input,action){return {held:k=>k==='KeyE'?input.held(k)&&['push','tension'].includes(action):input.held(k),hit:k=>k==='KeyE'?input.hit(k)&&['push','tension'].includes(action):input.hit(k)}};

return {resolveGameplayAction,actionInput};})();

// src/core/FollowCamera.js
modules["src/core/FollowCamera.js"]=(()=>{
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
const CAMERA_COMFORT={left:620,right:660,top:330,bottom:560,maxX:300,maxY:480,safetySpeed:960,responseX:5,responseY:4};
// Stable framing changes only after sustained actual travel, never from facing or velocity alone.
function followCamera(g,dt){
 if(g.level&&!g.level.world&&g.level.stageId)return followClassicCamera(g,dt);
 if(!(dt>0))return;const p=g.player,c=CAMERA_COMFORT,b=g.level?.viewBounds||{x:0,y:0,w:g.level?.width||Infinity,h:g.level?.height||Infinity};
 const axis=(key,target,response,speed,min,max)=>{const old=g[key],bounded=clamp(target,min,max),delta=(bounded-old)*(1-Math.exp(-response*dt));g[key]=clamp(old+clamp(delta,-speed*dt,speed*dt),min,max)};
 const wide=Number.isFinite(g.level?.width)&&g.level.stageKey!=='ruins';
 if(wide&&Math.abs(p.vx)>8)g.cameraLookTarget=Math.sign(p.vx)*220;
 const dx=Number.isFinite(g.cameraLastX)?p.x-g.cameraLastX:0;g.cameraLastX=p.x;
 if(Math.abs(dx)>.01){const dir=Math.sign(dx);if(dir!==g.cameraTravelDir){g.cameraTravelDir=dir;g.cameraTravel=0}g.cameraTravel=(g.cameraTravel||0)+Math.abs(dx);if(!wide&&g.cameraTravel>=96)g.cameraLookTarget=dir*90}
 g.cameraLook=(g.cameraLook||0)+((g.cameraLookTarget||0)-(g.cameraLook||0))*(1-Math.exp(-2*dt));
 const x=p.x-g.camera+g.cameraLook,y=p.y-g.cameraY;
 const left=wide?640:c.left;let tx=g.camera,ty=g.cameraY;if(x<left)tx=p.x+g.cameraLook-left;else if(x>c.right)tx=p.x+g.cameraLook-c.right;
 if(y<c.top)ty=p.y-c.top;else if(y>c.bottom)ty=p.y-c.bottom;
 // Predict only near the screen's lower safety edge. Small jumps remain inside the dead band.
 const danger=clamp((y-c.bottom)/70,0,1),fall=Math.max(0,p.vy||0);
 ty+=danger*fall/7;
 axis('camera',tx,c.responseX,c.maxX,b.x,Math.max(b.x,b.x+b.w-1280));
 axis('cameraY',ty,c.responseY+danger*3,c.maxY+(c.safetySpeed-c.maxY)*danger,b.y,Math.max(b.y,b.y+b.h-720));
 g.cameraZoom=1;
}




// Preserve the archived standalone scenes; the campaign uses the comfort tracker above.
function followClassicCamera(g,dt){
 const p=g.player,blend=1-Math.exp(-dt*4);
 if(Math.abs(p.vx)>8)g.cameraLookTarget=Math.sign(p.vx)*220;
 g.cameraLook=(g.cameraLook||0)+((g.cameraLookTarget||0)-(g.cameraLook||0))*(1-Math.exp(-dt*5));
 g.camera+=(p.x-640+g.cameraLook-g.camera)*blend;
 // A vertical dead band absorbs a normal jump; large falls and lifts remain visible.
 const feet=p.y-g.cameraY,low=555,high=330;
 let target=g.cameraY;if(feet>low)target=p.y-low;else if(feet<high)target=p.y-high;
 if(p.grounded)target=p.y-520;
 g.cameraY+=(target-g.cameraY)*(1-Math.exp(-dt*(feet>650?7:2.5)));
}

return {CAMERA_COMFORT,followCamera};})();

// src/stages/Stage1Flow.js
modules["src/stages/Stage1Flow.js"]=(()=>{
const FTUE_AREAS=['a-first','a-machinery','a-transfer','a:2','a:5','a:6'];
const FTUE_NAMES=['첫 번째 빛','연결된 힘','옮겨지는 빛결','빛의 경로','다르게 엮는 빛','폐허의 복구'];
function stage1Zone(l,p){return l.ftue?(l.route.findIndex(z=>p.x<z.to)+1||l.route.length):0}
function updateStage1(l,p){
 const a=l.ftue;if(!a)return;const o=id=>l.objects.find(o=>o.id===id),r=id=>l.receivers.find(r=>r.id===id),ready=id=>l.areas.find(v=>v.areaId===id)?.activationCommitted,mark=id=>{if(!a.done.includes(id))a.done.push(id)},used=id=>l.threads.some(t=>t.kind==='bridge'&&t.ids.includes(id)&&p.support==='thread:'+t.id);
 if(ready('a-first')){
  if(o('light-crate').x>=3190&&o('light-crate').pushedDistance>10)mark('push');
  if(o('bronze-shutter').y<=4900&&l.threads.some(t=>t.kind==='tension'&&t.ids.includes('a2-box-handle')&&t.travel>100))mark('cable');
  if(o('crystal-shutter').y<=4900&&l.threads.some(t=>t.kind==='tension'&&t.ids.includes('crystal-shutter-handle')))mark('pull');
 }
 if(ready('a-machinery')){
  l.abilities.edit=true;
  if(p.grounded&&p.support==='size-step'&&o('size-step').properties.includes('GIANT'))a.used.giantStep=true;
  if(a.used.giantStep&&p.grounded&&p.x>=5260&&p.x<6040&&p.y===5150)mark('giant-crossed');
  if(a.done.includes('giant-crossed')&&p.grounded&&p.support==='a3-counterweight'&&o('a3-counterweight').properties.includes('GIANT'))a.used.secondGiant=true;
  if(a.used.secondGiant&&p.grounded&&p.x>=5960&&p.x<6040&&p.y===5150&&l.gates.find(g=>g.id==='a3-balance-door').open)mark('giant-application');
 }
 if(ready('a-transfer')){
  if(r('a4-route-eye').lit)mark('conduct');
  if(used('a4-gap-in'))a.used.a4Bridge=true;
  if(a.used.a4Bridge&&p.grounded&&p.x>=8020&&p.x<8280&&p.y===5150&&l.gates.find(g=>g.id==='a4-bridge-door').open)mark('combined-crossed');
 }
 if(ready('a:2')){
  if(!o('a5-barrier').properties.includes('GIANT')&&p.grounded&&p.x>=8900&&p.x<9100&&p.y===5150)mark('a5-shrink');
  if(p.grounded&&p.support==='a5-rising-platform'&&o('a5-rising-platform').y<=5021)a.used.a5Platform=true;
  if(a.used.a5Platform&&p.grounded&&p.x>=9860&&p.x<12000&&p.y===4930&&l.threads.some(t=>t.ids.includes('a5-box-handle')&&t.travel>=120))mark('a5-platform');
  if(used('a5-path-in'))a.used.a5Bridge=true;
  if(a.used.a5Bridge&&r('a5-conduct-eye').lit&&p.grounded&&p.x>=11500&&p.x<12000&&p.y===4930)mark('a5-weave');
 }
 if(ready('a:5')){
  if(p.grounded&&p.support==='a6-size-step'&&o('a6-size-step').properties.includes('GIANT'))a.used.a6Step=true;
  if(a.used.a6Step&&p.grounded&&p.x>=12800&&p.x<13200&&p.y===4680)mark('a6-rise');
  if(a.done.includes('a6-rise')&&o('a6-lock-box').x>=13060&&o('a6-lock-box').pushedDistance>20)mark('a6-weight');
  if(p.grounded&&p.support==='a6-ferry'){
   if(Number.isFinite(a.used.ferryX))a.used.ferryTravel=(a.used.ferryTravel||0)+Math.abs(o('a6-ferry').x-a.used.ferryX);
   a.used.ferryX=o('a6-ferry').x;
  }else delete a.used.ferryX;
  if(a.done.includes('a6-weight')&&a.used.ferryTravel>=200&&p.grounded&&p.x>=13900&&p.x<14340&&p.y===4680)mark('a6-ferry');
  if(a.done.includes('a6-ferry')&&r('a6-route-eye').lit)mark('a6-light');
  if(used('a6-path-in'))a.used.a6Bridge=true;
  if(a.done.includes('a6-light')&&a.used.a6Bridge&&p.grounded&&p.x>=15000&&p.y===4680)mark('a6-weave');
 }
 if(a.done.includes('giant-application')){for(const id of ['giant','paste','storage'])if(!l.learning.done.includes(id))l.learning.done.push(id)}
}
function stage1Hint(l,p){const n=stage1Zone(l,p),key='A'+n,i=Math.min(2,l.ftue.hints[key]||0);l.ftue.hints[key]=i+1;const clues={2:['상자와 문 주변의 연결 흔적을 살펴보세요.','주황 실은 팽팽할 때만 힘을 전달합니다.','실의 길이가 변하는 방향과 움직일 공간을 비교해 보세요.'],3:['같은 문양을 가진 큰 사물과 작은 사물을 살펴보세요.','빛결은 보관했다가 다른 사물로 옮길 수 있습니다.','높이를 바꾸는 빛결이 무게에도 영향을 주는지 관찰하세요.'],4:['파란 매듭 사이와 끊어진 바닥을 살펴보세요.','빛을 전달하는 실과 발판을 만드는 실은 서로 다릅니다.','장치의 반응을 확인하며 건널 수 있는 경로를 비교해 보세요.'],5:['익숙한 문양의 큰 장애물과 끊어진 높이를 살펴보세요.','사물이 작아졌을 때의 빈 공간과 실의 장력을 비교해 보세요.','금빛 실이 만드는 길과 파란 실이 전하는 반응은 서로 다릅니다.'],6:['높은 돌턱, 움직이는 발판, 두 종류의 매듭을 관찰하세요.','기계의 연결 방향과 발판에 설 수 있는 자리를 비교해 보세요.','이 공간에도 빛결의 원본이 있습니다. 먼 매듭까지 갈 수 있는 길을 살펴보세요.']};return key+' · '+(i+1)+'/3\n'+(clues[n]||clues[2])[i]}

return {FTUE_AREAS,FTUE_NAMES,stage1Zone,updateStage1,stage1Hint};})();

// src/core/Selection.js
modules["src/core/Selection.js"]=(()=>{
const {distance}=modules["src/core/Math.js"];
const {ringAvailable,ringPosition}=modules["src/level/LevelData.js"];
// A single click has one owner: endpoint, then cable, then editable object.
function selectAt(g,p){const ring=g.level.rings.some(r=>ringAvailable(g.level,r)&&distance(p,ringPosition(g.level,r))*(p.zoom||1)<(p.touch?36:18));if(ring||g.threads.hitThread(p)){g.redact.selected=null;g.threads.click(p);return}g.threads.path=[];g.threads.inspected=null;g.threads.clearSelection();g.threads.inspectedThreadId=null;g.redact.select(p)}

return {selectAt};})();

// src/stages/A1FTUE.js
modules["src/stages/A1FTUE.js"]=(()=>{
const A1_STEPS=['movement','discovery','bridge','application'];
const A1_CONTROLS={move:'A / D · 이동',jump:'Space · 점프',light:'우클릭 유지 · 빛 비추기',select:'좌클릭 · 고리 선택'};
const A1_SPACES=[
 {id:'A1-1',name:'깨어남',from:200,to:1120},
 {id:'A1-2',name:'어둠 속 발견',from:1120,to:1570},
 {id:'A1-3',name:'끊어진 길',from:1570,to:2100},
 {id:'A1-4',name:'첫 번째 복구',from:2100,to:2820}
];
function inA1(l,p){return !!l.ftueA1&&p.x<2820&&p.y>5000}
function a1Space(p){return A1_SPACES.find(s=>p.x<s.to)||A1_SPACES.at(-1)}
function configureA1(l){
 if(l.stageKey!=='ruins')return;
 l.ftueA1={version:1,done:[],shown:[],hints:{},actions:{}};
 const obsolete=new Set(['learn-door-walk','learn-door-jump','learn-door-bridge','learn-door-receiver']);
 l.gates=l.gates.filter(g=>!obsolete.has(g.id));l.devices=l.devices.filter(d=>!obsolete.has(d.id));
 l.receivers=l.receivers.filter(r=>r.id!=='intro-eye');
 const gate=l.gates.find(g=>g.id==='intro-gate');Object.assign(gate,{x:2780,y:5050,h:350,ftueA1:true});
 l.devices.push({id:'a1-exit-drive',when:{all:[{areaComplete:'a-first'},{receiver:'area:a-first'}]},outputs:[{gate:'intro-gate'}],active:false,latch:true});
 delete l.solids.find(s=>s.id==='learn-jump').tutorialAfter;
 // Keep A2's floor from x=2820 onward and every later room at its original coordinates.
 l.solids=l.solids.flatMap(s=>s.id==='tutorial-return-floor'&&s.x<2210&&s.x+s.w>2520?[
  {...s,id:'a1-practice-bank',w:220},{...s,x:2520,w:s.x+s.w-2520}
 ]:[s]);
 const room=l.puzzles.find(p=>p.id==='a-first');Object.assign(room,{name:'A1 · 빛이 깨어나는 길',bounds:{x:200,y:5050,w:2620,h:350},entry:{x:450,y:5400},goal:{x:2680,y:5400},start:200,end:2820,hint:'돌과 매듭이 빛에 남기는 반응을 관찰하세요.',requirements:[{areaComplete:'a-first'}],connections:[{ids:['first-in','first-out']},{ids:['a1-practice-in','a1-practice-out']}]});
 for(const id of ['first-in','first-out']){const r=l.rings.find(r=>r.id===id);delete r.tutorialAfter;Object.assign(r,{ftueA1:true,enabledBy:{ftueA1:'movement'}})}
 l.rings.push({id:'a1-practice-in',x:2180,y:5398,type:'normal',group:'a1-practice',revealed:true,ftueA1:true,enabledBy:{ftueA1:'bridge'}},
  {id:'a1-practice-out',x:2530,y:5398,type:'hidden',group:'a1-practice',revealed:false,charge:0,ftueA1:true,enabledBy:{ftueA1:'bridge'}});
 const area=l.areas.find(a=>a.areaId==='a-first');Object.assign(area,{label:'A1',name:room.name,requiredPuzzleIds:A1_STEPS.map(s=>'a-first/ftue/'+s),completedPuzzleIds:[]});
 l.areaPuzzles=l.areaPuzzles.filter(p=>p.areaId!=='a-first');l.areaPuzzles.push(...A1_STEPS.map((s,i)=>({puzzleId:area.requiredPuzzleIds[i],areaId:'a-first',regionId:'a',puzzleName:A1_SPACES[i].name,condition:{ftueA1:s},completed:false})));
 const receiver=l.receivers.find(r=>r.id===area.areaReceiverId);Object.assign(receiver,{x:2670,y:5300,ftueA1:true});delete receiver.tutorialAfter;
 l.checkpoints.push({id:'a1-discovery-record',x:1320,y:5400,region:'a',tutorialAfter:['jump']},{id:'a1-bridge-record',x:2060,y:5400,region:'a',tutorialAfter:['thread']});
 l.a1Decor=[{kind:'glyph',x:2000,y:5364,step:'movement',ring:'first-out'},{kind:'glyph',x:2530,y:5364,step:'bridge',ring:'a1-practice-out'}];
 l.a1Events=[];
}
function complete(l,id){const a=l.ftueA1;if(a.done.includes(id))return;a.done.push(id)}
function learned(l,...ids){for(const id of ids)if(!l.learning.done.includes(id))l.learning.done.push(id)}
function updateA1(l,p,input){
 const a=l.ftueA1;if(!a)return;const r=id=>l.rings.find(r=>r.id===id),onThread=ids=>l.threads.some(t=>t.kind==='bridge'&&ids.every(id=>t.ids.includes(id))&&p.support==='thread:'+t.id);
 if(inA1(l,p)){
  if(p.vy<0&&p.x<=1020)a.actions.jumpedFromLeft=true;
  if(p.grounded&&p.support==='learn-jump')a.actions.steppedOnLowTread=true;
  if(a.actions.jumpedFromLeft&&!p.grounded&&p.x>1094&&p.y<5370)a.actions.clearedStep=true;
  if((a.actions.clearedStep||a.actions.steppedOnLowTread)&&p.grounded&&p.x>=1120){complete(l,'movement');learned(l,'move','jump');l.learning.facts.jump=true}
  if(a.done.includes('movement')&&r('first-out').revealed){complete(l,'discovery');learned(l,'light','hidden')}
  if(onThread(['first-in','first-out']))a.actions.usedFirstBridge=true;
  if(a.done.includes('discovery')&&a.actions.usedFirstBridge&&p.grounded&&p.x>=2050){complete(l,'bridge');learned(l,'thread')}
  if(onThread(['a1-practice-in','a1-practice-out']))a.actions.usedApplicationBridge=true;
  if(a.done.includes('bridge')&&a.actions.usedApplicationBridge&&r('a1-practice-out').revealed&&p.grounded&&p.x>=2630){complete(l,'application');learned(l,'receiver')}
  if(a.done.includes('application')&&!a.actions.a2Recorded&&p.grounded){
   const cp=l.checkpoints.find(c=>c.id==='a-machinery');l.checkpoint=cp.id;l.lastSafe={x:cp.x,y:cp.y};l.learning.autoCheckpoint=true;l.learning.facts.checkpoint=true;learned(l,'checkpoint');
   for(const key of ['knownCheckpoints','activatedCheckpoints'])if(!l.learning[key].includes(cp.id))l.learning[key].push(cp.id);a.actions.a2Recorded=true;
  }
 }
 // Sounds follow the physical bridge becoming walkable, separately from connection success.
 for(const t of l.threads.filter(t=>t.kind==='bridge'&&t.ids.some(id=>r(id)?.ftueA1))){if((t.age||0)>=.65&&!t.a1ReadySound){t.a1ReadySound=true;l.a1Events.push('a1Bridge')}}
 if(l.gates.find(g=>g.id==='intro-gate').open&&!a.actions.exitSound){a.actions.exitSound=true;l.a1Events.push('mechanical')}
}
function a1Hint(l,p){
 const a=l.ftueA1,s=a1Space(p),n=Math.min(2,a.hints[s.id]||0);a.hints[s.id]=n+1;
 const hints={
  'A1-1':['바닥의 높이가 잠깐 달라집니다.','정령이 공중에서 움직일 수 있는 모습을 관찰하세요.','낮은 턱 너머에도 같은 높이의 바닥이 이어집니다.'],
  'A1-2':['어두운 돌 가까이에서 작은 반응이 보입니다.','정령 주변의 빛과 직접 비추는 빛은 닿는 거리가 다릅니다.','빛이 머무는 동안 돌의 흔적이 어떻게 달라지는지 살펴보세요.'],
  'A1-3':['빈 공간의 양쪽 가장자리에 비슷한 흔적이 남았습니다.','선택된 매듭과 주변 매듭의 반응을 비교해 보세요.','만들어진 길은 보기만 하는 선과는 다를 수 있습니다.'],
  'A1-4':['앞서 반응했던 돌과 닮은 재질이 남아 있습니다.','눈에 보이는 매듭이 이 공간의 전부일까요?','빛에 드러난 흔적과 정령이 설 수 있는 자리를 함께 살펴보세요.']
 };return '힌트 '+(n+1)+'/3 · '+hints[s.id][n];
}
function a1Notice(message){if(/저장.*불가|저장할 수 없/.test(message))return '저장 불가';return /A1.*구역.*(완료|복구)|\[A1 구역 완료\]/.test(message)?'A1 구역 복구 완료':null}
function restoreA1(l,d){
 const a=l.ftueA1;if(!a)return;
 if(d.ftueA1?.version===1){
  a.done=A1_STEPS.filter(s=>d.ftueA1.done?.includes(s));a.shown=Object.keys(A1_CONTROLS).filter(s=>d.ftueA1.shown?.includes(s));
  a.hints=Object.fromEntries(A1_SPACES.filter(s=>Object.hasOwn(d.ftueA1.hints||{},s.id)).map(s=>[s.id,Math.max(0,Math.min(3,Number(d.ftueA1.hints?.[s.id])||0))]));a.actions={...d.ftueA1.actions};
 }else{
  const done=d.learning?.done||[],record=d.areas?.find(a=>a.areaId==='a-first'),oldAreaComplete=(record?.areaReceiverState==='ACTIVE'||record?.activationCommitted)&&d.areaPuzzles?.includes('a-first/puzzle/1'),complete=d.solved?.includes('a-first')||done.includes('receiver')||oldAreaComplete;
  a.done=complete?[...A1_STEPS]:A1_STEPS.slice(0,done.includes('thread')?3:done.includes('hidden')?2:done.includes('jump')?1:0);
  a.shown=complete?Object.keys(A1_CONTROLS):Object.keys(A1_CONTROLS).filter(k=>done.includes({move:'move',jump:'jump',light:'light',select:'thread'}[k]));
  if(d.checkpoint==='main-start'&&a.done.includes('bridge'))d.checkpoint=complete?'a-machinery':'a1-bridge-record';
 }
 if(a.done.includes('movement'))learned(l,'move','jump');if(a.done.includes('discovery'))learned(l,'light','hidden');if(a.done.includes('bridge'))learned(l,'thread');if(a.done.includes('application'))learned(l,'receiver');
 d.areaPuzzles=(d.areaPuzzles||[]).filter(id=>!id.startsWith('a-first/'));d.areaPuzzles.push(...a.done.map(s=>'a-first/ftue/'+s));
 if(a.done.length===4){const record=(d.areas||[]).find(a=>a.areaId==='a-first');if(record)record.areaReceiverState='ACTIVE';a.actions.exitSound=true}
}

return {A1_STEPS,A1_CONTROLS,A1_SPACES,inA1,a1Space,configureA1,updateA1,a1Hint,a1Notice,restoreA1};})();

// src/stages/PortalSystem.js
modules["src/stages/PortalSystem.js"]=(()=>{
const {conditionMet}=modules["src/level/PuzzleState.js"];
// Destinations and requirements belong to stage data, including future stages.
function updatePortals(level){
 for(const p of level.portals||[])p.active=conditionMet(level,p.unlock);
}
function nearbyPortal(level,player){return (level.portals||[]).find(p=>p.active&&Math.hypot(player.x-p.x,player.y-p.y)<100)}
function configurePortals(level){
 const def=level.definition;
 level.portals=def.portal?[{id:def.id+'-portal',...structuredClone(def.portal),active:false}]:[];
 for(const p of level.portals)level.checkpoints.push({id:p.id+'-record',x:p.x-90,y:p.y});
 // Close every former central shaft. Normal puzzle lifts are deliberately retained.
 const old=level.objects.find(o=>o.id==='world-spine'),lift=level.lifts.find(l=>l.id==='world-spine');
 if(old&&lift)for(const y of lift.stops)level.solids.push({id:'closed-central-'+y,x:old.x,y,w:old.w,h:28});
 level.lifts=level.lifts.filter(l=>l.id!=='world-spine');level.objects=level.objects.filter(o=>o.id!=='world-spine');
 if(def.id==='core')level.solids.push({id:'portal-arrival-deck',x:def.start.x-90,y:def.start.y,w:180,h:28});
 updatePortals(level);
}

return {updatePortals,nearbyPortal,configurePortals};})();

// src/core/PlayFeedback.js
modules["src/core/PlayFeedback.js"]=(()=>{
function shortNotice(message){
 const s=String(message);if(['거리 초과','변할 공간 부족','추출할 빛결 없음','빛결과 호환되지 않음','보관함이 비어 있음','보관함이 가득 참','선택한 대상 없음','이미 같은 빛결'].includes(s))return s;
 if(/저장.*불가|저장할 수 없/.test(s))return '저장 불가';
 if(/불가|할 수 없|이동 한계|장애물|공간 부족/.test(s))return '동작 불가';
 if(/튜토리얼 완료/.test(s))return '튜토리얼 완료 · 통로 개방';
 if(/구역.*완료|구역 복구/.test(s))return '구역 복구 완료';
 if(/퍼즐 완료/.test(s))return '퍼즐 완료';
 if(/기록의 문|저장 완료|진행 상황/.test(s))return '저장 완료';
 if(/빛 충전 완료/.test(s))return '빛 충전 완료';
 if(/동력|최종 빛 복구/.test(s))return '최종 빛 복구';
 if(/열렸|통로 개방|잠든 문/.test(s))return '통로 개방';
 if(/빛결/.test(s))return '빛결 변경';
 return s.split(' · ')[0].slice(0,36);
}
function ftueNotice(message){
 const s=String(message);if(['거리 초과','변할 공간 부족','추출할 빛결 없음','빛결과 호환되지 않음','보관함이 비어 있음','보관함이 가득 참','선택한 대상 없음','이미 같은 빛결'].includes(s))return s;
 if(/추출 완료/.test(s))return '빛결 추출 완료';if(/적용 완료/.test(s))return '빛결 적용 완료';
 if(/연결 불가|할 수 없|공간이 부족|공간이 부족|부족합니다|먼저.*선택|이미 같은|비어 있|슬롯이 찼/.test(s))return '동작 불가';
 if(/장력 실 선택/.test(s))return '장력 실 선택';
 if(/주황색 장력 실을 직접|빛의 길이 이어|가까운 파란 전도/.test(s))return '실 연결 완료';
 if(/→|먼저|고리를 선택|선택하세요|E 유지|Tab|빛결 읽기|자동으로 빛|수신기를.*활성화/.test(s))return '';
 return shortNotice(s);
}

return {shortNotice,ftueNotice};})();

// src/systems/CircuitSystem.js
modules["src/systems/CircuitSystem.js"]=(()=>{
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {regionReady,circuitProgress,areaProgress,areaSummary}=modules["src/systems/CircuitRules.js"];
const AREA_ACTIVATION_SECONDS=1.1;
function origin(l,p,a){
 const resolve=c=>{if(c.all)return c.all.map(resolve).find(Boolean);if(c.device)return resolve(l.devices.find(d=>d.id===c.device)?.when||{});for(const key of ['object','receiver','gate','seed','shadow','switch'])if(c[key]){const list={object:'objects',receiver:'receivers',gate:'gates',seed:'seeds',shadow:'shadows',switch:'switches'}[key],v=l[list].find(v=>v.id===c[key]);if(v)return {x:v.x+(v.w||0)/2,y:v.y+(v.h||0)/2}}if(c.fact==='garden-machine-used')return {x:8850,y:4770};return null};
 return resolve(p?.condition||{})||{x:l.puzzles.find(p=>p.id===a.areaId).goal.x,y:l.puzzles.find(p=>p.id===a.areaId).goal.y-32};
}
function observePuzzleFacts(l,p){
 if(!l.world)return;
 if(!l.cleanStage1&&Math.abs(p.x-7030)<220&&p.y>4900&&!l.learning.facts.centralPower){l.learning.facts.centralPower=true;l.circuitNotice='폐허와 정원의 최종 수신기를 모두 활성화하세요'}
 const lift=l.lifts.find(x=>x.id==='garden-machine'),o=l.objects.find(o=>o.id===lift?.object);
 if(o&&p.grounded&&p.y<=4801&&p.y>=4790&&p.x>=8690&&p.x<9050&&o.y<=4801&&conditionMet(l,{device:'garden-clutch'}))l.puzzleFacts['garden-machine-used']=true;
 const receiver=l.receivers.find(r=>r.areaId&&Math.hypot(p.x-r.x,p.y-r.y)<250);
 if(receiver&&!l.learning.facts.autoAreaReceiver){l.learning.facts.autoAreaReceiver=true;l.circuitNotice='이 구역의 퍼즐을 모두 해결하면 수신기에 자동으로 빛이 공급됩니다'}
 const final=l.receivers.find(r=>r.finalPower&&Math.hypot(p.x-r.x,p.y-r.y)<300);
 if(final&&!l.learning.facts.finalReceiver){l.learning.facts.finalReceiver=true;l.circuitNotice='각 구역의 퍼즐을 모두 해결하면 보라색 최종 수신기가 열립니다 · 최종 수정에는 직접 빛을 비추세요'}
}
function advanceAreaEffects(l,dt){
 if(!l.world||!l.areas)return;
 l.areaInjections=(l.areaInjections||[]).filter(e=>(e.life-=dt)>0);
 l.circuitTransfers=(l.circuitTransfers||[]).filter(t=>(t.life-=dt)>0);
 for(const a of l.areas.filter(a=>a.areaReceiverState==='ACTIVATING')){
  a.activationRemaining=Math.max(0,a.activationRemaining-dt);const r=l.receivers.find(r=>r.id===a.areaReceiverId);r.visualCharge=1-a.activationRemaining/AREA_ACTIVATION_SECONDS;
  if(a.activationRemaining>0)continue;
  a.areaReceiverState=r.circuitState='ACTIVE';r.pop=1.4;const final=l.receivers.find(r=>r.finalPower===(l.stageMode?l.definition.finalPower:{a:'ruins',b:'garden',c:'core'}[a.regionId])),count=circuitProgress(l,a.regionId);
  l.circuitTransfers.push({x:r.x,y:r.y,tx:final.x,ty:final.y,life:2.2});l.circuitNotice=a.label+' 구역 복구 완료! · 지역 최종 수신기 '+count.active+'/'+count.total;
 }
}
function updateCircuits(l,dt=0,{silent=false}={}){
 if(!l.world||!l.areas)return;
 advanceAreaEffects(l,dt);
 const last=new Map();
 for(const p of l.areaPuzzles)if(!p.completed&&conditionMet(l,p.condition)){p.completed=true;last.set(p.areaId,p);if(!silent)l.circuitNotice='퍼즐 완료! · 다음 구역이 열렸습니다. · '+areaSummary(l,p.areaId)}
 for(const a of l.areas){
  const progress=areaProgress(l,a.areaId),r=l.receivers.find(r=>r.id===a.areaReceiverId);
  if(!progress.valid){const error='Invalid required puzzle registry: '+a.areaId;if(!l.areaErrors.includes(error)){l.areaErrors.push(error);console.error(error)}}
  a.completedPuzzleIds=a.requiredPuzzleIds.filter(id=>l.areaPuzzles.find(p=>p.puzzleId===id)?.completed);
  r.blockedReason=a.label+' · 완료한 퍼즐 '+progress.completed+'/'+progress.total;
  if(!progress.ready){a.activationCommitted=false;a.activationRemaining=0;a.areaReceiverState=r.circuitState='LOCKED';r.lit=r.active=false;r.charge=r.visualCharge=0;continue}
  const committed=!!a.activationCommitted;
  // Commit authority immediately; the following animation cannot hold up or lose progress.
  a.activationCommitted=true;r.lit=r.active=true;r.charge=1;
  if(silent){a.activationRemaining=0;a.areaReceiverState=r.circuitState='ACTIVE';r.visualCharge=1;continue}
  if(!committed){a.activationRemaining=AREA_ACTIVATION_SECONDS;a.areaReceiverState=r.circuitState='ACTIVATING';r.visualCharge=0;const from=origin(l,last.get(a.areaId),a);l.areaInjections.push({...from,tx:r.x,ty:r.y,areaId:a.areaId,life:AREA_ACTIVATION_SECONDS,duration:AREA_ACTIVATION_SECONDS});l.circuitNotice='['+a.label+' 구역 완료] 모든 퍼즐을 해결했습니다! · 구역 수신기에 빛이 자동으로 공급됩니다'}
 }
 l.focusQueue=l.focusQueue.filter(q=>!q.id.startsWith('area:ready:'));
 for(const region of l.stageMode?[l.definition.region]:['a','b']){const r=l.receivers.find(r=>r.finalPower===(l.stageMode?l.definition.finalPower:{a:'ruins',b:'garden',c:'core'}[region])),ready=regionReady(l,region),old=r.progressState;
  if(!ready){r.lit=false;r.charge=0}r.active=ready&&r.lit;r.progressState=!ready?'LOCKED':r.lit?'ACTIVE':'READY';
  if(!silent&&r.progressState==='READY'){if(old==='LOCKED')l.circuitNotice='모든 구역의 빛이 모였습니다 · 보라색 최종 수신기에 우클릭으로 빛을 공급하세요'}
 }
}

return {AREA_ACTIVATION_SECONDS,observePuzzleFacts,advanceAreaEffects,updateCircuits};})();

// src/stages/StageData.js
modules["src/stages/StageData.js"]=(()=>{
// The complete game contains only Stage 1.
const STAGES=[
  {
    "id": "ruins",
    "order": 1,
    "region": "a",
    "name": "달빛의 폐허",
    "difficulty": "쉬움",
    "requires": [],
    "next": null,
    "start": {
      "x": 450,
      "y": 5400
    },
    "checkpoint": "main-start",
    "bounds": {
      "x": 0,
      "y": 4000,
      "w": 16900,
      "h": 1700
    },
    "finalReceiver": "ruins-final",
    "finalPower": "ruins",
    "areas": [
      "a-first",
      "a-machinery",
      "a-transfer",
      "a:2",
      "a:5",
      "a:6"
    ],
    "lessons": [
      "move",
      "jump",
      "light",
      "hidden",
      "thread",
      "receiver",
      "checkpoint",
      "push",
      "force-connect",
      "force-select",
      "force-move",
      "ordinary",
      "special",
      "concept",
      "cut",
      "storage",
      "paste",
      "giant"
    ],
    "background": "moon-ruins",
    "audio": "ambient",
    "intro": "빛과 실의 첫 여행 · 기본 조작과 크기를 배웁니다.",
    "puzzleIds": [
      "a-first",
      "a-machinery",
      "a-transfer",
      "a:2",
      "a:5",
      "a:6"
    ],
    "checkpoints": [
      "main-start",
      "a1-discovery-record",
      "a1-bridge-record",
      "a-machinery",
      "a2-direct-record",
      "ftue-a3",
      "a3-upper-record",
      "a3-exit-record",
      "ftue-a4",
      "a4-far-record",
      "ftue-a5",
      "a5-upper-record",
      "a5-far-record",
      "ftue-a6",
      "a6-upper-record",
      "a6-ferry-record",
      "a6-far-record",
      "ruins-final-record"
    ],
    "completeWhen": {
      "receiver": "ruins-final"
    }
  }
];
function stageDefinition(id){const d=STAGES.find(s=>s.id===id);if(!d)throw Error('Unknown stage: '+id);return d}
function stageUnlocked(def,completed){return def.requires.every(id=>completed.includes(id))}

return {STAGES,stageDefinition,stageUnlocked};})();

// src/stages/StageManager.js
modules["src/stages/StageManager.js"]=(()=>{
const {STAGES,stageUnlocked}=modules["src/stages/StageData.js"];
const {updateCircuits}=modules["src/systems/CircuitSystem.js"];
const {regionReady}=modules["src/systems/CircuitRules.js"];
const CAMPAIGN_KEY='lighknot-save-v3.8';
class StageManager{
 constructor(save,definitions=STAGES){this.save=save;this.definitions=definitions;this.progress=this.read()||this.migrate()||this.empty();}
 empty(){return {version:16,currentStage:this.definitions[0].id,completed:[],tutorialDone:[],stages:{}}}
 migrate(){
  const old=this.save.read();if(!old)return null;const p=this.empty();p.tutorialDone=old.world.learning?.done||[];
  const legacy=this.save.restore({...old,stageId:null}),ruinsPreviouslyCompleted=!!legacy.power?.ruins;
  for(const def of this.definitions){if(!STAGES.some(d=>d.id===def.id))continue;
   const l=this.save.restore({...old,stageId:def.id,stageCompletions:p.completed,tutorialDone:p.tutorialDone},def.id);
   updateCircuits(l,0,{silent:true});const final=l.receivers.find(r=>r.id===def.finalReceiver);
   l.completed=l.ending=regionReady(l,def.region)&&final.lit;const completedBeforeRebuild=def.id==='ruins'&&ruinsPreviouslyCompleted;if(l.completed||completedBeforeRebuild)p.completed.push(def.id);
   p.stages[def.id]={version:15,stageId:def.id,...(completedBeforeRebuild?{completedBeforeRebuild:true}:{}),world:this.save.snapshot(l,null)};
  }
  p.currentStage='ruins';
  try{this.save.storage.setItem(CAMPAIGN_KEY,JSON.stringify(p))}catch{}return p;
 }
 read(){try{const p=JSON.parse(this.save.storage?.getItem(CAMPAIGN_KEY)||'null');if(p?.version!==16||!p.stages||!Array.isArray(p.completed))return null;const valid=this.definitions.map(s=>s.id);p.completed=[...new Set(p.completed)].filter(id=>valid.includes(id)&&(p.stages[id]?.world?.ending||p.stages[id]?.completedBeforeRebuild));p.stages=Object.fromEntries(Object.entries(p.stages).filter(([id])=>valid.includes(id)));p.tutorialDone=(Array.isArray(p.tutorialDone)?p.tutorialDone:[]).filter(id=>this.definitions.some(d=>d.lessons.includes(id)));if(!valid.includes(p.currentStage))p.currentStage=valid[0];return p}catch{return null}}
 available(id){const d=this.definitions.find(s=>s.id===id);return !!d&&stageUnlocked(d,this.progress.completed)}
 hasSave(){return Object.keys(this.progress.stages).length>0}
 load(id){if(!this.available(id))throw Error('잠긴 스테이지입니다');const data=this.progress.stages[id]||{version:15,world:null};return {...structuredClone(data),stageId:id,stageCompletions:[...this.progress.completed],tutorialDone:[...this.progress.tutorialDone]}}
 write(level,player){
  if(!this.definitions.some(d=>d.id===level.stageKey))return false;
  const p=this.progress;p.currentStage=level.stageKey;p.stages[level.stageKey]={...(p.completed.includes(level.stageKey)&&!level.ending?{completedBeforeRebuild:true}:{}),version:15,stageId:level.stageKey,world:this.save.snapshot(level,player)};
  p.tutorialDone=[...new Set([...p.tutorialDone,...level.learning.done])];
  if(level.completed&&!p.completed.includes(level.stageKey))p.completed.push(level.stageKey);
  level.stageCompletions=[...p.completed];try{this.save.storage?.setItem(CAMPAIGN_KEY,JSON.stringify(p));return !!this.save.storage}catch{this.save.available=false;return false}
 }
 newGame(){this.progress=this.empty()}
 summary(id){const d=this.definitions.find(s=>s.id===id),w=this.progress.stages[id]?.world;return {definition:d,unlocked:this.available(id),completed:this.progress.completed.includes(id),solved:w?.solved?.length||0,total:d.puzzleIds?.length||d.areas.length,checkpoint:w?.checkpoint}}
}

return {CAMPAIGN_KEY,StageManager};})();

// src/systems/PowerSystem.js
modules["src/systems/PowerSystem.js"]=(()=>{
const {regionReady}=modules["src/systems/CircuitRules.js"];
// Receiver truth is authoritative. Saved summary flags and old region events never unlock a lift.
const POWER_RECEIVERS={ruins:'ruins-final',garden:'garden-receiver'};
function powerStatus(l){
 if(l.stageMode){const ruins=l.stageCompletions.includes('ruins')||(l.stageKey==='ruins'&&regionReady(l,'a')&&!!l.receivers.find(r=>r.id==='ruins-final')?.lit),garden=l.stageCompletions.includes('garden')||(l.stageKey==='garden'&&regionReady(l,'b')&&!!l.receivers.find(r=>r.id==='garden-receiver')?.lit);return {ruins,garden,count:Number(ruins)+Number(garden),unlocked:ruins&&garden,state:'POWER_'+(Number(ruins)+Number(garden))+'_OF_2'}}
 const ruins=regionReady(l,'a')&&!!l.receivers.find(r=>r.id===POWER_RECEIVERS.ruins)?.lit,garden=regionReady(l,'b')&&!!l.receivers.find(r=>r.id===POWER_RECEIVERS.garden)?.lit,count=Number(ruins)+Number(garden);
 return {ruins,garden,count,unlocked:ruins&&garden,state:'POWER_'+count+'_OF_2'};
}
function powerMessage(l){const p=powerStatus(l);return p.unlocked?'중앙 승강기 활성화 완료! · 동력 2/2 · E로 빛의 중심부에 오르세요':p.count===0?'중앙 승강기 동력 0/2 · 폐허와 정원의 최종 수신기를 복구하세요':'중앙 승강기 동력 1/2 · '+(p.ruins?'잠든 정원':'달빛의 폐허')+' 동력이 필요합니다';}
function powerCheckpoint(l,id){
 if(l.stageMode)return l.checkpoints.find(c=>c.id===id)||l.checkpoints.find(c=>c.id===l.definition.checkpoint)||l.start;
 const requested=l.checkpoints.find(c=>c.id===id);if(requested&&(powerStatus(l).unlocked||requested.y>=3000))return requested;
 const candidates=[...(l.learning?.activatedCheckpoints||[])].reverse().map(id=>l.checkpoints.find(c=>c.id===id)).filter(c=>c&&c.y>=3000);
 return candidates[0]||l.checkpoints.find(c=>c.id===(l.abilities?.edit?'a-workshop':'main-start'))||l.start;
}
function updatePower(l,dt=0,{silent=false}={}){
 if(l.stageMode){
  const p=powerStatus(l);l.power=p;l.RUINS_POWER=p.ruins;l.GARDEN_POWER=p.garden;l.CENTRAL_ELEVATOR_UNLOCKED=p.unlocked;
  const central=l.lifts.find(x=>x.id==='world-spine');if(central){central.powerState=p.state;central.reason=p.unlocked?'두 지역 복구 완료 · E 중앙 승강기':'Stage 2 최종 수신기를 활성화하면 중앙 승강기가 열립니다';central.driveRotation=(central.driveRotation||0)+(p.unlocked?dt*2:0)}
  const r=l.receivers.find(r=>r.id===l.definition.finalReceiver),id='power:'+l.definition.finalPower;
  if(!silent&&r?.lit&&!l.focusSeen.includes(id)&&!l.focusQueue.some(q=>q.id===id))l.focusQueue.push({id,x:r.x,y:r.y,result:{x:r.x,y:r.y},zoom:1.04,message:l.definition.name+' · 최종 빛 복구 완료'});
  return;
 }
 if(!l.world||!l.receivers.some(r=>r.id===POWER_RECEIVERS.ruins))return;
 const wasReady=l.power?.unlocked,p=powerStatus(l);l.power=p;l.RUINS_POWER=p.ruins;l.GARDEN_POWER=p.garden;l.CENTRAL_ELEVATOR_UNLOCKED=p.unlocked;
 l.powerReported??=[];l.powerTransfers=(l.powerTransfers||[]).filter(e=>(e.life-=dt)>0);
 const central=l.lifts.find(x=>x.id==='world-spine');central.powerState=p.state;central.reason=powerMessage(l);
 central.startup=Math.max(0,(central.startup||0)-dt);if(!silent&&!wasReady&&p.unlocked)central.startup=1.2;
 if(p.unlocked&&(central.startup>0||central.state==='MOVING'))central.driveRotation=(central.driveRotation||0)+dt*2;
 const seal=l.gates.find(g=>g.id==='central-access-seal');seal.open=p.unlocked;
 // Cancel stale or tampered targets, including the upper dock in v2.9 saves.
 if(!p.unlocked)for(const id of ['world-spine','shortcut-bc']){const lift=l.lifts.find(x=>x.id===id),o=l.objects.find(o=>o.id===lift.object);lift.target=lift.stops[0];lift.unlocked=false;lift.state='UNPOWERED';o.y=lift.stops[0]}
 if(silent)return;
 for(const region of ['ruins','garden']){
  if(!p[region])continue;
  const receiver=l.receivers.find(r=>r.id===POWER_RECEIVERS[region]),message=(region==='ruins'?'달빛의 폐허':'잠든 정원')+' 동력 복구 완료 · 중앙 승강기 동력 '+p.count+'/2';
  if(!l.powerReported.includes(region)){l.powerReported.push(region);l.powerNotice=message+(p.unlocked?' · 중앙 승강기 활성화 완료!':'');l.powerTransfers.push({x:receiver.x,y:receiver.y,tx:central.x+(region==='ruins'?-70:70),ty:central.stops[0]-95,life:2.2,region})}
  const id='power:'+region;
  if(!l.focusSeen.includes(id)&&!l.focusQueue.some(q=>q.id===id))l.focusQueue.push({id,x:receiver.x,y:receiver.y,result:{x:receiver.x,y:receiver.y},zoom:1.04,message:p.unlocked?'두 문양이 켜졌습니다 · 중앙 승강기 활성화 완료!':message+' · 남은 지역의 동력이 필요합니다'});
 }
}

return {POWER_RECEIVERS,powerStatus,powerMessage,powerCheckpoint,updatePower};})();

// src/systems/LearningSystem.js
modules["src/systems/LearningSystem.js"]=(()=>{
const {stage1Hint,stage1Zone}=modules["src/stages/Stage1Flow.js"];
const {inA1,a1Hint}=modules["src/stages/A1FTUE.js"];
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {ringPosition}=modules["src/level/LevelData.js"];
const {circuitProgress,regionalSummary,areaProgress,areaSummary}=modules["src/systems/CircuitRules.js"];
// Completion is evidence from the world, never elapsed time or dismissed text.
const LESSONS=[
 {
  "id": "move",
  "name": "01 · 이동",
  "x": 650,
  "y": 5400,
  "text": "오른쪽 입구까지 걸어가세요.",
  "keys": "A / D",
  "hints": [
   "정령이 설 수 있는 바닥이 이어집니다.",
   "누르고 있는 방향으로 이동합니다.",
   "A 또는 D를 눌러 실제로 걸어보세요."
  ]
 },
 {
  "id": "jump",
  "name": "02 · 점프",
  "x": 1050,
  "y": 5370,
  "text": "낮은 돌 발판 위로 점프해 착지하세요.",
  "keys": "Space",
  "hints": [
   "앞에 낮은 돌 발판이 있습니다.",
   "공중에서도 좌우 이동할 수 있습니다.",
   "Space로 뛰고 발판 위에서 이동키를 놓아 착지하세요."
  ]
 },
 {
  "id": "light",
  "name": "03 · 빛 조사",
  "x": 1540,
  "y": 5400,
  "text": "건너편 반짝임을 조준하고 빛을 비추세요.",
  "keys": "마우스 조준 · 우클릭 유지",
  "hints": [
   "끊어진 길 건너편에 작은 반짝임이 있습니다.",
   "집중 조명은 마우스 방향을 향합니다.",
   "건너편 반짝임을 조준하고 우클릭을 유지하세요."
  ]
 },
 {
  "id": "hidden",
  "name": "04 · 숨은 고리",
  "x": 1540,
  "y": 5400,
  "text": "반짝임에 빛을 조금 더 비춰 숨은 고리를 발견하세요.",
  "keys": "우클릭 유지"
 },
 {
  "id": "thread",
  "name": "05 · 실 다리",
  "x": 1540,
  "y": 5400,
  "text": "첫 고리와 건너편 고리를 차례로 클릭하고 길을 건너세요.",
  "keys": "좌클릭 → 좌클릭 · A / D"
 },
 {
  "id": "receiver",
  "name": "06 · 푸른 수정",
  "x": 2300,
  "y": 5400,
  "text": "수정에 빛을 비추고 열린 문을 통과하세요.",
  "keys": "우클릭 유지"
 },
 {
  "id": "checkpoint",
  "name": "07 · 기록의 문",
  "x": 2700,
  "y": 5400,
  "text": "석조 아치 안으로 걸어가 진행을 기록하세요.",
  "keys": "A / D · 접근"
 },
 {
  "id": "push",
  "name": "08 · 직접 밀기",
  "x": 3000,
  "y": 5400,
  "text": "상자를 오른쪽 바닥 표식까지 밀어 통로를 여세요.",
  "keys": "상자 왼쪽에서 E + D"
 },
 {
  "id": "mechanical",
  "name": "09 · 기계식 문",
  "x": 3550,
  "y": 5400,
  "text": "주황 고리와 청동 도르래로 문을 여세요.",
  "keys": "고리 연결 · E"
 },
 {
  "id": "force-connect",
  "name": "10 · 장력 연결",
  "x": 3550,
  "y": 5400,
  "text": "주황 고정 고리 → 도르래 → 문 고리를 연결하세요.",
  "keys": "주황 고리 좌클릭 3곳",
  "hints": [
   "주황 고리는 힘을 전달합니다.",
   "청동 도르래의 주황 테두리는 장력 연결점입니다.",
   "고정 고리 → 청동 도르래 → 문 고리를 차례로 클릭하세요."
  ]
 },
 {
  "id": "force-select",
  "name": "11 · 실 선택",
  "x": 3550,
  "y": 5400,
  "text": "완성된 주황 실의 중간을 직접 클릭하세요. 연결만으로 당겨지지 않습니다.",
  "keys": "주황 실 좌클릭",
  "hints": [
   "고리가 아닌 실의 중간을 보세요.",
   "선택하면 살구색으로 밝아지고 굵어집니다.",
   "주황 실 중간을 좌클릭하세요."
  ]
 },
 {
  "id": "force-move",
  "name": "12 · 장력 전달",
  "x": 3550,
  "y": 5400,
  "text": "선택한 장력 실에 E를 유지해 문을 실제로 움직이세요.",
  "keys": "실 선택 → E 유지",
  "hints": [
   "선택한 실만 E 입력을 받습니다.",
   "E를 놓으면 멈추고 선택은 유지됩니다.",
   "살구색 실을 선택한 상태에서 E를 유지해 문을 올리세요."
  ]
 },
 {
  "id": "ordinary",
  "name": "13 · 일반 도르래",
  "x": 3550,
  "y": 5400,
  "text": "고정 고리 → 청동 도르래 → 문 고리. 연결된 실을 선택하고 당기세요.",
  "keys": "고리 3곳 → 실 클릭 → E 유지"
 },
 {
  "id": "special",
  "name": "14 · 특수 도르래",
  "x": 4050,
  "y": 5400,
  "text": "수정에 빛을 공급한 뒤 주황 실을 선택해 문을 올리세요.",
  "keys": "수정에 우클릭 → 실 선택 → E"
 },
 {
  "id": "concept",
  "x": 4510,
  "y": 5400,
  "name": "15 · 빛결 이해",
  "text": "빛결은 크기나 속도 같은 사물의 특성입니다. 큰 상자를 살펴보세요.",
  "keys": "GIANT 물체 좌클릭",
  "hints": [
   "보랏빛 GIANT 표시가 있는 상자를 보세요.",
   "크기는 옮겨 쓸 수 있는 특성입니다.",
   "큰 상자를 좌클릭해 선택하세요."
  ]
 },
 {
  "id": "cut",
  "name": "16 · GIANT 추출",
  "x": 4510,
  "y": 5400,
  "text": "큰 상자의 크기를 추출하세요.",
  "keys": "큰 상자 좌클릭 → C"
 },
 {
  "id": "storage",
  "x": 4770,
  "y": 5400,
  "name": "17 · 보관함 확인",
  "text": "추출한 GIANT가 보관함에 있습니다. 두 슬롯을 바꿔 확인하세요.",
  "keys": "Tab으로 슬롯 전환 → GIANT 슬롯으로 돌아오기",
  "hints": [
   "왼쪽 위에 두 칸 보관함이 있습니다.",
   "강조된 칸이 현재 활성 슬롯입니다.",
   "Tab을 두 번 눌러 GIANT가 든 슬롯으로 돌아오세요."
  ]
 },
 {
  "id": "paste",
  "x": 4990,
  "y": 5400,
  "name": "18 · 크기 적용",
  "text": "작은 상자에 보관한 GIANT를 적용하세요.",
  "keys": "작은 상자 좌클릭 → C",
  "hints": [
   "바닥 표식 옆 작은 상자를 보세요.",
   "활성 슬롯에 있는 빛결을 다른 물체에 적용할 수 있습니다.",
   "GIANT 슬롯을 선택하고 작은 상자 좌클릭 → C을 누르세요."
  ]
 },
 {
  "id": "giant",
  "name": "19 · GIANT 적용",
  "x": 4990,
  "y": 5400,
  "text": "커진 발판으로 위층에 오른 뒤 크기를 회수해 빛길을 여세요.",
  "keys": "실 클릭 → E · Space · 위층에서 상자 선택 → C"
 },
 {
  "id": "seed",
  "name": "20 · 빛의 씨앗",
  "x": 7210,
  "y": 5150,
  "text": "식물 모양 씨앗에 빛을 주세요. 자란 가지가 실제 길이 됩니다.",
  "keys": "우클릭 유지"
 },
 {
  "id": "shadow",
  "name": "21 · 그림자",
  "x": 7640,
  "y": 5150,
  "text": "근처 큰 상자의 크기를 작은 판에 옮겨 고정 광원의 그림자를 문양에 드리우세요.",
  "keys": "C · Tab"
 },
 {
  "id": "reflection",
  "name": "22 · 반사광",
  "x": 7940,
  "y": 5150,
  "text": "거울을 바닥 표식으로 당긴 뒤 거울을 비춰 위쪽 씨앗에 반사광을 보내세요.",
  "keys": "고리 연결 · E · 우클릭"
 },
 {
  "id": "speed",
  "name": "23 · SPEED",
  "x": 8250,
  "y": 5150,
  "text": "빠른 바퀴에서 흐름을 추출해 전원 구동축에 잇고 승강기를 사용하세요.",
  "keys": "C · 1 · E"
 },
 {
  "id": "combined",
  "name": "24 · 스스로 엮는 빛",
  "x": 7040,
  "y": 820,
  "text": "관측실의 그림자·기계·빛 연결망을 복구하세요. 막히면 관찰 힌트를 요청할 수 있어요.",
  "keys": "H 힌트 · M 지도"
 }
];
const HINTS={
 hidden:['건너편 반짝임이 빛에 반응합니다.','숨은 고리는 빛을 받으면 모습을 드러냅니다.','반짝임에 우클릭을 유지해 발견 게이지를 채우세요.'],
 thread:['두 금빛 고리 사이에 끊어진 길이 있습니다.','같은 역할의 고리를 연결하면 실 다리가 됩니다.','입구 고리와 건너편 고리를 차례로 클릭하고 완성된 다리를 건너세요.'],
 receiver:['푸른 수정에서 문까지 이어진 연결선을 보세요.','푸른 수정은 빛을 받으면 충전 상태가 유지됩니다.','수정을 조준해 우클릭을 유지하고, 문이 열린 뒤 통과하세요.'],
 mechanical:['이 문에는 수정 대신 청동 기어가 달려 있습니다.','청동 문은 기계적인 장력으로 움직입니다.','고정 고리 → 청동 도르래 → 문 고리를 연결한 뒤 주황 실을 클릭하고 E를 유지하세요.'],
 ordinary:['고정점, 도르래와 문에 달린 고리가 한 경로를 이룹니다.','도르래를 거친 실은 당기는 방향을 바꿉니다.','고정 고리 → 도르래 → 문 고리를 클릭한 뒤 주황 실의 중간을 다시 클릭하고 E로 장력을 주세요.'],
 push:['상자가 수정으로 향하는 빛길을 가립니다.','가벼운 상자는 옆에서 직접 밀 수 있습니다.','Esc로 장력 선택을 취소하고 상자 옆에서 E + D로 오른쪽에 밀어두세요.'],
 special:['청록 도르래에는 수정 수신기와 문 고리가 연결돼 있습니다.','빛 충전은 전원을 켜고, 장력이 실제로 문을 움직입니다.','상자를 치워 수정을 우클릭으로 충전한 뒤 고정점 → 도르래 → 문을 잇고 주황 실을 클릭한 뒤 E로 당기세요.'],
 checkpoint:['작은 석조 아치 안에 기록 문양이 보입니다.','기록의 문은 접근하면 자동 저장하고 부활 위치를 정합니다.','아치 가까이 바닥에 서세요. 구역을 벗어났다가 돌아오면 다시 저장합니다.'],
 cut:['좁은 길을 큰 상자가 막고 있습니다.','크기의 빛결을 추출하면 상자의 크기와 무게가 줄어듭니다.','큰 상자를 클릭하고 빈 슬롯을 선택해 C를 누르세요.'],
 giant:['낮은 상자, 바닥 표식, 높은 통로의 위치를 비교하세요.','크기뿐 아니라 발판 위치가 점프 경로를 바꿉니다.','상자에 GIANT를 적용하고 실로 표식까지 당겨 올라가세요. 위층에 선 뒤 C로 크기를 회수해 광선을 통과시키세요.'],
 seed:['식물 모양의 작은 씨앗 앞에서 수로가 끊깁니다.','빛을 기억한 씨앗은 자라서 길을 만듭니다.','씨앗에 우클릭을 유지하고 가지가 자란 뒤 건너세요.'],
 shadow:['고정 광원, 작은 판과 벽의 각인을 함께 보세요.','문양은 실제 광선이 지정된 판에 가려졌을 때 반응합니다.','근처 큰 상자에서 GIANT를 추출해 작은 판에 적용하고 그림자가 각인에 닿는지 확인하세요.'],
 reflection:['거울의 바닥 표식과 머리 위 씨앗의 수직 위치를 보세요.','반사광은 거울의 실제 위치와 빛의 방향을 따릅니다.','고정점과 거울 고리를 연결해 E로 왼쪽 표식까지 당긴 뒤 거울 중심을 우클릭으로 비추세요.'],
 speed:['빠른 공급 바퀴, 느린 전원 축과 승강기의 연결선을 비교하세요.','전원 구동축은 속도 0.40 이상에서 승강기를 활성화합니다.','공급 바퀴의 SPEED를 C로 추출해 전원 축에 1로 적용하세요. READY가 된 승강기는 E로 이용하세요.']
};
function learning(l){return l.learning??={done:[],facts:{},hints:{},knownCheckpoints:[],activatedCheckpoints:[],knownReceivers:[]}}
function learnFact(l,key){if(l.world)learning(l).facts[key]=true}
function recordCheckpoint(l,p,selected=null){
 const cp=selected||l.checkpoints.find(c=>Math.abs(c.x-p.x)<64&&Math.abs(c.y-p.y)<35);
 if(!cp||!p.grounded)return null;
 const u=learning(l);l.checkpoint=cp.id;l.lastSafe={x:cp.x,y:cp.y};u.autoCheckpoint=true;
 if(!u.activatedCheckpoints.includes(cp.id))u.activatedCheckpoints.push(cp.id);if(!l.tutorialVersion||cp.tutorialLesson)u.facts.checkpoint=true;
 if(u.facts.checkpoint&&!u.done.includes('checkpoint')){u.done.push('checkpoint');u.success={id:'checkpoint',life:2}}return cp;
}
function updateLearning(l,p,input,dt){
 if(!l.world)return;
 const u=learning(l),o=id=>l.objects.find(o=>o.id===id),ring=id=>l.rings.find(r=>r.id===id),seed=id=>l.seeds.find(s=>s.id===id);
 if(Number.isFinite(u.lastX)&&(input.held('KeyA')||input.held('KeyD')||input.held('ArrowLeft')||input.held('ArrowRight')))u.walked=(u.walked||0)+Math.abs(p.x-u.lastX);u.lastX=p.x;
 if(!p.grounded&&p.vy<0)u.jumped=true;
 if(u.jumped&&p.grounded&&Math.abs(p.y-5370)<2&&p.x>=1020&&p.x<=1080)u.facts.jump=true;
 for(const cp of l.checkpoints)if(Math.hypot(p.x-cp.x,p.y-cp.y)<180&&!u.knownCheckpoints.includes(cp.id))u.knownCheckpoints.push(cp.id);
 u.knownReceivers??=[];for(const r of l.receivers)if(Math.hypot(p.x-r.x,p.y-r.y)<450&&!u.knownReceivers.includes(r.id))u.knownReceivers.push(r.id);
 const evidence={concept:u.facts.propertyInspected,storage:(l.ftue||u.facts.slotChanged)&&l.inventory[l.activeSlot]==='GIANT',paste:o('size-step')?.properties.includes('GIANT'),'force-connect':u.facts.tensionConnected,'force-select':u.facts.tensionSelected,'force-move':u.facts.tensionMoved,move:u.walked>=35,jump:u.facts.jump,light:u.facts.light,hidden:ring('first-out')?.revealed,
  thread:conditionMet(l,{thread:['first-in','first-out']})&&p.x>2060,
  receiver:l.receivers.find(r=>r.id==='intro-eye')?.lit&&p.x>2540,
  mechanical:o('bronze-shutter')?.y<4970&&p.x>3760,ordinary:o('bronze-shutter')?.y<4970,
  special:ring('crystal-shutter-pulley')?.powered&&o('crystal-shutter')?.y<4970,
  push:l.stats.pushSeconds>.1&&o('light-crate')?.x>=3190,checkpoint:u.facts.checkpoint,
  cut:u.facts.giantCut,giant:u.facts.giantPaste&&conditionMet(l,{gate:'garden-seal'}),
  seed:seed('path-seed')?.growth>=.98&&p.x>7640,shadow:l.shadows.find(s=>s.id==='garden-mark')?.active,
  reflection:seed('reflection-seed')?.awake&&o('seed-mirror')?.x<=8025,
  speed:u.facts.speedCut&&u.facts.speedPaste&&conditionMet(l,{device:'garden-clutch'})&&p.y<=4801&&p.x>=8690,
  combined:conditionMet(l,{device:'final-network'})};
 for(const lesson of LESSONS)if(evidence[lesson.id]&&!u.done.includes(lesson.id)){u.done.push(lesson.id);u.success={id:lesson.id,life:2};}
 if(u.success&&(u.success.life-=dt)<=0)u.success=null;
 for(const puzzle of l.puzzles)puzzle.status=puzzle.solved?'COMPLETED':l.discovered.includes(puzzle.id)?l.threads.some(t=>t.ids.some(id=>l.rings.find(r=>r.id===id)?.puzzleId===puzzle.id))?'IN_PROGRESS':'DISCOVERED':'NOT_STARTED';
}
function activeLesson(l,p){const u=learning(l);return LESSONS.find(s=>(!l.lessonIds||l.lessonIds.includes(s.id))&&s.id!=='mechanical'&&!u.done.includes(s.id)&&Math.hypot(p.x-s.x,p.y-s.y)<(s.id==='combined'?1800:650))||null}
function lessonStatus(l,p,id){const u=learning(l);if(u.success?.id===id)return 'SUCCESS';if(u.done.includes(id))return 'COMPLETED';const a=activeLesson(l,p);return a?.id===id?'ACTIVE':Math.hypot(p.x-LESSONS.find(s=>s.id===id).x,p.y-LESSONS.find(s=>s.id===id).y)<650?'AVAILABLE':'IDLE'}
function requestHint(l,p){
 if(l.ftue&&stage1Zone(l,p)>1)return stage1Hint(l,p);
 if(inA1(l,p))return a1Hint(l,p);
 const s=activeLesson(l,p),u=learning(l);if(!s){const region=l.currentRegion,progress=circuitProgress(l,region),missing=progress.missing.filter(q=>l.discovered.includes(q.areaId)),n=Math.min(2,u.hints['circuits:'+region]||0);u.hints['circuits:'+region]=n+1;return '힌트 '+(n+1)+'/3 · '+(progress.ready?'모든 회로가 복구되었습니다. 지역 최종 수정에 직접 빛을 비추세요.':missing.length?[missing[0].name+'의 남은 퍼즐과 하늘색 수신기를 관찰하세요.','모든 필수 퍼즐을 해결하면 구역 수신기는 자동 활성화됩니다. 최종 수정은 직접 빛을 공급합니다.','구역의 미완료 퍼즐을 해결하세요. 구역 수정에는 추가 클릭이나 빛 조사가 필요 없습니다.'][n]:'M 지도에서 아직 탐험하지 않은 연결 통로를 확인하세요.')}
 const hints=s.hints||HINTS[s.id]||['관측실의 그림자 판, 두 구동 방식, 파란 전도 경로를 관찰하세요.','판의 위치와 크기, 구동축의 속도, 반사된 빛의 경로를 따로 확인하세요.','근처 GIANT로 이동한 판의 그림자를 만들고, SPEED를 전원 축에 옮긴 뒤 거울에서 파란 고리로 빛을 전달하세요.'];
 const n=Math.min(2,u.hints[s.id]||0);u.hints[s.id]=n+1;return '힌트 '+(n+1)+'/3 · '+hints[n];
}
function contextHelp(g){
 const l=g.level,p=g.player,u=learning(l),target=g.redact.target();
 if(g.threads.selected?.kind==='tension'){const pulley=g.threads.selected.ids.map(id=>g.threads.ring(id)).find(r=>r.type==='pulley');return pulley?.pulleyKind==='light'&&!pulley.powered?'특수 도르래에 빛을 공급해야 합니다 · 실 선택 유지':pulley?.blocked?'이동 한계 / 장애물에 막혔습니다 · Q 해제 / Esc 선택 취소':'E 유지 · 선택한 실 당기기 / Q 실 해제 · Esc 선택 취소'}
 if(g.threads.pushRearm)return 'E를 놓은 뒤 다시 눌러 밀기를 시작하세요';
 if(p.pushBlocked)return p.pushFeedback;
 if(g.actionMode==='PUSH')return 'E + A / D · 옆의 상자 밀기 · 장력 실 선택 시 당기기 우선';
 if(g.input.held('KeyE')&&l.rings.some(r=>(r.connectionKind==='tension'||r.type==='pulley')&&Math.hypot(ringPosition(l,r).x-p.x,ringPosition(l,r).y-p.y)<260))return '먼저 주황색 장력 실을 클릭해 선택하세요';
 if(g.threads.path.length)return g.threads.path.length===1?'다음으로 강조된 고리를 클릭하세요 · Q 취소':'물체의 고리를 클릭해 장력 경로를 완성하세요';
 if(target){const prop=l.inventory[l.activeSlot];return prop?'C · 빛결 적용 · '+(g.redact.preview(p)?.label||'Tab 슬롯 변경'):target.properties.length?'C · 빛결 추출 · 보관함은 2칸입니다':'선택한 물체에는 빛결이 없습니다 · Tab으로 보관함 확인'}
 const cp=l.checkpoints.find(c=>Math.hypot(p.x-c.x,p.y-c.y)<90);if(cp)return '기록의 문에 진행 상황을 자동으로 저장합니다.';
 const lift=l.lifts.find(x=>Math.abs(p.x-x.x)<150&&x.stops.some(y=>Math.abs(p.y-y)<70));if(lift)return (lift.state||'UNPOWERED')+' · '+(lift.stateReason||lift.reason||'E 호출 / 이동');
 const receiver=l.receivers.filter(r=>Math.hypot(p.x-r.x,p.y-32-r.y)<340).sort((a,b)=>Math.hypot(p.x-a.x,p.y-32-a.y)-Math.hypot(p.x-b.x,p.y-32-b.y))[0];
 if(receiver?.mechanicalFeed&&g.input.mouse.right)return receiver.circuitState==='ACTIVE'?'빛 회로 복구 완료 · '+regionalSummary(l,l.puzzles.find(p=>p.id===receiver.puzzleId).regionId):'이 수정은 연결된 퍼즐의 출력으로 켜집니다 · 빛을 반복 조사할 필요가 없습니다';
 if(receiver?.areaId&&g.input.mouse.right)return areaSummary(l,receiver.areaId)+' · 구역 퍼즐을 모두 해결하면 자동 빛 주입 · 직접 조작 불필요';
 if(receiver&&g.input.mouse.right)return receiver.lit?'빛 충전 완료 · '+(l.rings.some(r=>r.receiver===receiver.id)?'이제 주황 실을 클릭한 뒤 E로 장력을 주세요':'연결된 장치를 확인하세요'):receiver.state==='BLOCKED'?receiver.reason||'빛길을 확인하세요':'우클릭 유지 · 수정 충전 '+Math.round((receiver.charge||0)*100)+'%';
 const door=l.objects.find(o=>o.kind==='bronze-shutter'&&o.y>o.min+35&&Math.hypot(p.x-o.x,p.y-o.y-o.h/2)<220);if(door)return '⚙ 기계식 문 · 빛으로 열리지 않습니다. 고정 고리 → 도르래 → 문 고리 → 실 클릭 → E';
 if(g.actionMode==='PUSH')return 'E + A / D · 옆의 상자 밀기';
 return null;
}

return {LESSONS,learning,learnFact,recordCheckpoint,updateLearning,activeLesson,lessonStatus,requestHint,contextHelp};})();

// src/systems/CheckpointSystem.js
modules["src/systems/CheckpointSystem.js"]=(()=>{
const {recordCheckpoint}=modules["src/systems/LearningSystem.js"];
// Runtime edge detector: leaving the wider radius rearms entry; standing never repeats.
function updateCheckpoints(l,p,dt){
 if(!l.world)return null;
 const state=l.checkpointRuntime??={inside:[],cooldown:0};state.cooldown=Math.max(0,state.cooldown-dt);
 state.inside=state.inside.filter(id=>{const c=l.checkpoints.find(c=>c.id===id);return c&&Math.abs(p.x-c.x)<100&&Math.abs(p.y-c.y)<70});
 if(!p.grounded||state.cooldown>0)return null;
 const cp=l.checkpoints.find(c=>(!c.tutorialAfter||c.tutorialAfter.every(id=>l.learning.done.includes(id)))&&!state.inside.includes(c.id)&&Math.abs(p.x-c.x)<64&&Math.abs(p.y-c.y)<35);
 if(!cp)return null;
 state.inside.push(cp.id);state.cooldown=1;const first=!l.learning.activatedCheckpoints.includes(cp.id);recordCheckpoint(l,p,cp);
 for(const sw of l.switches.filter(s=>s.checkpointId===cp.id))sw.active=true;
 return {cp,first};
}

return {updateCheckpoints};})();

// src/core/EntryGuide.js
modules["src/core/EntryGuide.js"]=(()=>{
const {stage1Zone}=modules["src/stages/Stage1Flow.js"];
const cards=[
 {title:'빛과 실',goal:'빛과 실을 이용해 길을 만들어 보세요.',keys:'A/D 이동 · Space 점프\n우클릭 유지 · 빛 조사'},
 {title:'상자·장력·도르래',goal:'실은 물체의 움직임도 전달할 수 있습니다.',keys:'E + A/D · 상자 밀기\n주황색 실 선택 후 E 유지 · 장력 작동'},
 {title:'빛결은 사물이 가진 특성입니다.',goal:'추출한 빛결을 다른 사물로 옮길 수 있습니다.',keys:'대상 좌클릭 → C · 추출/적용'},
 {title:'파란색 실은 빛을 전달합니다.',goal:'금색 실은 이동할 길을, 파란색 실은 빛의 경로를 만듭니다.',keys:'좌클릭 · 고리 연결\n우클릭 유지 · 빛 조사'}
];
function guideLearned(l,n){
 const done=id=>l.ftue.done.includes(id),f=l.learning.facts;
 return n===1?l.ftueA1.done.includes('bridge'):n===2?done('push')&&done('cable')&&done('pull'):n===3?!!f.giantCut&&!!f.giantPaste:n===4?done('conduct')&&done('combined-crossed'):false;
}
function entryGuide(g){
 const l=g.level;if(!l.ftue)return null;
 if(g.state!=='PLAYING')return null;
 const records=l.ftue.entryGuides??={};let changed=false;
 for(let n=1;n<=4;n++){
  const record=records[n]??={state:'not_started'};
  if(guideLearned(l,n)&&record.state!=='learned'){record.state='learned';changed=true}
 }
 let n=stage1Zone(l,g.player);
 // Forward entry is immediate. A small return margin avoids cards oscillating at a boundary.
 const previous=g.guideZone;
 if(previous&&n===previous-1&&g.player.x>=l.route[n-1].to-48)n=previous;
 g.guideZone=n;
 const record=records[n];
 if(record?.state==='not_started'){record.state='showing';changed=true}
 if(changed)g.persist();
 return n<=4&&record.state==='showing'&&!l.tutorialCompleted?{...cards[n-1],zone:n}:null;
}

return {guideLearned,entryGuide};})();

// src/core/Stage1Presentation.js
modules["src/core/Stage1Presentation.js"]=(()=>{
const {stage1Zone}=modules["src/stages/Stage1Flow.js"];
const {entryGuide}=modules["src/core/EntryGuide.js"];
function showGuide(g,cue){
 const panel=g.el('tutorial');panel.classList.add('ftue-compact');panel.classList.toggle('hidden',!cue);
 if(!cue)return;g.el('lesson-title').textContent=cue.title;g.el('lesson-action').textContent=cue.goal;g.el('lesson-keys').textContent=cue.keys;g.el('lesson-progress').textContent='';
}
function refreshStage1UI(g,dt){
 if(!g.level.ftue||stage1Zone(g.level,g.player)===1)return false;
 const cue=entryGuide(g);showGuide(g,g.state==='PLAYING'&&!g.mapOpen&&!g.hintMessage?cue:null);return true;
}

return {showGuide,refreshStage1UI};})();

// src/core/A1Presentation.js
modules["src/core/A1Presentation.js"]=(()=>{
const {inA1}=modules["src/stages/A1FTUE.js"];
const {showGuide}=modules["src/core/Stage1Presentation.js"];
const {entryGuide}=modules["src/core/EntryGuide.js"];
function refreshA1UI(g,dt){
 if(!inA1(g.level,g.player))return false;
 const a=g.level.ftueA1,cue=entryGuide(g);
 if(g.state!=='PLAYING'||g.mapOpen||g.hintMessage){showGuide(g,null);return true}
 // A brief extra card only at the first visible ring, never an answer or endpoint ID.
 const nearRing=g.level.rings.some(r=>r.ftueA1&&r.revealed&&Math.hypot(r.x-g.player.x,r.y-g.player.y)<260);
 if(nearRing&&!a.shown.includes('select')&&!g.threads.path.length&&!a.done.includes('bridge')){a.shown.push('select');a.cue={key:'select'};g.persist()}
 if(a.cue?.key==='select'&&(g.threads.path.length||a.done.includes('bridge')))a.cue=null;
 const ring=a.cue?.key==='select'?{title:'고리 선택',goal:'고리는 서로 연결할 수 있습니다.',keys:'좌클릭 · 고리 선택 및 연결'}:null;
 showGuide(g,ring||cue);return true;
}
function drawA1Details(r,g){
 if(!inA1(g.level,g.player))return;
 const c=r.ctx;
 for(const d of g.level.a1Decor){const ring=g.level.rings.find(r=>r.id===d.ring);if(ring.revealed||!g.level.ftueA1.done.includes(d.step))continue;
  c.save();c.translate(d.x,d.y);c.strokeStyle='#89A9B833';c.lineWidth=2;c.beginPath();c.arc(0,0,21,.2,2.9);c.moveTo(-11,14);c.lineTo(12,-15);c.stroke();c.restore();
  for(let i=0;i<4;i++)r.glow(d.x+Math.sin(g.time*.6+i*1.6)*18,d.y+12+Math.cos(g.time*.8+i)*15,2,'#A4CED8',.13);
 }
}

return {refreshA1UI,drawA1Details};})();

// src/stages/A1Layout.js
modules["src/stages/A1Layout.js"]=(()=>{
// Authored A1 geometry retained in the clean Stage 1 factory.
const A1_LAYOUT={
  "solids": [
    {
      "id": "learn-jump",
      "x": 1020,
      "y": 5370,
      "w": 60,
      "h": 30
    },
    {
      "id": "tutorial-entry-floor",
      "x": 200,
      "y": 5400,
      "w": 1390,
      "h": 40
    },
    {
      "id": "a1-practice-bank",
      "x": 1990,
      "y": 5400,
      "w": 220,
      "h": 40
    },
    {
      "id": "tutorial-return-floor",
      "x": 2520,
      "y": 5400,
      "w": 300,
      "h": 40
    },
    {
      "id": "tutorial-entrance-wall",
      "x": 180,
      "y": 5050,
      "w": 20,
      "h": 390
    }
  ],
  "rings": [
    {
      "id": "first-in",
      "x": 1560,
      "y": 5398,
      "type": "normal",
      "group": "first",
      "revealed": true,
      "enabledBy": {
        "ftueA1": "movement"
      },
      "charge": 0,
      "connectionKind": "normal",
      "ftueA1": true
    },
    {
      "id": "first-out",
      "x": 2000,
      "y": 5398,
      "type": "hidden",
      "group": "first",
      "revealed": false,
      "enabledBy": {
        "ftueA1": "movement"
      },
      "charge": 0,
      "connectionKind": "normal",
      "ftueA1": true
    },
    {
      "id": "a1-practice-in",
      "x": 2180,
      "y": 5398,
      "type": "normal",
      "group": "a1-practice",
      "revealed": true,
      "ftueA1": true,
      "enabledBy": {
        "ftueA1": "bridge"
      }
    },
    {
      "id": "a1-practice-out",
      "x": 2530,
      "y": 5398,
      "type": "hidden",
      "group": "a1-practice",
      "revealed": false,
      "charge": 0,
      "ftueA1": true,
      "enabledBy": {
        "ftueA1": "bridge"
      }
    }
  ],
  "decor": [
    {
      "kind": "glyph",
      "x": 2000,
      "y": 5364,
      "step": "movement",
      "ring": "first-out"
    },
    {
      "kind": "glyph",
      "x": 2530,
      "y": 5364,
      "step": "bridge",
      "ring": "a1-practice-out"
    }
  ]
};

return {A1_LAYOUT};})();

// src/systems/ConnectionRoles.js
modules["src/systems/ConnectionRoles.js"]=(()=>{
function ringRole(level,r){
 if(r.type==='conduct')return 'conduct';
 if(r.connectionKind)return r.connectionKind;
 return level.rings.some(a=>a.group===r.group&&(a.type==='pulley'||a.object&&a.role!=='anchor'))?'tension':'normal';
}
function assignConnectionRoles(level){
 const groups=new Set(level.rings.filter(r=>r.type==='pulley'||r.object&&r.role!=='anchor'&&r.type!=='conduct').map(r=>r.group));
 for(const r of level.rings)r.connectionKind=r.type==='conduct'?'conduct':groups.has(r.group)?'tension':'normal';
 for(const o of level.objects)if(o.base?.isPushable&&!o.fixed)o.isPushable=true;
}

return {ringRole,assignConnectionRoles};})();

// src/stages/Stage1Level.js
modules["src/stages/Stage1Level.js"]=(()=>{
const {A1_LAYOUT}=modules["src/stages/A1Layout.js"];
const {A1_STEPS,A1_SPACES}=modules["src/stages/A1FTUE.js"];
const {FTUE_AREAS,FTUE_NAMES}=modules["src/stages/Stage1Flow.js"];
const {stageDefinition}=modules["src/stages/StageData.js"];
const {configurePortals}=modules["src/stages/PortalSystem.js"];
const {assignConnectionRoles}=modules["src/systems/ConnectionRoles.js"];
const {updatePower}=modules["src/systems/PowerSystem.js"];
// This factory starts empty. No old room builder, revision overlay or archived entity is registered.
function createStage1(){
 const def=stageDefinition('ruins'),l={world:true,cleanStage1:true,stageRevision:4,version:8,stageMode:true,stageKey:'ruins',stageId:1,currentRegion:'a',name:'Lighknot',definition:structuredClone(def),width:def.bounds.w,height:5700,viewBounds:{...def.bounds},start:{...def.start},spawn:{...def.start},lastSafe:{...def.start},checkpoint:'main-start',layoutVersion:39,mainRoomObjectIds:[],tutorialMoves:{},mainRoomOffset:0,
  threads:[],connectionLimits:{},inventory:[null,null],activeSlot:0,abilities:{edit:false,speed:false},completed:false,ending:false,altarReady:false,tutorialCompleted:false,tutorialVersion:36,lessonIds:def.lessons,lightingState:'DARK',revealProgress:0,flows:{a:false},regionLight:{a:0},stageCompletions:[],discovered:[],seenPassages:[],shortcuts:[],passages:[],machineLinks:[],decorLinks:[],effects:[],focusQueue:[],focusSeen:[],powerReported:[],powerTransfers:[],areaInjections:[],circuitTransfers:[],areaErrors:[],propertyOrigins:{GIANT:'size-source'},propertySupplies:[],endX:16100,endY:4680,
  learning:{done:[],facts:{},hints:{},knownCheckpoints:[],activatedCheckpoints:[],knownReceivers:[],walked:0},puzzleFacts:{},stats:{activeSeconds:0,movingSeconds:0,interactionSeconds:0,observationSeconds:0,falls:0,pushSeconds:0,puzzleTimes:{}},ftue:{version:1,workshopVersion:4,done:[],shown:[],hints:{},used:{}},ftueA1:{version:1,done:[],shown:[],hints:{},actions:{}},a1Events:[]};
 for(const k of ['solids','objects','rings','gates','receivers','seeds','shadows','sources','switches','devices','puzzles','chapters','checkpoints','lifts','plates','signs','portalMarkers','areas','areaPuzzles'])l[k]=[];
 l.route=[{from:200,to:2820,y:5400},{from:2820,to:4440,y:5400},{from:4440,to:6040,y:5400},{from:6040,to:8280,y:5150},{from:8280,to:12000,y:5150},{from:12000,to:16600,y:4930}];
 l.regions=[{id:'a',name:def.name,theme:1,bounds:{...def.bounds},condition:{regionCircuits:'a'}}];
 const floor=(id,x,y,w,h=40)=>l.solids.push({id,x,y,w,h}),gate=(id,x,y,h,when)=>{l.gates.push({id,x,y,w:24,h,open:false,visual:'mechanical'});l.devices.push({id:id+'-drive',when,outputs:[{gate:id}],active:false,latch:true})},record=(id,x,y,after)=>l.checkpoints.push({id,x,y,region:'a',...(after?{tutorialAfter:after}:{})});
 const ring=(id,x,y,type,group,extra={})=>l.rings.push({id,x,y,type,group,revealed:type!=='hidden',charge:0,...extra});
 const box=(id,x,y,w,h,area,extra={})=>{const o={id,x,y,w,h,axis:'x',min:x-140,max:x+340,kind:'crate',weight:1,friction:1,isPushable:true,isPullable:true,properties:[],accepts:[],ring:{x:w/2,y:h/2},base:{w,h,weight:1,isPushable:true,ring:{x:w/2,y:h/2}},puzzleId:area,...extra};l.objects.push(o);return o};
 const giant=(id,x,bottom,w,h,area)=>{const o=box(id,x,bottom-h*3,w*3,h*3,area,{min:x,max:x,isPushable:false,isPullable:false,weight:9,scale:3,properties:['GIANT'],accepts:['GIANT'],base:{w,h,weight:1,isPushable:false},ring:undefined});l.propertySupplies.push({property:'GIANT',id,home:{x:o.x,y:o.y,w:o.w,h:o.h,min:o.min,max:o.max}});return o};
 const shutter=(id,x,y,min,anchor,group)=>{const o=box(id,x,y,36,260,'a-machinery',{axis:'y',min,max:y,kind:'bronze-shutter',isPushable:false,ring:{x:18,y:230},friction:.8,base:{w:36,h:260,weight:1,isPushable:false,ring:{x:18,y:230}}});ring(id+'-anchor',anchor,y+210,'normal',group);ring(id+'-pulley',x+18,min+140,'pulley',group,{pulleyKind:'ordinary',resultObject:id,state:'READY'});ring(id+'-handle',0,0,'normal',group,{object:id,requiresPulley:true});return o};
 // A1 is the previously proven four-step layout, with no surrounding legacy geometry.
 l.solids.push(...structuredClone(A1_LAYOUT.solids));l.rings.push(...structuredClone(A1_LAYOUT.rings));l.a1Decor=structuredClone(A1_LAYOUT.decor);
 floor('stage-left-boundary',0,4400,24,1300);floor('stage-right-boundary',16876,4000,24,1700);
 gate('intro-gate',2780,5050,350,{all:[{areaComplete:'a-first'},{receiver:'area:a-first'}]});l.gates[0].ftueA1=true;
 record('main-start',450,5400);record('a1-discovery-record',1320,5400,['jump']);record('a1-bridge-record',2060,5400,['thread']);record('a-machinery',2860,5400);
 // A2: pressure plate, a coupled box cable, then a separately selected hand-pulled path.
 floor('a2-floor',2820,5400,1620);
 box('light-crate',3000,5300,55,100,'a-machinery',{min:2860,max:3340});l.plates.push({id:'a2-box-plate',x:3190,y:5400,w:120,when:{ftue:'push'}});gate('a2-push-door',3420,5000,400,{ftue:'push'});
 const rope=box('a2-rope-crate',3520,5330,60,70,'a-machinery',{min:3480,max:3690});
 box('bronze-shutter',3770,5140,36,260,'a-machinery',{axis:'y',min:4870,max:5140,kind:'bronze-shutter',isPushable:false,ring:{x:18,y:230}});
 ring('a2-box-handle',0,0,'normal','a2-box-cable',{object:rope.id});ring('bronze-shutter-pulley',3470,5365,'pulley','a2-box-cable',{pulleyKind:'ordinary',resultObject:'bronze-shutter',boxCable:{input:rope.id,output:'bronze-shutter',slack:20,restLength:100,ratio:2,rest:5140}});
 shutter('crystal-shutter',4240,5140,4870,4020,'crystal-shutter');
 gate('a2-exit',4400,5000,400,{all:[{areaComplete:'a-machinery'},{receiver:'area:a-machinery'}]});record('a2-direct-record',3960,5400);
 // A3: a height problem, followed by a local GIANT counterweight application.
 floor('a3-lower',4440,5400,760);floor('a3-upper',5200,5150,840,290);floor('a3-source-shelf',4700,5210,240,24);
 giant('size-source',4760,5210,48,60,'a-transfer');box('size-step',5040,5360,60,40,'a-transfer',{min:5040,max:5040,isPushable:false,isPullable:false,accepts:['GIANT'],base:{w:60,h:40,weight:1,isPushable:false}});
 giant('a3-second-source',5480,5150,60,50,'a-transfer');box('a3-counterweight',5760,5110,40,40,'a-transfer',{min:5760,max:5760,isPushable:false,isPullable:false,accepts:['GIANT'],base:{w:40,h:40,weight:1,isPushable:false}});
 l.plates.push({id:'a3-weight-plate',x:5720,y:5150,w:120,when:{object:'a3-counterweight',axis:'weight',min:9,max:99}});
 gate('a3-balance-door',5900,4800,350,{object:'a3-counterweight',axis:'weight',min:9,max:99});l.decorLinks.push({from:{x:5780,y:5146},to:{x:5912,y:4940},when:{gate:'a3-balance-door'}});
 gate('a3-exit',6020,4800,350,{all:[{areaComplete:'a-transfer'},{receiver:'area:a-transfer'}]});record('ftue-a3',4480,5400);record('a3-upper-record',5350,5150,['paste']);record('a3-exit-record',5980,5150,['giant']);
 // A4: actual conductive delivery, then a local movable weight and a bridge.
 floor('a4-near',6040,5150,1400);floor('a4-far',7820,5150,460);
 ring('a4-light-in',6350,5050,'conduct','a4-light',{source:true});ring('a4-light-out',6780,5050,'conduct','a4-light');l.receivers.push({id:'a4-route-eye',x:6840,y:5050,r:21,charge:0,lit:false,light:'conduct'});gate('a4-route-door',7000,4800,350,{receiver:'a4-route-eye'});
 box('a4-weight',7200,5090,80,60,'a:2',{min:7140,max:7340,accepts:['GIANT']});ring('a4-weight-anchor',7360,5100,'normal','a4-weight');ring('a4-weight-handle',0,0,'normal','a4-weight',{object:'a4-weight'});
 l.plates.push({id:'a4-plate',x:7300,y:5150,w:120,when:{object:'a4-weight',axis:'x',min:7300,max:7340}});gate('a4-bridge-door',7400,4800,350,{object:'a4-weight',axis:'x',min:7300,max:7340});
 ring('a4-gap-in',7420,5148,'normal','a4-gap');ring('a4-gap-out',7860,5148,'normal','a4-gap');gate('a4-exit',8240,4800,350,{all:[{areaComplete:'a:2'},{receiver:'area:a:2'}]});record('ftue-a4',6100,5150);record('a4-far-record',8080,5150);
 // A5: inverse GIANT, box-driven rising platform, and two distinct types of thread.
 floor('a5-entry',8280,5150,1160);floor('a5-upper',9740,4930,1120,260);floor('a5-far',11260,4930,740);
 giant('a5-barrier',8600,5150,60,70,'a:5');
 box('a5-cable-box',9100,5090,60,60,'a:5',{min:8980,max:9270});
 box('a5-rising-platform',9450,5150,220,24,'a:5',{axis:'y',min:5020,max:5150,kind:'lift',isPushable:false,isPullable:false,base:{w:220,h:24,weight:1,isPushable:false}});
 ring('a5-box-handle',0,0,'normal','a5-lift-cable',{object:'a5-cable-box'});
 ring('a5-cable-pulley',9000,5120,'pulley','a5-lift-cable',{pulleyKind:'ordinary',resultObject:'a5-rising-platform',boxCable:{input:'a5-cable-box',output:'a5-rising-platform',slack:20,restLength:150,ratio:1,rest:5150}});
 ring('a5-light-in',10020,4830,'conduct','a5-light',{source:true});ring('a5-light-out',10440,4830,'conduct','a5-light');
 l.receivers.push({id:'a5-conduct-eye',x:10510,y:4830,r:21,charge:0,lit:false,light:'conduct'});gate('a5-conduct-door',10660,4580,350,{receiver:'a5-conduct-eye'});
 ring('a5-path-in',10840,4928,'normal','a5-path');ring('a5-path-out',11280,4928,'normal','a5-path');
 gate('a5-exit',11960,4580,350,{all:[{areaComplete:'a:5'},{receiver:'area:a:5'}]});
 record('ftue-a5',8340,5150);record('a5-upper-record',10000,4930);record('a5-far-record',11680,4930);
 // A6: local GIANT access, a pressure plate, a reversible hand-pulled ferry, light and bridge.
 floor('a6-entry',12000,4930,760);floor('a6-source-shelf',12100,4750,260,24);
 giant('a6-size-source',12160,4750,40,60,'a:6');
 box('a6-size-step',12600,4890,60,40,'a:6',{min:12600,max:12600,isPushable:false,isPullable:false,accepts:['GIANT'],base:{w:60,h:40,weight:1,isPushable:false}});
 floor('a6-launch',12760,4680,500,290);floor('a6-middle',13800,4680,540);floor('a6-restored',14720,4680,2160);
 box('a6-lock-box',12900,4620,60,60,'a:6',{min:12840,max:13080});
 l.plates.push({id:'a6-lock-plate',x:13060,y:4680,w:100,when:{ftue:'a6-weight'}});gate('a6-launch-door',13180,4330,350,{ftue:'a6-weight'});
 box('a6-ferry',13260,4680,220,24,'a:6',{min:13260,max:13540,kind:'lift',isPushable:false,base:{w:220,h:24,weight:1,isPushable:false,ring:{x:110,y:12}}});
 ring('a6-ferry-anchor',13100,4490,'normal','a6-ferry');ring('a6-ferry-pulley',13900,4550,'pulley','a6-ferry',{pulleyKind:'ordinary',resultObject:'a6-ferry'});
 ring('a6-return-anchor',12980,4490,'normal','a6-ferry');ring('a6-return-pulley',13120,4550,'pulley','a6-ferry',{pulleyKind:'ordinary',resultObject:'a6-ferry'});
 ring('a6-ferry-handle',0,0,'normal','a6-ferry',{object:'a6-ferry',requiresPulley:true});
 ring('a6-light-in',0,0,'conduct','a6-light',{object:'a6-ferry',offset:{x:110,y:-80},source:true});ring('a6-light-out',14080,4580,'conduct','a6-light');
 l.receivers.push({id:'a6-route-eye',x:14140,y:4580,r:21,charge:0,lit:false,light:'conduct'});gate('a6-light-door',14240,4330,350,{receiver:'a6-route-eye'});
 ring('a6-path-in',14320,4678,'normal','a6-path');ring('a6-path-out',14760,4678,'hidden','a6-path');
 record('ftue-a6',12060,4930);record('a6-upper-record',12800,4680);record('a6-ferry-record',13940,4680);record('a6-far-record',15060,4680);
 gate('ruins-final-shield',15800,4330,350,{regionCircuits:'a'});
 l.receivers.push({id:'ruins-final',x:16100,y:4580,r:24,charge:0,lit:false,sourceId:'player',finalPower:'ruins',enabledBy:{regionCircuits:'a'}});
 const tasks=names=>names.map(name=>({name,condition:{ftue:name}}));
 const steps=[A1_STEPS.map(s=>({name:s,condition:{ftueA1:s},id:'a-first/ftue/'+s})),tasks(['push','cable','pull']),tasks(['giant-crossed','giant-application']),tasks(['conduct','combined-crossed']),tasks(['a5-shrink','a5-platform','a5-weave']),tasks(['a6-rise','a6-weight','a6-ferry','a6-light','a6-weave'])];
 const goals=[{x:2680,y:5400},{x:4350,y:5400},{x:5980,y:5150},{x:8140,y:5150},{x:11860,y:4930},{x:15620,y:4680}];
 for(const [i,id]of FTUE_AREAS.entries()){
  const zone=l.route[i],areaReceiverId='area:'+id,requiredPuzzleIds=[];
  for(const [j,s]of steps[i].entries()){const pid=s.id||id+(i>=4?'/applications/':'/official/')+(j+1),prior=i?{areaComplete:FTUE_AREAS[i-1]}:null;requiredPuzzleIds.push(pid);l.areaPuzzles.push({puzzleId:pid,areaId:id,regionId:'a',puzzleName:i?s.name:A1_SPACES[j].name,condition:prior?{all:[prior,s.condition]}:s.condition,completed:false})}
  l.areas.push({areaId:id,regionId:'a',label:'A'+(i+1),name:FTUE_NAMES[i],requiredPuzzleIds,completedPuzzleIds:[],areaReceiverId,areaReceiverState:'LOCKED',requiredForRegion:true,activationCommitted:false,activationRemaining:0});
  l.receivers.push({id:areaReceiverId,areaId:id,puzzleId:id,x:goals[i].x,y:goals[i].y-100,r:23,charge:0,lit:false,circuit:true,automaticArea:true,circuitState:'LOCKED',visualCharge:0,enabledBy:{areaComplete:id}});
  l.puzzles.push({id,puzzleId:id,regionId:'a',region:'a',areaId:id,name:'A'+(i+1)+' · '+FTUE_NAMES[i],main:true,bounds:{x:zone.from,y:zone.y-600,w:zone.to-zone.from,h:850},entry:{x:zone.from+40,y:zone.y},goal:goals[i],requirements:[{areaComplete:id}],requiredForRegion:true,receiverId:areaReceiverId,solved:false,hint:'빛과 사물의 변화를 관찰하세요.'});
 }
 for(const r of l.rings)r.charge??=0;
 // Entity ownership is explicit, including local reset and save filtering. Boundaries are stage-owned.
 const own=e=>FTUE_AREAS[l.route.findIndex(z=>e.x<z.to)]||'a:6';
 for(const key of ['solids','objects','rings','gates','receivers','plates','checkpoints'])for(const e of l[key]){
  if(e.id.startsWith('stage-')||e.id.startsWith('ruins-final')){e.stageOwner='ruins';continue}
  const object=e.object&&l.objects.find(o=>o.id===e.object);e.areaId=e.areaId||object?.areaId||e.puzzleId||own(e);e.puzzleId=e.areaId;
 }
 for(const d of l.devices){const g=l.gates.find(g=>g.id===d.outputs[0].gate);if(g.stageOwner)d.stageOwner=g.stageOwner;else d.areaId=d.puzzleId=g.areaId}
 record('ruins-final-record',16000,4680);assignConnectionRoles(l);configurePortals(l);l.checkpoints.at(-1).stageOwner='ruins';updatePower(l,0,{silent:true});return l;
}


return {createStage1};})();

// src/level/WorldData.js
modules["src/level/WorldData.js"]=(()=>{
const {createStage1}=modules["src/stages/Stage1Level.js"];
const {stage1Zone,FTUE_NAMES}=modules["src/stages/Stage1Flow.js"];
const {A1_SPACES}=modules["src/stages/A1FTUE.js"];
const {conditionMet}=modules["src/level/PuzzleState.js"];
function createWorld(stage='ruins'){
 if(stage&&stage!=='ruins')throw Error('Unknown stage: '+stage);
 return createStage1();
}
function regionAt(level){return level.regions[0]}
function objective(level){
 if(level.completed)return '달빛의 폐허 복구 완료';
 if(!level.ftueA1.done.includes('application'))return 'A1 · '+A1_SPACES[Math.min(3,level.ftueA1.done.length)].name;
 return FTUE_NAMES[Math.max(1,stage1Zone(level,level.lastSafe))-1];
}
function objectiveTarget(level){
 if(!level.ftueA1.done.includes('application')){const s=A1_SPACES[Math.min(3,level.ftueA1.done.length)];return {x:(s.from+s.to)/2,y:5400,label:s.name}}
 return {...level.lastSafe,label:objective(level)};
}
function updateWorld(level,player,dt){
 if(!level.world)return;
 const r=regionAt(level,player);level.currentRegion=r.id;level.stageId=r.theme;
 for(const [key,id,label]of [['edit','read-light','빛결 읽기 · C · 빛결 옮기기'],['speed','read-flow','흐름의 빛결 · 빠른 바퀴에서 느린 구동축으로']])if(!level.abilities[key]&&conditionMet(level,{switch:id})){level.abilities[key]=true;level.tutorialNotice=label}
 level.effects=level.effects.filter(e=>(e.life-=dt)>0);
 for(const room of level.puzzles)if(player.x>=room.bounds.x&&player.x<=room.bounds.x+room.bounds.w&&player.y-32>=room.bounds.y&&player.y-32<=room.bounds.y+room.bounds.h&&!level.discovered.includes(room.id))level.discovered.push(room.id);
 for(const region of level.regions){if(!level.flows[region.id]&&conditionMet(level,region.condition)){level.flows[region.id]=true;level.tutorialNotice=region.name+'의 빛이 돌아옵니다'}level.regionLight[region.id]=Math.min((level.flows[region.id]?.65:0)+level.puzzles.filter(p=>p.region===region.id&&!p.main&&p.localId<=5&&p.solved).length*.025,(level.regionLight[region.id]||0)+dt*.16)}
 for(const passage of level.passages){if(passage.points.some(q=>Math.hypot(q.x-player.x,q.y-player.y)<600)&&!level.seenPassages.includes(passage.id))level.seenPassages.push(passage.id);if(passage.shortcut&&conditionMet(level,passage.when)&&!level.shortcuts.includes(passage.id)){level.shortcuts.push(passage.id);level.tutorialNotice='새 지름길이 열렸습니다.'}}
 level.altarReady=conditionMet(level,level.definition.completeWhen);
}




return {createWorld,regionAt,objective,objectiveTarget,updateWorld};})();

// src/systems/BoxCable.js
modules["src/systems/BoxCable.js"]=(()=>{
const {ringPosition}=modules["src/level/LevelData.js"];
const {moveObject}=modules["src/systems/ObjectMotion.js"];
function boxCable(level,t){if(t?.kind!=='tension'||t.ids.length!==2)return null;const rings=t.ids.map(id=>level.rings.find(r=>r.id===id)),pulley=rings.find(r=>r?.boxCable),handle=rings.find(r=>r?.object===pulley?.boxCable.input);return pulley&&handle?{pulley,handle}:null}
function cablePoints(l,t,points){if(!boxCable(l,t)||!(t.slack>0))return points;const [a,b]=points,sag=Math.min(35,t.slack*.7);return Array.from({length:17},(_,i)=>{const u=i/16;return {x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u+Math.sin(u*Math.PI)*sag}})}
function updateBoxCables(l,player){
 for(const r of l.rings.filter(r=>r.boxCable))if(!l.threads.some(t=>boxCable(l,t)?.pulley===r)){r.cableState='UNCONNECTED';r.state='UNPOWERED';r.motion=0}
 for(const t of l.threads){const c=boxCable(l,t);if(!c)continue;const {pulley,handle}=c,b=pulley.boxCable,a=ringPosition(l,pulley),p=ringPosition(l,handle),length=Math.hypot(a.x-p.x,a.y-p.y),out=l.objects.find(o=>o.id===b.output);
  if(!Number.isFinite(t.restLength)){t.restLength=b.restLength??length+b.slack;t.previousExtension=0;t.outputRest=b.rest??out.y}
  // This authored cable has a fixed natural length, even when attached after pushing.
  if(Number.isFinite(b.restLength)){t.restLength=b.restLength;t.outputRest=b.rest}
  const extension=Math.max(0,length-t.restLength),change=extension-(t.previousExtension||0),target=Math.max(out.min,Math.min(out.max,(t.outputRest??b.rest)-extension*b.ratio));
  const before=out.y;moveObject(l,out,target-out.y,player);const travel=(before-out.y)/b.ratio;
  t.taut=extension>0;t.slack=Math.max(0,t.restLength-length);t.activeTension=Math.abs(travel)>1e-6;t.motion=Math.abs(travel);t.travel=(t.travel||0)+Math.max(0,travel);
  pulley.rotation=(pulley.rotation||0)+travel/(pulley.radius||20);pulley.motion=Math.abs(travel);pulley.pulling=change>0;pulley.blocked=(Math.abs(change)>1e-6&&Math.abs(travel)<1e-6)||(player?.pushTarget===b.input&&!!player.pushBlocked);pulley.cableState=pulley.blocked?'BLOCKED':t.taut?'TAUT':'SLACK';pulley.state=pulley.blocked?'BLOCKED':Math.abs(travel)>1e-6?'MOVING':'READY';t.previousExtension=extension;
 }
}

return {boxCable,cablePoints,updateBoxCables};})();

// src/stages/TutorialFlow.js
modules["src/stages/TutorialFlow.js"]=(()=>{
function updateTutorialFlow(l){
 if(!l.stageMode)return false;
 const was=!!l.tutorialCompleted;
 if(l.ftue){l.tutorialCompleted=l.ftue.done.includes('conduct')&&l.ftue.done.includes('combined-crossed');const exit=l.gates.find(g=>g.id==='tutorial-exit');if(exit)exit.open=!!l.receivers.find(r=>r.id==='area:a-transfer')?.lit;return !was&&l.tutorialCompleted;}
 if(l.stageKey!=='ruins')l.tutorialCompleted=true;
 else if(!l.ftue&&l.learning.done.includes('giant')&&l.gates.find(g=>g.id==='garden-seal')?.open)l.tutorialCompleted=true;
 const exit=l.gates.find(g=>g.id==='tutorial-exit');if(exit&&!l.ftue)exit.open=!!l.tutorialCompleted&&!!l.gates.find(g=>g.id==='garden-seal')?.open;
 return !was&&!!l.tutorialCompleted;
}
function reviseTutorialRoute(l){
 l.layoutVersion=39;l.tutorialCompleted=l.stageKey!=='ruins';
 if(l.stageKey!=='ruins')return;
 const dx=3200;
 // Move the existing main puzzle rooms together, preserving their optics and distances.
 const shift=v=>{if(!v||typeof v!=='object')return;if(Array.isArray(v)){v.forEach(shift);return}if(Number.isFinite(v.x))v.x+=dx;
  if(v.object&&v.axis==='x')for(const k of ['min','max','value','rest'])if(Number.isFinite(v[k]))v[k]+=dx;
  for(const [k,a]of Object.entries(v))if(!['ring','pivot','base','offset','movementBounds'].includes(k)&&a&&typeof a==='object')shift(a);
 };
 l.mainRoomObjectIds=[];
 for(const key of ['solids','objects','rings','gates','receivers','seeds','shadows','sources','switches','devices','puzzles','chapters','checkpoints','lifts','plates','signs','portalMarkers','areaPuzzles'])for(const e of l[key]||[]){
  const main=e.puzzleId?.startsWith('a:')||e.id?.startsWith('a:')||e.linkedPuzzleId?.startsWith('a:')||e.areaId?.startsWith('a:')||key==='solids'&&e.region==='a';
  if(!main)continue;shift(e);if(e.axis==='x'){e.min+=dx;e.max+=dx;if(e.movementBounds){e.movementBounds.min+=dx;e.movementBounds.max+=dx}}
  if(key==='objects')l.mainRoomObjectIds.push(e.id);
 }
 // A short forward walk leads from the last learning platform to the main-room lift.
 const lift=l.lifts.find(l=>l.id==='a-explore'),o=l.objects.find(o=>o.id==='a-explore');
 for(const y of lift.docks)l.solids.push({id:'former-entrance-shaft-'+y,x:y===5400?3000:6200,y,w:160,h:30});
 Object.assign(o,{x:5800,y:5150,min:4200,max:5150});Object.assign(lift,{x:5880,stops:[5150,4200],target:5150,docks:[5150,4200],enabledBy:{tutorialComplete:true},label:'폐허 회랑'});
 l.solids=l.solids.flatMap(s=>s.y>=4200&&s.y<=5150&&s.x<5960&&s.x+s.w>5800?[...(s.x<5800?[{...s,w:5800-s.x}]:[]),...(s.x+s.w>5960?[{...s,x:5960,w:s.x+s.w-5960}]:[])]:[s]);
 l.gates.push({id:'tutorial-exit',x:5630,y:4950,w:24,h:200,open:false,visual:'mechanical'});
 l.devices.push({id:'tutorial-exit-drive',when:{all:[{tutorialComplete:true},{gate:'garden-seal'}]},outputs:[{gate:'tutorial-exit'}],active:false,latch:false});
 // The final receiver follows the existing final main room rather than blocking the tutorial exit.
 Object.assign(l.receivers.find(r=>r.id==='ruins-final'),{x:9160,y:4800});Object.assign(l.gates.find(g=>g.id==='ruins-final-shield'),{x:9000,y:4700,h:200});
 l.endX=9160;l.endY=4900;l.width=10100;l.viewBounds.w=10100;l.regions[0].bounds.w=10100;
 l.solids.find(s=>s.id==='stage-right-boundary').x=10076;
 l.passages=[];l.mainRoomOffset=dx;
 l.checkpoints.push({id:'ruins-main-entry',x:6060,y:4200,region:'a'});
 l.checkpoints.push({id:'tutorial-finished',x:5480,y:5150,region:'a',tutorialAfter:['giant']});
 Object.assign(l.checkpoints.find(c=>c.id==='after-giant'),{x:5680,y:5150});
}

return {updateTutorialFlow,reviseTutorialRoute};})();

// src/systems/RedactSystem.js
modules["src/systems/RedactSystem.js"]=(()=>{
const {learnFact}=modules["src/systems/LearningSystem.js"];
const {colliders}=modules["src/level/LevelData.js"];
const {overlap}=modules["src/core/Math.js"];
function editReason(s){
 if(/같은/.test(s))return '이미 같은 빛결';if(/가까이/.test(s))return '거리 초과';if(/공간|안전한/.test(s))return '변할 공간 부족';if(/속성이 없|옮길 속성/.test(s))return '추출할 빛결 없음';if(/고정 구조물|구동부/.test(s))return '빛결과 호환되지 않음';if(/비어/.test(s))return '보관함이 비어 있음';if(/찼/.test(s))return '보관함이 가득 참';if(/선택/.test(s))return '선택한 대상 없음';return s;
}
function applySize(o,giant){
 const oldW=o.w,oldH=o.h,base=o.base,scale=giant?3:1,cx=o.x+o.w/2,bottom=o.y+o.h;
 o.w=base.w*scale;o.h=base.h*scale;o.x=cx-o.w/2;o.y=bottom-o.h;o.scale=scale;
 o.weight=(base.weight??1)*(giant?9:1);o.isPushable=!!base.isPushable;
 if(o.axis==='x'||o.axis==='y'){const shift=o.axis==='x'?(o.w-oldW)/2:o.h-oldH;o.min-=shift;o.max-=shift;o.movementBounds={min:o.min,max:o.max}}
 if(base.length)o.length=base.length*scale;
 if(base.ring)o.ring={x:base.ring.x*scale,y:base.ring.y*scale};
 if(base.pivot)o.pivot={x:base.pivot.x*scale,y:base.pivot.y*scale};
}
class RedactSystem{
 constructor(level,notify=()=>{},changed=()=>{}){this.level=level;this.notify=notify;this.changed=changed;this.selected=null}
 select(point){const hit=this.level.objects.filter(o=>o.accepts?.length&&point.x>=o.x-12&&point.x<=o.x+o.w+12&&point.y>=o.y-12&&point.y<=o.y+o.h+12).sort((a,b)=>a.w*a.h-b.w*b.h)[0];this.selected=hit?.id||null;if(hit?.properties?.length&&this.level.abilities?.edit)learnFact(this.level,'propertyInspected');return hit}
 target(){return this.level.objects.find(o=>o.id===this.selected)}
 fail(message){this.notify(editReason(message));return false}
 action(player,o=this.target()){
  if(!o)return {valid:false,reason:'선택한 대상 없음'};
  if(!this.level.abilities?.edit)return {valid:false,reason:'빛결 편집 잠김'};
  const property=this.level.inventory[this.level.activeSlot];
  if(property){const v=this.preview(player,o);return {valid:v.valid,kind:'paste',property,label:'C · 적용',reason:editReason(v.reason)}}
  const prop=o.properties?.[0];let reason=!prop?'추출할 빛결 없음':prop==='SPEED'&&!this.level.abilities.speed?'흐름의 빛결 잠김':Math.hypot(player.x-o.x-o.w/2,player.y-30-o.y-o.h/2)>520?'거리 초과':'';
  if(!reason&&prop==='GIANT'){const candidate=structuredClone(o);applySize(candidate,false);if(colliders(this.level,o.id).some(r=>overlap(candidate,r))||overlap(player.rect,candidate))reason='변할 공간 부족'}
  return {valid:!reason,kind:'cut',property:prop,label:'C · 추출',reason};
 }
 preview(player,o=this.target()){
  const property=this.level.inventory[this.level.activeSlot];if(!o||!property)return null;
  const candidate=structuredClone(o);let reason='';
  if(o.id==='size-step'&&!this.level.ftue&&this.level.tutorialVersion&&!this.level.learning.done.includes('storage'))reason='먼저 Tab으로 두 보관함을 확인하세요';
  else if(!o.accepts.includes(property))reason=property==='SPEED'?'움직이는 구동부가 없습니다':'고정 구조물의 크기는 바꿀 수 없습니다';
  else if(Math.hypot(player.x-(o.x+o.w/2),player.y-30-(o.y+o.h/2))>520)reason='물체에 조금 더 가까이 가세요';
  else if(o.properties.includes(property))reason='이미 같은 빛결이 있습니다';
  else if(property==='GIANT'){applySize(candidate,true);if(colliders(this.level,o.id).some(r=>overlap(candidate,r))||overlap(player.rect,candidate))reason='커질 공간이 부족합니다 · 옮기거나 비켜서세요'}
  return {candidate,property,valid:!reason,reason,label:reason||(property==='GIANT'?'크기 ×3 · 무게 ×9 · 느리게 밀기 / 선택한 실로 당기기':o.kind==='lift'?'이동 속도 ×2.4 · 전원은 연결 구동축에서':o.autoRotate?'회전 '+(o.angularSpeed||.2).toFixed(2)+' → 0.48 · 전원 기준 0.40':'이동 속도 ×2.4')};
 }
 effect(o,player,property,cut,before){const l=this.level;l.inventoryPulse=.55;l.effects?.push({x:player.x,y:player.y-30,tx:o.x+o.w/2,ty:o.y+o.h/2,life:1.1,property,cut,before:before?{x:before.x,y:before.y,w:before.w,h:before.h}:null});}
 cut(player){
  const o=this.target(),l=this.level,slot=l.activeSlot;
  if(l.abilities&&!l.abilities.edit)return this.fail('폐허 작업실의 빛결 문양을 먼저 읽으세요');
  if(!o)return this.fail('속성이 있는 물체를 먼저 선택하세요');
  if(Math.hypot(player.x-(o.x+o.w/2),player.y-30-(o.y+o.h/2))>520)return this.fail('물체에 조금 더 가까이 가세요');
  if(l.inventory[slot])return this.fail('활성 슬롯이 찼습니다 · Tab으로 다른 슬롯 선택');
  const property=o.properties[0];if(!property)return this.fail('이 물체에는 옮길 속성이 없습니다');
  if(property==='SPEED'&&l.abilities&&!l.abilities.speed)return this.fail('정원 기계실에서 흐름의 문양을 읽으세요');
  const before=structuredClone(o);if(property==='GIANT')applySize(o,false);
  if(property==='GIANT'&&(colliders(l,o.id).some(r=>overlap(o,r))||overlap(player.rect,o))){Object.assign(o,before);return this.fail('안전한 공간에서 속성을 회수하세요')}
  o.properties.shift();l.inventory[slot]=property;learnFact(l,property==='GIANT'?'giantCut':'speedCut');this.effect(o,player,property,true,before);this.changed();this.notify((property==='GIANT'?'크기':'흐름')+' 추출 완료 · 보관함 '+(slot+1)+'번에 '+property+' 저장');return true;
 }
 paste(player){
  const o=this.target(),l=this.level,slot=l.activeSlot,property=l.inventory[slot];
  if(l.abilities&&!l.abilities.edit)return this.fail('폐허 작업실의 빛결 문양을 먼저 읽으세요');
  if(!property)return this.fail('활성 슬롯이 비어 있습니다');
  if(!o)return this.fail('빛결을 이을 물체를 선택하세요');
  const preview=this.preview(player);if(!preview.valid)return this.fail(preview.reason);
  if(Math.hypot(player.x-(o.x+o.w/2),player.y-30-(o.y+o.h/2))>520)return this.fail('물체에 조금 더 가까이 가세요');
  if(o.properties.includes(property))return this.fail('이미 같은 속성이 있습니다');
  const before=structuredClone(o);
  if(property==='GIANT')applySize(o,true);
  if(property==='GIANT'&&(colliders(l,o.id).some(r=>overlap(o,r))||overlap(player.rect,o))){Object.assign(o,before);return this.fail('주변 공간이 부족합니다 · 물체를 옮기거나 비켜서세요')}
  o.properties.push(property);l.inventory[slot]=null;learnFact(l,property==='GIANT'?'giantPaste':'speedPaste');this.effect(o,player,property,false,before);this.changed();this.notify((property==='GIANT'?'크기':'흐름')+' 적용 완료 · 대상 변경 · 보관함 '+(slot+1)+'번 비움');return true;
 }
 edit(player){return this.level.inventory[this.level.activeSlot]?this.paste(player):this.cut(player)}
 update(input,player){if(input.hit('Tab')&&(!this.level.ftue||this.level.activeSlot===1||this.level.inventory[1])){this.level.activeSlot=1-this.level.activeSlot;learnFact(this.level,'slotChanged');this.changed()}if(input.hit('KeyC'))this.edit(player)}
 recover(){
  // Atomic, repeatable property conservation. Open routes and other puzzle facts stay intact.
  for(const o of this.level.objects){if(o.properties.includes('GIANT'))applySize(o,false);o.properties=[]}
  this.level.inventory=[null,null];
  for(const supply of this.level.propertySupplies||Object.entries(this.level.propertyOrigins).map(([property,id])=>({property,id}))){
   const {property,id,home}=supply;
   const o=this.level.objects.find(o=>o.id===id);if(!o)continue;
   if(property==='GIANT')applySize(o,true);if(home)Object.assign(o,home);
   o.properties.push(property);
  }
  this.selected=null;this.changed();this.notify('속성을 원래 장소로 돌렸습니다 · 열린 통로는 유지됩니다');
 }
}

return {editReason,applySize,RedactSystem};})();

// src/config/MechanismStyle.js
modules["src/config/MechanismStyle.js"]=(()=>{
// Role colors never depend on region, power, selection or movement state.
const MECHANISM={normal:'#E7C78B',tension:'#F4A261',tensionSelected:'#FFD6A1',conduct:'#70CFFF',ordinary:'#C18A56',metal:'#6F5948',light:'#52DCD3',glow:'#A0F1F0',selection:'#F4FFDB'};
const STATE_COLORS={READY:'#52DCD3',MOVING:'#52DCD3',BLOCKED:'#E9AB52',UNPOWERED:'#52677E'};
const pulleyColor=r=>r.pulleyKind==='light'?MECHANISM.light:MECHANISM.ordinary;
function tensionColor(level,ids){return MECHANISM.tension}

return {MECHANISM,STATE_COLORS,pulleyColor,tensionColor};})();

// src/systems/LiftSystem.js
modules["src/systems/LiftSystem.js"]=(()=>{
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {overlap}=modules["src/core/Math.js"];
const {STATE_COLORS}=modules["src/config/MechanismStyle.js"];
const LIFT_COLORS=STATE_COLORS;
function updateLifts(level,player,dt){
 for(const lift of level.lifts||[]){
  const o=level.objects.find(o=>o.id===lift.object),powered=conditionMet(level,lift.enabledBy),oldState=lift.state;
  const delta=Math.sign(lift.target-o.y)*Math.min(Math.abs(lift.target-o.y),(lift.speed||190)*(o.properties?.includes('SPEED')?2.4:1)*dt);
  const swept={x:o.x,y:Math.min(o.y,o.y+delta),w:o.w,h:o.h+Math.abs(delta)};
  const obstruction=[...level.gates.filter(g=>!g.open),...level.objects.filter(q=>q!==o&&q.collision!==false&&!q.fixed&&q.kind!=='lift')].find(q=>overlap(swept,q));
  lift.state=obstruction?'BLOCKED':!powered?'UNPOWERED':Math.abs(delta)>1e-6?'MOVING':'READY';
  lift.unlocked=powered&&!obstruction;lift.direction=lift.state==='MOVING'?Math.sign(delta):0;
  lift.stateReason=obstruction?'통로의 상자나 봉인을 확인하세요':!powered?lift.reason:'E · 호출 / 이동';
  if(lift.unlocked){if(player?.support===o.id)player.y+=delta;o.y+=delta;lift.rotation=(lift.rotation||0)+delta/20}
  if(oldState==='UNPOWERED'&&lift.unlocked){lift.readyFlash=1.5;level.effects?.push({x:lift.x,y:o.y-80,tx:lift.x,ty:o.y,life:1.1,property:'SPEED'});}
  lift.readyFlash=Math.max(0,(lift.readyFlash||0)-dt);
 }
}

return {LIFT_COLORS,updateLifts};})();

// src/systems/PulleySystem.js
modules["src/systems/PulleySystem.js"]=(()=>{
const {ringPosition}=modules["src/level/LevelData.js"];
function updatePulleys(level,dt){
 for(const r of level.rings){
  if(r.type!=='pulley'||r.boxCable)continue;
  r.motion=0;
  const thread=level.threads.find(t=>t.kind==='tension'&&t.ids.includes(r.id));
  if(thread){
   const moving=thread.ids.map(id=>level.rings.find(q=>q.id===id)).find(q=>q.object&&q.role!=='anchor');
   if(moving){const a=ringPosition(level,r),b=ringPosition(level,moving),length=Math.hypot(b.x-a.x,b.y-a.y);
    const travel=r.ropeThread===thread.id&&Number.isFinite(r.ropeLength)?length-r.ropeLength:0;
    r.rotation=(r.rotation||0)+travel/(r.radius||20);r.motion=Math.abs(travel)>1e-6?Math.abs(travel):0;
    thread.travel=(thread.travel||0)+travel;thread.motion=r.motion;r.ropeLength=length;r.ropeThread=thread.id;
   }
  }else{r.ropeThread=null;r.ropeLength=null}
  r.activation=Math.max(0,(r.activation||0)-dt);
  r.state=r.pulleyKind==='light'&&!r.powered?'UNPOWERED':r.motion>0?'MOVING':r.blocked&&r.pulling?'BLOCKED':'READY';
  if(r.pulleyKind!=='light'||r.powered||!level.receivers.find(s=>s.id===r.receiver)?.lit)continue;
  r.powered=true;r.state='READY';r.activation=2.2;
  const o=level.objects.find(o=>o.id===r.resultObject);

 }
}
function routePoint(points,u){
 const lengths=points.slice(1).map((p,i)=>Math.hypot(p.x-points[i].x,p.y-points[i].y));
 let remaining=((u%1)+1)%1*lengths.reduce((a,b)=>a+b,0);
 for(let i=0;i<lengths.length;i++){if(remaining<=lengths[i]){const f=remaining/(lengths[i]||1);return {x:points[i].x+(points[i+1].x-points[i].x)*f,y:points[i].y+(points[i+1].y-points[i].y)*f}}remaining-=lengths[i]}
 return points.at(-1);
}

return {updatePulleys,routePoint};})();

// src/level/LevelManager.js
modules["src/level/LevelManager.js"]=(()=>{
const {updateStage1}=modules["src/stages/Stage1Flow.js"];
const {updateBoxCables}=modules["src/systems/BoxCable.js"];
const {updateA1}=modules["src/stages/A1FTUE.js"];
const {updatePortals}=modules["src/stages/PortalSystem.js"];
const {updatePower}=modules["src/systems/PowerSystem.js"];
const {updateTutorialFlow}=modules["src/stages/TutorialFlow.js"];
const {observePuzzleFacts,updateCircuits}=modules["src/systems/CircuitSystem.js"];
const {updateLearning}=modules["src/systems/LearningSystem.js"];
const {applySize}=modules["src/systems/RedactSystem.js"];
const {updateLifts}=modules["src/systems/LiftSystem.js"];
const {updatePulleys}=modules["src/systems/PulleySystem.js"];
const {createWorld,updateWorld}=modules["src/level/WorldData.js"];
const {createLevel}=modules["src/level/LevelData.js"];
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {overlap}=modules["src/core/Math.js"];
function requirementMet(level,player,c){return conditionMet(level,c)}
function updateDevices(level,player,dt){

 for(const o of level.objects.filter(o=>o.autoRotate)){o.angularSpeed=.2*(o.properties?.includes('SPEED')?2.4:1);o.angle=(o.angle||0)+o.angularSpeed*dt}


 for(const d of level.devices){
  const wasActive=d.active,ready=conditionMet(level,d.when);d.active=(d.latch&&d.active)||ready;
  if(!wasActive&&d.active&&d.id.startsWith('learn-door-'))level.tutorialNotice='다음 구역이 열렸습니다.';

  for(const output of d.outputs){
   if(output.gate){const g=level.gates.find(g=>g.id===output.gate);if(g){const occupied=player?.rect&&overlap(player.rect,g);g.open=!!d.active||(!d.active&&g.open&&occupied)}}
   if(output.object){
    const o=level.objects.find(o=>o.id===output.object),axis=output.axis;
    if(!o)continue;const target=d.active?output.value:output.rest;
    if(target===undefined)continue;
    const old=o[axis],delta=Math.sign(target-old)*Math.min(Math.abs(target-old),(output.speed||120)*(o.properties?.includes('SPEED')?2.4:1)*dt);o[axis]+=delta;
    if(player&&delta){if(player.support===o.id)player[axis]+=delta;else if(overlap(player.rect,o)&&axis==='y'&&delta<0){player.y=o.y;player.vy=0;player.grounded=true;player.support=o.id}}
   }
  }
 }
 updatePower(level,dt);updateLifts(level,player,dt);
 updatePulleys(level,dt);updateBoxCables(level,player);
}
function updateProgress(level,player,dt,input,elapsed=dt){
 for(const sw of level.switches||[])if(sw.auto&&!sw.checkpointId&&!sw.active&&conditionMet(level,sw.enabledBy)&&Math.hypot(player.x-sw.x,player.y-32-sw.y)<75)sw.active=true;
 updateWorld(level,player,dt);
 updateDevices(level,player,dt);
 updateA1(level,player,input);updateStage1(level,player);
 observePuzzleFacts(level,player);
 const s=level.stats;s.activeSeconds+=elapsed;
 if(input.mouse.right||input.held('KeyE')||input.clicks.length)s.interactionSeconds+=elapsed;
 else if(Math.abs(player.vx)>15)s.movingSeconds+=elapsed;else s.observationSeconds+=elapsed;
 const newly=[];
 for(const puzzle of level.puzzles)if(!puzzle.solved&&(!level.world&&puzzle.id===6?Math.hypot(player.x-level.endX,player.y-level.endY)<100:true)&&puzzle.requirements.every(r=>conditionMet(level,r))){
  puzzle.solved=true;s.puzzleTimes[puzzle.id]=s.activeSeconds;newly.push(puzzle);
 }
 if(level.lightingState==='DARK'&&(level.threads.length||newly.length))level.lightingState='PARTIALLY_LIT';
 updateCircuits(level,dt);updatePower(level,0);
 for(const g of level.gates)g.animation=Math.min(1,(g.animation||0)+(g.open?dt*1.25:0));
 for(const t of level.threads){const age=t.age||0;t.age=age+dt;if(age<.65&&t.age>=.65)for(const id of t.ids){const r=level.rings.find(r=>r.id===id);if(r)r.flash=1}}
 updateLearning(level,player,input,dt);
 updateTutorialFlow(level);updatePortals(level);
 return newly;
}
function currentPuzzle(level,p){return [...level.puzzles].sort((a,b)=>Number(!!b.main)-Number(!!a.main)).find(r=>p.x>=r.bounds.x&&p.x<=r.bounds.x+r.bounds.w&&p.y>=r.bounds.y&&p.y<=r.bounds.y+r.bounds.h)||level.puzzles.find(r=>r.region===level.currentRegion&&r.main)||level.puzzles[0]}
function resetCurrentPuzzle(level,x,y=550){
 const index=level.puzzles.indexOf(currentPuzzle(level,{x,y})),id=level.puzzles[index].id,fresh=level.world?createWorld(level.stageKey||null):createLevel(level.stageId);
 const ids=new Set(fresh.rings.filter(r=>r.puzzleId===id).map(r=>r.id));
 level.threads=level.threads.filter(t=>!t.ids.some(id=>ids.has(id)));
 for(const key of ['objects','rings','gates','receivers','seeds','shadows','switches','devices','sources'])for(let i=0;i<level[key].length;i++){
  const item=fresh[key].find(a=>a.id===level[key][i].id);if(item?.puzzleId===id){if(level.world&&['gates','seeds','shadows','switches','devices'].includes(key))continue;const old=level[key][i];if(level.world&&key==='receivers'&&old.circuitState==='ACTIVE')continue;if(level.world&&key==='objects'&&(old.properties?.length||old.scale>1))continue;level[key][i]=structuredClone(item);if(level.world&&key==='objects'){if(level[key][i].properties?.includes('GIANT'))applySize(level[key][i],false);level[key][i].properties=[]}}
 }
 if(!level.receivers.some(r=>r.puzzleId===id&&r.circuitState==='ACTIVE')){level.puzzles[index].solved=false;delete level.stats.puzzleTimes[id]}
 const pos={...fresh.puzzles[index].entry};level.lastSafe=pos;return pos;
}

return {requirementMet,updateDevices,updateProgress,currentPuzzle,resetCurrentPuzzle};})();

// src/core/LearningUI.js
modules["src/core/LearningUI.js"]=(()=>{
const {refreshStage1UI}=modules["src/core/Stage1Presentation.js"];
const {refreshA1UI}=modules["src/core/A1Presentation.js"];
const {regionalSummary,areaSummary,circuitProgress}=modules["src/systems/CircuitRules.js"];
const {powerStatus}=modules["src/systems/PowerSystem.js"];
const {LESSONS,learning,activeLesson,contextHelp,lessonStatus}=modules["src/systems/LearningSystem.js"];
const {objective}=modules["src/level/WorldData.js"];
const {currentPuzzle}=modules["src/level/LevelManager.js"];
const CONTROLS_TEXT='A / D · 이동\nSpace · 점프\n마우스 조준 + 우클릭 유지 · 빛 조사\n좌클릭 · 고리/물체/실 선택\n주황 고리 연결 → 실 좌클릭 → E 유지 · 장력 당기기\n상자 옆 E + A / D · 직접 밀기\n금색 · 실 다리 / 하늘색 · 전도 / 주황색 · 장력\nQ · 실 해제 / Esc · 선택 취소\n기록의 문 접근 · 자동 저장\nE · 포탈 / 기계 장치 / 승강기 호출·이동\nC · 빛결 추출 / 적용 / Tab · 두 슬롯 전환\nM · 지도 / H · 단계별 힌트\nEsc · 일시정지 메뉴';
function learningMenu(g,kind){
 g.setState('HELP');const back=()=>{g.state='PLAYING';g.pause()};
 g.panel(kind==='controls'?'조작법':kind==='objective'?'현재 목표':'튜토리얼 다시 보기',kind==='controls'?CONTROLS_TEXT:kind==='objective'?objective(g.level)+'\nM 지도에서 현재 위치와 다음 목적지를 확인하세요.':'학습 기록은 바뀌지 않습니다. 아래 설명을 다시 확인할 수 있습니다.',[['메뉴로 돌아가기',back]]);
 if(kind==='objective'&&g.level.stageMode){const l=g.level,p=circuitProgress(l,l.currentRegion),r=l.receivers.find(r=>r.id===l.definition.finalReceiver);g.el('panel').querySelector('h1').textContent='스테이지 진행 상황';g.el('panel').querySelector('p').textContent=l.definition.name+'\n공간 복구 '+l.puzzles.filter(p=>p.solved).length+'/'+l.puzzles.length+' · 구역 수신기 '+p.active+'/'+p.total+'\n최종 수신기 '+(r.lit?'복구 완료':p.ready?'충전 가능':'잠김');}
 if(kind==='review'){const list=document.createElement('ol'),u=learning(g.level);const lessons=g.level.ftue?[{id:'thread',name:'A1 · 빛과 실',text:'빛으로 숨은 반응을 찾고 금색 실로 이동할 길을 만듭니다.',keys:'A/D · Space · 우클릭 유지 · 좌클릭'},{id:'force-move',name:'A2 · 상자와 장력',text:'주황색 실은 물체의 움직임을 전달합니다.',keys:'E+A/D · 주황 실 좌클릭 · E 유지 · Q 해제'},{id:'paste',name:'A3 · 빛결 편집',text:'빛결은 사물이 가진 특성입니다. 보관한 특성을 다른 사물로 옮길 수 있습니다.',keys:'C · 추출 / 적용'},{id:'giant',name:'A4 · 빛의 경로',text:'파란색 실은 빛을 전달하고 금색 실은 이동할 길을 만듭니다. 서로 다른 기능을 함께 사용할 수 있습니다.',keys:'H · 단계별 힌트'}]:LESSONS;for(const s of lessons){const li=document.createElement('li');li.textContent=((g.level.ftue&&s.name.startsWith('A4')?g.level.tutorialCompleted:u.done.includes(s.id))?'✓ ':'○ ')+s.name+' · '+s.text+' ['+s.keys+']';list.append(li)}g.el('panel').append(list)}
}
function refreshLearningUI(g,dt=0){
 const panel=g.el('tutorial');if(!panel)return;
 const card=g.el('requested-hint');if(card){card.classList.toggle('hidden',g.state!=='PLAYING'||g.mapOpen||!g.hintMessage);if(g.hintMessage)g.el('requested-hint-text').textContent=g.hintMessage.text;}
 if(refreshA1UI(g,dt)||refreshStage1UI(g,dt))return;
 panel.classList.toggle('hidden',g.state!=='PLAYING'||g.mapOpen||!!g.level.tutorialCompleted);
 if(g.level.tutorialCompleted)return;
 if(g.state!=='PLAYING')return;
 const l=g.level,u=learning(l),s=activeLesson(l,g.player),success=u.success&&LESSONS.find(s=>s.id===u.success.id);
 const critical=g.threads.path.length||g.threads.selected||g.redact.target(),context=contextHelp(g);
 const immediate=critical||g.player.pushing||g.player.pushBlocked||g.threads.pushRearm||g.actionMode==='PUSH';
 const editing=s&&['concept','cut','storage','paste','giant'].includes(s.id);
 const pulley=g.threads.selected?.ids.map(id=>g.threads.ring(id)).find(r=>r.type==='pulley'),noPower=pulley?.pulleyKind==='light'&&!pulley.powered;
 const tensionGoal=noPower?'특수 도르래의 수신기에 먼저 빛을 공급하세요.':pulley?.blocked?'연결된 물체가 이동 한계나 장애물에 닿았습니다.':'선택한 실로 연결된 물체를 당기세요.';
 const action=(g.threads.selected?tensionGoal:g.player.pushBlocked?'상자가 이동 한계나 장애물에 닿았습니다.':g.threads.pushRearm?'E를 놓은 뒤 다시 밀기를 시작하세요.':g.threads.path.length?'강조된 다음 고리를 연결하세요.':editing?s.text:g.actionMode==='PUSH'?'상자를 진행 방향으로 밀어보세요.':s?s.text:context||objective(l));
 g.el('lesson-title').textContent=g.hintMessage?'H · 단계별 힌트':noPower?'특수 도르래 · 전원 필요':g.threads.selected?'장력 실 선택 완료':g.threads.pushRearm?'조작 전환 · E 재입력':g.player.pushBlocked?'직접 밀기 · 이동 한계':g.actionMode==='PUSH'?'상자 직접 밀기':success&&!critical?'✓ 학습 성공':s?.name||'현재 목표';
 g.el('lesson-action').textContent=action;
 g.el('lesson-keys').textContent=noPower?'수신기 조준 · 우클릭 유지':g.threads.selected?'E 유지 · Q 실 해제 / Esc 선택 취소':g.actionMode==='PUSH'?'E + A / D':g.threads.path.length?'다음 고리 좌클릭 · Q 취소':s?.keys||'H 힌트 · M 지도';
 const central=l.lifts.find(x=>x.id==='world-spine');if(central&&!critical&&!g.hintMessage&&Math.abs(g.player.x-central.x)<150&&Math.abs(g.player.y-central.stops[0])<70){g.el('lesson-title').textContent='중앙 승강기 · 이중 동력';g.el('lesson-keys').textContent='E 승강기 · M 지도 · H 힌트'}
 const power=powerStatus(l);const pu=currentPuzzle(l,g.player),charging=l.receivers.find(r=>r.state==='CHARGING'&&Math.hypot(r.x-g.player.x,r.y-g.player.y)<600);
 g.el('lesson-progress').textContent=charging?'수정 충전 '+Math.round(charging.charge*100)+'%':u.done.length+'/'+LESSONS.length+' 학습 · '+(pu.solved?'현재 공간 복구 완료 · ':'')+(l.currentRegion==='c'?'중앙 동력 '+power.count+'/2':(l.areas.find(a=>a.areaId===pu.id)?areaSummary(l,pu.id)+' · ':'')+regionalSummary(l,l.currentRegion))+' · H 힌트';
 panel.dataset.state=success?'SUCCESS':s?lessonStatus(l,g.player,s.id):'IDLE';
}



return {CONTROLS_TEXT,learningMenu,refreshLearningUI};})();

// src/core/Camera.js
modules["src/core/Camera.js"]=(()=>{
function screenToWorld(g,p){const z=g.cameraZoom||1;return {...p,x:(p.x-640)/z+640+g.camera,y:(p.y-360)/z+360+g.cameraY}}
function worldToScreen(g,p){const z=g.cameraZoom||1;return {...p,x:(p.x-g.camera-640)*z+640,y:(p.y-g.cameraY-360)*z+360}}

return {screenToWorld,worldToScreen};})();

// src/config/LightingConfig.js
modules["src/config/LightingConfig.js"]=(()=>{
// Shared world-space lighting and performance controls.
const LIGHTING = Object.freeze({
  ambientRadius:290, ambientStrength:.96, ambientBreath:.018,
  darkness:.78, skyDarkness:.30,
  coneDegrees:60, coneRange:500, coneRays:73, coneStrength:.96,
  reflectedDegrees:18, reflectedRange:370, reflectedRays:27, reflectedStrength:.82,
  distanceFadeStart:.65, angularFadeStart:.70, discoveryThreshold:.045,
  conductionRadius:245, particleCount:72, reducedParticleCount:24,
  transitionDuration:4.4
});

return {LIGHTING};})();

// src/systems/LightSystem.js
modules["src/systems/LightSystem.js"]=(()=>{
const {learnFact}=modules["src/systems/LearningSystem.js"];
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {panelSurface}=modules["src/core/Geometry.js"];
const {normalize,raySegment,rayRect,reflect,distance,smooth}=modules["src/core/Math.js"];
const {ringPosition,grownPlatforms}=modules["src/level/LevelData.js"];
const {LIGHTING:C}=modules["src/config/LightingConfig.js"];
const angleDelta=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
function mirrorSurface(m){
 return panelSurface({...m,pivot:m.pivot??{x:30,y:45}});
}
function lightBlockers(level){
 return [...level.solids,...grownPlatforms(level),...level.gates.filter(g=>!g.open),...level.objects.filter(o=>o.kind!=='mirror'&&o.kind!=='panel'&&o.blocksLight!==false)];
}
function castRay(level,o,d,range,ignoreMirror=null,blockers=lightBlockers(level)){
 let length=range,mirror=null,blocker=null;
 for(const r of blockers){
  if(o.x>r.x+.1&&o.x<r.x+r.w-.1&&o.y>r.y+.1&&o.y<r.y+r.h-.1)return {length:0,mirror:null,blocker:r};
  const t=rayRect(o,d,r);if(t<length){length=t;mirror=null;blocker=r}
 }
 for(const m of level.objects.filter(o=>(o.kind==='mirror'||o.kind==='panel')&&o.id!==ignoreMirror)){
  const s=m.kind==='mirror'?mirrorSurface(m):panelSurface(m),t=raySegment(o,d,s.a,s.b);
  if(t!==null&&t<length){length=t;mirror=m.kind==='mirror'?m:null;blocker=m}
 }
 return {length,mirror,blocker};
}
function buildFan(level,origin,angle,halfAngle,range,reflected=false,ignoreMirror=null){
 const blockers=lightBlockers(level).filter(r=>r.x<origin.x+range&&r.x+r.w>origin.x-range&&r.y<origin.y+range&&r.y+r.h>origin.y-range);
 const angles=[],count=reflected?C.reflectedRays:C.coneRays;
 for(let i=0;i<count;i++)angles.push(-halfAngle+2*halfAngle*i/(count-1));
 // Corner rays prevent thin-wall leaks between the regular ray samples.
 for(const r of blockers)for(const x of [r.x,r.x+r.w])for(const y of [r.y,r.y+r.h]){
  const a=angleDelta(Math.atan2(y-origin.y,x-origin.x),angle);
  if(Math.abs(a)<halfAngle-.0002)angles.push(a-.0001,a,a+.0001);
 }
 for(const o of level.objects.filter(o=>o.kind==='mirror'||o.kind==='panel'))for(const q of [panelSurface({...o,pivot:o.pivot??(o.kind==='mirror'?{x:30,y:45}:undefined)}).a,panelSurface({...o,pivot:o.pivot??(o.kind==='mirror'?{x:30,y:45}:undefined)}).b]){const a=angleDelta(Math.atan2(q.y-origin.y,q.x-origin.x),angle);if(Math.abs(a)<halfAngle-.0002)angles.push(a-.0001,a,a+.0001)}
 angles.sort((a,b)=>a-b);
 const points=angles.map(a=>{
  const d={x:Math.cos(angle+a),y:Math.sin(angle+a)};
  const hit=castRay(level,origin,d,range,ignoreMirror,blockers);
  return {x:origin.x+d.x*hit.length,y:origin.y+d.y*hit.length,angle:a,length:hit.length};
 });
 return {origin,angle,halfAngle,range,points,reflected,strength:reflected?C.reflectedStrength:C.coneStrength,ignoreMirror};
}
function fanIntensity(fan,p){
 const dx=p.x-fan.origin.x,dy=p.y-fan.origin.y,r=Math.hypot(dx,dy),a=angleDelta(Math.atan2(dy,dx),fan.angle);
 if(r>=fan.range||Math.abs(a)>=fan.halfAngle)return 0;
 const pts=fan.points;let low=0,high=pts.length-1;
 while(high-low>1){const mid=(low+high)>>1;if(pts[mid].angle<a)low=mid;else high=mid}
 const d={x:dx/(r||1),y:dy/(r||1)},edge=raySegment(fan.origin,d,pts[low],pts[high]);
 if(edge===null||r>edge+.05)return 0;
 const radial=1-smooth((r/fan.range-C.distanceFadeStart)/(1-C.distanceFadeStart));
 const angular=1-smooth((Math.abs(a)/fan.halfAngle-C.angularFadeStart)/(1-C.angularFadeStart));
 return radial*angular*fan.strength;
}
function createLightField(level,origin,direction,options={}){
 const angle=Math.atan2(direction.y,direction.x);
 const fan=buildFan(level,origin,angle,(options.degrees??C.coneDegrees)*Math.PI/360,options.range??C.coneRange),fans=[fan];
 for(const m of level.objects.filter(o=>o.kind==='mirror')){
  const s=mirrorSurface(m);let point=null;
  for(const t of [.5,.25,.75,.04,.96]){
   const q={x:s.a.x+(s.b.x-s.a.x)*t,y:s.a.y+(s.b.y-s.a.y)*t};
   const d=normalize({x:q.x-origin.x,y:q.y-origin.y}),before={x:q.x-d.x*.15,y:q.y-d.y*.15};
   if(fanIntensity(fan,before)>C.discoveryThreshold){point=q;break}
  }
  if(!point)continue;
  const incoming=normalize({x:point.x-origin.x,y:point.y-origin.y}),out=reflect(incoming,s.normal);
  const start={x:point.x+out.x*.4,y:point.y+out.y*.4};
  const reflected=buildFan(level,start,Math.atan2(out.y,out.x),C.reflectedDegrees*Math.PI/360,C.reflectedRange,true,m.id);
  reflected.mirrorId=m.id;fans.push(reflected);
 }
 return fans;
}
// Geometry compatibility helper. Rendering uses filled fans, never these center lines.
function traceLight(level,origin,direction,maxLength=C.coneRange){
 const d=normalize(direction),hit=castRay(level,origin,d,maxLength),end={x:origin.x+d.x*hit.length,y:origin.y+d.y*hit.length};
 const segments=[{a:origin,b:end,reflected:false}];
 if(hit.mirror){const out=reflect(d,mirrorSurface(hit.mirror).normal),start={x:end.x+out.x*.4,y:end.y+out.y*.4},h=castRay(level,start,out,C.reflectedRange,hit.mirror.id);segments.push({a:start,b:{x:start.x+out.x*h.length,y:start.y+out.y*h.length},reflected:true})}
 return segments;
}
class LightSystem{
 constructor(level,notify=()=>{},changed=()=>{}){
  this.level=level;this.notify=notify;this.changed=changed;this.fans=[];this.segments=[];this.emissions=[];
 }
 intensityAt(p,reflectedOnly=false){return Math.max(0,...this.fans.filter(f=>!reflectedOnly||f.reflected).map(f=>fanIntensity(f,p)))}
 open(id){
  const gate=this.level.gates.find(g=>g.id===id);
  if(gate&&!gate.open){gate.open=true;gate.animation=0;this.notify('잠든 문에 빛이 돌아왔습니다');this.changed()}
 }
 reveal(r){if(r&&!r.revealed){r.revealed=true;r.flash=1;this.notify('숨겨진 고리를 발견했습니다!','hidden');this.changed()}}
 deliver(target){
  if(target.target)this.open(target.target);
  target.powered=true;
  const p=ringPosition(this.level,target);
  this.emissions.push({x:p.x,y:p.y,life:1.5});
  const fan=buildFan(this.level,p,0,Math.PI,C.conductionRadius);
  for(const r of this.level.rings.filter(r=>!r.revealed)){
   const pos=ringPosition(this.level,r);
   if((target.reveals?.includes(r.id)||distance(p,pos)<140)&&fanIntensity(fan,pos)>.015)this.reveal(r);
  }
  for(const s of this.level.seeds||[])if(s.light!=='reflected'&&(target.seeds?.includes(s.id)||distance(p,s)<140)&&fanIntensity(fan,s)>.015)s.awake=true;
  for(const r of this.level.receivers)if(!r.mechanicalFeed&&!r.lit&&!r.sourceId&&!r.reflectedOnly&&conditionMet(this.level,r.enabledBy)&&distance(p,r)<C.conductionRadius&&fanIntensity(fan,r)>.015){r.lit=true;r.charge=1;if(r.gate)this.open(r.gate)}
  this.changed();
 }
 update(dt,player,mouse){
  const origin={x:player.x,y:player.y-32};
  this.fans=mouse.right?createLightField(this.level,origin,{x:mouse.x-origin.x,y:mouse.y-origin.y}).map(f=>({...f,sourceId:'player'})):[];
  for(const source of this.level.sources||[])if(source.active&&(!this.level.world||Math.hypot(source.x-player.x,source.y-player.y)<1800)&&conditionMet(this.level,source.enabledBy)){const direction={x:Math.cos(source.angle),y:Math.sin(source.angle)};this.fans.push(...createLightField(this.level,source,direction,source).map(f=>({...f,sourceId:source.id,fixed:true})))}
  this.emissions=this.emissions.filter(e=>(e.life-=dt)>0);
  for(const r of this.level.rings){
   if(r.ftueA1&&!conditionMet(this.level,r.enabledBy))continue;
   const p=ringPosition(this.level,r),lit=this.intensityAt(p,r.reflectedOnly)>C.discoveryThreshold;if(r.id==='first-out'&&lit&&mouse.right)learnFact(this.level,'light');
   r.flash=Math.max(0,(r.flash||0)-dt);
   if(!r.revealed&&r.discovery!=='conduct'){
    r.charge=lit?r.charge+dt:Math.max(0,r.charge-dt);
    if(r.charge>.32)this.reveal(r);
   }
   if(r.type==='conduct'&&r.source&&conditionMet(this.level,r.enabledBy)){
    r.charge=lit?Math.min(1,r.charge+dt*1.9):Math.max(0,r.charge-dt);
    if(r.charge>=1)for(const t of this.level.threads.filter(t=>t.kind==='conduct'&&t.ids.includes(r.id)&&!t.sent)){
     t.sent=true;t.pulse=.001;t.from=r.id;this.changed();
    }
   }
  }
  for(const r of this.level.receivers){
   if(r.automaticArea||r.mechanicalFeed){r.pop=Math.max(0,(r.pop||0)-dt);continue;}
   r.pop=Math.max(0,(r.pop||0)-dt);r.state=r.lit?'POWERED':'UNPOWERED';if(r.lit)continue;if(!conditionMet(this.level,r.enabledBy)){r.state='BLOCKED';r.charge=0;r.reason=r.blockedReason||'연결된 퍼즐의 빛길을 먼저 복구하세요';continue;}if(r.light==='conduct'){if(mouse.right&&Math.hypot(mouse.x-r.x,mouse.y-r.y)<65){r.state='BLOCKED';r.reason='파란 고리를 통한 전도광이 필요합니다'}continue;}
   const intensity=r.sourceId?Math.max(0,...this.fans.filter(f=>f.sourceId===r.sourceId).map(f=>fanIntensity(f,r))):this.intensityAt(r,r.reflectedOnly);
   r.state=intensity>C.discoveryThreshold?'CHARGING':mouse.right&&Math.hypot(mouse.x-r.x,mouse.y-r.y)<65?'BLOCKED':'UNPOWERED';
   r.reason=r.areaId?'구역 수신기에 직접 빛을 비추세요 · 방향과 장애물을 확인하세요':r.reflectedOnly?'거울의 반사광이 필요합니다':r.sourceId?'연결된 고정 광원의 빛길을 확인하세요':'빛이 수정까지 도달하지 않습니다 · 방향과 장애물을 확인하세요';
   r.charge=intensity>C.discoveryThreshold?Math.min(1,r.charge+dt*1.4):Math.max(0,r.charge-dt*.5);
   if(r.charge>=1){r.lit=true;r.state='POWERED';r.pop=1.4;this.notify('빛 충전 완료 · 연결된 장치가 반응합니다','receiver');if(r.gate)this.open(r.gate);for(const id of r.reveals||[])this.reveal(this.level.rings.find(a=>a.id===id));this.changed()}
  }
  for(const t of this.level.threads.filter(t=>t.kind==='conduct'&&t.pulse>0&&t.pulse<1)){
   t.pulse=Math.min(1,t.pulse+dt*.8);
   if(t.pulse===1)this.deliver(this.level.rings.find(r=>t.ids.includes(r.id)&&r.id!==t.from));
  }
 }
}

return {angleDelta,mirrorSurface,lightBlockers,castRay,buildFan,fanIntensity,createLightField,traceLight,LightSystem};})();

// src/systems/EnvironmentSystem.js
modules["src/systems/EnvironmentSystem.js"]=(()=>{
const {castRay,angleDelta,fanIntensity}=modules["src/systems/LightSystem.js"];
const {normalize,smooth}=modules["src/core/Math.js"];
const {LIGHTING:C}=modules["src/config/LightingConfig.js"];
// Darkness alone is never a source. A live cone must cover the mark, and the
// configured physical object must be the first occluder on that same ray.
function shadowCoverage(level,mark,fans){
 return fans.filter(f=>!mark.sourceId||f.sourceId===mark.sourceId).some(f=>{
  const dx=mark.x-f.origin.x,dy=mark.y-f.origin.y,d=Math.hypot(dx,dy);
  const a=Math.abs(angleDelta(Math.atan2(dy,dx),f.angle));
  const energy=(1-smooth((d/f.range-C.distanceFadeStart)/(1-C.distanceFadeStart)))*(1-smooth((a/f.halfAngle-C.angularFadeStart)/(1-C.angularFadeStart)));
  if(d>=f.range||a>=f.halfAngle||energy<C.discoveryThreshold||fanIntensity(f,mark)>.01)return false;
  const hit=castRay(level,f.origin,normalize({x:dx,y:dy}),d,f.ignoreMirror);
  return hit.blocker?.id===mark.blocker&&hit.length<d-mark.r;
 });
}
class EnvironmentSystem{
 constructor(level,light,notify=()=>{},changed=()=>{}){Object.assign(this,{level,light,notify,changed})}
 update(dt){
  for(const s of this.level.seeds){
   if(!s.awake){const lit=s.light!=='conduct'&&this.light.intensityAt(s,s.light==='reflected')>C.discoveryThreshold;s.charge=lit?Math.min(1,s.charge+dt*1.5):Math.max(0,s.charge-dt*.3);if(s.charge>=1){s.awake=true;this.notify('잠든 가지가 빛을 기억합니다');this.changed()}}
   if(s.awake&&s.growth<1){s.growth=Math.min(1,s.growth+dt*.7);if(s.growth===1)this.changed()}
  }
  for(const m of this.level.shadows){
   if(!m.active){m.covered=shadowCoverage(this.level,m,this.light.fans);m.charge=m.covered?Math.min(1,m.charge+dt*1.5):Math.max(0,m.charge-dt*.7);if(m.charge>=1){m.active=true;if(m.gate)this.light.open(m.gate);this.notify('그림자가 오래된 문양을 깨웠습니다');this.changed()}}
   if(m.active&&m.raises){const o=this.level.objects.find(o=>o.id===m.raises);if(o&&o.y>o.min){o.y=Math.max(o.min,o.y-dt*130);if(o.y===o.min)this.changed()}}
  }
 }
}

return {shadowCoverage,EnvironmentSystem};})();

// src/core/InputManager.js
modules["src/core/InputManager.js"]=(()=>{
class InputManager{
 constructor(canvas){
  this.keys=new Set();this.pressed=new Set();this.released=new Set();this.mouse={x:640,y:360,right:false};this.clicks=[];this.pointers=new Map();this.touchKeys=new Map();this.lightMode=false;this.touch=matchMedia('(pointer:coarse)').matches;this.canvas=canvas;
  window.addEventListener('keydown',e=>{if(['Tab','Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code)&&!['INPUT','BUTTON','SELECT'].includes(e.target.tagName))e.preventDefault();if(!this.keys.has(e.code))this.pressed.add(e.code);this.keys.add(e.code)});
  window.addEventListener('keyup',e=>{if(this.keys.has(e.code))this.released.add(e.code);this.keys.delete(e.code)});
  canvas.addEventListener('pointerdown',e=>{e.preventDefault();this.locate(e,canvas);if(e.pointerType==='touch'){this.enableTouch();this.pointers.set(e.pointerId,'aim');if(!this.lightMode)this.clicks.push({...this.mouse,touch:true})}else{if(e.button===2)this.mouse.right=true;if(e.button===0)this.clicks.push({...this.mouse})}try{canvas.setPointerCapture(e.pointerId)}catch{}});
  canvas.addEventListener('pointermove',e=>{if(e.pointerType!=='touch'||this.pointers.get(e.pointerId)==='aim')this.locate(e,canvas)});
  const up=e=>{this.pointers.delete(e.pointerId);this.touchKeys.delete(e.pointerId);if(e.button===2&&e.pointerType!=='touch')this.mouse.right=false};window.addEventListener('pointerup',up);window.addEventListener('pointercancel',up);
  canvas.addEventListener('contextmenu',e=>e.preventDefault());window.addEventListener('blur',()=>this.clear());document.addEventListener('visibilitychange',()=>{if(document.hidden)this.clear()});
  this.buildTouch();if(this.touch)this.enableTouch();
 }
 buildTouch(){
  const root=document.createElement('div');root.id='touch-controls';root.className='hidden';root.setAttribute('aria-label','터치 조작');root.innerHTML='<div class="touch-move"><button data-key="KeyA" aria-label="왼쪽 이동">◀</button><button data-key="KeyD" aria-label="오른쪽 이동">▶</button></div><div class="touch-actions"><button data-action="light">LIGHT</button><button data-key="KeyE" id="touch-force">PUSH</button><button data-key="Space">JUMP</button><button data-key="KeyQ">RELEASE</button><button data-key="Escape">CANCEL</button><button data-key="KeyM">MAP</button><button data-key="KeyC" aria-label="빛결 옮기기 Cut/Paste">옮기기</button><button data-key="Tab">슬롯</button></div>';
  document.getElementById('stage').append(root);this.touchRoot=root;
  root.querySelectorAll('button').forEach(b=>{b.addEventListener('pointerdown',e=>{e.preventDefault();e.stopPropagation();this.enableTouch();try{b.setPointerCapture(e.pointerId)}catch{}if(b.dataset.action==='light'){this.lightMode=!this.lightMode;this.mouse.right=this.lightMode;b.classList.toggle('active',this.lightMode)}else{const k=b.dataset.key;if(!this.held(k))this.pressed.add(k);this.touchKeys.set(e.pointerId,k)}b.classList.add('held')});for(const name of ['pointerup','pointercancel','lostpointercapture'])b.addEventListener(name,e=>{const k=this.touchKeys.get(e.pointerId);this.touchKeys.delete(e.pointerId);if(k&&!this.held(k))this.released.add(k);b.classList.remove('held')})});
 }
 enableTouch(){this.touch=true;document.body.classList.add('touch-mode')}
 sync(state,mode){this.touchRoot.classList.toggle('hidden',!this.touch||state!=='PLAYING');document.getElementById('touch-force').textContent=mode||'USE';this.touchRoot.querySelector('[data-action=light]').classList.toggle('active',this.lightMode)}
 locate(e,c){const b=c.getBoundingClientRect();this.mouse.x=(e.clientX-b.left)*1280/b.width;this.mouse.y=(e.clientY-b.top)*720/b.height}
 held(k){return this.keys.has(k)||[...this.touchKeys.values()].includes(k)}
 hit(k){return this.pressed.has(k)}
 up(k){return this.released.has(k)}
 endFrame(){this.released.clear();this.pressed.clear();this.clicks=[]}
 clear(){this.released.clear();this.keys.clear();this.touchKeys.clear();this.pointers.clear();this.pressed.clear();this.clicks=[];this.lightMode=false;this.mouse.right=false;this.touchRoot?.querySelectorAll('.held,.active').forEach(b=>b.classList.remove('held','active'))}
}

return {InputManager};})();

// src/player/Player.js
modules["src/player/Player.js"]=(()=>{
const {bridgePoint}=modules["src/core/Geometry.js"];
const {clamp,overlap}=modules["src/core/Math.js"];
const {colliders,ringPosition}=modules["src/level/LevelData.js"];
class Player{
 constructor(x=160,y=550){this.x=x;this.y=y;this.vx=0;this.vy=0;this.w=28;this.h=56;this.grounded=false;this.facing=1;this.coyote=0;this.buffer=0;this.state='Idle';this.animTime=0;this.support=null}
 get rect(){return {x:this.x-this.w/2,y:this.y-this.h,w:this.w,h:this.h}}
 update(dt,input,level){
  const pushed=this.pushSynchronized;this.pushSynchronized=false;const oldX=this.x,previousSupport=this.support,wasGrounded=this.grounded;
  const direction=(input.held('KeyD')||input.held('ArrowRight')?1:0)-(input.held('KeyA')||input.held('ArrowLeft')?1:0);
  const target=direction*(this.pushing?this.pushSpeed:240),acc=direction?1450:1800;if(!pushed)this.vx+=clamp(target-this.vx,-acc*dt,acc*dt);if(direction)this.facing=direction;
  this.coyote=this.grounded?.13:Math.max(0,this.coyote-dt);this.buffer=input.hit('Space')?.15:Math.max(0,this.buffer-dt);
  if(this.buffer>0&&this.coyote>0){this.vy=-660;this.buffer=0;this.coyote=0;this.grounded=false}
  if(!input.held('Space')&&this.vy< -230)this.vy+=1500*dt;
  const solids=colliders(level);if(!pushed)this.x+=this.vx*dt;
  for(const r of solids)if(!r.oneWay&&overlap(this.rect,r)){if(this.grounded&&this.y>=r.y&&this.y-r.y<=12){this.y=r.y;continue}this.x=this.vx>0?r.x-this.w/2:r.x+r.w+this.w/2;this.vx=0}
  const oldFeet=this.y;this.vy=Math.min(this.vy+1450*dt,900);this.y+=this.vy*dt;this.grounded=false;this.support=null;
  for(const r of solids)if((!r.oneWay||this.vy>=0&&oldFeet<=r.y+(r.dock?6:.001))&&overlap(this.rect,r)){if(this.vy>=0&&oldFeet<=r.y+6){this.y=r.y;this.grounded=true;this.support=r.id||null}else if(this.vy<0){this.y=r.y+r.h+this.h}this.vy=0}
  if(this.vy>=0)for(const th of level.threads.filter(t=>t.kind==='bridge'&&(t.age??1)>=.65)){
   const pts=th.ids.map(id=>ringPosition(level,level.rings.find(r=>r.id===id)));const [a,b]=pts;
   const span=b.x-a.x;if(Math.abs(span)<1e-6)continue;
   const t=(this.x-a.x)/span,oldT=(oldX-a.x)/span;if(t<0||t>1)continue;
   const y=bridgePoint(a,b,t).y,oldY=bridgePoint(a,b,clamp(oldT,0,1)).y;
   // Only a top-to-bottom crossing, or continuity of an already supported walk.
   // A generous below-surface tolerance used to snap falling feet upwards.
   const continuing=previousSupport==='thread:'+th.id&&wasGrounded&&Math.abs(oldFeet-oldY)<.05;
   const entry=wasGrounded&&Math.abs(oldFeet-oldY)<=3&&Math.min(Math.abs(this.x-a.x),Math.abs(this.x-b.x))<=this.w/2;
   if(((oldFeet<=oldY+.001&&this.y>=y)||continuing||entry)&&(!this.grounded||y<this.y)){this.y=y;this.vy=0;this.grounded=true;this.support='thread:'+th.id}
  }
  if(this.grounded&&!wasGrounded)this.landTime=.1;else this.landTime=Math.max(0,(this.landTime||0)-dt);
  this.x=clamp(this.x,20,level.width-50);const state=!this.grounded?(this.vy<0?'Jump':'Fall'):this.landTime>0?'Land':Math.abs(this.vx)>15?'Run':'Idle';if(state!==this.state)this.animTime=0;this.state=state;this.animTime+=dt;
 }
}


return {Player};})();

// src/systems/ThreadSystem.js
modules["src/systems/ThreadSystem.js"]=(()=>{
const {boxCable,cablePoints}=modules["src/systems/BoxCable.js"];
const {moveObject}=modules["src/systems/ObjectMotion.js"];
const {distance,pointSegment,normalize,overlap,rayRect}=modules["src/core/Math.js"];
const {ringPosition,colliders,ringAvailable}=modules["src/level/LevelData.js"];
const {assignConnectionRoles,ringRole}=modules["src/systems/ConnectionRoles.js"];
const {learnFact}=modules["src/systems/LearningSystem.js"];
const movableRing=r=>!!r.object&&r.role!=='anchor';
function bridgeBlocked(level,a,b){const delta={x:b.x-a.x,y:b.y-a.y},length=Math.hypot(delta.x,delta.y),dir=normalize(delta);return [...level.solids,...level.gates.filter(g=>!g.open)].some(r=>{const onTop=q=>q.x>=r.x-1&&q.x<=r.x+r.w+1&&Math.abs(q.y-r.y)<=3;const shape=onTop(a)||onTop(b)?{...r,y:r.y+12,h:r.h-12}:r;const t=rayRect(a,dir,shape);return t!==null&&t>1&&t<length-1})}
class ThreadSystem{
 constructor(level,notify=()=>{},changed=()=>{}){this.level=level;assignConnectionRoles(level);this.notify=notify;this.changed=changed;this.path=[];this.inspected=null;this.selectedTensionThreadId=null;this.inspectedThreadId=null;this.hoveredThreadId=null;this.pushRearm=false;this.forceHeld=false;this.selectionRegion=level.currentRegion;this.fading=[];this.pulling=false}
 get selected(){return this.level.threads.find(t=>t.id===this.selectedTensionThreadId)||null}
 set selected(t){if(!t){this.clearSelection();this.inspectedThreadId=null}else if(this.validTension(t)){if(this.forceHeld&&this.selectedTensionThreadId!==t.id)this.pushRearm=true;this.selectedTensionThreadId=t.id;this.selectionRegion=this.level.currentRegion}}
 clearSelection(){if(this.selectedTensionThreadId&&this.forceHeld)this.pushRearm=true;this.selectedTensionThreadId=null;this.pulling=false}
 validTension(t){if(boxCable(this.level,t))return t.ids.every(id=>ringAvailable(this.level,this.ring(id)));if(!t||t.kind!=='tension'||![2,3].includes(t.ids.length)||new Set(t.ids).size!==t.ids.length)return false;const rr=t.ids.map(id=>this.ring(id));if(rr.some(r=>!r||!ringAvailable(this.level,r)||ringRole(this.level,r)!=='tension')||rr.some(r=>r.group!==rr[0].group)||rr.filter(movableRing).length!==1)return false;const moving=rr.find(movableRing),obj=this.level.objects.find(o=>o.id===moving.object);return !!obj&&!obj.fixed&&obj.isPullable!==false&&(rr.length===3?rr[1].type==='pulley'&&!movableRing(rr[0])&&movableRing(rr[2]):rr.every(r=>r.type!=='pulley'&&!r.requiresPulley))}
 hitThread(p,zoom=p.zoom||1){let nearest=null,best=(p.touch?20:10);for(const t of this.level.threads){if(t.kind==='tension'&&!this.validTension(t))continue;const rr=t.ids.map(id=>this.ring(id));if(rr.some(r=>!r||!ringAvailable(this.level,r)))continue;const pp=cablePoints(this.level,t,rr.map(r=>ringPosition(this.level,r)));for(let i=1;i<pp.length;i++){const d=pointSegment(p,pp[i-1],pp[i])*zoom;if(d<best){best=d;nearest=t}}}return nearest}
 hoverAt(p,zoom=1){const endpoint=this.level.rings.some(r=>ringAvailable(this.level,r)&&distance(p,ringPosition(this.level,r))*zoom<(p.touch?36:18));this.hoveredThreadId=endpoint?null:this.hitThread(p,zoom)?.id||null;return this.hoveredThreadId}
 ring(id){return this.level.rings.find(r=>r.id===id)}
 validNext(r){if(!ringAvailable(this.level,r)||this.path.includes(r.id))return false;if(this.path.length===1&&r.boxCable)return this.ring(this.path[0]).object===r.boxCable.input;if(!this.path.length)return r.type!=='pulley'&&(!this.inspected||(r.group===this.ring(this.inspected)?.group&&!movableRing(r)));const first=this.ring(this.path[0]);if(first.group!==r.group)return false;
  if(ringRole(this.level,first)!==ringRole(this.level,r))return false;
  if(this.path.length===1&&movableRing(first)&&movableRing(r))return false;
  const candidate=[...this.path,r.id],existing=this.level.threads.some(t=>candidate.every(id=>t.ids.includes(id)));
  if(!existing){const limit=this.level.connectionLimits?.[first.group];if(limit&&this.level.threads.filter(t=>this.ring(t.ids[0]).group===first.group).length>=limit)return false;for(const id of candidate){const a=this.ring(id);if(a.capacity&&this.level.threads.filter(t=>t.ids.includes(id)).length>=a.capacity)return false}}
  if(first.type==='conduct')return r.type==='conduct';if(r.type==='conduct')return false;
  if(this.path.length===1){if(r.type==='pulley')return !movableRing(first);if(first.requiresPulley||r.requiresPulley)return false;if(!movableRing(first)&&!movableRing(r)){if(ringRole(this.level,first)==='tension')return false;const a=ringPosition(this.level,first),b=ringPosition(this.level,r);if(Math.abs(b.y-a.y)>Math.abs(b.x-a.x)*1.05||distance(a,b)>(first.maxLength||r.maxLength||950)||bridgeBlocked(this.level,a,b))return false}return true}
  return this.path.length===2&&movableRing(r)&&this.ring(this.path[1]).type==='pulley';
 }
 click(p){let r=this.level.rings.filter(r=>ringAvailable(this.level,r)).sort((a,b)=>distance(p,ringPosition(this.level,a))-distance(p,ringPosition(this.level,b))).find(r=>distance(p,ringPosition(this.level,r))*(p.zoom||1)<(p.touch?36:18));
  if(r){this.clearSelection();this.inspectedThreadId=null;r.flash=1;if(r.type==='pulley'&&!this.path.length){this.inspected=r.id;this.notify('고정 고리 → 도르래 → 물체 고리 · 연결 후 주황 실 클릭 → E');return}if(this.path.includes(r.id)){this.path=[];return}if(!this.validNext(r)){r.invalid=1;this.notify(this.path.length&&this.level.threads.some(t=>t.ids.includes(this.path[0]))?'기존 실을 클릭하고 Q로 풀어 주세요.':'연결 불가 · 기능/경로/순서/남은 연결 수를 확인하세요 · Q 취소');return}
   this.path.push(r.id);this.inspected=null;if(this.path.length===1){this.selected=null;if(r.ftueA1)this.notify('','a1Select');return}if(r.type==='pulley'&&!r.boxCable){this.notify('◇ → ◉ → □  물체의 고리를 선택하세요');return}
   const ids=[...this.path],rr=ids.map(id=>this.ring(id));const kind=rr[0].type==='conduct'?'conduct':rr.some(movableRing)?'tension':'bridge';
   if(kind==='bridge'){const [a,b]=rr.map(r=>ringPosition(this.level,r));if(Math.abs(b.y-a.y)>Math.abs(b.x-a.x)*1.05){this.path=[];this.notify('길이 너무 가파릅니다 · 움직이는 고리의 높이를 조절하세요');return}}
   if(kind==='bridge'&&distance(ringPosition(this.level,rr[0]),ringPosition(this.level,rr[1]))>(rr[0].maxLength||rr[1].maxLength||950)){this.path=[];this.notify('이 매듭은 너무 멀리 떨어져 있어요');return}
   if(kind==='bridge'&&bridgeBlocked(this.level,ringPosition(this.level,rr[0]),ringPosition(this.level,rr[1]))){this.path=[];this.notify('석조 구조물이 길을 가로막고 있어요');return}
   const existing=this.level.threads.find(t=>t.ids.length===ids.length&&t.ids.every(id=>ids.includes(id)));
   let t=existing;if(!t){t={id:ids.join(':'),ids,kind,pulse:0,sent:false,age:0};this.level.threads.push(t);for(const ring of rr)ring.flash=1;this.changed()}
   if(kind==='tension'){learnFact(this.level,'tensionConnected');this.notify('주황색 장력 실을 직접 클릭해 선택하세요 · 그다음 E 유지','connect')}else{this.inspectedThreadId=t.id;this.notify(kind==='bridge'?'빛의 길이 이어졌습니다':'가까운 파란 전도 고리에 빛을 건네세요','connect')}
   this.path=[];return;
  }
  this.inspected=null;this.path=[];const t=this.hitThread(p);this.clearSelection();this.inspectedThreadId=null;if(t?.kind==='tension'){this.selected=t;learnFact(this.level,'tensionSelected');this.notify('장력 실 선택 · E 유지로 당기기 · Q 해제');this.motionNotice=false}else if(t){this.inspectedThreadId=t.id;this.notify(t.kind==='bridge'?'금빛 실 다리 · Q로 풀기':'하늘색 전도 실 · 빛 전달 · Q로 풀기')}
 }
 remove(){if(this.inspected&&!this.selected){this.inspected=null;return}this.inspected=null;if(this.path.length){this.path=[];return}const t=this.selected||this.level.threads.find(t=>t.id===this.inspectedThreadId);if(t){this.fading.push({...t,life:.45});this.level.threads=this.level.threads.filter(a=>a!==t);this.clearSelection();this.inspectedThreadId=null;this.changed();this.notify('실을 풀었습니다')}}
 update(dt,input,player){for(const r of this.level.rings)if(r.type==='pulley'){r.pulling=false;r.blocked=false}for(const t of this.level.threads)t.activeTension=false;
  if(!input.held('KeyE')||input.hit('KeyE'))this.pushRearm=false;this.forceHeld=input.held('KeyE');
  if(this.selectedTensionThreadId&&(!this.validTension(this.selected)||this.selectionRegion!==this.level.currentRegion)){this.clearSelection();this.notify('장력 경로가 올바르게 연결되지 않았습니다 · 선택 해제')}
  this.fading=this.fading.filter(t=>(t.life-=dt)>0);if(input.hit('KeyQ'))this.remove();this.pulling=input.held('KeyE')&&!this.pushRearm&&!!this.selected&&!boxCable(this.level,this.selected);if(!this.pulling||dt<=0)return;this.selected.activeTension=true;
  const rr=this.selected.ids.map(id=>this.ring(id)),moving=rr.find(movableRing),obj=this.level.objects.find(o=>o.id===moving.object);
  const target=rr.length===3?ringPosition(this.level,rr[1]):ringPosition(this.level,rr.find(r=>!movableRing(r)));const origin=ringPosition(this.level,moving),v=normalize({x:target.x-origin.x,y:target.y-origin.y});
  const pulley=rr.find(r=>r.type==='pulley');if(pulley)pulley.pulling=true;
  if(pulley?.pulleyKind==='light'&&!pulley.powered){this.pulling=false;this.selected.activeTension=false;if(!this.blockedNotice){this.notify('수신기에 빛을 먼저 보내세요 · 청록 도르래가 꺼져 있습니다');this.blockedNotice=true}return}this.blockedNotice=false;
  if(obj.fixed||obj.isPullable===false)return;
  if(obj.axis==='angle'){const pivot={x:obj.x+(obj.pivot?.x??obj.w/2),y:obj.y+(obj.pivot?.y??obj.h/2)},arm={x:origin.x-pivot.x,y:origin.y-pivot.y},torque=arm.x*v.y-arm.y*v.x;if(Math.abs(torque)<.01)return;const old=obj.angle||0;obj.angle=Math.max(obj.min,Math.min(obj.max,old+Math.sign(torque)*.65*dt*(obj.properties?.includes('SPEED')?2.4:1)));if(obj.angle!==old)this.moved();else if(pulley)pulley.blocked=true;return}
  const raw=(obj.axis==='x'?v.x:v.y)*100*dt*(obj.properties?.includes('SPEED')?2.4:1)/Math.max(.5,obj.friction||1),gap=target[obj.axis]-origin[obj.axis],amount=Math.sign(raw)*Math.min(Math.abs(raw),Math.abs(gap));if(moveObject(this.level,obj,amount,player))this.moved();else if(pulley)pulley.blocked=true;
 }
 moved(){this.dirty=true;learnFact(this.level,'tensionMoved');if(!this.motionNotice){this.motionNotice=true;this.notify('장력이 전달되어 물체가 움직였습니다')}}
 flush(){if(this.dirty){this.dirty=false;this.changed()}}
}

return {movableRing,bridgeBlocked,ThreadSystem};})();

// src/stages/Stage1Save.js
modules["src/stages/Stage1Save.js"]=(()=>{
// Only the current registry may restore progress. Old room IDs never unlock new puzzles.
const array=v=>Array.isArray(v)?v:[];
const fact=c=>c.ftue||(c.all||[]).map(fact).find(Boolean);
function prepareStage1Save(l,d){
 if(!l.cleanStage1)return;
 if(d.checkpoint==='ruins-portal-record')d.checkpoint='ruins-final-record';
 const valid=new Set(l.areaPuzzles.map(p=>p.puzzleId)),old=d.stageRevision!==l.stageRevision;
 if(d.stageRevision===3){
  // A1-A4 are identical. A5 is a new problem set and must not inherit old completion.
  const stable=new Set(l.areas.slice(0,4).map(a=>a.areaId)),owned=(key,id)=>l[key].some(e=>e.id===id&&stable.has(e.areaId));
  d.areaPuzzles=array(d.areaPuzzles).filter(id=>l.areaPuzzles.some(p=>p.puzzleId===id&&stable.has(p.areaId)));
  d.areas=array(d.areas).filter(a=>stable.has(a.areaId));
  d.objects=l.objects.map(o=>stable.has(o.areaId)?array(d.objects).find(v=>v.id===o.id)||{id:o.id,x:o.x,y:o.y,properties:[...o.properties]}:{id:o.id,x:o.x,y:o.y,properties:[...o.properties]});
  d.threads=array(d.threads).filter(t=>t.ids?.every(id=>owned('rings',id)));
  for(const [field,key]of [['gates','gates'],['devices','devices'],['receivers','receivers'],['revealed','rings'],['powered','rings'],['solved','puzzles']])d[field]=array(d[field]).filter(id=>owned(key,id));
  d.circuits=array(d.circuits).filter(c=>owned('receivers',c.id));d.pulleys=array(d.pulleys).filter(c=>owned('rings',c.id));
  d.ftue={...d.ftue,workshopVersion:4,done:array(d.ftue?.done).filter(s=>!s.startsWith('a5-')&&!s.startsWith('a6-')&&s!=='restoration-crossed'),used:Object.fromEntries(Object.entries(d.ftue?.used||{}).filter(([k])=>!k.startsWith('a5')&&!k.startsWith('a6')&&!k.startsWith('ferry')))};
  d.completed=false;d.ending=false;d.flows={a:false};d.portals=[];d.focusSeen=array(d.focusSeen).filter(id=>id!=='power:ruins');d.powerReported=[];
  if(!l.checkpoints.some(c=>c.id===d.checkpoint&&stable.has(c.areaId))){d.checkpoint='ftue-a5';d.position=null;d.lastSafe=null}
  d.stageRevision=l.stageRevision;
 }
 if(old&&d.stageRevision!==l.stageRevision){
  const a1=d.ftueA1?.version===1?structuredClone(d.ftueA1):{version:1,done:[],shown:[],hints:{},actions:{}};
  // A1 retains exactly the same four authored tasks. Other old completion flags are discarded.
  d.ftueA1=a1;d.areaPuzzles=array(a1.done).map(s=>'a-first/ftue/'+s).filter(id=>valid.has(id));
  d.ftue={version:1,workshopVersion:4,done:[],shown:[],hints:{},used:{}};
  d.objects=l.objects.map(({id,x,y,properties})=>({id,x,y,properties:[...properties]}));
  d.inventory=[0,1].map(i=>array(d.inventory)[i]==='GIANT'?'GIANT':null);
  let held=d.inventory.filter(Boolean).length;
  for(const v of [...d.objects].reverse())if(held&&v.properties.includes('GIANT')){v.properties=[];const o=l.objects.find(o=>o.id===v.id);v.x=o.x+o.w/3;v.y=o.y+o.h-o.base.h;held--}
  d.threads=array(d.threads).filter(t=>t.kind==='bridge'&&t.ids?.every(id=>l.rings.some(r=>r.id===id&&r.ftueA1)));
  d.revealed=array(d.revealed).filter(id=>l.rings.some(r=>r.id===id&&r.ftueA1));
  for(const k of ['gates','devices','switches','receivers','solved','circuits','powered','pulleys','discovered','focusSeen','powerReported'])d[k]=[];
  d.areas=[];d.flows={a:false};d.puzzleFacts={};d.completed=false;d.ending=false;d.tutorialCompleted=false;
  d.checkpoint=a1.done?.includes('application')?'a-machinery':a1.done?.includes('bridge')?'a1-bridge-record':a1.done?.includes('movement')?'a1-discovery-record':'main-start';
  d.position=null;d.lastSafe=null;d.learning={...d.learning,done:[],facts:{},knownCheckpoints:[],activatedCheckpoints:[],knownReceivers:[]};
 }
 d.areaPuzzles=array(d.areaPuzzles).filter(id=>valid.has(id));
 // Accept only a completed prefix; records from later zones cannot skip their prerequisites.
 let prefix=0;
 for(const a of l.areas){const prior=prefix===l.areas.indexOf(a);if(!prior)d.areaPuzzles=d.areaPuzzles.filter(id=>!a.requiredPuzzleIds.includes(id));else if(a.requiredPuzzleIds.every(id=>d.areaPuzzles.includes(id)))prefix++}
 const completed=new Set(d.areaPuzzles),allowed=new Set(l.areaPuzzles.filter(p=>completed.has(p.puzzleId)).map(p=>fact(p.condition)).filter(Boolean));
 l.ftue={version:1,workshopVersion:4,done:[...new Set(array(d.ftue?.done).filter(s=>allowed.has(s)))],shown:array(d.ftue?.shown),entryGuides:Object.fromEntries(Object.entries(d.ftue?.entryGuides||{}).filter(([key,v])=>['1','2','3','4'].includes(key)&&['not_started','showing','learned'].includes(v?.state)).map(([key,v])=>[key,{state:v.state}])),hints:{...d.ftue?.hints},used:{...d.ftue?.used}};
 d.ftue=l.ftue;d.tutorialCompleted=l.ftue.done.includes('conduct')&&l.ftue.done.includes('combined-crossed');
 d.areas=array(d.areas).filter(a=>l.areas.some(v=>v.areaId===a.areaId));
 const cp=l.checkpoints.find(c=>c.id===d.checkpoint),zone=cp?l.route.findIndex(z=>cp.x<z.to):99;
 if(!cp||zone>prefix){d.checkpoint=['main-start','a-machinery','ftue-a3','ftue-a4','ftue-a5','ftue-a6','ruins-final-record'][prefix];d.position=null;d.lastSafe=null}
 d.stageRevision=l.stageRevision;
}

return {prepareStage1Save};})();

// src/save/SaveManager.js
modules["src/save/SaveManager.js"]=(()=>{
const {restoreA1}=modules["src/stages/A1FTUE.js"];
const {prepareStage1Save}=modules["src/stages/Stage1Save.js"];
const {updatePortals}=modules["src/stages/PortalSystem.js"];
const {powerStatus,updatePower,powerCheckpoint}=modules["src/systems/PowerSystem.js"];
const {updateTutorialFlow}=modules["src/stages/TutorialFlow.js"];
const {updateCircuits}=modules["src/systems/CircuitSystem.js"];
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {LESSONS}=modules["src/systems/LearningSystem.js"];
const {createWorld,updateWorld}=modules["src/level/WorldData.js"];
const {colliders,ringPosition,ringAvailable}=modules["src/level/LevelData.js"];
const {applySize}=modules["src/systems/RedactSystem.js"];
const {bridgePoint}=modules["src/core/Geometry.js"];
const {overlap}=modules["src/core/Math.js"];
const SAVE_KEY='lighknot-save-v3.6';
const array=v=>Array.isArray(v)?v:[];
class SaveManager{
 constructor(storage){this.available=true;try{this.storage=storage??globalThis.localStorage}catch{this.available=false}}
 read(){for(const key of [SAVE_KEY,'lighknot-save-v3.5','lighknot-save-v3.3','lighknot-save-v3.2','lighknot-save-v3.1','lighknot-save-v3.0','lighknot-save-v2.9'])try{const d=JSON.parse(this.storage?.getItem(key)||'null');if([10,11,12,13,14,15].includes(d?.version)&&d.world&&typeof d.world==='object')return d}catch{}return null}
 hasLegacy(){return ['lighknot-save-v2.9','lighknot-save-v2.6','lighknot-save-v2.5','lighknot-save-v2.4','lighknot-save-v2.3','lighknot-save-v2.2','lighknot-save-v2.0','lighknot-save-v1.3'].some(k=>{try{return !!this.storage?.getItem(k)}catch{return false}})}
 snapshot(l,p){
  return {...(l.cleanStage1?{stageRevision:l.stageRevision}:{}),...(l.ftue?{ftue:structuredClone(l.ftue)}:{}),...(l.ftueA1?{ftueA1:{version:1,done:l.ftueA1.done,shown:l.ftueA1.shown,hints:l.ftueA1.hints,actions:l.ftueA1.actions}}:{}),portals:(l.portals||[]).map(({id,active})=>({id,active})),layoutVersion:l.layoutVersion||38,tutorialCompleted:!!l.tutorialCompleted,areaPuzzles:l.areaPuzzles.filter(p=>p.completed).map(p=>p.puzzleId),areas:l.areas.map(({areaId,completedPuzzleIds,areaReceiverId,areaReceiverState,activationCommitted})=>({areaId,completedPuzzleIds,areaReceiverId,areaReceiverState,activationCommitted})),puzzleFacts:l.puzzleFacts,circuits:l.receivers.filter(r=>r.circuit).map(r=>({id:r.id,state:r.circuitState})),puzzleRegistry:l.puzzles.map(({puzzleId,regionId,requiredForRegion,puzzleState,receiverId,linkedSavePointId})=>({puzzleId,regionId,requiredForRegion,puzzleState,receiverId,linkedSavePointId})),RUINS_POWER:powerStatus(l).ruins,GARDEN_POWER:powerStatus(l).garden,CENTRAL_ELEVATOR_UNLOCKED:powerStatus(l).unlocked,power:powerStatus(l),powerReported:l.powerReported||[],learning:l.learning?{done:l.learning.done,facts:l.learning.facts,hints:l.learning.hints,knownCheckpoints:l.learning.knownCheckpoints,activatedCheckpoints:l.learning.activatedCheckpoints,knownReceivers:l.learning.knownReceivers||[],autoCheckpoint:l.learning.autoCheckpoint}:null,checkpoint:l.checkpoint,position:p?.grounded?{x:p.x,y:p.y}:l.lastSafe,currentRegion:l.currentRegion,lastSafe:l.lastSafe,
   objects:l.objects.map(({id,x,y,angle,properties,pushedDistance})=>({id,x,y,angle,properties,...(l.cleanStage1&&pushedDistance?{pushedDistance}:{})})),revealed:l.rings.filter(r=>r.revealed).map(r=>r.id),powered:l.rings.filter(r=>r.powered).map(r=>r.id),pulleys:l.rings.filter(r=>r.type==='pulley').map(({id,rotation})=>({id,rotation:rotation||0})),
   gates:l.gates.filter(g=>g.open).map(g=>g.id),receivers:l.receivers.filter(r=>r.lit).map(r=>r.id),threads:l.threads.map(({activeTension,...t})=>t),solved:l.puzzles.filter(p=>p.solved).map(p=>p.id),
   seeds:l.seeds.map(({id,awake,growth})=>({id,awake,growth})),shadows:l.shadows.filter(s=>s.active).map(s=>s.id),lifts:l.lifts.map(({id,target})=>({id,target})),
   devices:l.devices.filter(d=>d.active).map(d=>d.id),switches:l.switches.filter(s=>s.active).map(s=>s.id),stats:l.stats,
   inventory:l.inventory,activeSlot:l.activeSlot,discovered:l.discovered,seenPassages:l.seenPassages,shortcuts:l.shortcuts,flows:l.flows,regionLight:l.regionLight,focusSeen:l.focusSeen,
   completed:l.completed,ending:l.ending,altarReady:l.altarReady,lightingState:l.lightingState==='REVEALING'?'FULLY_LIT':l.lightingState};
 }
 write(l,p){try{this.storage.setItem(SAVE_KEY,JSON.stringify({version:15,world:this.snapshot(l,p)}));return true}catch{this.available=false;return false}}
 restore(data=null,stage=null,replay=false){
  const l=createWorld(stage||data?.stageId||null),d=replay?null:[10,11,12,13,14,15].includes(data?.version)?structuredClone(data.world):null;
  if(l.stageMode){l.stageCompletions=data?.stageCompletions||[];l.learning.done=(data?.tutorialDone||[]).filter(id=>LESSONS.some(s=>s.id===id));updatePower(l,0,{silent:true})}if(!d)return l;
  if(l.stageKey==='ruins'&&d.layoutVersion!==39)for(const o of array(d.objects)){if(l.mainRoomObjectIds.includes(o.id))o.x+=3200;if(o.id==='a-explore'){o.x=5800;if(o.y>5150)o.y=5150}}
  if(data.version<15){for(const v of array(d.objects)){const o=l.objects.find(o=>o.id===v.id);if(!o)continue;if(o.y<2900&&v.y<2900)v.y+=220;const m=l.tutorialMoves[v.id];if(m)v.x+=m.dx}if(array(d.learning?.done).includes('cut'))d.learning.done.push('concept','storage');if(array(d.learning?.done).includes('giant'))d.learning.done.push('paste')}
  prepareStage1Save(l,d);
  const used={GIANT:0,SPEED:0},quota=p=>l.propertySupplies.filter(s=>s.property===p).length;
  for(const o of l.objects){
   const v=array(d.objects).find(v=>v.id===o.id);if(!v){o.properties=[];applySize(o,false);continue;}
   const properties=[...new Set(array(v.properties))].filter(p=>['GIANT','SPEED'].includes(p)&&o.accepts.includes(p)&&used[p]<quota(p));
   if(l.cleanStage1&&Number.isFinite(v.pushedDistance))o.pushedDistance=Math.max(0,v.pushedDistance);properties.forEach(p=>used[p]++);o.properties=properties;applySize(o,properties.includes('GIANT'));
   if(Number.isFinite(v.x)&&v.x>=0&&v.x<l.width)o.x=v.x;
   if(Number.isFinite(v.y)&&v.y>=0&&v.y<l.height)o.y=v.y;
   if(o.axis==='angle'&&Number.isFinite(v.angle))o.angle=Math.max(o.min,Math.min(o.max,v.angle));
  }
  l.inventory=[0,1].map(i=>{const p=array(d.inventory)[i];if(!['GIANT','SPEED'].includes(p)||used[p]>=quota(p))return null;used[p]++;return p});
  // Malformed or old property records cannot silently destroy the only source.
  for(const supply of l.propertySupplies){const p=supply.property,o=l.objects.find(o=>o.id===supply.id);if(used[p]>=quota(p)||o.properties.includes(p))continue;o.properties.push(p);if(p==='GIANT')applySize(o,true);Object.assign(o,supply.home);used[p]++}
  if(d.learning&&typeof d.learning==='object'){const u=l.learning;u.done=[...new Set([...u.done,...array(d.learning.done)])].filter(id=>LESSONS.some(s=>s.id===id));u.facts={...d.learning.facts};u.hints={...d.learning.hints};for(const key of ['knownCheckpoints','activatedCheckpoints'])u[key]=array(d.learning[key]).filter(id=>l.checkpoints.some(c=>c.id===id));u.manualCheckpoint=!!d.learning.manualCheckpoint;}
  l.learning.knownReceivers=array(d.learning?.knownReceivers).filter(id=>l.receivers.some(r=>r.id===id));l.learning.autoCheckpoint=!!(d.learning?.autoCheckpoint||d.learning?.manualCheckpoint);
  restoreA1(l,d);
  l.activeSlot=d.activeSlot===1?1:0;
  for(const [key,flag,field]of [['switches','active','switches'],['devices','active','devices'],['shadows','active','shadows'],['gates','open','gates'],['receivers','lit','receivers'],['puzzles','solved','solved']])for(const o of l[key])o[flag]=array(d[field]).includes(o.id);
  for(const r of l.rings){r.revealed=r.revealed||array(d.revealed).includes(r.id);r.powered=array(d.powered).includes(r.id);r.rotation=Number(array(d.pulleys).find(p=>p.id===r.id)?.rotation)||0}
  for(const s of l.seeds){const v=array(d.seeds).find(v=>v.id===s.id);if(v){s.awake=!!v.awake;s.growth=Math.max(0,Math.min(1,+v.growth||0))}}
  for(const lift of l.lifts){const v=array(d.lifts).find(v=>v.id===lift.id);if(v&&lift.stops.includes(v.target))lift.target=v.target}
  l.threads=array(d.threads).filter(t=>['bridge','conduct','tension'].includes(t.kind)&&Array.isArray(t.ids)&&t.ids.length>=2&&t.ids.length<=3&&new Set(t.ids).size===t.ids.length&&t.ids.every(id=>l.rings.some(r=>r.id===id&&ringAvailable(l,r)))).map(t=>({...t,age:1,activeTension:false}));
  l.discovered=array(d.discovered).filter(id=>l.puzzles.some(p=>p.id===id));l.seenPassages=array(d.seenPassages).filter(id=>l.passages.some(p=>p.id===id));l.shortcuts=array(d.shortcuts).filter(id=>l.passages.some(p=>p.id===id&&p.shortcut));l.focusSeen=array(d.focusSeen).filter(v=>typeof v==='string');
  for(const r of l.regions){l.flows[r.id]=!!d.flows?.[r.id];l.regionLight[r.id]=l.flows[r.id]?.65:0}
  l.puzzleFacts={'garden-machine-used':!!d.puzzleFacts?.['garden-machine-used']};
  if(data.version<12&&(l.learning.done.includes('speed')||array(d.solved).includes('b-flow'))&&conditionMet(l,{device:'garden-clutch'}))l.puzzleFacts['garden-machine-used']=true;
  for(const p of l.areaPuzzles)p.completed=data.version>=13?array(d.areaPuzzles).includes(p.puzzleId):array(d.solved).includes(p.areaId)||conditionMet(l,p.condition);
  const legacy={'a-first':'circuit-first','a-machinery':'circuit-machinery','a-transfer':'size-eye','b-growth':'circuit-growth','b-flow':'circuit-flow'};
  for(const a of l.areas){const r=l.receivers.find(r=>r.id===a.areaReceiverId),complete=a.requiredPuzzleIds.length>0&&a.requiredPuzzleIds.every(id=>l.areaPuzzles.find(p=>p.puzzleId===id)?.completed),record=array(d.areas).find(x=>x.areaId===a.areaId),old=array(d.circuits).find(c=>c.id===legacy[a.areaId]);r.lit=complete&&(data.version>=13?record?.areaReceiverState==='ACTIVE':data.version===12&&old?.state==='ACTIVE');r.charge=r.lit?1:0;}
  updateCircuits(l,0,{silent:true});l.powerReported=array(d.powerReported).filter(id=>['ruins','garden'].includes(id));updatePower(l,0,{silent:true});l.powerReported=l.powerReported.filter(id=>l.power[id]);
  const cp=powerCheckpoint(l,d.checkpoint);if(cp){l.checkpoint=cp.id;l.spawn={x:cp.x,y:cp.y}}
  const valid=pos=>{
   if(!pos||!Number.isFinite(pos.x)||!Number.isFinite(pos.y)||pos.x<20||pos.x>l.width-50||pos.y<0||pos.y>l.height-80)return false;
   if(colliders(l).some(r=>overlap({x:pos.x-14,y:pos.y-56,w:28,h:56},r)))return false;
   if(colliders(l).some(r=>pos.x+14>r.x&&pos.x-14<r.x+r.w&&Math.abs(pos.y-r.y)<3))return true;
   return l.threads.filter(t=>t.kind==='bridge').some(t=>{const [a,b]=t.ids.map(id=>ringPosition(l,l.rings.find(r=>r.id===id))),u=(pos.x-a.x)/(b.x-a.x);return u>=0&&u<=1&&Math.abs(pos.y-bridgePoint(a,b,u).y)<3});
  };
  if(valid(d.position))l.spawn={...d.position};else if(valid(d.lastSafe))l.spawn={...d.lastSafe};else if(!valid(l.spawn))l.spawn={...l.start};
  if(cp&&valid(cp))l.spawn={x:cp.x,y:cp.y};if(!l.stageMode&&!powerStatus(l).unlocked&&l.spawn.y<3000)l.spawn={x:cp.x,y:cp.y};l.lastSafe={...l.spawn};l.completed=!!d.completed&&(l.stageMode?!!l.receivers.find(r=>r.id===l.definition.finalReceiver)?.lit:powerStatus(l).unlocked);l.ending=!!d.ending&&l.completed;l.lightingState=l.ending?'FULLY_LIT':'PARTIALLY_LIT';l.revealProgress=l.ending?1:0;
  for(const k of ['activeSeconds','movingSeconds','interactionSeconds','observationSeconds','falls','pushSeconds'])if(Number.isFinite(d.stats?.[k]))l.stats[k]=Math.max(0,d.stats[k]);
  if(l.stageMode)l.tutorialCompleted=l.stageKey!=='ruins'||!!d.tutorialCompleted;updateTutorialFlow(l);
  updateWorld(l,l.spawn,0);updatePortals(l);
  // Completed central-elevator-era saves resume beside their new open portal.
  if(l.completed&&d.portals===undefined&&l.portals?.[0]?.active){const cp=l.checkpoints.find(c=>c.id===l.portals[0].id+'-record');l.checkpoint=cp.id;l.spawn={x:cp.x,y:cp.y};l.lastSafe={...l.spawn}}
  l.focusQueue=[];return l;
 }
}

return {SAVE_KEY,SaveManager};})();

// src/core/Audio.js
modules["src/core/Audio.js"]=(()=>{
const SOUND_PROFILES={a1Select:{notes:[740],volume:.025,length:.12,delay:0},a1Bridge:{notes:[440,660,990],volume:.035,length:.3,delay:.05},portal:{notes:[220,554,1109,1661],volume:.05,length:.5,delay:.08},lightStart:{notes:[440,660],volume:.035,length:.18,delay:.045},lightStop:{notes:[392,262],volume:.025,length:.14,delay:.035},hidden:{notes:[784,1174,1568],volume:.05,length:.34,delay:.065},receiver:{notes:[659,988],volume:.045,length:.3,delay:.07},areaActivate:{notes:[523,784,1046],volume:.055,length:.42,delay:.09},finalActivate:{notes:[392,587,784,1174],volume:.065,length:.6,delay:.1},record:{notes:[349,523,698],volume:.035,length:.3,delay:.07},connect:{notes:[587,880],volume:.035,length:.2,delay:.045},tension:{notes:[196,294],volume:.03,length:.22,delay:.05}};
class AudioManager{
 constructor(){try{this.settings={music:.35,sound:.55,reduced:false,reduceCamera:true,...JSON.parse(localStorage.getItem('lighknot-options')||'{}')}}catch{this.settings={music:.35,sound:.55,reduced:false,reduceCamera:true}}this.started=false;this.nextChord=0}
 start(){if(!this.ctx){const AC=window.AudioContext||window.webkitAudioContext;if(!AC)return;this.ctx=new AC();this.master=this.ctx.createGain();this.master.gain.value=.7;this.master.connect(this.ctx.destination);for(const key of ['music','sound']){this[key+'Bus']=this.ctx.createGain();this[key+'Bus'].gain.value=this.settings[key];this[key+'Bus'].connect(this.master)}}this.ctx.resume().catch(()=>{});this.started=true}
 setVolume(key,value){this.settings[key]=value;if(this.ctx)this[key+'Bus'].gain.setTargetAtTime(value,this.ctx.currentTime,.03);this.save()}
 tone(freq,vol=.1,length=.3,delay=0,music=false){if(!this.ctx||this.ctx.state!=='running')return;const t=this.ctx.currentTime+delay,osc=this.ctx.createOscillator(),gain=this.ctx.createGain();osc.type='sine';osc.frequency.value=freq;gain.gain.setValueAtTime(0,t);gain.gain.linearRampToValueAtTime(vol,t+.03);gain.gain.exponentialRampToValueAtTime(.0001,t+length);osc.connect(gain);gain.connect(music?this.musicBus:this.soundBus);osc.start(t);osc.stop(t+length+.1)}
 play(name){if(!this.ctx||this.ctx.state!=='running')return false;const now=this.ctx.currentTime;this.soundUntil??={};if((this.soundUntil[name]??-1)>now)return false;const notes={charge:[523,784],weave:[587,880,1174],lightLift:[784,1046,1568],mechanical:[110,165,220],select:[660],activate:[440,660,880],discover:[523,784,1046],jump:[330],land:[165],end:[262,392,523,784]},p=SOUND_PROFILES[name]||{notes:notes[name]||SOUND_PROFILES.connect.notes,volume:.045,length:.36,delay:.065};this.soundUntil[name]=now+p.length+(p.notes.length-1)*p.delay;p.notes.forEach((n,i)=>this.tone(n,p.volume,p.length,i*p.delay));return true}
 update(){if(!this.ctx||!this.started)return;const t=this.ctx.currentTime;if(t>this.nextChord){this.nextChord=t+6;const chords=[[130.81,196,293.66],[110,164.81,261.63],[98,146.83,220],[116.54,174.61,261.63]],ch=chords[Math.floor(t/6)%4];ch.forEach((n,i)=>this.tone(n,.055,8,i*.2,true));this.tone(ch[2]*2,.035,4,2,true)}}
 save(){try{localStorage.setItem('lighknot-options',JSON.stringify(this.settings))}catch{}}
}

return {SOUND_PROFILES,AudioManager};})();

// src/core/EditAffordance.js
modules["src/core/EditAffordance.js"]=(()=>{
const {screenToWorld}=modules["src/core/Camera.js"];
function drawEditAffordances(r,g,visible){
 const c=r.ctx,l=g.level;if(!l.abilities.edit)return;
 const mouse=screenToWorld(g,g.input.mouse),p=g.player;
 for(const o of l.objects.filter(visible)){
  if(!o.accepts?.length)continue;
  const selected=g.redact.selected===o.id,near=Math.hypot(p.x-o.x-o.w/2,p.y-30-o.y-o.h/2)<=520,hover=near&&mouse.x>=o.x&&mouse.x<=o.x+o.w&&mouse.y>=o.y&&mouse.y<=o.y+o.h;
  const giant=o.properties.includes('GIANT'),x=o.x+o.w/2,y=o.y+Math.min(30,o.h/2);
  c.save();c.strokeStyle=giant?'#E0BBF7':'#B4AAC9';c.globalAlpha=giant?.8:near?.5:.22;c.lineWidth=1.5;
  // The same recessed diamond marks every editable object; it is not an answer marker.
  c.beginPath();c.moveTo(x,y-7);c.lineTo(x+7,y);c.lineTo(x,y+7);c.lineTo(x-7,y);c.closePath();c.stroke();
  if(giant){c.strokeRect(x-11,y-11,22,22);for(let i=0;i<3;i++)r.glow(x+Math.sin(g.time+i*2)*Math.min(30,o.w*.35),y+Math.cos(g.time*.7+i)*18,2,'#D3B1F2',.35)}
  if(hover||selected){c.globalAlpha=selected?1:.7;c.lineWidth=selected?2:1;c.strokeRect(o.x-5,o.y-5,o.w+10,o.h+10)}
  c.restore();
  if(!selected)continue;
  const action=g.redact.action(p,o),text=action.valid?action.label:action.reason;
  c.save();c.font='15px sans-serif';c.textAlign='center';c.fillStyle=action.valid?'#E9D5FF':'#F2B5A8';
  // Keep the selected action above the body, without growing a tutorial panel.
  const ty=Math.max((g.cameraY||0)+205,o.y-28),tx=Math.max(g.camera+120,Math.min(g.camera+1160,x));
  const width=c.measureText(text).width+20;c.fillStyle='#102431e8';c.fillRect(tx-width/2,ty-17,width,24);c.fillStyle=action.valid?'#E9D5FF':'#F2B5A8';c.fillText(text,tx,ty);
  if(giant){c.fillStyle='#E0BBF7';c.fillText('GIANT — 크기의 빛결',tx,ty-29)}
  c.restore();
 }
 for(const e of l.effects||[]){if(!e.before)continue;c.save();c.globalAlpha=Math.max(0,e.life/1.1)*.5;c.strokeStyle='#C8B5ED';c.setLineDash([4,5]);c.strokeRect(e.before.x,e.before.y,e.before.w,e.before.h);c.restore()}
}

return {drawEditAffordances};})();

// src/core/PortalRenderer.js
modules["src/core/PortalRenderer.js"]=(()=>{
function drawPortals(r,g){
 const c=r.ctx;
 for(const p of g.level.portals||[]){
  const x=p.x,y=p.y-70,on=p.active,t=g.time,color=on?'#C5F8FF':'#587381';
  r.glow(x,y,110,color,on?.22:.035);c.save();c.translate(x,y);c.strokeStyle=color;c.shadowColor=color;c.shadowBlur=on?18:3;
  for(let strand=0;strand<3;strand++){
   c.lineWidth=strand===0?2.5:1.2;c.globalAlpha=on?.85:.3;c.beginPath();
   for(let i=0;i<=128;i++){const a=i/128*Math.PI*2,rad=60+Math.sin(a*8+strand*Math.PI*2/3+t*.7)*4,px=Math.cos(a)*rad,py=Math.sin(a)*rad*1.16;if(i===0||!on&&i%26<7)c.moveTo(px,py);else c.lineTo(px,py)}c.stroke();
  }
  if(on)for(let i=0;i<16;i++){const a=i*2.399+t*.25,rad=65+Math.sin(t+i)*12;c.globalAlpha=.3+Math.sin(t*1.4+i)**2*.5;c.fillStyle='#E3FCFF';c.beginPath();c.arc(Math.cos(a)*rad,Math.sin(a)*rad*1.16,1.5,0,Math.PI*2);c.fill()}
  c.restore();
  if(on&&g.state==='PLAYING'&&Math.hypot(g.player.x-p.x,g.player.y-p.y)<100){c.font='18px sans-serif';c.textAlign='center';c.fillStyle='#E3FCFF';c.fillText('E',x,y-100)}
 }
}

return {drawPortals};})();

// src/core/StagePowerRenderer.js
modules["src/core/StagePowerRenderer.js"]=(()=>{
const {powerStatus}=modules["src/systems/PowerSystem.js"];
function drawStagePower(r,g){
 const l=g.level,c=r.ctx,final=l.receivers.find(a=>a.id===l.definition.finalReceiver);
 for(const a of l.areas){const eye=l.receivers.find(r=>r.id===a.areaReceiverId);if(!a.activationCommitted)continue;c.save();c.setLineDash([3,12]);r.line([{x:eye.x,y:eye.y},{x:final.x,y:eye.y},{x:final.x,y:final.y}],'#70CFFF33',1);c.restore()}
 for(const e of [...l.areaInjections,...l.circuitTransfers]){const u=Math.max(0,Math.min(1,1-e.life/(e.duration||2.2)));r.glow(e.x+(e.tx-e.x)*u,e.y+(e.ty-e.y)*u,12,'#70CFFF',.8)}
 const lift=l.lifts.find(x=>x.id==='world-spine');if(!lift)return;const p=powerStatus(l),y=lift.stops[0]-95;
 for(const [i,on,label]of [[-1,p.ruins,'폐허'],[1,p.garden,'정원']]){const x=lift.x+i*66;r.drawRing(x,y,on?'#CBA7FF':'#4C6475',on?1:.4,g.time,24);c.font='12px sans-serif';c.textAlign='center';c.fillStyle=on?'#DBC5FF':'#8AA0B4';c.fillText(label,x,y+43)}
 c.fillStyle='#C1E6DE';c.font='15px sans-serif';c.textAlign='center';c.fillText('중앙 승강기 · 두 빛 '+p.count+'/2',lift.x,y-48);
}

return {drawStagePower};})();

// src/core/PowerRenderer.js
modules["src/core/PowerRenderer.js"]=(()=>{
const {powerStatus}=modules["src/systems/PowerSystem.js"];
const {drawStagePower}=modules["src/core/StagePowerRenderer.js"];
function drawPowerNetwork(r,g){
 if(g.level.stageMode)return drawStagePower(r,g);
 const l=g.level,c=r.ctx,p=powerStatus(l),lift=l.lifts.find(x=>x.id==='world-spine');if(!lift)return;
 const y=lift.stops[0]-95;
 for(const a of l.receivers.filter(a=>a.circuit)){
  const puzzle=l.puzzles.find(p=>p.id===a.puzzleId),final=l.receivers.find(r=>r.finalPower===(puzzle.regionId==='a'?'ruins':'garden')),on=a.active;
  if(!l.discovered.includes(puzzle.id)&&!on)continue;
  c.save();c.setLineDash(on?[5,12]:[2,14]);r.line([{x:a.x,y:a.y+30},{x:a.x,y:final.y+65},{x:final.x,y:final.y+65},{x:final.x,y:final.y+38}],on?'#70CFFF66':'#31536B44',on?2:1);c.restore();
 }
 for(const final of l.receivers.filter(a=>a.finalPower)){
  const puzzles=l.puzzles.filter(p=>p.requiredForRegion&&p.regionId===(final.finalPower==='ruins'?'a':'b'));
  puzzles.forEach((p,i)=>{const on=l.receivers.find(a=>a.id===p.receiverId).active,x=final.x+(i-(puzzles.length-1)/2)*22;r.drawRing(x,final.y+56,on?'#B7FFF0':'#496478',1,g.time,5)})
 }
 for(const region of ['ruins','garden']){
  const x=lift.x+(region==='ruins'?-70:70),on=p[region],color=on?'#80E4EA':'#4C6475';
  c.save();c.translate(x,y);c.strokeStyle=color;c.fillStyle=on?'#284F61':'#1B2E40';c.lineWidth=3;
  if(region==='ruins'){c.strokeRect(-24,-24,48,48);c.fillRect(-18,-18,36,36)}else{for(let i=0;i<4;i++){c.rotate(Math.PI/2);c.beginPath();c.ellipse(0,-19,9,17,0,0,Math.PI*2);c.stroke()}}
  c.beginPath();c.arc(0,0,12,0,Math.PI*2);c.stroke();if(on)r.glow(0,0,40,color,.4);c.restore();
  c.font='12px sans-serif';c.textAlign='center';c.fillStyle=color;c.fillText(region==='ruins'?'폐허 A':'정원 B',x,y+48);
  r.line([{x,y:y+20},{x:lift.x,y:y+68}],color,on?3:1);
 }
 c.fillStyle=p.unlocked?'#C7F9D5':'#D8C4A0';c.textAlign='center';c.font='16px sans-serif';c.fillText('중앙 승강기 · 동력 '+p.count+'/2',lift.x,y-70);
 c.font='12px sans-serif';c.fillText(p.unlocked?'두 동력 복구 완료 · E로 중심부에 오르세요':p.count===0?'폐허와 정원의 최종 수신기가 필요합니다':(p.ruins?'정원 B':'폐허 A')+' 동력이 더 필요합니다',lift.x,y-49);
 if(p.unlocked)r.glow(lift.x,y+64,60,'#A0F1F0',.3);
 c.save();c.translate(lift.x,y+64);c.rotate(lift.driveRotation||0);c.strokeStyle=p.unlocked?'#C18A56':'#6F5948';c.lineWidth=3;for(let i=0;i<8;i++){c.rotate(Math.PI/4);c.strokeRect(-3,-21,6,9)}c.beginPath();c.arc(0,0,15,0,Math.PI*2);c.stroke();c.restore();
 for(const a of l.receivers.filter(a=>a.finalPower)){
  const tx=lift.x+(a.finalPower==='ruins'?-70:70);c.save();c.setLineDash([4,9]);r.line([{x:a.x,y:a.y+45},{x:tx,y:a.y+45},{x:tx,y}],a.lit?'#CBA7FF':'#54446B',1);c.restore();
 }
 for(const e of l.powerTransfers||[]){const u=1-e.life/2.2,a={x:e.x,y:e.y},b={x:e.tx,y:e.ty};r.glow(a.x+(b.x-a.x)*u,a.y+(b.y-a.y)*u,18,'#CBA7FF',.75)}
 for(const e of l.areaInjections||[]){const u=1-e.life/e.duration;r.glow(e.x,e.y,28,'#70CFFF',.4*(1-u));for(let i=0;i<7;i++){const t=Math.max(0,Math.min(1,u*1.4-i*.055)),bend=Math.sin(t*Math.PI)*22;r.glow(e.x+(e.tx-e.x)*t,e.y+(e.ty-e.y)*t-bend,3+i*.35,'#70CFFF',.8)}}
 for(const e of l.circuitTransfers||[]){const u=1-e.life/2.2;r.glow(e.x+(e.tx-e.x)*u,e.y+(e.ty-e.y)*u,14,'#70CFFF',.8)}
}

return {drawPowerNetwork};})();

// src/level/WorldRevision36.js
modules["src/level/WorldRevision36.js"]=(()=>{
function tutorialVisible(l,e){return !e?.tutorialAfter||e.tutorialAfter.every(id=>l.learning?.done.includes(id))}

return {tutorialVisible};})();

// src/core/CheckpointRenderer.js
modules["src/core/CheckpointRenderer.js"]=(()=>{
const {inA1}=modules["src/stages/A1FTUE.js"];
const {regionalSummary,areaSummary}=modules["src/systems/CircuitRules.js"];
function drawCheckpoint(r,g,cp){
 const c=r.ctx,x=cp.x,y=cp.y,on=g.level.learning?.activatedCheckpoints.includes(cp.id),near=Math.hypot(g.player.x-x,g.player.y-y)<100;
 c.save();c.fillStyle='#273D50';c.fillRect(x-35,y-42,12,42);c.fillRect(x+23,y-42,12,42);c.strokeStyle='#5C788D';c.lineWidth=11;c.beginPath();c.arc(x,y-41,29,Math.PI,0);c.stroke();
 c.fillStyle='#172C3E';c.fillRect(x-24,y-40,48,40);if(on)r.glow(x,y-28,48,'#A0F1F0',.35);c.strokeStyle=on?'#A0F1F0':'#66899C';c.lineWidth=2;c.strokeRect(x-7,y-38,14,19);r.line([{x:x-4,y:y-31},{x:x+4,y:y-31}],c.strokeStyle,2);r.line([{x:x-4,y:y-25},{x:x+4,y:y-25}],c.strokeStyle,2);c.fillStyle=on?'#81BBB9':'#536A7E';c.fillRect(x-39,y-5,78,5);
 for(let i=0;i<3;i++)r.glow(x+Math.sin(g.time+i*2)*18,y-10-(g.time*8+i*15)%52,2,'#A0F1F0',on?.5:.15);
 if(g.level.tutorialCompleted||g.level.ftue||inA1(g.level,g.player)){if(near){c.font='15px sans-serif';c.textAlign='center';c.fillStyle='#BFF5E1';c.fillText(on?'✓ 기록의 문':'기록의 문',x,y-84)}c.restore();return}
 c.font='11px sans-serif';c.textAlign='center';c.fillStyle=on?'#BFF5E1':'#99B3C7';c.fillText(on?'기록한 문':'기록의 문',x,y-84);if(near){c.fillStyle='#EDD9AB';c.fillText('접근 시 자동 저장 / 부활 위치',x,y-68);if(cp.region!=='c'&&!g.level.tutorialVersion){c.font='10px sans-serif';c.fillText(regionalSummary(g.level,cp.region),x,y-100)}}c.restore();
}
function drawReceiver(r,g,a){
 const c=r.ctx,final=!!a.finalPower,size=final?1.6:1,on=a.lit,power=a.automaticArea&&a.circuitState==='ACTIVATING'?a.visualCharge||0:on?1:a.charge||0,color=final?'#CBA7FF':'#70CFFF',locked=a.areaId?a.circuitState==='LOCKED':final?a.progressState==='LOCKED':a.state==='BLOCKED';
 r.glow(a.x,a.y,(final?55:32)+power*18,color,locked?.06:.15+power*.3);r.drawRing(a.x,a.y,color,locked?.35:1,g.time,22*size);
 if(final){r.drawRing(a.x,a.y,color,.65,g.time,43);r.drawRing(a.x,a.y,color,.35,-g.time,52)}
 c.save();c.translate(a.x,a.y);c.fillStyle=color;c.globalAlpha=locked?.28:.45+power*.55;c.beginPath();if(a.areaId)c.arc(0,0,11,0,Math.PI*2);else{c.moveTo(0,-15*size);c.lineTo(9*size,0);c.lineTo(0,15*size);c.lineTo(-9*size,0);c.closePath()}c.fill();
 if(locked){c.strokeStyle=color;c.lineWidth=2;c.strokeRect(-6,-4,12,11);c.beginPath();c.arc(0,-4,5,Math.PI,0);c.stroke()}
 if(final){c.strokeStyle=color;c.lineWidth=3;for(let i=0;i<4;i++){c.rotate(Math.PI/2);if(a.finalPower==='ruins')c.strokeRect(-7,-62,14,10);else{c.beginPath();c.ellipse(0,-60,6,12,.4,0,Math.PI*2);c.stroke()}}}c.restore();
 if(a.automaticArea&&a.circuitState==='ACTIVATING')r.arcCharge(a.x,a.y,29,a.visualCharge||0);
 if(!a.automaticArea&&a.charge&&!a.lit)r.arcCharge(a.x,a.y,29*size,a.charge);
 if(a.pop)r.drawRing(a.x,a.y,color,a.pop/1.4,g.time,25+(1.4-a.pop)*26);
 if(a.areaId)return;
 if(g.level.tutorialCompleted){if(Math.hypot(g.player.x-a.x,g.player.y-32-a.y)<320){c.font='16px sans-serif';c.textAlign='center';c.fillStyle=color;c.fillText(locked?'잠김':on?'복구 완료':a.state==='CHARGING'?'충전 '+Math.round(power*100)+'%':final?'최종 수신기':'빛 수신기',a.x,a.y-(final?88:52))}return}
 if(Math.hypot(g.player.x-a.x,g.player.y-32-a.y)<480){c.font='11px sans-serif';c.fillStyle=color;c.textAlign='center';c.fillText(a.areaId?areaSummary(g.level,a.areaId):final?regionalSummary(g.level,({ruins:'a',garden:'b',core:'c'}[a.finalPower])):on?'빛 충전 완료':a.state==='CHARGING'?'충전 '+Math.round(power*100)+'%':a.state==='BLOCKED'?'빛길 막힘':'빛 수신기',a.x,a.y-(final?88:52));if(a.areaId||final)c.fillText(a.areaId?(locked?'남은 필수 퍼즐을 해결하면 자동 빛 주입':a.circuitState==='ACTIVATING'?'자동 빛 주입 '+Math.round(power*100)+'%':'자동 활성화 완료'):on?'지역 동력 복구 완료':locked?'모든 구역 수신기가 필요합니다':'우클릭 유지 · 빛 충전 '+Math.round(power*100)+'%',a.x,a.y-(final?106:70))}
}

return {drawCheckpoint,drawReceiver};})();

// src/core/StageMap.js
modules["src/core/StageMap.js"]=(()=>{
const {areaSummary,regionalSummary}=modules["src/systems/CircuitRules.js"];
const {objective,objectiveTarget}=modules["src/level/WorldData.js"];
function drawStageMap(r,g){
 const c=r.ctx,l=g.level,b=l.viewBounds,def=l.definition,x=115,y=148,w=650,h=340;
 const point=p=>({x:x+(p.x-b.x)*w/b.w,y:y+(p.y-b.y)*h/b.h});
 c.fillStyle='#041320fa';c.fillRect(70,45,1140,625);c.strokeStyle='#638598';c.strokeRect(70,45,1140,625);
 c.textAlign='left';c.fillStyle='#D7ECEA';c.font='22px sans-serif';c.fillText('Stage '+def.order+' — '+def.name,110,92);c.font='13px sans-serif';c.fillStyle='#A7BFCA';c.fillText(def.difficulty+' · 현재 스테이지 지도',110,119);
 for(const p of l.puzzles){const q=point(p.bounds),pw=p.bounds.w*w/b.w,ph=p.bounds.h*h/b.h;c.fillStyle=p.solved?'#3B806355':'#53698755';c.strokeStyle=p.solved?'#86BD9A':'#7892AA';c.fillRect(q.x,q.y,pw,ph);c.strokeRect(q.x,q.y,pw,ph);c.fillStyle=p.solved?'#C1EBD3':'#D1DDE8';c.font='11px sans-serif';c.textAlign='center';c.fillText((p.solved?'✓ ':'')+(p.localId?def.region.toUpperCase()+p.localId:p.name),q.x+pw/2,q.y+ph/2,Math.max(30,pw-5));}
 for(const cp of l.checkpoints){const q=point(cp);c.fillStyle=cp.id===l.checkpoint?'#EFD7A4':'#91C8CB';c.font='13px sans-serif';c.fillText('⌂',q.x,q.y)}
 for(const lift of l.lifts){const a=point({x:lift.x,y:Math.min(...lift.stops)}),b=point({x:lift.x,y:Math.max(...lift.stops)});r.line([a,b],lift.unlocked?'#D4B48A':'#6D6971',2);c.fillStyle='#D4B48A';c.font='12px sans-serif';c.fillText('回',a.x,a.y-5)}
 for(const a of l.receivers.filter(a=>a.areaId||a.finalPower)){const q=point(a);c.fillStyle=a.finalPower?'#CBA7FF':a.lit?'#B8F9ED':'#70CFFF';c.font=a.finalPower?'18px sans-serif':'12px sans-serif';c.fillText(a.finalPower?'◆':'◇',q.x,q.y-8)}
 for(const portal of l.portals||[]){const q=point(portal);c.strokeStyle=portal.active?'#C5F8FF':'#587381';c.lineWidth=2;c.beginPath();c.ellipse(q.x,q.y-5,7,11,0,0,Math.PI*2);c.stroke()}
 const p=point(g.player),target=objectiveTarget(l),q=point(target);r.drawRing(q.x,q.y,'#FFE0A0',1,g.time,10);r.glow(p.x,p.y,10,'#E5FFFF',1);
 c.textAlign='left';c.fillStyle='#CBA7FF';c.font='14px sans-serif';c.fillText('필수 구역 / 자동 수신기',800,150);
 let row=180;for(const a of l.areas){c.fillStyle=a.activationCommitted?'#BFF4D2':'#AFC6D3';c.font='12px sans-serif';c.fillText(areaSummary(l,a.areaId),800,row,365);row+=27}
 c.fillStyle='#CBA7FF';c.fillText(regionalSummary(l,def.region),800,row+12,365);c.fillStyle='#D1E8DB';c.fillText('공간 복구 '+l.puzzles.filter(p=>p.solved).length+'/'+l.puzzles.length,800,row+39);
 c.fillStyle='#FFE0A0';c.font='14px sans-serif';c.fillText('현재 목표 · '+objective(l),110,540,1050);c.fillStyle='#A8C3CF';c.font='12px sans-serif';c.fillText('⌂ 기록의 문   빛점 현재 위치   금색 고리 다음 목표   ◇ 자동 수신기   ◆ 최종 수신기',110,580);c.fillText('완료한 스테이지와 해금 상태는 타이틀의 스테이지 선택에서 확인하세요.',110,605);c.textAlign='right';c.fillText('M 닫기 · 시간 정지',1160,646);
}

return {drawStageMap};})();

// src/core/MapRenderer.js
modules["src/core/MapRenderer.js"]=(()=>{
const {regionalSummary,areaSummary}=modules["src/systems/CircuitRules.js"];
const {drawStageMap}=modules["src/core/StageMap.js"];
const {powerStatus}=modules["src/systems/PowerSystem.js"];
const {objective,objectiveTarget}=modules["src/level/WorldData.js"];
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {ringPosition}=modules["src/level/LevelData.js"];
function drawMap(r,g){
 if(g.level.stageMode)return drawStageMap(r,g);
 const c=r.ctx,l=g.level,x=120,y=128,w=650,h=350,sx=w/l.width,sy=h/l.height;
 const point=p=>({x:x+p.x*sx,y:y+p.y*sy}),known=p=>l.discovered.includes(p.id),mouse=g.input.mouse;
 c.fillStyle='#031320fa';c.fillRect(80,55,1120,610);c.strokeStyle='#5a8195';c.strokeRect(80,55,1120,610);
 c.fillStyle='#D2ECEA';c.font='20px sans-serif';c.textAlign='left';c.fillText('이어지는 세계',120,93);c.font='13px sans-serif';c.fillStyle='#8BAAB9';c.fillText('현재 · '+l.regions.find(r=>r.id===l.currentRegion).name,320,92);
 for(const region of l.regions){const b=region.bounds,q=point(b);c.fillStyle=l.flows[region.id]?'#20484966':'#172B3B66';c.fillRect(q.x,q.y,b.w*sx,b.h*sy);c.font='15px sans-serif';c.fillStyle=l.flows[region.id]?'#B7F7D0':'#90B1C8';c.fillText(region.name,q.x+8,q.y+18)}
 for(const path of l.passages){if(!l.seenPassages.includes(path.id))continue;const open=conditionMet(l,path.when);c.setLineDash(open?[]:[3,4]);r.line(path.points.map(point),open?(path.shortcut?'#D6BA85':'#6698A5'):'#596474',path.shortcut?3:1.5);c.setLineDash([]);for(const p of [path.points[0],path.points.at(-1)]){const q=point(p);c.fillStyle=open?'#A6D9D5':'#BA9F7B';c.fillRect(q.x-2,q.y-2,4,4)}}
 for(const t of l.threads.filter(t=>t.kind==='bridge'))r.line(t.ids.map(id=>point(ringPosition(l,l.rings.find(a=>a.id===id)))),'#9FE9F2',2);
 const names={'a-first':'입구','a-machinery':'도르래','a-discovery':'크기','a-transfer':'수로','b-growth':'씨앗','b-flow':'흐름','c-weave':'관측실'};let hover=null;
 for(const p of l.puzzles){const b=p.bounds,q=point(b),bw=b.w*sx,bh=b.h*sy;
  if(!known(p)){if(l.passages.some(path=>path.room===p.id&&l.seenPassages.includes(path.id))){const e=point(p.entry);c.fillStyle='#7D93A4';c.font='14px sans-serif';c.fillText('?',e.x,e.y-8)}continue}
  c.fillStyle=p.solved?'#3B806355':'#53698755';c.fillRect(q.x,q.y,bw,bh);c.strokeStyle=p.solved?'#80A995':'#617C8F';c.strokeRect(q.x,q.y,bw,bh);
  if(mouse.x>=q.x&&mouse.x<=q.x+bw&&mouse.y>=q.y&&mouse.y<=q.y+bh)hover=p;
  c.fillStyle=p.solved?'#C0EBD3':'#C0D1DE';c.font='11px sans-serif';c.textAlign='center';c.fillText(names[p.id]||p.region.toUpperCase()+p.localId,q.x+bw/2,q.y+bh*.7,Math.max(20,bw-5));
 }
 for(const lift of l.lifts){if(!l.seenPassages.includes('lift:'+lift.id))continue;const o=l.objects.find(o=>o.id===lift.object),q=point({x:lift.x,y:o.y});c.fillStyle=lift.unlocked?'#B9F0CF':'#CFA777';c.font='12px sans-serif';c.textAlign='center';c.fillText(lift.type==='light'?'◇':'回',q.x,q.y)}
 for(const cp of l.checkpoints.filter(cp=>l.learning?.knownCheckpoints.includes(cp.id))){const q=point(cp);c.fillStyle=l.learning.activatedCheckpoints.includes(cp.id)?'#A0F1F0':'#8CA5B8';c.font='13px sans-serif';c.textAlign='center';c.fillText('⌂',q.x,q.y)}
 for(const receiver of l.receivers.filter(a=>a.circuit&&l.discovered.includes(a.puzzleId)||a.finalPower&&(l.learning.knownReceivers||[]).includes(a.id))){const q=point(receiver);c.fillStyle=receiver.finalPower?'#CBA7FF':receiver.lit?'#B8F9ED':'#70CFFF';c.font=receiver.finalPower?'16px sans-serif':'11px sans-serif';c.textAlign='center';c.fillText(receiver.finalPower?'◆':'◇',q.x,q.y-6)}
 c.fillStyle='#071C2DF0';c.fillRect(800,150,365,365);let row=173;for(const region of ['a','b']){c.textAlign='left';c.fillStyle='#CBA7FF';c.font='13px sans-serif';c.fillText(region==='a'?'달빛의 폐허':'잠든 정원',812,row);row+=18;for(const a of l.areas.filter(a=>a.regionId===region)){c.fillStyle=a.areaReceiverState==='ACTIVE'?'#BFF4D2':['READY','ACTIVATING'].includes(a.areaReceiverState)?'#70CFFF':'#92A8BC';c.font='10px sans-serif';c.fillText(areaSummary(l,a.areaId),812,row,340);row+=16}c.fillStyle='#CBA7FF';c.fillText(regionalSummary(l,region),812,row,340);row+=23}
 const next=objectiveTarget(l),n=point(next),p=point(g.player),end=point({x:l.endX,y:l.endY});
 r.drawRing(n.x,n.y,'#FFE0A0',1,g.time,11);r.drawRing(end.x,end.y,'#DAC4EE',.8,g.time,7);r.glow(p.x,p.y,11,'#E2FFFF',1);c.fillStyle='#fff';c.beginPath();c.arc(p.x,p.y,3,0,Math.PI*2);c.fill();
 c.textAlign='left';c.fillStyle='#FFE0A0';c.font='14px sans-serif';c.fillText('다음 · '+next.label+'  '+(next.y<g.player.y-400?'↑':next.x<g.player.x?'←':'→'),120,548);
 c.fillStyle='#D0E9DC';c.font='13px sans-serif';c.fillText(objective(l),120,574,650);
 c.fillStyle=hover?'#CAE8E2':'#8FA9B8';c.fillText(hover?hover.name+' · '+(hover.solved?'복구 완료':'탐험 중')+' · 현재 공간의 단계별 힌트: H':'공간 위에 마우스를 올리면 이름과 단서가 보입니다.',120,601,650);
 c.font='12px sans-serif';c.fillStyle='#A3BCC6';c.fillText('⌂ 기록의 문   ● 현재 위치   ◯ 다음 지역   회색 점선: 닫힌 길   금색: 지름길   ?: 미확인 입구   回 / ◇: 기계 / 빛 승강기',120,633,1000);
 c.textAlign='right';c.fillText('M 닫기 · 시간 정지',1130,650);const power=powerStatus(l);c.textAlign='left';c.fillStyle=power.unlocked?'#BFF4D2':'#E6D2AB';c.font='14px sans-serif';c.fillText('중앙 승강기 · 동력 복구 '+power.count+'/2',680,92);c.font='12px sans-serif';c.fillText(regionalSummary(l,'a')+' / '+regionalSummary(l,'b'),680,113);
}

return {drawMap};})();

// src/core/PulleyRenderer.js
modules["src/core/PulleyRenderer.js"]=(()=>{
const {MECHANISM,STATE_COLORS,pulleyColor}=modules["src/config/MechanismStyle.js"];
function drawPulley(r,a,q,t,quiet=false){
 const c=r.ctx,special=a.pulleyKind==='light',on=!!a.powered,color=pulleyColor(a);
 c.save();c.translate(q.x,q.y);
 c.fillStyle=special?'#142c3b':'#6F5948';c.fillRect(-6,-38,12,28);
 if(special){c.strokeStyle=color;c.lineWidth=3;c.beginPath();for(let i=0;i<6;i++){const v=i*Math.PI/3;c.lineTo(Math.cos(v)*31,Math.sin(v)*31)}c.closePath();c.stroke();if(on)r.glow(0,0,48,MECHANISM.glow,.26+.07*Math.sin(t*4))}
 c.save();c.rotate((a.rotation||0));c.fillStyle=color;c.strokeStyle=special?MECHANISM.glow:'#D8B383';c.lineWidth=2;
 for(let i=0;i<10;i++){c.rotate(Math.PI/5);c.fillRect(-4,-25,8,9)}
 c.beginPath();c.arc(0,0,20,0,Math.PI*2);c.fill();c.stroke();c.fillStyle=special?'#163b48':'#6F5948';c.beginPath();c.arc(0,0,13,0,Math.PI*2);c.fill();
 for(let i=0;i<4;i++){c.rotate(Math.PI/2);c.fillStyle=color;c.fillRect(-2,2,4,14)}c.restore();
 if(special){c.fillStyle=on?MECHANISM.glow:MECHANISM.light;c.beginPath();c.moveTo(0,-12);c.lineTo(8,0);c.lineTo(0,12);c.lineTo(-8,0);c.closePath();c.fill();if(on)for(let i=0;i<4;i++){const u=(t*.7+i/4)%1;r.glow(Math.cos(i*Math.PI/2)*40*(1-u),Math.sin(i*Math.PI/2)*40*(1-u),3,MECHANISM.glow,u)}}else{c.fillStyle='#D8B383';c.beginPath();c.arc(0,0,5,0,Math.PI*2);c.fill()}
 c.strokeStyle=MECHANISM.tension;c.lineWidth=3;c.beginPath();c.arc(0,0,27,0,Math.PI*2);c.stroke();c.fillStyle=MECHANISM.tension;c.beginPath();c.moveTo(-5,24);c.lineTo(5,24);c.lineTo(0,32);c.closePath();c.fill();
 c.restore();c.font=quiet?'16px sans-serif':'12px sans-serif';c.textAlign='center';c.fillStyle=color;if(!quiet)c.fillText(special?'수정 도르래':'청동 도르래',q.x,q.y-64);
 if(a.boxCable){c.save();c.strokeStyle=a.cableState==='BLOCKED'?'#F2A18D':'#E7B780';c.lineWidth=2;const y=q.y-48;if(a.cableState==='SLACK'){c.beginPath();c.moveTo(q.x-18,y);c.quadraticCurveTo(q.x,y+16,q.x+18,y);c.stroke()}else if(a.cableState==='TAUT'){c.beginPath();c.moveTo(q.x-18,y);c.lineTo(q.x+18,y);c.stroke();if(a.motion>0)r.glow(q.x,y,12,'#F9CE96',.4)}else if(a.cableState==='BLOCKED'){c.strokeRect(q.x-8,y-5,4,13);c.strokeRect(q.x+4,y-5,4,13)}else{c.setLineDash([3,5]);c.beginPath();c.arc(q.x,y,8,.4,5);c.stroke()}c.restore();return}
 c.fillStyle=STATE_COLORS[a.state]||STATE_COLORS.READY;c.fillRect(q.x-24,q.y-53,48,4);c.fillText(quiet?({BLOCKED:'막힘',UNPOWERED:'◇',MOVING:'↻',READY:'●'}[a.state]||'●'):a.state==='BLOCKED'?'막힘 · 이동 한계/장애물':a.state==='UNPOWERED'?'◇ 수신기에 빛 필요':a.state==='MOVING'?'↻ 장력 전달 중':'실 클릭 → E 장력',q.x,q.y-37);
}

return {drawPulley};})();

// src/core/EnvironmentRenderer.js
modules["src/core/EnvironmentRenderer.js"]=(()=>{
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {panelSurface}=modules["src/core/Geometry.js"];
const {ringPosition}=modules["src/level/LevelData.js"];
function drawEnvironment(renderer,game,emissive=false){
 const {ctx:c}=renderer,{level:l,camera:cam,time}=game,full=l.revealProgress||0;

 for(const s of l.seeds){
  if(Math.abs(s.x-cam-640)>1200)continue;
  if(!emissive){
   for(const r of l.rings.filter(r=>r.seed===s.id)){const p=ringPosition(l,r);c.strokeStyle='#4e967c';c.lineWidth=5;c.beginPath();c.moveTo(s.x,s.y+60);c.bezierCurveTo(s.x+30,s.y-20,p.x-55,p.y+65,p.x,p.y);c.stroke();for(let i=1;i<7;i++){const t=i/7,x=s.x+(p.x-s.x)*t,y=s.y+60+(p.y-s.y-60)*t;c.fillStyle='#4d8b74';c.beginPath();c.ellipse(x,y,10+s.growth*10,5,-.6,0,Math.PI*2);c.fill()}}
   for(const p of s.platforms||[]){c.save();c.globalAlpha=.15+.85*s.growth;c.fillStyle='#396c62';c.fillRect(p.x,p.y,p.w*s.growth,p.h);c.strokeStyle='#8abf9a';c.lineWidth=3;c.beginPath();c.moveTo(p.x,p.y);c.quadraticCurveTo(p.x+p.w/2,p.y-12,p.x+p.w*s.growth,p.y);c.stroke();c.restore()}
   continue;
  }
  const a=s.awake?.9:.45;renderer.glow(s.x,s.y,55+s.growth*45,'#91e9b8',a*.4);
  c.save();c.translate(s.x,s.y);c.strokeStyle=s.awake?'#c5f9cc':'#7cae98';c.fillStyle=s.awake?'#83bfa1':'#35584e';c.lineWidth=2;
  for(let i=0;i<5;i++){c.rotate(Math.PI*2/5);c.beginPath();c.ellipse(0,-6-s.growth*8,5+s.growth*3,10+s.growth*5,0,0,Math.PI*2);c.fill();c.stroke()}c.restore();
  if(s.charge>0&&!s.awake)renderer.arcCharge(s.x,s.y,26,s.charge);
 }
 if(emissive){
  for(const lamp of l.sources||[]){
   if(Math.abs(lamp.x-cam-640)>850)continue;const on=lamp.active&&conditionMet(l,lamp.enabledBy);
   c.save();c.translate(lamp.x,lamp.y);c.rotate(lamp.angle);c.fillStyle=on?'#d3eef4':'#4a6477';c.beginPath();c.moveTo(-12,-18);c.lineTo(12,0);c.lineTo(-12,18);c.closePath();c.fill();c.strokeStyle='#719cab';c.lineWidth=3;c.stroke();c.restore();renderer.glow(lamp.x,lamp.y,65,'#b8e8ff',on?.42:.05);
   if(lamp.supplyLabel&&!l.tutorialCompleted){c.fillStyle='#87aeb9';c.font='12px Georgia';c.textAlign='center';c.fillText(lamp.supplyLabel,lamp.x,lamp.y-28)}
  }
  for(const sw of l.switches||[]){if(sw.progressOnly)continue;if(sw.plate){c.fillStyle=sw.active?'#A0F1F0':'#C18A56';c.fillRect(sw.x-25,sw.y+25,50,7);continue}renderer.drawRing(sw.x,sw.y,sw.active?'#EDD8A4':'#C18A56',1,time,16);renderer.line([{x:sw.x-10,y:sw.y+12},{x:sw.x+10,y:sw.y-12}],'#C18A56',5);c.strokeStyle='#94bac7';c.lineWidth=3;c.beginPath();c.moveTo(sw.x,sw.y+20);c.lineTo(sw.x,sw.y+32);c.stroke();if(sw.active)renderer.glow(sw.x,sw.y,85,'#9ce7dc',.35);if(Math.hypot(game.player.x-sw.x,game.player.y-32-sw.y)<72&&!sw.active&&!sw.auto){c.fillStyle='#e0f9ef';c.font='14px Georgia';c.textAlign='center';c.font=l.tutorialCompleted?'18px sans-serif':'14px Georgia';c.fillText(l.tutorialCompleted?'E':'E · 기계 레버 작동',sw.x,sw.y-35)}}
  for(const d of l.devices||[]){const output=d.outputs.find(o=>o.object);if(!output)continue;const o=l.objects.find(o=>o.id===output.object);if(Math.abs(o.x-cam-640)>850)continue;const inputs=d.when.all||[d.when];inputs.forEach((cond,i)=>{const active=conditionMet(l,cond),x=o.x+25+i*28,y=o.y+16;renderer.drawRing(x,y,active?'#c8f6de':'#536f88',active?1:.65,time,6)})}
 }
 if(emissive)for(const m of l.shadows){
  c.save();c.translate(m.x,m.y);c.strokeStyle=m.active?'#c3d5fa':m.covered?'#9eace1':'#667b9b';c.lineWidth=m.active?3:2;c.beginPath();c.arc(0,0,m.r,0,Math.PI*2);c.moveTo(-m.r-8,0);c.lineTo(m.r+8,0);c.moveTo(0,-m.r-8);c.lineTo(0,m.r+8);c.stroke();c.fillStyle=m.active?'#9eabe7':'#203044';c.beginPath();c.moveTo(0,-10);c.lineTo(8,6);c.lineTo(-8,6);c.closePath();c.fill();c.restore();
  if(m.active)renderer.glow(m.x,m.y,70,'#b8c5fc',.3);else if(m.charge)renderer.arcCharge(m.x,m.y,31,m.charge);
 }
}

return {drawEnvironment};})();

// src/core/WorldRenderer.js
modules["src/core/WorldRenderer.js"]=(()=>{
const {drawEditAffordances}=modules["src/core/EditAffordance.js"];
const {cablePoints}=modules["src/systems/BoxCable.js"];
const {inA1}=modules["src/stages/A1FTUE.js"];
const {drawA1Details}=modules["src/core/A1Presentation.js"];
const {drawPortals}=modules["src/core/PortalRenderer.js"];
const {drawPowerNetwork}=modules["src/core/PowerRenderer.js"];
const {tutorialVisible}=modules["src/level/WorldRevision36.js"];
const {drawCheckpoint,drawReceiver}=modules["src/core/CheckpointRenderer.js"];
const {MECHANISM,pulleyColor,tensionColor}=modules["src/config/MechanismStyle.js"];
const {ringRole}=modules["src/systems/ConnectionRoles.js"];
const {routePoint}=modules["src/systems/PulleySystem.js"];
const {LIFT_COLORS}=modules["src/systems/LiftSystem.js"];
const {drawMap}=modules["src/core/MapRenderer.js"];
const {drawPulley}=modules["src/core/PulleyRenderer.js"];
const {screenToWorld}=modules["src/core/Camera.js"];
const {dockingPlatforms}=modules["src/level/PuzzleLibrary.js"];
const {ringPosition,ringAvailable}=modules["src/level/LevelData.js"];
const {conditionMet}=modules["src/level/PuzzleState.js"];
const {mirrorSurface}=modules["src/systems/LightSystem.js"];
const {bridgePoint}=modules["src/core/Geometry.js"];
const {drawEnvironment}=modules["src/core/EnvironmentRenderer.js"];
const TAU=Math.PI*2;
function drawWorld(r,g,drawPlayer=true){
 const c=r.ctx,l=g.level,p=g.player,t=g.time,cx=g.camera,cy=g.cameraY||0;
 const quiet=!!l.tutorialCompleted||!!l.ftue||inA1(l,p);
 const focusPulley=l.rings.find(a=>g.focus?.id==='pulley:'+a.id),inspected=l.rings.find(a=>a.id===g.threads.inspected);
 const linkedIds=g.threads.selected?.kind==='tension'?g.threads.selected.ids:focusPulley||inspected?l.rings.filter(a=>a.group===(focusPulley||inspected).group).map(a=>a.id):[];
 const linked=new Set(linkedIds),linkColor=tensionColor(l,linkedIds);
 const visible=o=>!!o&&tutorialVisible(l,o)&&o.x+(o.w||100)>cx-120&&o.x<cx+1400&&o.y+(o.h||100)>cy-120&&o.y<cy+850;
 r.background(cx,t,l.revealProgress||0,g.audio?.settings.reduceCamera!==false);c.save();c.translate(640,360);c.scale(g.cameraZoom||1,g.cameraZoom||1);c.translate(-640,-360);c.translate(-cx,-cy);
 // Columns, vines and water retain a calm backdrop at every traversable height.
 for(const floor of [100,350,600,1150,1800,2500,3550,4200,4800,5150,5400]){if(Math.abs(floor-cy-360)>650)continue;for(let x=Math.floor(cx/420)*420;x<cx+1500;x+=420){c.strokeStyle=l.stageId===2?'#3f786a55':'#526c8d44';c.lineWidth=3;c.beginPath();c.moveTo(x,floor);c.lineTo(x,floor-320);c.quadraticCurveTo(x+180,floor-530,x+360,floor-320);c.lineTo(x+360,floor);c.stroke();for(let k=0;k<5;k++){c.strokeStyle='#4b8b7355';c.lineWidth=1;c.beginPath();c.moveTo(x+k*65,floor-410);c.quadraticCurveTo(x+k*65+Math.sin(t+k)*8,floor-270,x+k*65-10,floor-210+k*15);c.stroke()}}}
 for(const s of [...l.solids,...dockingPlatforms(l)].filter(visible)){c.save();c.translate(cx,cy);r.stone({...s,x:s.x-cx,y:s.y-cy},t);c.restore()}
 drawEnvironment(r,g);
 for(const link of l.decorLinks||[]){const active=conditionMet(l,link.when);r.line([link.from,{x:link.to.x,y:link.from.y},link.to],active?'#bcecd2':'#796d58',3)}
 for(const plate of l.plates||[]){if(!visible(plate))continue;const active=conditionMet(l,plate.when);r.line([{x:plate.x,y:plate.y-2},{x:plate.x+plate.w,y:plate.y-2}],active?'#bcecd2':'#c3ac80',5);c.fillStyle=active?'#c9ead4':'#c3b496';c.font='12px sans-serif';c.textAlign='center';if(!quiet)c.fillText(plate.label,plate.x+plate.w/2,plate.y+25)}

 for(const gate of l.gates.filter(visible)){c.save();c.globalAlpha=gate.open?Math.max(0,1-(gate.animation||0)):1;c.fillStyle=gate.visual==='mechanical'?'#6F5948':gate.visual==='growth'?'#35594D':'#315a6d';c.fillRect(gate.x,gate.y,gate.w,gate.h);c.font='20px sans-serif';c.fillStyle=gate.visual==='mechanical'?'#C18A56':'#A0F1F0';c.textAlign='center';c.fillText(gate.visual==='mechanical'?'⚙':gate.visual==='shadow'?'◐':gate.visual==='growth'?'❧':'◇',gate.x+gate.w/2,gate.y+gate.h/2);r.line([{x:gate.x+gate.w/2,y:gate.y+10},{x:gate.x+gate.w/2,y:gate.y+gate.h-10}],'#8ad8e4',2);c.restore()}
 for(const lift of l.lifts){
 if(!tutorialVisible(l,lift))continue;
 const o=l.objects.find(o=>o.id===lift.object);if(o.x<cx-200||o.x>cx+1400)continue;
 const blue=lift.type==='light',color=blue?'#a6efff':'#c99963',stateColor=LIFT_COLORS[lift.state]||LIFT_COLORS.UNPOWERED;
 r.line([{x:lift.x-45,y:o.min},{x:lift.x-45,y:o.max+20}],lift.unlocked?color:'#425365',blue?3:2);
 if(!blue){c.setLineDash([5,7]);r.line([{x:lift.x+45,y:o.min},{x:lift.x+45,y:o.max+20}],color,3);c.setLineDash([]);c.fillStyle='#8f7153';c.fillRect(lift.x+55,o.min+o.max-o.y,16,42)}
 for(const y of lift.stops){if(y<cy-80||y>cy+820||lift.id==='world-spine'&&y===lift.stops[0])continue;c.save();c.translate(lift.x,y-40);c.strokeStyle=color;c.lineWidth=2;
 if(blue){c.beginPath();c.moveTo(0,-20);c.lineTo(12,0);c.lineTo(0,20);c.lineTo(-12,0);c.closePath();c.stroke();if(lift.unlocked)r.glow(0,0,38,color,.45)}
 else{c.rotate(lift.rotation||0);c.strokeRect(-15,-15,30,30);c.rotate(Math.PI/4);c.strokeRect(-15,-15,30,30);c.beginPath();c.arc(0,0,8,0,TAU);c.stroke()}
 c.restore();c.font='12px sans-serif';c.fillStyle=color;c.textAlign='center';if(!quiet)c.fillText(lift.label,lift.x,y-90);c.fillStyle=stateColor;c.fillRect(lift.x-25,y-126,50,7);if(!quiet)c.fillText((lift.state||'UNPOWERED')+(lift.state==='BLOCKED'?' 🔒':lift.direction<0?' ↑':lift.direction>0?' ↓':''),lift.x,y-136);
 if(Math.hypot(p.x-lift.x,p.y-y)<160){c.fillStyle='#d5e8e8';c.font=quiet?'16px sans-serif':'12px sans-serif';c.fillText(quiet?({UNPOWERED:'전원 필요',BLOCKED:'막힘',MOVING:'↑ ↓',READY:'E'}[lift.state]||'E'):lift.stateReason||lift.reason||'E · 호출 / 이동',lift.x,y-68)}
 }
}
 for(const o of l.objects.filter(visible)){
  if(o.axis==='x'){r.line([{x:o.min,y:o.railY??o.y+o.h},{x:o.max+o.w,y:o.railY??o.y+o.h}],'#73949d66',2)}
  if(o.kind==='governor'){const center={x:o.x+o.w/2,y:o.y+o.h/2};r.drawRing(center.x,center.y,'#c5afd9',1,t,22);r.line([{x:center.x-Math.cos(o.angle)*24,y:center.y-Math.sin(o.angle)*24},{x:center.x+Math.cos(o.angle)*24,y:center.y+Math.sin(o.angle)*24}],'#e0c5ed',3);c.font='12px sans-serif';c.textAlign='center';c.fillStyle='#cbb8e1';if(!quiet)c.fillText('回 '+(o.angularSpeed||.2).toFixed(2)+' / 0.40',center.x,o.y+o.h+24)}else if(o.kind==='mirror'){const m=mirrorSurface(o);r.line([{x:m.center.x,y:o.y+o.h},{x:m.center.x,y:m.center.y}],'#63838b',4);r.line([m.a,m.b],'#4c7a8c',10);r.line([m.a,m.b],'#c4f5f7',3,8);if(o.axis==='x')for(const x of [o.min+o.w/2,o.max+o.w/2]){c.strokeStyle='#8ac6d35c';c.setLineDash([3,7]);c.beginPath();c.moveTo(x,o.y-180);c.lineTo(x,o.y+o.h);c.stroke();c.setLineDash([])}}
  else{const lift=l.lifts.find(a=>a.object===o.id),special=o.kind==='light-shutter';c.fillStyle=special?'#234D57':o.kind==='bronze-shutter'?'#6F5948':o.kind==='lift'?(lift?.type==='light'?'#456D85':'#655141'):'#334c59';c.fillRect(o.x,o.y,o.w,o.h);c.strokeStyle=special?'#52DCD3':o.kind==='bronze-shutter'||lift?.type==='mechanical'?'#D8B383':lift?.type==='light'?'#B5EBFF':'#8ba7ac';c.lineWidth=2;c.strokeRect(o.x+4,o.y+4,o.w-8,o.h-8);if(o.isPushable){c.font='16px sans-serif';c.fillStyle='#b3d0ce';c.textAlign='center';c.fillText('↔',o.x+o.w/2,o.y+o.h/2)}else if(o.isPullable&&!o.fixed){c.fillStyle='#6d869f';c.fillRect(o.x+o.w/2-4,o.y+o.h/2-4,8,8)}}
 }
 for(const o of l.objects.filter(o=>o.kind==='mirror'&&o.axis==='x'&&visible(o))){for(const q of [...l.receivers,...l.rings,...l.seeds].filter(q=>q.puzzleId===o.puzzleId&&(q.reflectedOnly||q.light==='reflected'))){c.strokeStyle='#83c5ce88';c.beginPath();c.moveTo(q.x-10,o.y+o.h);c.lineTo(q.x,o.y+o.h-9);c.lineTo(q.x+10,o.y+o.h);c.stroke()}}

 for(const link of l.machineLinks||[]){const motor=l.objects.find(o=>o.id===link.object),lift=l.objects.find(o=>o.id===link.lift);if(!visible(motor)&&!visible(lift))continue;const a={x:motor.x+motor.w/2,y:motor.y+motor.h+8},b={x:lift.x+lift.w/2,y:lift.y+15};r.line([a,{x:b.x,y:a.y},b],motor.angularSpeed>=link.threshold?'#52DCD3':'#C18A56',2);c.fillStyle='#C9D8DD';c.font='11px sans-serif';c.textAlign='center';if(!quiet)c.fillText(link.label,a.x,a.y+38)}
 r.lighting.apply(c,g,drawPlayer);drawEnvironment(r,g,true);drawPowerNetwork(r,g);drawPortals(r,g);drawA1Details(r,g);
 if(l.world&&!l.learning.done.includes('jump')){const step=l.solids.find(s=>s.id==='learn-jump');if(visible(step)){c.fillStyle='#6D9D9A55';c.fillRect(step.x,step.y,step.w,step.h);r.line([{x:step.x,y:step.y+step.h},{x:step.x,y:step.y},{x:step.x+step.w,y:step.y},{x:step.x+step.w,y:step.y+step.h}],'#A6D7CE',2);r.glow(step.x+step.w/2,step.y-5,12,'#B9E7DC',.28);c.font='11px sans-serif';c.textAlign='center';c.fillStyle='#D6E9CF';if(!inA1(l,p))c.fillText('Space · 착지',step.x+step.w/2,step.y-18)}}
 for(const sign of quiet?[]:l.signs||[]){if(!visible(sign))continue;c.fillStyle='#102432dc';c.fillRect(sign.x-150,sign.y-20,300,30);c.fillStyle='#B8D3D6';c.font='12px sans-serif';c.textAlign='center';c.fillText(sign.text,sign.x,sign.y,288)}
 for(const pulley of l.rings.filter(a=>a.type==='pulley'&&a.resultObject)){
  if(!tutorialVisible(l,pulley))continue;
  const q=ringPosition(l,pulley),o=l.objects.find(o=>o.id===pulley.resultObject),eye=l.receivers.find(r=>r.id===pulley.receiver);if(!visible(q)&&!visible(o))continue;
  const color=pulleyColor(pulley);c.setLineDash([3,7]);r.line([q,{x:o.x+o.w/2,y:o.y+o.h/2}],color,1);if(eye)r.line([eye,q],color,2);c.setLineDash([]);
  if(pulley.powered&&eye){const u=t*.6%1;r.glow(eye.x+(q.x-eye.x)*u,eye.y+(q.y-eye.y)*u,5,'#8BDBFF',.65)}
 }

 for(const o of l.objects.filter(o=>o.autoRotate&&visible(o))){const x=o.x+o.w/2,y=o.y-30,rate=o.angularSpeed||.2;c.fillStyle='#1a2c36';c.fillRect(x-45,y-6,90,6);c.fillStyle=rate>=.4?'#b4efd1':'#c3a077';c.fillRect(x-45,y-6,90*Math.min(1,rate/.4),6);c.font='13px sans-serif';c.textAlign='center';if(!quiet)c.fillText(rate.toFixed(2)+' / 0.40',x,y-14);else if(Math.hypot(p.x-x,p.y-o.y)<220){c.font='16px sans-serif';c.fillText(rate>=.4?'가동':'느림',x,y-14)};for(let i=0;i<4;i++){const a=t*rate*5+i*TAU/4;r.glow(x+Math.cos(a)*37,o.y+30+Math.sin(a)*37,3,'#b6efdb',.6)}}
 drawEditAffordances(r,g,visible);
 for(const e of l.effects||[]){const u=1-e.life/1.1,a=e.cut?{x:e.tx,y:e.ty}:{x:e.x,y:e.y},b=e.cut?{x:e.x,y:e.y}:{x:e.tx,y:e.ty};c.save();c.globalAlpha=Math.min(1,e.life*2);r.line([a,b],e.property==='GIANT'?'#e5c5ff':'#a4f2d6',1,7);r.glow(a.x+(b.x-a.x)*Math.min(1,u*2),a.y+(b.y-a.y)*Math.min(1,u*2),14,'#e0f7ff',.7);r.glow(b.x,b.y,30+u*35,'#c9eaff',Math.sin(u*Math.PI)*.3);c.restore()}

 for(const th of [...l.threads,...g.threads.fading]){
  const pts=cablePoints(l,th,th.ids.map(id=>ringPosition(l,l.rings.find(r=>r.id===id)))),selected=g.threads.selected===th,hover=g.threads.hoveredThreadId===th.id,color=th.kind==='conduct'?MECHANISM.conduct:th.kind==='tension'?(selected?MECHANISM.tensionSelected:MECHANISM.tension):MECHANISM.normal;
  c.save();c.globalAlpha=th.life===undefined?Math.min(1,(th.age||0)/.3):th.life/.45;
  const path=th.kind==='bridge'?Array.from({length:33},(_,i)=>bridgePoint(pts[0],pts[1],i/32)):pts;
  const growth=Math.min(1,(th.age??1)/.65);let remaining=path.slice(1).reduce((sum,p,i)=>sum+Math.hypot(p.x-path[i].x,p.y-path[i].y),0)*growth;const grownPath=[path[0]];for(let k=1;k<path.length;k++){const a=path[k-1],b=path[k],length=Math.hypot(b.x-a.x,b.y-a.y);if(remaining>=length){grownPath.push(b);remaining-=length}else{const u=remaining/(length||1);grownPath.push({x:a.x+(b.x-a.x)*u,y:a.y+(b.y-a.y)*u});break}}if(th.kind==='bridge'&&growth<1)for(let i=0;i<grownPath.length;i++)grownPath[i]={...grownPath[i],y:grownPath[i].y+Math.sin(i/32*Math.PI)*20*(1-growth)};
  if(th.kind==='conduct')c.setLineDash([5,6]);r.line(grownPath,color,selected?5:hover?4:th.kind==='tension'?3:2,g.quality==='low'?0:selected?16:8);
  if(th.kind==='tension'){for(const side of [-1,1]){const strand=[];for(let k=1;k<grownPath.length;k++){const a=grownPath[k-1],b=grownPath[k],dx=b.x-a.x,dy=b.y-a.y,length=Math.hypot(dx,dy)||1,n=Math.ceil(length/10);for(let j=0;j<=n;j++){const u=j/n,offset=side*(th.activeTension?1.6:3.2)*Math.cos(u*length/18+(th.travel||0)/12);strand.push({x:a.x+dx*u-dy/length*offset,y:a.y+dy*u+dx/length*offset})}}r.line(strand,side===1?color:'#6F4029',1.3)}}
  c.restore();if(growth<1){const tip=grownPath.at(-1);r.glow(tip.x,tip.y,15,color,.8)}
  for(let i=0;i<(g.quality==='low'?2:5);i++){const u=((th.kind==='tension'?(th.travel||0)/300:t*.17)+i/5)%1,q=th.kind==='bridge'?bridgePoint(pts[0],pts[1],u):routePoint(pts,u);if(visible(q))r.glow(q.x,q.y,4,color,.5)}
  if(th.pulse>0&&th.pulse<1){const a=pts[th.from===th.ids[0]?0:1],b=pts[th.from===th.ids[0]?1:0];r.glow(a.x+(b.x-a.x)*th.pulse,a.y+(b.y-a.y)*th.pulse,26,'#70CFFF',.6)}
 }
 if(g.threads.path.length){const pts=g.threads.path.map(id=>ringPosition(l,l.rings.find(r=>r.id===id))),role=ringRole(l,g.threads.ring(g.threads.path[0]));pts.push(screenToWorld(g,g.input.mouse));c.setLineDash([4,7]);r.line(pts,role==='conduct'?MECHANISM.conduct:role==='tension'?MECHANISM.tension:MECHANISM.normal,2);c.setLineDash([])}
 for(const receiver of l.receivers.filter(visible))drawReceiver(r,g,receiver);
 for(const a of l.rings){const q=ringPosition(l,a);if(!visible(q))continue;
  if(!tutorialVisible(l,a))continue;
  if(!ringAvailable(l,a)){if(a.id==='first-out')for(let i=0;i<3;i++)r.glow(q.x+Math.sin(t+i*2)*10,q.y+Math.cos(t+i*2)*9,2,'#9CD6D8',.18);if(a.charge>0)r.drawRing(q.x,q.y,'#E7C78B',Math.min(.4,a.charge),t,13);continue}
  if(linked.has(a.id)){r.glow(q.x,q.y,a.type==='pulley'?43:30,linkColor,.28);c.strokeStyle=linkColor;c.lineWidth=2;c.beginPath();c.arc(q.x,q.y,a.type==='pulley'?36:24,0,TAU);c.stroke();if(a.object){const o=l.objects.find(o=>o.id===a.object);c.strokeRect(o.x-5,o.y-5,o.w+10,o.h+10)}}
  const next=(g.threads.path.length>0||!!inspected)&&g.threads.validNext(a);if(next){r.glow(q.x,q.y,36,'#F4FFDB',.35);c.strokeStyle='#F4FFDB';c.lineWidth=2;c.setLineDash([3,4]);c.beginPath();c.arc(q.x,q.y,33,0,TAU);c.stroke();c.setLineDash([]);c.font='12px sans-serif';c.fillStyle='#F4FFDB';c.textAlign='center';if(!quiet)c.fillText(a.type==='pulley'?'2 · 도르래':g.threads.path.length===2?'3 · 물체':'연결 가능',q.x,q.y+48)}if(a.invalid){r.glow(q.x,q.y,40,'#F79983',a.invalid*.4);a.invalid=Math.max(0,a.invalid-.03)}
  if(a.type==='pulley'){drawPulley(r,a,q,t,quiet);continue}
  const selected=g.threads.path.includes(a.id),role=ringRole(l,a),color=role==='conduct'?MECHANISM.conduct:role==='tension'?MECHANISM.tension:MECHANISM.normal;
  if(a.flash)r.glow(q.x,q.y,45,color,a.flash*.35);r.drawRing(q.x,q.y,color,selected?1:.8,t,a.type==='pulley'?18:13);
  if(role==='tension'){c.strokeStyle=color;c.lineWidth=3;c.beginPath();c.arc(q.x,q.y,18,0,TAU);c.stroke();r.line([{x:q.x-6,y:q.y-3},{x:q.x,y:q.y+4},{x:q.x+6,y:q.y-3}],color,2)}
  if(a.type==='relay')for(const v of [-1,0,1])r.line([q,{x:q.x+v*16,y:q.y-20}],color,2);
  if(a.capacity){c.fillStyle='#c5dce1';c.font='12px sans-serif';c.textAlign='center';c.fillText(l.threads.filter(t=>t.ids.includes(a.id)).length+' / '+a.capacity,q.x,q.y+35)}
  if(a.type==='pulley')r.line([{x:q.x-10,y:q.y},{x:q.x+10,y:q.y}],color,2);
  if(a.type==='conduct'){c.fillStyle=color;c.fillRect(q.x-3,q.y-3,6,6)}
 }
 for(const cp of l.checkpoints.filter(visible))drawCheckpoint(r,g,cp);
 for(const entry of l.portalMarkers||[]){if(!visible(entry))continue;c.save();c.strokeStyle='#385D72';c.lineWidth=9;c.beginPath();c.arc(entry.x,entry.y-100,entry.width/2,Math.PI,0);c.stroke();c.font='15px sans-serif';c.textAlign='center';c.fillStyle='#AFCBD6';if(!quiet)c.fillText(entry.label,entry.x,entry.y-225);c.restore()}
 // Restored network is a physical ascent; its three supply labels remain readable.
 for(const o of l.objects.filter(o=>o.id.includes('heart-step-')&&visible(o))){c.font='13px sans-serif';c.fillStyle='#b1d4d9';c.textAlign='center';c.fillText('빛의 연결망',o.x+70,o.y+43)}
 if(!l.stageMode){const ex=l.endX,ey=l.endY;r.glow(ex,ey-110,140,'#85dcff',.25+(l.revealProgress||0)*.35);c.strokeStyle='#8cdae8';c.lineWidth=3;c.beginPath();c.ellipse(ex,ey-85,43,80,0,0,TAU);c.stroke();
 if(Math.hypot(p.x-ex,p.y-ey)<130){c.fillStyle='#d5f4ef';c.font='15px sans-serif';c.textAlign='center';c.fillText(l.altarReady?'E · 이 세계에 빛을 잇기':'관측실의 연결망을 복구하세요',ex,ey-185)}
 if(g.state==='STAGE_REVEAL'&&g.stateTime<5){c.save();c.globalAlpha=.4*(1-g.stateTime/5);c.strokeStyle='#aeeaff';c.lineWidth=4;c.beginPath();c.ellipse(ex,ey-85,40+g.stateTime*700,30+g.stateTime*330,0,0,TAU);c.stroke();c.restore()}
 }
 if(drawPlayer){r.glow(p.x,p.y-32,130,'#80dfff',p.pushing?.26+Math.sin(t*16)*.035:.22);r.animator.draw(c,p,p.x,p.y,t,1,p.pushing?p.facing*.12:0,{light:g.lightOn,aim:Math.sin(Math.atan2(g.input.mouse.y-360,g.input.mouse.x-640))});if(p.pushing){for(let i=0;i<5;i++)r.glow(p.x+p.facing*18+Math.sin(t*9+i)*5,p.y-4-(t*30+i*7)%22,2,'#b6ddd1',.6)}if(g.actionMode){c.fillStyle='#e0e9d6';c.font='12px sans-serif';c.textAlign='center';c.font=quiet?'18px sans-serif':'12px sans-serif';c.fillText(quiet?(g.actionMode==='PULL'?'↟':'↔'):g.actionMode,p.x,p.y-90)}}
 c.restore();
 for(let i=0;i<(g.quality==='low'?10:32);i++)r.glow((i*113+t*7)%1280,80+(i*67+t*3)%560,2,'#bbebed',.25);
 if(l.stageMode&&!quiet){c.font='13px sans-serif';c.textAlign='right';c.fillStyle='#C5D8E6';c.fillText('Stage '+l.stageId+' · '+l.definition.name+' · 공간 '+l.puzzles.filter(p=>p.solved).length+'/'+l.puzzles.length,1215,95)}else if(l.world&&!l.stageMode){c.font='14px sans-serif';c.fillStyle='#c9c5e4';c.textAlign='right';c.fillText('◇ 빛의 제단 '+(p.x<l.endX?'→':'←')+' · 흐름 '+Object.values(l.flows).filter(Boolean).length+'/3',1215,95);if(Object.values(l.flows).every(Boolean))for(let i=0;i<15;i++)r.glow((i*89+t*19)%1280,100+(i*71+t*9)%560,4,'#c5e6a1',.35)}
 if(g.mapOpen)drawMap(r,g);
}


return {drawWorld};})();

// src/core/LightingRenderer.js
modules["src/core/LightingRenderer.js"]=(()=>{
const {ringPosition}=modules["src/level/LevelData.js"];
const {LIGHTING:C}=modules["src/config/LightingConfig.js"];
const {smooth}=modules["src/core/Math.js"];
const {buildFan}=modules["src/systems/LightSystem.js"];
class LightingRenderer{
 constructor(){this.mask=document.createElement('canvas');this.mask.width=1280;this.mask.height=720;this.m=this.mask.getContext('2d');this.textures=new Map()}
 radial(c,x,y,r,strength,color='255,255,255'){
  const g=c.createRadialGradient(x,y,0,x,y,r);
  g.addColorStop(0,'rgba('+color+','+strength+')');g.addColorStop(.32,'rgba('+color+','+strength*.94+')');g.addColorStop(.68,'rgba('+color+','+strength*.45+')');g.addColorStop(1,'rgba('+color+',0)');
  c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r);
 }
 texture(range,halfAngle,color){
  const key=range+':'+halfAngle+':'+color;
  if(this.textures.has(key))return this.textures.get(key);
  const canvas=document.createElement('canvas'),size=Math.ceil(range*2);canvas.width=canvas.height=size;
  const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(size,size),rgb=color.split(',').map(Number);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const dx=x+.5-range,dy=y+.5-range,distance=Math.hypot(dx,dy)/range,angle=Math.abs(Math.atan2(dy,dx))/halfAngle;
   if(distance>=1||angle>=1)continue;
   const alpha=(1-smooth((distance-C.distanceFadeStart)/(1-C.distanceFadeStart)))*(1-smooth((angle-C.angularFadeStart)/(1-C.angularFadeStart))),i=(y*size+x)*4;
   pixels.data[i]=rgb[0];pixels.data[i+1]=rgb[1];pixels.data[i+2]=rgb[2];pixels.data[i+3]=Math.round(alpha*255);
  }
  ctx.putImageData(pixels,0,0);this.textures.set(key,canvas);return canvas;
 }
 fan(c,f,strength,color='255,255,255'){
  // Clip once and sample a cached smooth polar texture: no seams between ray wedges.
  c.save();c.beginPath();c.moveTo(f.origin.x,f.origin.y);for(const p of f.points)c.lineTo(p.x,p.y);c.closePath();c.clip();
  c.translate(f.origin.x,f.origin.y);c.rotate(f.angle);c.globalAlpha=strength;
  c.drawImage(this.texture(f.range,f.halfAngle,color),-f.range,-f.range,f.range*2,f.range*2);c.restore();
 }
 apply(c,game,playerLight=true){
  const {level,player:p,time,camera:cam}=game,m=this.m;
  const restored=(level.lightingState==='FULLY_LIT'?1:Math.max(level.revealProgress||0,level.regionLight?.[level.currentRegion]||0));
  m.clearRect(0,0,1280,720);m.globalCompositeOperation='source-over';
  const dark=m.createLinearGradient(0,0,0,720);
  dark.addColorStop(0,'rgba(1,5,18,'+(C.skyDarkness*(1-restored*.95))+')');
  dark.addColorStop(.6,'rgba(1,6,20,'+(C.darkness*(1-restored*.95))+')');
  dark.addColorStop(1,'rgba(0,4,14,'+((C.darkness+.05)*(1-restored*.95))+')');
  m.fillStyle=dark;m.fillRect(0,0,1280,720);
  m.save();m.translate(-cam,-(game.cameraY||0));m.globalCompositeOperation='destination-out';
  if(playerLight)this.radial(m,p.x,p.y-32,C.ambientRadius,C.ambientStrength+Math.sin(time*2)*C.ambientBreath);
  for(const f of game.light.fans)this.fan(m,f,f.strength);
  for(const t of [...level.threads,...game.threads.fading]){const power=t.life!==undefined?t.life/.45:Math.min(1,(t.age||0)/.65);const pts=t.ids.map(id=>ringPosition(level,level.rings.find(r=>r.id===id)));for(const q of pts)this.radial(m,q.x,q.y,110,.42*power);for(let i=1;i<pts.length;i++)for(let k=1;k<4;k++){const u=k/4;this.radial(m,pts[i-1].x+(pts[i].x-pts[i-1].x)*u,pts[i-1].y+(pts[i].y-pts[i-1].y)*u,65,.12*power)}}
  for(const e of game.light.emissions){const f=buildFan(level,e,0,Math.PI,C.conductionRadius);this.fan(m,f,.65*Math.min(1,e.life))}
  for(const pu of level.puzzles.filter(a=>a.solved&&Math.abs(a.end-cam-640)<850))this.radial(m,pu.goal.x,pu.goal.y-40,115,.42);
  m.restore();m.globalCompositeOperation='source-over';
  c.drawImage(this.mask,cam,game.cameraY||0);
  c.save();c.globalCompositeOperation='screen';
  for(const f of game.light.fans)this.fan(c,f,f.reflected?.20:.16,f.reflected?'177,230,255':'239,236,214');
  if(playerLight)this.radial(c,p.x,p.y-32,C.ambientRadius,.15,'109,202,255');
  c.restore();
 }
}

return {LightingRenderer};})();

// src/title/ParticleTransition.js
modules["src/title/ParticleTransition.js"]=(()=>{
const {bezier,smooth}=modules["src/core/Math.js"];
const {LIGHTING:C}=modules["src/config/LightingConfig.js"];
const random=n=>{const v=Math.sin(n*127.1+311.7)*43758.5453;return v-Math.floor(v)};
function sampleTransition(t,end,reduced=false){
 const count=reduced?C.reducedParticleCount:C.particleCount,particles=[];
 for(let i=0;i<count;i++){
  const start={x:80+random(i+751)*1120,y:60+random(i+152)*560},delay=random(i+51)*.45;
  const u=smooth((t-.35-delay)/3.25);
  const p=bezier(start,{x:start.x*.45+320,y:start.y-70},{x:end.x+180*Math.sin(i),y:end.y-160},end,u);
  particles.push({...p,size:1+random(i+45)*2,alpha:(1-smooth((t-3.7)/.7))*(.35+.65*smooth(t/.5)),u});
 }
 return {particles,backgroundAlpha:1-smooth((t-.8)/2.6),titleSpiritAlpha:0,
  spiritAlpha:smooth((t-3.05)/1.2),formation:smooth((t-2.3)/1.1)*(1-smooth((t-3.7)/.7))};
}

return {sampleTransition};})();

// src/core/Renderer.js
modules["src/core/Renderer.js"]=(()=>{
const {drawWorld}=modules["src/core/WorldRenderer.js"];
const {drawEnvironment}=modules["src/core/EnvironmentRenderer.js"];
const {mirrorSurface}=modules["src/systems/LightSystem.js"];
const {panelSurface,bridgePoint}=modules["src/core/Geometry.js"];
const {lerp,smooth,distance}=modules["src/core/Math.js"];
const {LightingRenderer}=modules["src/core/LightingRenderer.js"];
const {sampleTransition}=modules["src/title/ParticleTransition.js"];
const {LIGHTING}=modules["src/config/LightingConfig.js"];
const {ringPosition,ringAvailable}=modules["src/level/LevelData.js"];
const TAU=Math.PI*2;
function rand(n){return ((Math.sin(n*127.1+311.7)*43758.5453)%1+1)%1}
class Renderer{
 constructor(canvas,animator,title){this.canvas=canvas;this.ctx=canvas.getContext('2d',{alpha:false});this.animator=animator;this.title=title;this.bg=this.makeSky();this.lighting=new LightingRenderer()}
 makeSky(){const c=document.createElement('canvas');c.width=1600;c.height=720;const g=c.getContext('2d');const bg=g.createLinearGradient(0,0,0,720);bg.addColorStop(0,'#030b1d');bg.addColorStop(.55,'#102d4a');bg.addColorStop(1,'#071424');g.fillStyle=bg;g.fillRect(0,0,1600,720);
  for(let i=0;i<430;i++){const x=rand(i+1)*1600,y=rand(i+440)*480,r=rand(i+900);g.fillStyle=`rgba(170,218,255,${.15+r*.65})`;g.beginPath();g.arc(x,y,r>.94?1.7:.65,0,TAU);g.fill()}
  const neb=g.createRadialGradient(850,240,0,850,240,470);neb.addColorStop(0,'#1e52792a');neb.addColorStop(.4,'#286b9820');neb.addColorStop(1,'#1d518000');g.fillStyle=neb;g.fillRect(0,0,1600,720);
  return c;
 }
 glow(x,y,r,color='#5fcfff',alpha=.2){const c=this.ctx;c.save();c.globalAlpha=alpha;const g=c.createRadialGradient(x,y,0,x,y,r);g.addColorStop(0,color);g.addColorStop(1,color+'00');c.fillStyle=g;c.fillRect(x-r,y-r,r*2,r*2);c.restore()}
 line(points,color,width=2,glow=0){const c=this.ctx;c.save();c.strokeStyle=color;c.lineWidth=width;c.shadowColor=color;c.shadowBlur=glow;c.beginPath();points.forEach((p,i)=>i?c.lineTo(p.x,p.y):c.moveTo(p.x,p.y));c.stroke();c.restore()}
 background(camera,time,ending=0,reduceCamera=false){if(reduceCamera)camera=0;const c=this.ctx;c.drawImage(this.bg,-(camera*.035)%300,0);const moonX=1050-camera*.025;this.glow(moonX,132,125,'#8cd5ee',.14);c.fillStyle='#bce9ed';c.beginPath();c.arc(moonX,132,26,0,TAU);c.fill();c.fillStyle='#0b223b';c.beginPath();c.arc(moonX-8,124,25,0,TAU);c.fill();
  for(let layer=0;layer<3;layer++){const factor=.12+layer*.15,spacing=420-layer*45,offset=(camera*factor)%spacing;
   c.fillStyle=['#0b2035','#0a1c2e','#071728'][layer];c.strokeStyle=['#143650','#123047','#0c273c'][layer];c.lineWidth=3;
   for(let i=-1;i<5;i++){const x=i*spacing-offset,h=160+rand(i+layer*19+Math.floor(camera*factor/spacing))*150,y=500-h;
    c.fillRect(x, y,45,h+70);c.fillRect(x+190,y-50,46,h+120);c.beginPath();c.moveTo(x+20,y+120);c.bezierCurveTo(x+30,y-70,x+205,y-100,x+215,y+70);c.lineTo(x+215,y+140);c.bezierCurveTo(x+190,y-20,x+55,y+5,x+40,y+160);c.closePath();c.fill();
    c.beginPath();c.moveTo(x+3,y+2);c.lineTo(x+42,y+2);c.moveTo(x+195,y-46);c.lineTo(x+230,y-46);c.stroke();
    if(layer===0){const flow=c.createLinearGradient(x+45,0,x+72,0);flow.addColorStop(0,'#5ccfff00');flow.addColorStop(.5,'#4fc8ff45');flow.addColorStop(1,'#5ccfff00');c.fillStyle=flow;c.fillRect(x+45,y+32,27,480-y);c.fillStyle='#0b2035';this.glow(x+60,500,70,'#48bdff',.12)}
   }
  }
  const water=c.createLinearGradient(0,518,0,720);water.addColorStop(0,'#154664');water.addColorStop(.3,'#09263e');water.addColorStop(1,'#020b1a');c.fillStyle=water;c.fillRect(0,518,1280,202);
  for(let i=0;i<80;i++){const y=530+rand(i+45)*190,x=(rand(i+90)*1600-camera*.12+Math.sin(time*.35+i)*16+1600)%1600-120,w=20+rand(i+70)*130;c.fillStyle=`rgba(92,180,218,${.025+rand(i)*.1+ending*.06})`;c.fillRect(x,y,w,1)}
  const mist=c.createLinearGradient(0,420,0,600);mist.addColorStop(0,'#58aacc00');mist.addColorStop(.5,'#58aacc0c');mist.addColorStop(1,'#58aacc00');c.fillStyle=mist;c.fillRect(0,400,1280,220);
 }
 stone(r,time){const c=this.ctx;if(r.x+r.w< -50||r.x>1330)return;const grad=c.createLinearGradient(0,r.y,0,r.y+Math.min(r.h,300));grad.addColorStop(0,'#45677a');grad.addColorStop(.08,'#263d52');grad.addColorStop(1,'#0b1629');c.fillStyle=grad;c.fillRect(r.x,r.y,r.w,r.h);
  c.strokeStyle='#2a5362';c.lineWidth=2;c.beginPath();c.moveTo(r.x,r.y+1);c.lineTo(r.x+r.w,r.y+1);c.stroke();
  c.strokeStyle='#2c485333';c.lineWidth=1;for(let y=r.y+24;y<Math.min(720,r.y+r.h);y+=43){c.beginPath();c.moveTo(r.x,y);c.lineTo(r.x+r.w,y);c.stroke();for(let x=r.x+((y/43)%2)*43;x<r.x+r.w;x+=100){c.beginPath();c.moveTo(x,y);c.lineTo(x,y+43);c.stroke()}}
  for(let i=0;i<r.w/17;i++){const x=r.x+i*17,h=3+rand(i+Math.floor(r.x))*8;c.strokeStyle=i%3?'#386a68':'#6ba395';c.beginPath();c.moveTo(x,r.y);c.quadraticCurveTo(x-3,r.y-h,x+3,r.y-h-2);c.stroke()}
 }
 world(game,drawPlayer=true){return drawWorld(this,game,drawPlayer)}
 legacyWorld(game,drawPlayer=true){const c=this.ctx,{level,player:p,time}=game,cam=game.camera,ending=level.revealProgress||0,WIDTH=level.width,END_X=level.endX,REGIONS=level.regions;this.background(cam,time,ending);
  c.save();c.translate(-cam,0);
  drawEnvironment(this,game);
  const region=REGIONS.find(r=>p.x>=r.from&&p.x<r.to)||REGIONS[0];
  c.save();c.globalAlpha=.055;c.fillStyle=region.color;c.fillRect(cam,0,1280,550);c.restore();
  // Ruin silhouettes distinguish the corridor, machinery and lakeside without new assets.
  for(const x of [4820,5400,5700]){if(x<cam-180||x>cam+1460)continue;c.save();c.translate(x,285);c.globalAlpha=.15;c.strokeStyle='#a0a1c2';c.lineWidth=5;c.beginPath();c.arc(0,0,78,0,TAU);c.stroke();for(let i=0;i<18;i++){const a=i*TAU/18;c.beginPath();c.moveTo(Math.cos(a)*22,Math.sin(a)*22);c.lineTo(Math.cos(a)*94,Math.sin(a)*94);c.stroke()}c.restore()}
  if(region===REGIONS[3])for(let i=0;i<22;i++){const x=cam+((i*71+time*5)%1280),y=472+(i%5)*13;c.fillStyle='#74bdce16';c.fillRect(x,y,30+i%4*18,1)}
  // Hanging vines, lanterns and quiet fragments give each ruin a shared language.
  for(let x=270;x<WIDTH;x+=610){if(x<cam-180||x>cam+1450)continue;const y=130+rand(x)*130;c.strokeStyle='#1f4651';c.lineWidth=2;c.beginPath();c.moveTo(x,0);c.bezierCurveTo(x-15,80,x+25,y-40,x,y);c.stroke();this.glow(x,y,65,'#64cbd9',.12);c.fillStyle='#88d7df';c.save();c.translate(x,y);c.rotate(Math.PI/4);c.fillRect(-3,-3,6,6);c.restore()}
  for(const r of level.solids){c.save();c.translate(cam,0);this.stone({...r,x:r.x-cam},time);c.restore()}
  for(const g of level.gates){if(g.x<cam-100||g.x>cam+1350)continue;const alpha=g.open?1-smooth(g.animation||0):1;c.save();c.globalAlpha=alpha;const grad=c.createLinearGradient(g.x,0,g.x+g.w,0);grad.addColorStop(0,'#1a4960');grad.addColorStop(.5,'#3c8192');grad.addColorStop(1,'#153c51');c.fillStyle=grad;c.fillRect(g.x,g.y,g.w,g.h);c.strokeStyle='#8feaff';c.lineWidth=2;for(let i=0;i<3;i++){const x=g.x+g.w*(i+1)/4;c.beginPath();c.moveTo(x,g.y+15);c.lineTo(x,g.y+g.h-15);c.stroke()}c.restore();if(g.open)this.glow(g.x+g.w/2,520,95,'#68e3ed',.16)}
  for(const cp of level.checkpoints){if(Math.abs(cp.x-cam-640)>800)continue;const active=level.checkpoint>=cp.id;this.glow(cp.x,520,90,'#71e6ee',active?.3:.1);c.fillStyle='#233e4c';c.fillRect(cp.x-20,535,40,15);c.strokeStyle=active?'#bdfaff':'#527986';c.lineWidth=2;c.beginPath();c.moveTo(cp.x,485);c.lineTo(cp.x+12,510);c.lineTo(cp.x,530);c.lineTo(cp.x-12,510);c.closePath();c.stroke();if(active){c.fillStyle='#baf9ff';c.beginPath();c.arc(cp.x,509,3,0,TAU);c.fill()}}
  for(const o of level.objects){if(o.x<cam-160||o.x>cam+1400)continue;
   if(o.axis==='x'){c.strokeStyle='#54778066';c.lineWidth=2;c.beginPath();c.moveTo(o.min,o.railY??548);c.lineTo(o.max+o.w,o.railY??548);c.stroke();for(let x=o.min;x<o.max+o.w;x+=35)c.fillRect(x,o.railY??548,3,2)}
   if(o.kind==='panel'){const q=panelSurface(o);this.line([q.a,q.b],'#708b9d',12,3);this.drawRing(q.center.x,q.center.y,'#d6b5e5',.8,time,7)}
   else if(o.kind==='mirror'){const x=o.x+30,y=o.y+45;this.glow(x,y,70,'#96ddec',.12);c.fillStyle='#284253';c.fillRect(x-23,540,46,10);c.strokeStyle='#5c8e9e';c.lineWidth=5;c.beginPath();c.moveTo(x,540);c.lineTo(x,y);c.stroke();const surface=mirrorSurface(o);this.line([surface.a,surface.b],'#6493a4',9);this.line([surface.a,surface.b],'#c6f8ff',3,8)}
   else{const grad=c.createLinearGradient(o.x,0,o.x+o.w,0);grad.addColorStop(0,'#233647');grad.addColorStop(.5,'#3e5963');grad.addColorStop(1,'#142b3b');c.fillStyle=grad;c.fillRect(o.x,o.y,o.w,o.h);c.strokeStyle='#78969d';c.lineWidth=2;c.strokeRect(o.x+6,o.y+6,o.w-12,o.h-12);c.strokeStyle='#142937';c.beginPath();c.moveTo(o.x+10,o.y+10);c.lineTo(o.x+o.w-10,o.y+o.h-10);c.moveTo(o.x+o.w-10,o.y+10);c.lineTo(o.x+10,o.y+o.h-10);c.stroke()}
  }
  // The inlaid star is a spatial clue, not an automatic mirror solution.
  for(const x of level.objects.filter(o=>o.kind==='mirror').map(o=>o.axis==='x'?o.max+30:o.x+30)){c.strokeStyle='#8accdc38';c.setLineDash([3,9]);c.beginPath();c.moveTo(x,305);c.lineTo(x,546);c.stroke();c.setLineDash([]);c.strokeStyle='#91c3cc';c.beginPath();c.moveTo(x-15,546);c.lineTo(x,535);c.lineTo(x+15,546);c.stroke()}
  this.lighting.apply(c,game,drawPlayer);drawEnvironment(this,game,true);
  // Minimal silhouettes remain legible without turning every object into a lamp.
  for(const o of level.objects){if(o.x<cam-160||o.x>cam+1400||o.axis==='angle')continue;c.strokeStyle='#94b6cf38';c.lineWidth=1;c.strokeRect(o.x+3,o.y+3,o.w-6,o.h-6)}
  for(const puzzle of level.puzzles){if(puzzle.end<cam-100||puzzle.end>cam+1380)continue;
   const x=puzzle.end;c.strokeStyle=puzzle.solved?'#9fdfde':'#52727d';c.lineWidth=2;c.beginPath();c.moveTo(x,550);c.lineTo(x,508);c.stroke();
   this.drawRing(x,500,puzzle.solved?'#b4ece0':'#607b8b',puzzle.solved?1:.45,time,5);
   if(puzzle.solved)this.glow(x,500,70,'#91dfdd',.15);
  }
  for(const th of [...level.threads,...game.threads.fading]){const pts=th.ids.map(id=>ringPosition(level,level.rings.find(r=>r.id===id))),selected=game.threads.selected===th,color=th.kind==='conduct'?'#e6cfa1':th.kind==='tension'?'#9cb4ee':'#a3efff';
   c.save();c.globalAlpha=th.life!==undefined?th.life/.45:smooth((th.age??1)/.35);c.strokeStyle=color;c.lineWidth=selected&&game.threads.pulling?3.5:selected?3:2;c.shadowColor=color;c.shadowBlur=selected?16:8;if(th.kind==='conduct')c.setLineDash([5,6]);c.beginPath();c.moveTo(pts[0].x,pts[0].y);if(th.kind==='bridge'){for(let i=1;i<=32;i++){const q=bridgePoint(pts[0],pts[1],i/32);c.lineTo(q.x,q.y)}}else pts.slice(1).forEach((q,i)=>{if(th.kind==='tension'&&!(selected&&game.threads.pulling))c.quadraticCurveTo((pts[i].x+q.x)/2,(pts[i].y+q.y)/2+6,q.x,q.y);else c.lineTo(q.x,q.y)});c.stroke();c.restore();
   const travel=(th.age||0)/.65;for(let j=1;j<pts.length;j++){const u=travel<1?Math.max(0,Math.min(1,travel*(pts.length-1)-(j-1))):(time*.25+j*.25)%1;this.glow(lerp(pts[j-1].x,pts[j].x,u),lerp(pts[j-1].y,pts[j].y,u),travel<1?19:5,'#c5f5ff',th.life!==undefined?th.life/.45*.35:travel<1?.6:.25)}
   if(th.kind==='bridge'){for(let i=0;i<9;i++){let t=(time*.06+i/9)%1;this.glow(lerp(pts[0].x,pts[1].x,t),lerp(pts[0].y,pts[1].y,t)+Math.sin(t*Math.PI)*8,5,'#a0eeff',.55)}}
   if(th.pulse>0&&th.pulse<1){const a=th.from===th.ids[0]?pts[0]:pts[1],b=th.from===th.ids[0]?pts[1]:pts[0],x=lerp(a.x,b.x,th.pulse),y=lerp(a.y,b.y,th.pulse);this.glow(x,y,35,'#ffe7b4',.65);c.fillStyle='#fff1c3';c.beginPath();c.arc(x,y,5,0,TAU);c.fill()}
  }
  if(game.threads.path.length){const pts=game.threads.path.map(id=>ringPosition(level,level.rings.find(r=>r.id===id)));pts.push({x:game.input.mouse.x+cam,y:game.input.mouse.y});c.setLineDash([4,8]);this.line(pts,'#b1cfff99',1.5);c.setLineDash([])}
  for(const r of level.receivers){this.drawRing(r.x,r.y,'#a8eeff',r.lit?1:.5,time,23);if(r.charge>0)this.arcCharge(r.x,r.y,31,r.charge);c.fillStyle='#c6eff5';c.save();c.translate(r.x,r.y);c.rotate(Math.PI/4);c.fillRect(-6,-6,12,12);c.restore()}
  for(const r of level.rings){const q=ringPosition(level,r);if(q.x<cam-50||q.x>cam+1330)continue;
   if(!ringAvailable(level,r)){for(let i=0;i<5;i++){const a=time*.2+i*TAU/5;this.glow(q.x+Math.cos(a)*17,q.y-10+Math.sin(a)*17,3,'#9fd4e9',.25)}continue}
   const chosen=game.threads.path.includes(r.id),valid=game.threads.path.length&&game.threads.validNext(r),hover=distance({x:game.input.mouse.x+cam,y:game.input.mouse.y},q)<27;
   const awakened=game.state==='STAGE_REVEAL'&&game.stateTime>Math.abs(END_X-q.x)/1500;
   const col=r.type==='relay'?'#9debd1':r.type==='rotation'?'#dfb5ee':r.type==='conduct'?'#ebce8d':r.type==='pulley'?'#c2b4ef':r.type==='hidden'?'#a4edda':'#a8e8f9';this.drawRing(q.x,q.y,col,awakened||chosen||hover?1:valid?.85:.6,time,r.type==='pulley'?17:12);if(awakened)this.glow(q.x,q.y,80,'#b8f8ff',.45);if(r.flash)this.glow(q.x,q.y,38,'#bff3ff',r.flash*.4);
   if(chosen||valid){c.strokeStyle=col;c.lineWidth=1;c.setLineDash([2,5]);c.beginPath();c.arc(q.x,q.y,25,0,TAU);c.stroke();c.setLineDash([])}
   if(r.supplyLabel){c.font='12px Georgia';c.textAlign='center';c.fillStyle='#c7b991';c.fillText(r.supplyLabel,q.x,q.y-30)}
    if(r.capacity){const occupied=level.threads.filter(t=>t.ids.includes(r.id)).length;c.font='12px Georgia';c.textAlign='center';c.fillStyle=occupied>=r.capacity?'#f0dcb5':'#8bb4c2';c.fillText(occupied+' / '+r.capacity,q.x,q.y+37)}
   if(r.type==='relay'){for(let i=0;i<(r.capacity||3);i++){const a=i*TAU/(r.capacity||3)-Math.PI/2;c.fillStyle=col;c.beginPath();c.arc(q.x+Math.cos(a)*20,q.y+Math.sin(a)*20,2.5,0,TAU);if(i<level.threads.filter(t=>t.ids.includes(r.id)).length)c.fill();else{c.strokeStyle=col;c.stroke()}}}
   if(r.type==='rotation'){c.strokeStyle=col;c.beginPath();c.arc(q.x,q.y,21,-2,1.8);c.stroke();this.line([{x:q.x-9,y:q.y+19},{x:q.x-4,y:q.y+21},{x:q.x-4,y:q.y+15}],col,2)}
   if(r.type==='pulley'){this.line([{x:q.x-11,y:q.y},{x:q.x+11,y:q.y}],col,1);this.line([{x:q.x,y:q.y-11},{x:q.x,y:q.y+11}],col,1)}
   if(r.type==='conduct'){c.fillStyle=col;c.save();c.translate(q.x,q.y);c.rotate(Math.PI/4);c.fillRect(-3,-3,6,6);c.restore();if(r.source&&r.charge>0)this.arcCharge(q.x,q.y,20,r.charge)}
   if(chosen){c.fillStyle=col;c.font='13px Georgia';c.textAlign='center';c.fillText(String(game.threads.path.indexOf(r.id)+1),q.x,q.y-33)}
  }
  // The heart of the ruin.
  const ex=END_X;this.glow(ex,390,180,'#83e5ff',.2+ending*.6);c.fillStyle='#1b3549';c.fillRect(ex-64,525,128,25);c.fillRect(ex-48,510,96,15);c.strokeStyle='#6ab9cf';c.lineWidth=3;c.beginPath();c.ellipse(ex,400,48,92,0,0,TAU);c.stroke();c.save();c.translate(ex,400);c.rotate(time*.13);c.strokeRect(-34,-34,68,68);c.restore();this.glow(ex,400,35,'#c1f7ff',.7);if(game.state==='PLAYING'&&level.puzzles.every(p=>p.solved)&&Math.abs(p.x-ex)<140){c.fillStyle='#ceeff4';c.font='15px Georgia';c.textAlign='center';c.fillText('E · 이 세계에 빛을 잇기',ex,300)}
  if(game.state==='STAGE_REVEAL'&&game.stateTime<5){c.save();c.strokeStyle='rgba(161,232,255,'+(.35*(1-game.stateTime/5))+')';c.lineWidth=3;c.beginPath();c.ellipse(END_X,400,30+game.stateTime*500,30+game.stateTime*250,0,0,TAU);c.stroke();c.restore()}
  if(drawPlayer){this.glow(p.x,p.y-32,LIGHTING.ambientRadius,'#80dfff',.22);this.animator.draw(c,p,p.x,p.y,time)}
  c.restore();
  for(let i=0;i<45;i++){const x=(rand(i+99)*1500-cam*.45+Math.sin(time*.12+i)*40+WIDTH)%1500-80,y=100+(rand(i+211)*480+time*(3+rand(i)*7))%470;this.glow(x,y,2+rand(i)*2,'#b5f3ff',.2+rand(i)*.25)}
  const vign=c.createRadialGradient(640,340,200,640,360,760);vign.addColorStop(0,'#01050d00');vign.addColorStop(1,'#01050da8');c.fillStyle=vign;c.fillRect(0,0,1280,720);
 }
 drawRing(x,y,color,alpha,time,r=12){const c=this.ctx;this.glow(x,y,r*3,color,.15*alpha);c.save();c.globalAlpha=alpha;c.strokeStyle=color;c.shadowColor=color;c.shadowBlur=10;c.lineWidth=2;c.beginPath();c.arc(x,y,r,0,TAU);c.stroke();c.lineWidth=1;c.beginPath();c.arc(x,y,r+4,time*.4,time*.4+Math.PI*.7);c.stroke();c.restore()}
 arcCharge(x,y,r,t){const c=this.ctx;c.strokeStyle='#ffedbc';c.lineWidth=3;c.beginPath();c.arc(x,y,r,-Math.PI/2,-Math.PI/2+t*TAU);c.stroke()}
 titleScene(time,alpha=1,zoom=1){const c=this.ctx;c.save();c.globalAlpha=alpha;c.translate(640,360);c.scale(zoom,zoom);c.drawImage(this.title,-640,-360,1280,720);c.restore();if(alpha>.9)for(let i=0;i<25;i++){const x=rand(i+781)*1280,y=(rand(i+92)*720-time*4+720)%720;this.glow(x,y,2,'#bddfff',(.25+Math.sin(time+i)*.15)*alpha)}}
 render(game){document.body.classList.toggle('map-open',!!game.mapOpen&&game.state==='PLAYING');const c=this.ctx;c.setTransform(this.canvas.width/1280,0,0,this.canvas.height/720,0,0);const {state,time,stateTime:t}=game;c.clearRect(0,0,1280,720);
  if(['TITLE','TITLE_OPTIONS','CONFIRM_NEW','STAGE_SELECT'].includes(state)){this.titleScene(time);return}
  if(state==='START_TRANSITION'){
   this.world(game,false);
   const end={x:game.player.x-game.camera,y:game.player.y-32-(game.cameraY||0)};
   const frame=sampleTransition(t,end,game.audio.settings.reduced);
   this.titleScene(time,frame.backgroundAlpha);

   for(const p of frame.particles){this.glow(p.x,p.y,p.size*3,'#b1e7ff',p.alpha*.6);c.fillStyle='rgba(217,244,255,'+p.alpha+')';c.beginPath();c.arc(p.x,p.y,p.size,0,TAU);c.fill()}
   this.glow(end.x,end.y,90,'#a8eaff',frame.formation*.35);
   this.glow(end.x,end.y,24,'#edfcff',frame.formation*.65);
   if(frame.spiritAlpha>0){c.save();c.globalAlpha=frame.spiritAlpha;this.glow(end.x,end.y,LIGHTING.ambientRadius,'#82dcff',.25);this.animator.draw(c,{state:'Idle',facing:1,animTime:time},end.x,game.player.y-(game.cameraY||0),time,1,0);c.restore()}
   return;
  }
  this.world(game);
  if(state==='PORTAL_TRANSITION'){c.fillStyle='rgba(2,9,20,'+(t<.32?Math.min(1,t/.28):Math.max(0,1-(t-.36)/.34))+')';c.fillRect(0,0,1280,720)}
 }
}

return {Renderer};})();

// src/core/Game.js
modules["src/core/Game.js"]=(()=>{
const {resolveGameplayAction,actionInput}=modules["src/core/GameplayAction.js"];
const {followCamera}=modules["src/core/FollowCamera.js"];
const {stage1Zone,FTUE_NAMES}=modules["src/stages/Stage1Flow.js"];
const {selectAt}=modules["src/core/Selection.js"];
const {inA1,a1Notice}=modules["src/stages/A1FTUE.js"];
const {nearbyPortal,updatePortals}=modules["src/stages/PortalSystem.js"];
const {shortNotice,ftueNotice}=modules["src/core/PlayFeedback.js"];
const {advanceAreaEffects}=modules["src/systems/CircuitSystem.js"];
const {StageManager}=modules["src/stages/StageManager.js"];
const {stageDefinition}=modules["src/stages/StageData.js"];
const {powerCheckpoint}=modules["src/systems/PowerSystem.js"];
const {updateCheckpoints}=modules["src/systems/CheckpointSystem.js"];
const {refreshLearningUI,learningMenu}=modules["src/core/LearningUI.js"];
const {requestHint}=modules["src/systems/LearningSystem.js"];
const {screenToWorld,worldToScreen}=modules["src/core/Camera.js"];
const {RedactSystem}=modules["src/systems/RedactSystem.js"];
const {regionAt,objective}=modules["src/level/WorldData.js"];
const {updatePush,pushTarget}=modules["src/systems/ObjectMotion.js"];
const {currentPuzzle}=modules["src/level/LevelManager.js"];
const {interactNearby,nearbyInteraction}=modules["src/level/PuzzleState.js"];
const {EnvironmentSystem}=modules["src/systems/EnvironmentSystem.js"];
const {InputManager}=modules["src/core/InputManager.js"];
const {Player}=modules["src/player/Player.js"];
const {updateProgress,resetCurrentPuzzle}=modules["src/level/LevelManager.js"];
const {LIGHTING}=modules["src/config/LightingConfig.js"];
const {ThreadSystem}=modules["src/systems/ThreadSystem.js"];
const {LightSystem}=modules["src/systems/LightSystem.js"];
const {SaveManager}=modules["src/save/SaveManager.js"];
const {AudioManager}=modules["src/core/Audio.js"];
const {Renderer}=modules["src/core/Renderer.js"];
const {clamp}=modules["src/core/Math.js"];
class Game{
 constructor(canvas,animator,title){
  this.canvas=canvas;this.input=new InputManager(canvas);this.save=new SaveManager();this.campaign=new StageManager(this.save);this.audio=new AudioManager();this.renderer=new Renderer(canvas,animator,title);this.state='TITLE';this.stateTime=0;this.time=0;this.camera=0;this.cameraY=0;this.mapOpen=false;this.quality='auto';this.menuIndex=0;this.toastTime=0;this.chapter=-1;this.reset();this.bindUI();this.showTitle();
  window.addEventListener('blur',()=>{if(this.state==='PLAYING')this.pause()});document.addEventListener('visibilitychange',()=>{if(document.hidden&&this.state==='PLAYING')this.pause();this.lastTime=null});window.addEventListener('pagehide',()=>{if(['PLAYING','PAUSED'].includes(this.state))this.persist()});
 }
 reset(data=null,stage=null,replay=false){this.input.clear();this.eAction=null;this.guideZone=null;this.hintMessage=null;this.actionMode=null;this.lightOn=false;this.tensionOn=false;this.lastLearningCount=-1;this.level=this.save.restore(data,stage||data?.stageId||this.campaign.progress.currentStage,replay);this.finalClearWait=0;this.player=new Player(this.level.spawn.x,this.level.spawn.y);this.camera=clamp(this.player.x-380,0,this.level.width-1280);this.cameraY=clamp(this.player.y-470,0,this.level.height-720);this.cameraLook=0;this.cameraLookTarget=0;this.cameraLastX=null;this.cameraTravel=0;this.cameraTravelDir=0;this.returnTravel=null;this.threads=new ThreadSystem(this.level,(m,sound)=>{this.toast(m);if(sound)this.audio.play(sound)},()=>this.persist());this.light=new LightSystem(this.level,(m,sound)=>{this.toast(m);if(sound)this.audio.play(sound)},()=>this.persist());this.environment=new EnvironmentSystem(this.level,this.light,m=>this.toast(m),()=>this.persist());this.redact=new RedactSystem(this.level,m=>{this.toast(m);this.audio.play(m.includes('흐름')?'mechanical':'weave')},()=>this.persist());this.focus=null;this.cameraZoom=1;this.mapOpen=false;this.chapter=-1;this.fallFade=0;this.saveTimer=0}
 persist(){if(this.replaying)return true;const ok=this.campaign.write(this.level,this.player);if(!ok&&!this.warnedSave){this.warnedSave=true;this.toast('이 브라우저에서는 저장할 수 없습니다. 현재 여행은 계속할 수 있어요.')}return ok}
 setState(state){if(this.focus)this.finishFocus();this.cameraZoom=1;this.state=state;this.stateTime=0;this.input.clear();this.input.sync(state,this.actionMode);refreshLearningUI(this)}
 el(id){return document.getElementById(id)}
 show(id,yes){this.el(id).classList.toggle('hidden',!yes)}
 bindUI(){this.el('title-menu').querySelectorAll('button').forEach(button=>{button.addEventListener('pointerenter',()=>{if(this.state!=='TITLE')return;this.selectMenu(this.menuButtons().indexOf(button))});button.addEventListener('click',()=>{if(this.state==='TITLE')this.activate(button.dataset.action)})});this.el('close-hint').onclick=()=>{this.hintMessage=null;refreshLearningUI(this)};this.el('pause-button').onclick=()=>this.pause();this.el('skip').onclick=()=>{if(this.state==='START_TRANSITION')this.enterWorld()};window.addEventListener('pointerdown',()=>this.audio.start(),{once:true});window.addEventListener('keydown',()=>this.audio.start(),{once:true})}
 menuButtons(){return [...this.el('title-menu').querySelectorAll('button:not(.hidden):not(:disabled)')]}
 selectMenu(index){const bs=this.menuButtons();this.menuIndex=(index+bs.length)%bs.length;bs.forEach((b,i)=>{b.classList.toggle('selected',i===this.menuIndex);b.tabIndex=i===this.menuIndex?0:-1});this.audio.play('select')}
 showTitle(){this.setState('TITLE');this.toastTime=0;this.el('toast').classList.remove('show');this.el('title-menu').classList.remove('activated');this.el('title-menu').querySelectorAll('button').forEach(b=>b.classList.remove('pressed'));const continueButton=this.el('title-menu').querySelector('[data-action="continue"]');continueButton.classList.remove('hidden');continueButton.disabled=!this.campaign.hasSave();for(const id of ['panel','hud','hint','controls','skip'])this.show(id,false);this.show('title-menu',true);this.show('title-caption',true);this.selectMenu(0)}
 activate(action){if(this.state!=='TITLE'||(action==='continue'&&!this.campaign.hasSave()))return;this.audio.start();this.audio.play('activate');if(action==='stages'){this.worldGuide();return}if(action==='options'){this.options('TITLE');return}if(action==='start'&&this.campaign.hasSave()){this.setState('CONFIRM_NEW');this.panel('새로운 여행','저장된 여행을 새로 시작할까요?',[['새로 시작',()=>this.start(false)],['돌아가기',()=>this.showTitle()]]);return}this.start(action==='continue')}
 start(continuing,stage=null,replay=false,atStart=false){
  if(this.state==='START_TRANSITION')return;
  if(!continuing&&!stage)this.campaign.newGame();const id=stage||this.campaign.progress.currentStage;
  if(!this.campaign.available(id))return;this.replaying=replay;
  const data=this.campaign.load(id);this.reset(data,id,replay);
  if(atStart){this.player=new Player(this.level.start.x,this.level.start.y);this.level.lastSafe={...this.level.start}}
  this.clampView(true);this.persist();this.setState('START_TRANSITION');
  for(const id of ['hud','hint','controls'])this.show(id,false);this.toastTime=0;this.el('toast').classList.remove('show');this.show('panel',false);this.show('title-caption',false);
  const menu=this.el('title-menu');menu.classList.add('activated');menu.querySelector('[data-action="'+(continuing?'continue':'start')+'"]').classList.add('pressed');this.show('skip',true);
  this.el('skip').textContent='Stage '+this.level.stageId+' · '+this.level.definition.name+' · ESC 건너뛰기';
  this.audio.play('activate');
 }
 clampView(immediate=false){const l=this.level,b=l.viewBounds||{x:0,y:0,w:l.width,h:l.height};this.camera=clamp(immediate?this.player.x-640:this.camera,b.x,Math.max(b.x,b.x+b.w-1280));this.cameraY=clamp(immediate?this.player.y-520:this.cameraY,b.y,Math.max(b.y,b.y+b.h-720))}

 enterWorld(){this.setState('PLAYING');this.show('title-menu',false);this.show('skip',false);for(const id of ['hud','controls','hint'])this.show(id,true);this.updateChapter();this.audio.play('land')}
 panel(title,description,buttons){const panel=this.el('panel');panel.classList.remove('clear-panel');panel.replaceChildren();const h=document.createElement('h1');h.textContent=title;panel.append(h);if(description){const p=document.createElement('p');p.textContent=description;panel.append(p)}for(const [name,fn] of buttons){const b=document.createElement('button');b.textContent=name;b.onclick=()=>{this.audio.play('select');fn()};panel.append(b)}this.show('panel',true);queueMicrotask(()=>panel.querySelector('button')?.focus())}
 pause(){if(this.state!=='PLAYING')return;this.threads.flush();this.persist();this.setState('PAUSED');this.panel('잠시, 고요하게','별빛은 여기에서 기다리고 있어요.',[['계속 걷기',()=>this.resume()],['조작법',()=>learningMenu(this,'controls')],['스테이지 진행 상황',()=>learningMenu(this,'objective')],['튜토리얼 다시 보기',()=>learningMenu(this,'review')],['설정',()=>this.options('PAUSED')],['현재 공간 물체 복구',()=>this.resetPuzzle()],['속성 원위치 복구',()=>{this.redact.recover();this.respawn();this.resume()}],['체크포인트로 돌아가기',()=>{this.respawn();this.resume()}],['타이틀로',()=>this.showTitle()]])}
 resetPuzzle(){const pos=resetCurrentPuzzle(this.level,this.player.x,this.player.y);this.beginReturn(pos);this.redact.selected=null;this.threads.path=[];this.threads.inspected=null;this.threads.selected=null;this.threads.fading=[];this.light.fans=[];this.light.emissions=[];this.persist();this.resume();this.toast('이 공간의 매듭을 다시 준비했습니다')}
 resume(){this.show('panel',false);this.setState(this.returnTravel?'RETURN_TRANSITION':'PLAYING');refreshLearningUI(this)}
 options(from){this.optionsFrom=from;this.setState(from==='TITLE'?'TITLE_OPTIONS':'PAUSED_OPTIONS');this.panel('OPTIONS','',[]);const panel=this.el('panel');for(const [key,name]of [['music','배경음'],['sound','효과음']]){const label=document.createElement('label');label.textContent=name;const range=document.createElement('input');range.type='range';range.min=0;range.max=1;range.step=.05;range.value=this.audio.settings[key];range.setAttribute('aria-label',name);range.oninput=()=>{this.audio.setVolume(key,Number(range.value))};label.append(range);panel.append(label)}const label=document.createElement('label');label.textContent='빛의 잔상 줄이기';const check=document.createElement('input');check.type='checkbox';check.checked=this.audio.settings.reduced;check.onchange=()=>{this.audio.settings.reduced=check.checked;this.audio.save()};label.append(check);panel.append(label);const cameraLabel=document.createElement('label');cameraLabel.textContent='카메라 연출 감소';const cameraCheck=document.createElement('input');cameraCheck.type='checkbox';cameraCheck.setAttribute('aria-label','카메라 연출 감소');cameraCheck.checked=this.audio.settings.reduceCamera;cameraCheck.onchange=()=>{this.audio.settings.reduceCamera=cameraCheck.checked;this.audio.save();this.finishFocus()};cameraLabel.append(cameraCheck);panel.append(cameraLabel);const ql=document.createElement('label');ql.textContent='효과 품질';const qs=document.createElement('select');for(const [v,n]of [['auto','자동'],['low','낮음'],['high','높음']]){const op=document.createElement('option');op.value=v;op.textContent=n;qs.append(op)}qs.value=this.audio.settings.quality||'auto';qs.onchange=()=>{this.audio.settings.quality=qs.value;this.audio.save();this.resizeQuality()};ql.append(qs);panel.append(ql);const back=document.createElement('button');back.textContent='돌아가기';back.onclick=()=>this.closeOptions();panel.append(back)}
 closeOptions(){if(this.optionsFrom==='TITLE')this.showTitle();else{this.state='PLAYING';this.pause()}}
 beginReturn(pos){this.returnTravel={pos:{x:pos.x,y:pos.y},swapped:false};this.mapOpen=false;this.show('panel',false);this.setState('RETURN_TRANSITION');this.el('return-fade').classList.remove('hidden');this.el('return-fade').style.opacity='0'}
 respawn(reason='manual'){this.threads.path=[];this.threads.inspected=null;this.threads.selected=null;this.finishFocus();if(reason==='fall')this.level.stats.falls++;const cp=powerCheckpoint(this.level,this.level.checkpoint);this.level.checkpoint=cp.id||this.level.checkpoint;this.beginReturn(cp||this.level.start);this.toast('마지막 별빛에서 다시 시작합니다')}
 toast(message){if(this.level.ftue&&!inA1(this.level,this.player)){message=ftueNotice(message);if(!message)return;}if(inA1(this.level,this.player)){message=a1Notice(String(message));if(!message)return;if(message==='A1 구역 복구 완료'){if(this.level.ftueA1.actions.completedNotice)return;this.level.ftueA1.actions.completedNotice=true;}}const quiet=!!this.level?.tutorialCompleted;if(quiet)message=shortNotice(message);if(quiet&&this.lastToast===message&&this.time-(this.lastToastAt||0)<2)return;this.lastToast=message;this.lastToastAt=this.time;this.el('toast').textContent=message;this.el('toast').classList.add('show');this.toastTime=quiet?1.8:3.5}
 updateChapter(){if(this.level.ftue&&!inA1(this.level,this.player)){const n=stage1Zone(this.level,this.player);this.chapter=n-1;this.el('chapter').textContent='달빛의 폐허 · A'+n+' · '+FTUE_NAMES[n-1];return}const pu=currentPuzzle(this.level,this.player),index=this.level.puzzles.indexOf(pu);if(index!==this.chapter){this.chapter=index;this.el('chapter').textContent=this.level.tutorialVersion&&!this.level.learning.done.includes('giant')&&this.player.y>5200?'달빛의 폐허 · 처음 엮는 빛':regionAt(this.level,this.player).name+' · '+pu.name;this.el('hint').textContent=pu.hint}}

 update(dt,elapsed=dt){refreshLearningUI(this,dt);this.time+=dt;this.stateTime+=elapsed;this.level.inventoryPulse=Math.max(0,(this.level.inventoryPulse||0)-dt);this.audio.update();this.input.sync(this.state,this.actionMode);if(this.el('inventory'))this.el('inventory').classList.toggle('hidden',this.state!=='PLAYING'||this.mapOpen||!this.level.abilities.edit);if(this.toastTime>0){this.toastTime-=dt;if(this.toastTime<=0)this.el('toast').classList.remove('show')}
  const input=this.input;
  if(this.state==='TITLE'){if(input.hit('KeyW')||input.hit('ArrowUp'))this.selectMenu(this.menuIndex-1);if(input.hit('KeyS')||input.hit('ArrowDown'))this.selectMenu(this.menuIndex+1);if(input.hit('Enter')||input.hit('Space'))this.activate(this.menuButtons()[this.menuIndex].dataset.action)}
  else if(this.state==='START_TRANSITION'){if(this.stateTime>.7)this.show('title-menu',false);if(this.stateTime>=LIGHTING.transitionDuration||input.hit('Escape'))this.enterWorld()}
  else if(this.state==='RETURN_TRANSITION'){
   const t=this.stateTime,r=this.returnTravel,fade=this.el('return-fade');fade.style.opacity=String(t<.22?Math.min(1,t/.22):t<.3?1:Math.max(0,1-(t-.3)/.24));
   if(!r.swapped&&t>=.22){this.player=new Player(r.pos.x,r.pos.y);this.cameraLastX=null;this.cameraLook=0;this.cameraLookTarget=0;this.cameraTravel=0;this.clampView(true);r.swapped=true;this.cameraZoom=1;}
   if(t>=.54){this.returnTravel=null;fade.classList.add('hidden');this.persist();this.setState('PLAYING')}
  }
  else if(this.state==='PORTAL_TRANSITION'){
   if(!this.portalTravel.swapped&&this.stateTime>=.32){
    const destination=this.portalTravel.destination;this.reset(this.campaign.load(destination),destination,this.replaying);
    this.player=new Player(this.level.start.x,this.level.start.y);this.level.lastSafe={...this.level.start};this.clampView(true);this.portalTravel.swapped=true;this.persist();
   }
   if(this.stateTime>=.7){this.portalTravel=null;this.enterWorld()}
  }
  else if(this.state==='PLAYING'){
   if(this.updateFocus(dt)){advanceAreaEffects(this.level,dt);return;}
   if(input.hit('Escape')&&this.hintMessage){this.hintMessage=null;refreshLearningUI(this);return}if(input.hit('Escape')){if(this.threads.inspected||this.threads.inspectedThreadId||this.threads.path.length||this.threads.selected||this.redact.selected){this.threads.path=[];this.threads.inspected=null;this.threads.selected=null;this.redact.selected=null;this.input.clear();return}this.pause();return}if(input.hit('KeyH')){this.hintMessage=this.hintMessage?null:{text:requestHint(this.level,this.player)};this.persist()}if(input.hit('KeyM'))this.mapOpen=!this.mapOpen;if(this.mapOpen){refreshLearningUI(this);return;}for(const click of input.clicks){const point={...screenToWorld(this,click),zoom:this.cameraZoom||1};selectAt(this,point)}this.redact.update(input,this.player);if(input.hit('KeyC')){this.threads.path=[];this.threads.inspected=null;this.threads.selected=null}this.updateInventory();
   this.threads.hoverAt(screenToWorld(this,input.mouse),this.cameraZoom||1);const lightOn=!!input.mouse.right;if(lightOn!==this.lightOn){this.audio.play(lightOn?'lightStart':'lightStop');this.lightOn=lightOn}const areasBefore=this.level.areas.filter(a=>a.activationCommitted).length;const wasGround=this.player.grounded;const eAction=resolveGameplayAction(this,input),forceInput=actionInput(input,eAction);this.threads.update(dt,forceInput,this.player);if(eAction==='blocked')this.threads.pushRearm=true;if(this.threads.pulling&&!this.tensionOn)this.audio.play('tension');this.tensionOn=this.threads.pulling;updatePush(this.level,this.player,forceInput,this.threads,dt);this.actionMode=this.threads.selected?.kind==='tension'?'PULL':(this.player.pushing||pushTarget(this.level,this.player,this.player.facing))?'PUSH':null;this.player.update(dt,input,this.level);if(wasGround&&!this.player.grounded&&this.player.vy<0)this.audio.play('jump');
   if(!input.held('KeyE'))this.threads.flush();this.light.update(dt,this.player,screenToWorld(this,input.mouse));this.environment.update(dt);
   if(this.player.grounded)this.level.lastSafe={x:this.player.x,y:this.player.y};
   const tutorialWasComplete=!!this.level.tutorialCompleted;const solved=updateProgress(this.level,this.player,dt,input,elapsed);for(const sound of this.level.a1Events||[])this.audio.play(sound);if(this.level.a1Events)this.level.a1Events=[];if(!tutorialWasComplete&&this.level.tutorialCompleted){this.hintMessage=null;this.audio.play('mechanical');this.toast('튜토리얼 완료 · 통로 개방');this.persist()}if(this.lastLearningCount!==this.level.learning.done.length){this.lastLearningCount=this.level.learning.done.length;this.persist()}
   if(this.level.rings.some(r=>r.type==='pulley'&&r.motion>0)&&this.time>(this.nextPulleySound||0)){this.audio.play('mechanical');this.nextPulleySound=this.time+.28}
   if(solved.length){this.toast(this.level.tutorialCompleted?'퍼즐 완료':'퍼즐 완료 · '+solved.map(p=>p.name).join(' / '));this.persist()}
   const areaActivated=this.level.areas.filter(a=>a.activationCommitted).length>areasBefore;if(areaActivated)this.audio.play('areaActivate');if(this.level.tutorialNotice){if(!this.level.tutorialCompleted)this.toast(this.level.tutorialNotice);this.level.tutorialNotice=null}
   if(this.level.circuitNotice){this.toast(this.level.circuitNotice);this.level.circuitNotice=null;this.persist()}
   if(this.level.powerNotice){this.toast(this.level.powerNotice);this.audio.play('finalActivate');this.level.powerNotice=null;this.persist()}
   const record=updateCheckpoints(this.level,this.player,dt);if(record){const ok=this.persist();this.toast(ok?'저장 완료':'저장 불가');this.audio.play('record')}
   this.saveTimer+=dt;if(this.saveTimer>=2){this.saveTimer=0;this.persist()}
   if(this.player.y>this.level.height)this.respawn('fall');followCamera(this,dt);
   if(input.hit('KeyE')&&eAction==='interact'){const portal=nearbyPortal(this.level,this.player),near=nearbyInteraction(this.level,this.player);if(portal&&this.campaign.available(portal.destination)&&!this.replaying&&(!near||Math.hypot(this.player.x-portal.x,this.player.y-portal.y)<=near.distance)){this.persist();this.portalTravel={destination:portal.destination,swapped:false};this.audio.play('portal');this.setState('PORTAL_TRANSITION');this.show('hud',false);return}const activated=interactNearby(this.level,this.player);if(activated){this.eAction.kind='consumed';this.persist();if(activated.stops)this.audio.play(activated.type==='light'?'lightLift':'mechanical');this.toast(activated.stops?'승강기가 움직입니다':'기계 장치가 작동합니다')}if(!activated)this.eAction.kind='push';if(!this.level.stageMode&&Math.hypot(this.player.x-this.level.endX,this.player.y-this.level.endY)<110&&this.level.altarReady){this.clearStage()}}
   this.clampView();
   if(this.level.stageMode&&this.level.altarReady&&!this.level.completed){this.finalClearWait+=dt;const cue='power:'+this.level.definition.finalPower;if(!this.focus&&this.level.focusSeen.includes(cue)||this.finalClearWait>2.5){this.clearStage();return}}
   refreshLearningUI(this);
   this.updateChapter();let hint=objective(this.level)+' · '+this.level.puzzles[this.chapter].hint;if(this.threads.path.length===1)hint=this.threads.ring(this.threads.path[0]).type==='conduct'?'◇ → ◇   다른 파란 전도 고리 선택 · Q 취소':'◇ → ◇   빛나는 상대 고리 선택 · Q 취소';if(this.threads.path.length===2)hint='◇ → ◉ → □   물체 고리 선택 · Q 취소';if(this.threads.selected?.kind==='tension')hint='E 유지 · 실 당기기     Q · 실 풀기';this.el('hint').textContent=hint;
  }else if(this.state==='HELP'){if(input.hit('Escape')){this.state='PLAYING';this.pause()}}else if(this.state==='PAUSED'){if(input.hit('Escape'))this.resume()}
  else if(this.state==='TITLE_OPTIONS'||this.state==='PAUSED_OPTIONS'){if(input.hit('Escape'))this.closeOptions()}
  else if(this.state==='STAGE_SELECT'){const bs=[...this.el('panel').querySelectorAll('button:not(:disabled)')];if(input.hit('ArrowDown')||input.hit('KeyS')){this.stageMenuIndex=(this.stageMenuIndex+1)%bs.length;bs[this.stageMenuIndex].focus()}if(input.hit('ArrowUp')||input.hit('KeyW')){this.stageMenuIndex=(this.stageMenuIndex+bs.length-1)%bs.length;bs[this.stageMenuIndex].focus()}if(input.hit('Enter')||input.hit('Space'))bs[this.stageMenuIndex]?.click();if(input.hit('Escape'))this.showTitle()}
  else if(this.state==='CONFIRM_NEW'){if(input.hit('Escape'))this.showTitle()}
  else if(this.state==='STAGE_REVEAL'){this.level.revealProgress=clamp(this.stateTime/4,0,1);if(this.stateTime>=4){this.level.lightingState='FULLY_LIT';this.persist();this.stageClearPanel()}}

 }
 worldGuide(){this.setState('STAGE_SELECT');this.stageMenuIndex=0;this.show('title-menu',false);this.show('hud',false);this.panel('스테이지 선택','Stage 1 · A1~A6 학습과 응용 퍼즐\n이어하기로 기록을 복원합니다. 연습 재플레이는 저장을 덮어쓰지 않습니다.',[]);
  for(const def of this.campaign.definitions){const p=this.campaign.summary(def.id),row=document.createElement('section');row.className='stage-card';const heading=document.createElement('h2');heading.textContent='Stage '+def.order+' — '+def.name;row.append(heading);const text=document.createElement('p');text.textContent=def.difficulty+' · '+(p.unlocked?(p.completed?'클리어':'해금됨'):'잠김 · '+def.requires.map(id=>stageDefinition(id).name).join(' + ')+' 완료 필요')+' · 퍼즐 '+p.solved+'/'+p.total;row.append(text);
   const play=document.createElement('button');play.textContent=p.checkpoint?'스테이지 이어하기':'스테이지 시작';play.disabled=!p.unlocked;play.dataset.stage=def.id;play.onclick=()=>this.start(true,def.id);row.append(play);
   if(p.checkpoint){const replay=document.createElement('button');replay.textContent='연습 재플레이';replay.onclick=()=>this.start(true,def.id,true,true);row.append(replay)}this.el('panel').append(row);
  }const back=document.createElement('button');back.textContent='타이틀';back.onclick=()=>this.showTitle();this.el('panel').append(back);
 }

 updateInventory(){
  let el=this.el('inventory');if(!el){el=document.createElement('div');el.id='inventory';this.el('stage').append(el)}
  el.classList.toggle('hidden',this.state!=='PLAYING'||this.mapOpen||!this.level.abilities.edit);
  el.classList.toggle('inventory-pulse',(this.level.inventoryPulse||0)>0);const target=this.redact.target(),state=JSON.stringify([this.level.inventory,this.level.activeSlot,target?.id,target?.properties,this.level.tutorialCompleted,target?this.redact.action(this.player,target):null]);if(el.dataset.state!==state){el.dataset.state=state;el.replaceChildren();for(const [i,p]of this.level.inventory.entries()){if(this.level.stageKey==='ruins'&&i===1&&!p)continue;const card=document.createElement('span');card.className='inventory-slot'+(i===this.level.activeSlot?' active':'');card.textContent=(i+1)+'번 '+(i===this.level.activeSlot?'[활성] ':'')+(p==='GIANT'?'◇ GIANT · 크기':p==='SPEED'?'SPEED · 속도':'빈 슬롯');el.append(card)}const caption=document.createElement('span');caption.className='inventory-caption';caption.textContent=this.level.tutorialCompleted?(target?(this.level.inventory[this.level.activeSlot]?(this.redact.preview(this.player)?.valid?'적용 가능':'적용 불가'):target.properties.length?'추출 가능':'빈 물체'):(this.level.stageKey==='ruins'?'':'Tab · 슬롯 전환')):this.level.stageKey==='ruins'?'':'Tab 슬롯 전환';if(target){const a=this.redact.action(this.player,target);caption.textContent=a.valid?a.label:a.reason}el.append(caption)}
  for(const [key,visible]of [['KeyQ',this.level.threads.length||this.threads.path.length],['KeyE',!!this.actionMode||!!nearbyPortal(this.level,this.player)||Math.hypot(this.player.x-this.level.endX,this.player.y-this.level.endY)<140||this.level.lifts.some(l=>Math.abs(l.x-this.player.x)<150&&l.stops.some(y=>Math.abs(y-this.player.y)<70))||this.level.switches.some(s=>!s.auto&&Math.hypot(s.x-this.player.x,s.y-this.player.y)<100)]]){const b=this.input.touchRoot.querySelector('[data-key='+key+']');if(b)b.hidden=!visible}
  for(const key of ['KeyC','Tab']){const button=this.input.touchRoot.querySelector('[data-key='+key+']');if(button)button.hidden=!this.level.abilities.edit||(key==='KeyC'?!target:key==='Tab'?this.level.stageKey==='ruins'&&!this.level.inventory[1]:false)}
 }
 finishFocus(){this.focus=null;this.cameraZoom=1}
 updateFocus(dt){
  this.finishFocus();for(const cue of this.level.focusQueue||[]){if(!cue.id.startsWith('power:')||this.level.focusSeen.includes(cue.id))continue;this.level.focusSeen.push(cue.id);this.audio.play('finalActivate');this.toast(cue.message);this.persist()}this.level.focusQueue=[];return false;
 }
 clearStage(){this.level.completed=true;this.level.ending=true;updatePortals(this.level);if(this.level.definition?.next){this.level.lightingState='FULLY_LIT';this.level.revealProgress=1;const portal=this.level.portals[0],cp=this.level.checkpoints.find(c=>c.id===portal.id+'-record');this.level.checkpoint=cp.id;this.level.lastSafe={x:cp.x,y:cp.y};this.persist();this.toast('포탈 개방');return;}this.level.lightingState='REVEALING';this.level.revealProgress=0;this.clearCamera=this.camera;this.clearCameraY=this.cameraY;this.persist();this.setState('STAGE_REVEAL');this.light.fans=[];for(const id of ['hint','controls','hud'])this.show(id,false);this.audio.play('end')}
 stageClearPanel(){for(const id of ['hud','hint','controls'])this.show(id,false);this.setState('END_SCREEN');const d=this.level.definition,next=d.next,buttons=[];

  buttons.push(['이 스테이지 계속 탐험',()=>{this.show('panel',false);this.enterWorld()}],['스테이지 선택',()=>this.worldGuide()],['TITLE',()=>this.showTitle()]);
  this.panel(next?'Stage '+d.order+' · '+d.name+' 클리어':'Lighknot',next?'이 스테이지의 빛을 복구했습니다. 다음 여행이 열렸습니다.':'달빛의 폐허에 빛이 돌아왔습니다. 첫 번째 여행을 완성했습니다.',buttons);this.el('panel').classList.add('clear-panel');if(!next)this.el('panel').querySelector('h1').classList.add('ending-logo');
 }

 resizeQuality(){const setting=this.audio.settings.quality||'auto';this.quality=setting==='auto'?(this.input.touch||this.slowFrames>90?'low':'high'):setting;const scale=this.quality==='low'?.75:Math.min(1.5,globalThis.devicePixelRatio||1);if(this.canvas.width!==Math.round(1280*scale)){this.canvas.width=Math.round(1280*scale);this.canvas.height=Math.round(720*scale)}}
 run(){this.resizeQuality();const frame=now=>{const elapsed=this.lastTime?Math.max(0,(now-this.lastTime)/1000):1/60;const dt=Math.min(elapsed,.033);this.lastTime=now;this.slowFrames=elapsed>.025?(this.slowFrames||0)+1:Math.max(0,(this.slowFrames||0)-.2);this.resizeQuality();this.update(dt,elapsed);this.renderer.render(this);this.input.endFrame();requestAnimationFrame(frame)};requestAnimationFrame(frame)}
}




return {Game};})();

// src/player/PlayerAnimator.js
modules["src/player/PlayerAnimator.js"]=(()=>{
const MANIFEST={
 Idle:{fps:9,bounds:[[143,145,329,366],[160,149,359,362],[166,149,366,362],[163,149,366,362],[168,149,365,362],[152,149,344,362],[162,149,351,362],[169,149,372,362]]},
 Walk:{fps:14,bounds:[[150,191,331,319],[163,190,330,320],[164,191,332,320],[164,190,331,320],[166,190,333,320],[170,190,334,321],[171,188,336,322],[174,187,337,323],[184,186,346,325],[181,188,345,323],[180,188,344,323],[175,188,341,322]]},
 Jump:{fps:14,bounds:[[189,173,323,337],[197,179,318,332],[190,187,316,323],[213,155,335,355],[216,150,336,361],[196,164,319,346],[175,166,315,345],[193,149,319,362],[184,145,309,366],[189,174,309,336],[184,186,317,325],[193,173,322,338]]}
};
function spiritPose(p,time,light=0,turn=0){
 const speed=Math.min(1,Math.abs(p.vx||0)/240),age=p.animTime||0;
 let sx=1,sy=1,lean=(p.vx||0)/240*.065+turn*.045;
 if(p.state==='Idle'){sx=1+Math.sin(time*2.8)*.018;sy=1-Math.sin(time*2.8)*.018}
 if(p.state==='Run'){sx=1-speed*.025;sy=1+speed*.035}
 if(p.state==='Jump'){const launch=Math.max(0,1-age/.09);sx=1+launch*.07-(1-launch)*.045;sy=1-launch*.07+(1-launch)*Math.min(.10,Math.abs(p.vy||0)/660*.10)}
 if(p.state==='Fall'){sy=1+Math.min(.035,(p.vy||0)/900*.035);sx=1-(sy-1)*.5}
 if(p.state==='Land'){const squash=Math.max(0,1-age/.16);sx=1+squash*.10;sy=1-squash*.10}
 return {sx,sy,lean,glow:18+light*12,bob:p.state==='Idle'?Math.sin(time*2.8)*1.8:0};
}
class PlayerAnimator{
 async load(){this.frames={};await Promise.all(Object.entries(MANIFEST).map(async([state,m])=>{this.frames[state]=await Promise.all(m.bounds.map((_,i)=>new Promise((resolve,reject)=>{const im=new Image();im.onload=()=>resolve(im);im.onerror=()=>reject(new Error(`누락된 정령 이미지: ${state}/frame-${i}.png`));im.src=`assets/player/${state}/frame-${i}.png`})))}))}
 draw(ctx,p,x,y,time,scale=1,rotation=0,options={}){
  this.responses??=new WeakMap();let v=this.responses.get(p);if(!v){v={time,light:0,facing:p.facing,turn:0,state:p.state,landing:0};this.responses.set(p,v)}
  const dt=Math.max(0,Math.min(.05,time-v.time));v.time=time;v.light+=(Number(!!options.light)-v.light)*(1-Math.exp(-dt*7));
  if(v.facing!==p.facing){v.turn=p.facing;v.facing=p.facing}v.turn*=Math.exp(-dt*9);
  if(v.state!==p.state&&p.state==='Land')v.landing=1;v.state=p.state;v.landing=Math.max(0,v.landing-dt*3.5);
  const pose=spiritPose(p,time,v.light,v.turn);
  ctx.save();ctx.fillStyle='#A2E8FF';
  if(Math.abs(p.vx||0)>45&&p.grounded)for(let j=0;j<4;j++){ctx.globalAlpha=(1-j/4)*.16;ctx.beginPath();ctx.arc(x-(p.facing||1)*(15+j*9),y-18+Math.sin(time*4+j)*9,2-j*.25,0,Math.PI*2);ctx.fill()}
  if(v.landing>0)for(let j=0;j<6;j++){const u=1-v.landing;ctx.globalAlpha=v.landing*.45;ctx.beginPath();ctx.arc(x+(j-2.5)*(5+u*12),y-3-Math.sin(j+u*3)*6-u*8,1.5,0,Math.PI*2);ctx.fill()}ctx.restore();
  const physical=p.state||'Idle',state=physical==='Run'?'Walk':['Fall','Land'].includes(physical)?'Jump':physical,m=MANIFEST[state];let i;
  if(state==='Jump')i=physical==='Land'?11:p.vy<0?Math.min(5,Math.floor(p.animTime*16)):Math.min(11,6+Math.floor(Math.max(0,p.vy)/120));
  else i=Math.floor((p.animTime??time)*m.fps*(state==='Walk'?Math.max(.6,Math.abs(p.vx)/240):1))%m.bounds.length;
  const b=m.bounds[i],w=b[2]-b[0]+1,h=b[3]-b[1]+1;
  // Per-state size is stable; per-frame bottom/center is alpha-aligned. Never alter source pixels.
  const factor=(state==='Walk'?64/138:state==='Idle'?76/220:73/210)*scale;
  ctx.save();ctx.translate(x,y-5*scale+pose.bob);ctx.rotate(rotation+pose.lean+(options.aim||0)*v.light*.025);ctx.scale((p.facing||1)*pose.sx,pose.sy);
  ctx.shadowColor='#63d6ff';ctx.shadowBlur=pose.glow*scale;ctx.drawImage(this.frames[state][i],b[0]-3,b[1]-3,w+6,h+6,-(w+6)*factor/2,-(h+6)*factor,(w+6)*factor,(h+6)*factor);ctx.restore();
 }
}

return {MANIFEST,spiritPose,PlayerAnimator};})();

// src/main.js
modules["src/main.js"]=(()=>{
const {Game}=modules["src/core/Game.js"];
const {PlayerAnimator}=modules["src/player/PlayerAnimator.js"];
async function boot(){const animator=new PlayerAnimator();const title=new Image();await Promise.all([animator.load(),new Promise((resolve,reject)=>{title.onload=resolve;title.onerror=()=>reject(new Error('assets/title/title.png 파일을 찾을 수 없습니다.'));title.src='assets/title/title.png'})]);document.getElementById('loading').classList.add('hidden');const game=new Game(document.getElementById('game'),animator,title);game.run()}
boot().catch(error=>{document.getElementById('loading').textContent=`게임을 불러오지 못했습니다. ${error.message}`;console.error(error)});

return {};})();
})();
