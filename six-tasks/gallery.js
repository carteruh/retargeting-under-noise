"use strict";
(() => {
  const $=id=>document.getElementById(id), R=window.sixTaskResults;
  const TASKS={
    pick_spoon_bowl:{name:"Pick a spoon from a bowl",short:"Spoon",key:"spoon"},
    rearrange_pencil:{name:"Move a pencil",short:"Pencil",key:"pencil"},
    pour_tube:{name:"Pour from a beaker",short:"Beaker",key:"beaker"},
    rearrange_toothbrush:{name:"Move a toothbrush",short:"Toothbrush",key:"toothbrush"},
    uncap_alcohol_burner:{name:"Lift a burner cap",short:"Burner cap",key:"cap",note:"The scored object is the free cap; the scene omits the burner body."},
    stir_beaker:{name:"Stir with a glass rod",short:"Stirring rod",key:"rod",note:"The scored object is the rod."}
  };
  const ARMS=["spider","eigen","gtf"], NAMES={spider:"SPIDER",eigen:"EigenDEXplore",gtf:"GTF"};
  const HUES={spider:"#98bfff",eigen:"#ebc182",gtf:"#86e0bd"}, STAGE={spider:"iid",eigen:"eigendexplore",gtf:"forecast"};
  if(!R){$("load-state").textContent="Results are not assembled yet (tools/assemble_six_task_gallery.py).";return;}
  const query=new URLSearchParams(location.search), video=$("human"), timeline=$("time");
  let task=Object.keys(TASKS).find(t=>TASKS[t].key===query.get("task"))||R.default;
  if(query.get("view")==="inspect")$("mode").value="plan";
  const cards={};
  for(const t of R.tasks){
    const b=document.createElement("button");b.type="button";b.innerHTML='<img alt=""><b></b>';
    b.querySelector("img").src="data/"+t+"/human.jpg";b.querySelector("b").textContent=TASKS[t].short;
    b.onclick=()=>{if(t!==task){task=t;refresh(true);}};$("tasks").append(b);cards[t]=b;
  }
  for(const arm of ARMS){
    const a=document.createElement("article");a.className="panel "+STAGE[arm];a.style.setProperty("--hue",HUES[arm]);
    a.innerHTML='<div class="tile-head"><i></i><strong></strong><span class="state"></span></div><div class="screen"><canvas class="scene"></canvas><canvas class="overlay"></canvas></div><div class="numbers"></div>';
    a.querySelector("strong").textContent=NAMES[arm];$("stage").append(a);
  }
  const panels=[...$("stage").querySelectorAll("article:not(.human)")].map(a=>ReplayStage.panel(a));
  let sequence=0,ready=false,playing=false,bound=[],steps=[],cur=0,last=0,frameId=0,videoTask,refs=1;
  const plan=()=>$("mode").value==="plan", start=()=>plan()?+$("replan").value:0, up=()=>plan()?+$("update").value-1:0;
  const filmed=(t,arm)=>R.results[t].arms[arm].seeds.find(s=>s.seed===R.config.filmedSeed);
  const pct=x=>(100*Math.abs(x)).toFixed(1)+"%", f4=x=>x.toFixed(4);

  function stop(){playing=false;cancelAnimationFrame(frameId);video.pause();$("play").textContent="▶ Play";}
  function controls(){
    for(const el of document.querySelectorAll("[data-plan]"))el.hidden=!plan();
    $("task-title").textContent=TASKS[task].name;$("update-value").textContent=$("update").value+" / 2";
    for(const [t,b] of Object.entries(cards))b.setAttribute("aria-pressed",String(t===task));
    const note=TASKS[task].note?" "+TASKS[task].note:"";
    $("caption").textContent=(plan()
      ?"Inside the executed run: at this replan, each method sampled 128 hand trajectories and kept one plan per update. The mesh follows the kept plan for its 3 s horizon; thin skeletons are 8 fixed sampled candidates; the diamond marks where the demonstrated object should be. The human video holds its last frame past 4 s."
      :"Each method replans from its own simulated state at 0, 1.5 and 3 s and executes 150, 150 and 100 steps. Numbers beside each hand: the object's live position and orientation error against the demonstration, and the step cost. The diamond marks where the demonstrated object should be.")
      +" The view follows the demonstrated hand and object, so a hand that strays can leave the frame. Optimizer seed "+R.config.filmedSeed+"."+note;
    try{history.replaceState(null,"","?"+new URLSearchParams({task:TASKS[task].key,...(plan()?{view:"inspect"}:{})}));}catch(_){}
  }
  async function refresh(reset){
    const ticket=++sequence;stop();ready=false;$("play").disabled=timeline.disabled=true;$("load-state").textContent="Loading recorded motion…";
    controls();results();
    if(videoTask!==task){videoTask=task;video.poster="data/"+task+"/human.jpg";video.src="data/"+task+"/human.mp4";video.load();}
    const section=plan()?"p"+$("replan").value:"execution";
    try{
      const [model,view,...chunks]=await Promise.all([ReplayStage.load(task+"/scene"),ReplayStage.load(task+"/camera"),...ARMS.map(a=>ReplayStage.load(task+"/"+a+"/"+section))]);
      if(ticket!==sequence)return;
      model.focus=view.focus;model.spans=view.spans;refs=view.spans.length;  // reference-only framing for draw(…, follow)
      bound=chunks;steps=chunks[0].header.steps;timeline.max=steps.length-1;cur=reset?0:Math.min(cur,steps.length-1);
      panels.forEach((p,i)=>ReplayStage.bind(p,model,task,chunks[i]));
      ready=true;$("play").disabled=timeline.disabled=false;$("load-state").textContent="";paint(true);
    }catch(e){if(ticket===sequence){$("load-state").textContent="Unable to load this replay.";console.error(e);}}
  }
  function syncVideo(force){
    if(video.readyState<1)return;
    const t=Math.min(3.98,(start()+steps[cur])/100);
    if(force||Math.abs(video.currentTime-t)>.12)video.currentTime=t;
    if(playing&&t<3.98){video.playbackRate=+$("speed").value;video.play().catch(()=>{});}else video.pause();
  }
  function numbers(p,live,detail){
    const n=p.article.querySelector(".numbers");n.replaceChildren();
    for(const [v,u] of live){const b=document.createElement("b");b.textContent=v;const s=document.createElement("small");s.textContent=u;n.append(b,s);}
    const d=document.createElement("div");d.className="details";d.textContent=detail;n.append(d);
  }
  function paint(force=false){
    if(!ready)return;
    const u=up(),n=steps.length,t=(start()+steps[cur])/100,ref=Math.min(start()+steps[cur],refs-1);
    timeline.value=cur;$("clock").textContent=plan()?t.toFixed(2)+" s · plan "+(steps[cur]/100).toFixed(2)+" / 3.00 s":t.toFixed(2)+" / 4.00 s";
    syncVideo(force);
    panels.forEach((p,i)=>{
      const arm=ARMS[i],c=bound[i],k=(u*n+cur)*3,badge=p.article.querySelector(".state");
      ReplayStage.draw(p,u,cur,plan()&&$("ghosts").checked,ref,true);
      const live=[[c.errors[k].toFixed(1)," mm"],[c.errors[k+1].toFixed(1),"° off"],[c.errors[k+2].toFixed(3)," cost"]];
      let pass,detail;
      if(plan()){
        const row=c.header.rows[u];pass=row.passed;
        detail=(row.chosen==="weighted"?"Weighted average":"Kept sample #"+row.chosen)+" · plan cost "+f4(row.cost)+" · "+row.passing+"/"+(row.candidates-1)+" samples pass";
        badge.title="This plan meets the contact, pose and lift test over its scored window";
      }else{
        const s=filmed(task,arm);pass=s.passed;
        detail="Episode cost "+f4(s.cost)+" · RMSE "+s.pos.toFixed(1)+" mm / "+s.ori.toFixed(1)+"°";
        badge.title="Whole episode: grasp held, lift where required, final placement";
      }
      badge.textContent=pass?"Pass":"Miss";badge.classList.toggle("pass",pass);numbers(p,live,detail);
    });
  }
  function tick(now){
    if(!playing)return;
    const dt=(now-last)*.001*+$("speed").value;let next=cur;
    while(next+1<steps.length&&(steps[next+1]-steps[cur])/100<=dt)next++;
    if(next!==cur){last+=(steps[next]-steps[cur])*10/+$("speed").value;cur=next;paint();}
    if(cur===steps.length-1){stop();return;}
    frameId=requestAnimationFrame(tick);
  }
  function results(){
    const r=R.results[task],A=r.arms,b=r.better,o=b==="spider"?"eigen":"spider";
    $("result-title").textContent=TASKS[task].name;
    $("rows").replaceChildren(...ARMS.map(arm=>{
      const a=A[arm],tr=document.createElement("tr");if(arm==="gtf")tr.className="focus";
      tr.innerHTML="<th><i class='dot'></i><span></span>"+(arm===b?"<span class='tag'>better baseline</span>":"")+"</th><td>"+f4(a.cost)+"</td><td>"+a.pos.toFixed(1)+" mm</td><td>"+a.ori.toFixed(1)+"°</td><td>"+a.grasp+" / 3</td><td>"+a.place+" / 3</td><td>"+a.passed+" / 3</td>";
      tr.querySelector(".dot").style.setProperty("--hue",HUES[arm]);tr.querySelector("th span").textContent=NAMES[arm];return tr;
    }));
    // Same rule on every task: cost vs both baselines, filmed-run passes, passes over the three seeds, and one RMSE
    // sentence only where GTF's displayed row value beats both baselines.
    const vs=k=>pct(r.vs[k].rel)+(r.vs[k].delta<0?" lower":" higher")+" than "+NAMES[k];
    const won=ARMS.filter(a=>filmed(task,a).passed).map(a=>NAMES[a]);
    const run=!won.length?"No method completes":won.length===3?"All three complete":won.join(" and ")+(won.length===1?" alone completes":" complete");
    const best=[["pos"," mm","position"],["ori","°","orientation"]].filter(([k])=>["spider","eigen"].every(x=>+A.gtf[k].toFixed(1)<+A[x][k].toFixed(1)));
    $("finding").textContent="GTF’s mean stock cost is "+vs(b)+" and "+vs(o)+". "+run+" the filmed run; full passes across the three seeds: "
      +ARMS.map(a=>NAMES[a]+" "+A[a].passed+"/3").join(", ")+"."
      +(best.length?" GTF has the lowest whole-episode "+best.map(([k,u,m])=>m+" RMSE, "+A.gtf[k].toFixed(1)+u).join(", and ")+".":"");
    $("note").textContent="Means over optimizer seeds "+R.config.seeds.join(", ")+", paired across methods (same start state, same random numbers). Stock cost is SPIDER’s per-step tracking cost averaged over the 400-step episode; RMSE is object position and orientation error over the episode. A lower cost does not by itself mean a successful grasp. GTF differs from the baselines in both its forecast-shaped samples and its cost-shaped covariance update.";
    $("film").hidden=!r.film;$("film").href="data/"+task+"/comparison.mp4";
    const O=R.overview;
    $("overview-finding").textContent="GTF has the lowest mean stock cost on "+O.gtfLowestMeanCost.length+" of 6 tasks"+(O.gtfLowestMeanCost.length?" ("+O.gtfLowestMeanCost.map(t=>TASKS[t].short).join(", ")+")":"")+". Full passes over all "+O.runsPerArm+" runs per method: SPIDER "+O.passed.spider+", EigenDEXplore "+O.passed.eigen+", GTF "+O.passed.gtf+".";
    $("overview").replaceChildren(...R.tasks.map(t=>{
      const x=R.results[t],tr=document.createElement("tr"),v=x.vs[x.better];if(t===task)tr.className="focus";
      tr.innerHTML="<th></th>"+ARMS.map(a=>"<td>"+f4(x.arms[a].cost)+"</td>").join("")+"<td>"+(v.delta<0?"−":"+")+pct(v.rel)+" vs "+NAMES[x.better]+"</td><td>"+ARMS.map(a=>x.arms[a].passed).join(" · ")+"</td>";
      tr.querySelector("th").textContent=TASKS[t].short;return tr;
    }));
  }
  $("play").onclick=()=>{if(!ready)return;if(playing){stop();return;}if(cur===steps.length-1)cur=0;
    playing=true;last=performance.now();$("play").textContent="Ⅱ Pause";paint(true);frameId=requestAnimationFrame(tick);};
  timeline.oninput=()=>{stop();cur=+timeline.value;paint(true);};
  video.addEventListener("loadedmetadata",()=>{if(ready)syncVideo(true);});
  $("mode").onchange=$("replan").onchange=()=>refresh(true);$("update").oninput=()=>{controls();refresh(false);};
  $("ghosts").onchange=()=>paint();$("speed").onchange=()=>{last=performance.now();paint(true);};
  $("full").onclick=async()=>{try{if(document.fullscreenElement)await document.exitFullscreen();else await document.querySelector(".workspace").requestFullscreen();}catch(_){}};
  window.addEventListener("resize",()=>paint());document.addEventListener("visibilitychange",()=>{if(document.hidden)stop();});
  refresh(true);
})();
