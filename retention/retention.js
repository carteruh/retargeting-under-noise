"use strict";
(() => {
  const tasks = {
    pour_tube:{name:"Pouring the beaker",short:"Beaker",key:"beaker",plan:"At the first decision, compare the GTF weighted plan with the sampled grasp it keeps. Both start at exactly the same hand pose.",exec:"In this seed, original GTF finishes placement. GTF with retention establishes a grasp during the motion and misses final placement."},
    rearrange_toothbrush:{name:"Rearranging a toothbrush",short:"Toothbrush",key:"toothbrush",plan:"Switch between the two updates. At decision zero, GTF with retention finds a passing plan on update two.",exec:"In the filmed run, the GTF controller with retention and cost-shaped covariance completes grasp and placement. Choose the covariance comparison to see its execution."},
    uncap_alcohol_burner:{name:"Removing the burner cap",short:"Burner cap",key:"cap",plan:"At the middle decision, compare the task-conditioned and static covariance with retention. The scored object is the free cap. The benchmark scene omits the burner body.",exec:"Watch the object at the end. In the filmed run, GTF with covariance adaptation reaches the lift threshold and still misses final placement."},
    stir_beaker:{name:"Stirring with a glass rod",short:"Stirring rod",key:"rod",plan:"All methods miss the grasp criterion across the recorded starts. The moving target is the rod. A lower cost here can coexist with a failed grasp.",exec:"The reference rod moves while every filmed controller misses sustained grasp and final placement. This task remains a failure case."}
  };
  const configs = {
    retention:["original","retain","spider"], fair:["spider","eigen","retain"], adaptive:["retain","adaptive","static"],
    weighted:["weighted","retain","original"], originals:["spider-original","eigen-original","original"]
  };
  const names={original:"GTF",retain:"GTF + retention",adaptive:"GTF + retention + adapt",spider:"SPIDER + retention",eigen:"Eigen + retention",
    static:"Static pool + retain + adapt",weighted:"GTF weighted plan","spider-original":"SPIDER","eigen-original":"EigenDEXplore"};
  const hues={original:"#a5c3d0",retain:"#8ad9a6",adaptive:"#83e6d2",spider:"#98bfff",eigen:"#eabf80",static:"#d7aee4",weighted:"#d3b6ab","spider-original":"#98bfff","eigen-original":"#eabf80"};
  const methods={native:"SPIDER",pca_static:"EigenDEXplore",gtf_m16:"GTF",pooled_static_dev:"Static forecast pool"};
  const variants={matched:"Original",retain:"Retain grasp",adapt:"Contact-shaped covariance",both:"Retain + contact covariance","cost-adapt":"Cost-shaped covariance","cost-both":"Retain + cost covariance"};
  const $=id=>document.getElementById(id), scores=window.retentionScores, query=new URLSearchParams(location.search);
  let task=Object.keys(tasks).find(t=>tasks[t].key===query.get("task")) || "pour_tube";
  const meta={},requests={}; window.retentionMeta=(key,values)=>meta[key]=values;
  function metadata(key){
    if(meta[key])return Promise.resolve(meta[key]);
    if(!requests[key])requests[key]=new Promise((resolve,reject)=>{const s=document.createElement("script");s.src="data/"+key+"/measurements.js";
      s.onload=()=>{s.remove();resolve(meta[key]);};s.onerror=()=>{delete requests[key];s.remove();reject(Error("Measurements unavailable"));};document.head.append(s);});
    return requests[key];
  }
  const local=location.pathname.includes("/retention-gallery/")||location.protocol==="file:";
  if(local){$("earlier").href=$("archive").href="../research-highlights/index.html";}
  const verifiedView=query.get("view"); if(verifiedView==="execution")$("view").value=verifiedView;
  if(Object.hasOwn(configs,query.get("compare")))$("comparison").value=query.get("compare");
  if(["0","150","300"].includes(query.get("start")))$("start").value=query.get("start");
  if(["1","2"].includes(query.get("update")))$("update").value=query.get("update");
  const cards={};
  for(const [k,t] of Object.entries(tasks)){
    const b=document.createElement("button");b.type="button";b.dataset.task=k;b.innerHTML='<img alt=""><b></b>';
    b.querySelector("img").src="data/"+k+"/human.jpg";b.querySelector("b").textContent=t.short;
    b.onclick=()=>{if(k!==task){task=k;refresh(true);}};$("tasks").append(b);cards[k]=b;
  }
  for(let i=0;i<3;i++){
    const a=document.createElement("article");a.className="panel";
    a.innerHTML='<div class="tile-head"><i></i><strong></strong><span class="state"></span></div><div class="screen"><canvas class="scene"></canvas><canvas class="overlay"></canvas></div><div class="numbers"></div>';
    $("stage").append(a);
  }
  const panels=[...$("stage").children].map(el=>ReplayStage.panel(el));
  const human=$("human");
  const timeline=$("time");
  let sequence=0, ready=false, playing=false, bound=[],cur=0, steps=[], span=3,last=0,metaTask,activeRows=[],frameId=0,cameraKey;
  function stop(){playing=false;cancelAnimationFrame(frameId);human.pause();$("play").textContent="▶ Play";$("play").setAttribute("aria-label","Play replay");}
  function urlState(){
    const q=new URLSearchParams({task:tasks[task].key,view:$("view").value,compare:$("comparison").value,start:$("start").value,update:$("update").value});
    try{history.replaceState(null,"","?"+q+(location.hash || ""));}catch(_){}
  }
  function toggleUI(){
    const plan=$("view").value==="plan";
    $("start-label").hidden=$("update-label").hidden=$("ghost-label").hidden=!plan;
    $("comparison").querySelector('[value="weighted"]').disabled=!plan;
    if(!plan && $("comparison").value==="weighted")$("comparison").value="retention";
    $("kind").textContent=plan?"Optimizer replay":"Continuous CPU execution";$("task-title").textContent=tasks[task].name;
    $("update-value").textContent=$("update").value+" / 2";$("film").href="data/"+task+"/execution.mp4";
    $("case-note").textContent=tasks[task][plan?"plan":"exec"];
    $("caption").textContent=plan?"Three-second candidate plans from the selected decision. The Candidate skeletons switch can show eight fixed samples out of 127. The mesh follows the selected plan. The reference holds its final pose beyond 4 s. Optimizer seed 973509, forecast bank 42.":"Four seconds in nominal CPU MuJoCo. Each method replans from its own resulting state at 0, 1.5 and 3 s. The outcome badge scores the complete episode. Optimizer seed 973509, forecast bank 42.";
    for(const [k,b] of Object.entries(cards))b.setAttribute("aria-pressed",String(k===task));
  }
  function displayNumbers(panel,labels,info){
    const n=panel.article.querySelector(".numbers");
    n.replaceChildren();
    for(const [val,unit] of labels){const b=document.createElement("b");b.textContent=val+" ";n.append(b);
      const s=document.createElement("small");s.textContent=unit+"   ";n.append(s);}
    const sub=document.createElement("div");sub.className="details";sub.textContent=info;n.append(sub);
  }
  async function refresh(reset){
    const ticket=++sequence;stop();ready=false;if(window.retentionState)window.retentionState.ready=false;$("play").disabled=timeline.disabled=true;$("load-state").textContent="Loading recorded motion…";
    toggleUI();urlState();renderEvidence();
    const plan=$("view").value==="plan",section=plan?"p"+$("start").value:"execution", slugs=configs[$("comparison").value], current=task;
    if(reset){cur=0;timeline.value=0;}
    if(cameraKey!==task){cameraKey=task;human.src="data/"+task+"/human.mp4";human.load();}
    try {
      const keys=["reference",...slugs.map(s=>s==="weighted"?"retain":s)];
      const [md,model,...chunks]=await Promise.all([metadata(current),ReplayStage.load(current+"/scene"),
        ...keys.map(k=>ReplayStage.load(current+"/"+k+"/"+section))]);
      if(ticket!==sequence)return;
      metaTask=md;span=plan?3:4;steps=chunks[0].header.steps;timeline.max=steps.length-1;cur=Math.min(cur,steps.length-1);
      bound=chunks;activeRows=[];
      panels.forEach((p,i)=>{
        const slug=slugs[i-1],weighted=slug==="weighted";
        const c=weighted?{...chunks[i],poses:chunks[i].weighted,errors:chunks[i].weightedErrors}:chunks[i];
        bound[i]=c;p.hideGoal=i===0;
        ReplayStage.bind(p,model,current,c);
        if(i===0)return;
        p.article.className="panel "+(slug.startsWith("spider")?"iid":slug.startsWith("eigen")?"eigendexplore":"forecast");
        p.article.style.setProperty("--hue",hues[slug]);p.article.querySelector("strong").textContent=names[slug];
        const row=plan?md.plans[weighted?"retain":slug][$("start").value][+$("update").value-1]:md.executions[slug];
        activeRows[i]={row,weighted,slug};
        const pass=weighted?row.weightedPass:row.passed;
        const badge=p.article.querySelector(".state");badge.textContent=pass?"Pass":"Miss";badge.classList.toggle("pass",pass);
        badge.title=plan?"Scored plan meets contact, pose and conditional lift criteria":"Full-episode grasp, lift and final placement";
      });
      ready=true;$("play").disabled=timeline.disabled=false;$("load-state").textContent="";paint(true);
    }catch(e){if(ticket===sequence){$("load-state").textContent="Unable to load replay. Select another task or reload.";console.error(e);}}
  }
  function cameraTime(){const start=$("view").value==="plan"?+$("start").value:0;return Math.min(3.98,(start+steps[cur])/100);}
  function syncCamera(force){
    const show=$("ref-type").value==="human";human.hidden=!show;
    if(!show){human.pause();return;}
    if(human.readyState<1)return;
    const desired=cameraTime();
    if(force||Math.abs(human.currentTime-desired)>.12)human.currentTime=desired;
    if(playing && desired<3.98){human.playbackRate=+$("speed").value;human.play().catch(()=>{});}else human.pause();
  }
  function paint(force=false){
    if(!ready)return;
    const plan=$("view").value==="plan",up=plan?+$("update").value-1:0;
    timeline.value=cur; const clock=steps[cur]/100;$("clock").textContent=clock.toFixed(2)+" / "+span.toFixed(2)+" s";
    syncCamera(force);
    if($("ref-type").value!=="human")ReplayStage.draw(panels[0],0,cur,false,0,false);
    $("ref-info").innerHTML=$("ref-type").value==="human"?"<b>OakInk2 camera</b><div class='details'>Human motion before retargeting</div>":"<b>Reference object and robot pose</b><div class='details'>Kinematic target from the demonstration</div>";
    for(let i=1;i<4;i++){
      const p=panels[i],c=bound[i],{row,weighted}=activeRows[i], k=up*steps.length+cur;
      ReplayStage.draw(p,up,cur,plan&&$("ghosts").checked,0,false);
      const state=plan?(weighted?"Weighted plan":row.index==null?"Weighted plan":"Retained candidate "+row.index):"Episode";
      const cost=weighted?row.weightedCost:row.cost;
      displayNumbers(p,[[c.errors[k*3].toFixed(1),"mm"],[c.errors[k*3+1].toFixed(1),"°"]],state+" · cost "+cost.toFixed(4));
    }
    window.retentionState={task,view:$("view").value,comparison:$("comparison").value,update:up+1,frame:cur,ready};
  }
  function tick(now){
    if(!playing)return;
    const dt=(now-last)*.001*+$("speed").value;
    if(steps[cur]/100+dt>=span && cur===steps.length-1){stop();return;}
    let next=cur;while(next+1<steps.length && (steps[next+1]-steps[cur])/100<=dt)next++;
    if(next!==cur){last+=(steps[next]-steps[cur])*10/+$("speed").value;cur=next;paint();}
    frameId=requestAnimationFrame(tick);
  }
  $("play").onclick=()=>{if(!ready)return;if(playing){stop();return;}if(cur===steps.length-1)cur=0;
    playing=true;last=performance.now();$("play").textContent="Ⅱ Pause";$("play").setAttribute("aria-label","Pause replay");paint(true);frameId=requestAnimationFrame(tick);};
  timeline.oninput=()=>{stop();cur=+timeline.value;paint(true);};
  human.addEventListener("loadedmetadata",()=>{if(ready)syncCamera(true);});
  $("view").onchange=()=>{$("endpoint").value=$("view").value;refresh(true);};$("comparison").onchange=()=>refresh(false);
  $("start").onchange=()=>refresh(true);$("update").oninput=()=>refresh(false);
  $("ref-type").onchange=()=>paint(true);$("ghosts").onchange=()=>paint();$("speed").onchange=()=>{last=performance.now();paint(true);};
  $("full").onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector(".workspace").requestFullscreen();}catch(_){document.querySelector(".workspace").scrollIntoView();}};
  window.addEventListener("resize",()=>paint());document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
  function renderEvidence(){
    const endpoint=$("endpoint").value,scope=$("scope").value;
    const rows=scores[endpoint].filter(r=>scope==="all"||r.task===task),groups=new Map();
    for(const row of rows){const key=row.arm+"/"+row.variant;if(!groups.has(key))groups.set(key,[]);groups.get(key).push(row);}
    const mean=(rs,key)=>rs.reduce((acc,r)=>acc+r[key],0)/rs.length;
    $("counts").replaceChildren();for(const arm of Object.keys(methods))for(const variant of ["matched","retain","cost-both","cost-adapt","adapt","both"]){
      const r=groups.get(arm+"/"+variant);if(!r)continue;const n=r.length,pass=r.filter(v=>v.passed).length,rate=100*pass/n;
      const tr=document.createElement("tr");if(arm==="gtf_m16"&&["matched","retain","cost-both"].includes(variant))tr.className="focus";
      tr.innerHTML="<th>"+methods[arm]+"</th><td>"+variants[variant]+"</td><td>"+pass+" / "+n+"</td><td><span class='bar'><i style='width:"+rate+"%'></i></span>"+rate.toFixed(1)+"%</td><td>"+mean(r,"cost").toFixed(4)+"</td><td>"+mean(r,"pos").toFixed(1)+" mm</td><td>"+mean(r,"ori").toFixed(1)+"°</td>";$("counts").append(tr);
    }
    const count=v=>{const r=groups.get("gtf_m16/"+v);return r.filter(x=>x.passed).length+"/"+r.length;};
    $("finding").textContent=(scope==="all"?"Across all four tasks":"On this recording")+", original GTF "+(endpoint==="plan"?"produced passing plans":"completed grasp and placement")+" in "+count("matched")+" runs. GTF with retention reached "+count("retain")+". With cost-shaped covariance added, it reached "+count("cost-both")+".";
    $("population").textContent=endpoint==="plan"?"Means over three captured starts and three optimizer seeds per recording. Forecast methods also use two banks. Position and orientation are errors at the end of the scored window.":"Means over three optimizer seeds per recording. Forecast methods also use two banks. Position and orientation are whole-episode RMSE. Each task is one demonstrated motion.";
  }
  $("endpoint").onchange=$("scope").onchange=renderEvidence;
  $("endpoint").value=$("view").value;
  refresh(true);
})();
