"use strict";
(() => {
  const $=id=>document.getElementById(id), d=window.retargetData;
  const names={iid:"SPIDER",eigendexplore:"EigenDEXplore",forecast:"GTF",free32:"GTF",goal16:"GTF",pose2:"GTF"};
  const subtitles={iid:"Joint space",eigendexplore:"Posture PCA",forecast:"16 · Path",free32:"32 · Free",goal16:"16 · Next goal",pose2:"16 · Path, 2× pose"};
  const configs={pick_spoon_bowl:["goal16","forecast","pose2"],rearrange_blue_cup:["forecast"],rearrange_pencil:["free32","forecast"]};
  const configLabels={goal16:"16 · Next object goal",forecast:"16 · Full object path",pose2:"16 · Full path, 2× pose weight",free32:"32 · Free forecast"};
  const films={pick_spoon_bowl:["spoon-next-goal.mp4","Watch all three next-goal spoon runs"],rearrange_blue_cup:["blue-cup.mp4","Watch all three full-path cup runs"],rearrange_pencil:["pencil-free32.mp4","Watch all three free-forecast pencil runs"]};
  const colors=["#4383c7","#b77920","#12815e"];
  const titles={pick_spoon_bowl:"Spoon lift from a cup",rearrange_blue_cup:"Blue cup transfer",rearrange_pencil:"Pencil repositioning"};
  const labels=["Object position","Object orientation","Physics cost"], units=["mm","°",""];
  const fmt=(v,i)=>Number(v).toFixed(i===2?4:1), mean=v=>v.reduce((a,b)=>a+b,0)/v.length;
  const state={task:"pick_spoon_bowl",prior:"goal16",source:"mocap",commit:0,update:1,frame:0,budget:16,ready:false,playing:false,ticket:0};
  const panels=[],charts=[],video=$("source");
  const methods=()=>["iid","eigendexplore",state.prior];
  const records=()=>methods().map(m=>d[state.task].methods[m]);
  const steps=()=>panels[0].chunk.header.steps;
  const last=()=>steps().length-1;
  const isActive=(button,value)=>button.setAttribute("aria-pressed",String(value));
  const clock=t=>t.toFixed(2)+" s";
  const curve=(record,metric)=>record.commits[state.commit].map(s=>s[metric]);
  const threshold=(series,limit)=>{
    for(let k=1;k<series.length;k++)if(series.slice(k).every(v=>v<=limit))return k;
    return null;
  };
  function makePanels(){
    for(const m of methods()){
      const article=document.createElement("article");article.className="tile "+m;
      article.innerHTML='<div class="panehead"><span class="method-dot"></span><b></b><small></small></div><div class="vis"><canvas class="scene" aria-hidden="true"></canvas><canvas class="overlay" aria-hidden="true"></canvas></div><div class="scene-foot"></div>';
      $("panels").append(article);panels.push(ReplayStage.panel(article));
    }
    for(let i=0;i<3;i++){
      const article=document.createElement("article");article.className="chart";
      article.innerHTML='<h3></h3><div class="values"></div><canvas></canvas>';
      article.querySelector("h3").textContent=labels[i]+(units[i]?" · "+units[i]:"");
      const values=article.querySelector(".values");
      for(const [j,m] of methods().entries()){
        const span=document.createElement("span");span.className="metric-value "+m;span.innerHTML="<i></i><b></b>";
        span.title=names[m];span.style.setProperty("--tone",colors[j]);values.append(span);
      }
      const cv=article.querySelector("canvas");cv.setAttribute("aria-label",labels[i]+" by optimizer update. Select a point to scrub.");
      cv.onpointerdown=e=>{
        if(!state.ready)return;
        const r=cv.getBoundingClientRect(),ratio=Math.min(1,Math.max(0,(e.clientX-r.left-36)/(r.width-42)));
        stop();state.update=1+Math.round(15*ratio);draw();
      };
      $("charts").append(article);charts.push({article,cv,values});
    }
  }
  function drawChart(chart,metric,series){
    const cv=chart.cv,w=cv.clientWidth,h=cv.clientHeight;if(w<=0)return;
    const dpi=Math.min(devicePixelRatio,2);
    if(cv.width!==Math.round(w*dpi)||cv.height!==Math.round(h*dpi)){cv.width=Math.round(w*dpi);cv.height=Math.round(h*dpi)}
    const ctx=cv.getContext("2d");ctx.setTransform(dpi,0,0,dpi,0,0);ctx.clearRect(0,0,w,h);
    const left=36,right=w-6,top=7,bottom=h-17,n=series[0].length,maximum=Math.max(1e-8,...series.flat());
    const x=i=>left+i/(n-1)*(right-left),y=v=>bottom-v/maximum*(bottom-top);
    ctx.font='9px ui-monospace,Menlo,monospace';ctx.fillStyle="#5c6b62";
    for(const f of [0,.5,1]){
      const yy=y(f*maximum);ctx.beginPath();ctx.strokeStyle="#dbe3da";ctx.lineWidth=.8;ctx.moveTo(left,yy);ctx.lineTo(right,yy);ctx.stroke();
      ctx.textAlign="right";ctx.fillText(metric===2?(maximum*f).toFixed(2):Math.round(maximum*f),left-5,yy+3);
    }
    for(const [pos,label] of [[0,"1"],[n-1,"16"]]){
      ctx.textAlign=pos?"right":"left";ctx.fillText(label,x(pos),h-2);
    }
    const k=state.update-1;ctx.setLineDash([2,3]);ctx.strokeStyle="#53665e";ctx.beginPath();ctx.moveTo(x(k),top);ctx.lineTo(x(k),bottom);ctx.stroke();ctx.setLineDash([]);
    series.forEach((arr,j)=>{
      ctx.beginPath();ctx.strokeStyle=colors[j];ctx.lineWidth=j===2?2.4:1.8;
      arr.forEach((v,t)=>{if(t===0)ctx.moveTo(x(t),y(v));else ctx.lineTo(x(t),y(v))});ctx.stroke();
      ctx.fillStyle=colors[j];ctx.beginPath();ctx.arc(x(k),y(arr[k]),3,0,Math.PI*2);ctx.fill();
      const v=chart.values.children[j];v.lastElementChild.textContent=fmt(arr[k],metric);v.setAttribute("aria-label",names[methods()[j]]+" "+fmt(arr[k],metric)+" "+units[metric]);
    });
  }
  function table(){
    const budget=state.budget,ms=methods(),rows=records().map(r=>r[budget]);
    const averages=rows.map(rs=>[0,1,2].map(i=>mean(rs.map(r=>r.score[i]))));
    const cols=[0,1,2].map(k=>Math.min(...averages.map(a=>a[k])));
    const bestGrasp=Math.max(...rows.map(rs=>rs.filter(r=>r.score[3]).length));
    $("rows").replaceChildren();$("seedRows").replaceChildren();
    for(let j=0;j<3;j++){
      const tr=document.createElement("tr"),m=ms[j],ng=rows[j].filter(r=>r.score[3]).length;
      const reached=m==="pose2"?"Different objective":rows[j].map((r,s)=>threshold(r.first,rows[0][s].first[budget]*1.05)??"—").join(" · ");
      tr.innerHTML='<th scope="row" class="'+m+'"><i class="dot"></i>'+names[m]+(j===2?" · "+subtitles[m]:"")+'</th><td>'+reached+'</td>'+
        averages[j].map((v,i)=>'<td class="'+(v===cols[i]?"best":"")+'">'+fmt(v,i)+(i===0?" mm":i===1?"°":"")+'</td>').join("")+
        '<td class="'+(ng===bestGrasp?"best":"")+'">'+ng+' / 3</td>';
      $("rows").append(tr);
    }
    rows[0].forEach((base,s)=>{
      const limit=base.first[budget]*1.05;
      ms.forEach((m,j)=>{
        const v=rows[j][s],tr=document.createElement("tr"),e=m==="pose2"?"Different objective":threshold(v.first,limit);
        tr.innerHTML='<td>'+String(973503+s)+'</td><td class="'+m+'"><i class="dot"></i>'+names[m]+'</td><td>'+(e??"—")+'</td><td>'+fmt(v.score[0],0)+' mm</td><td>'+fmt(v.score[1],1)+'°</td><td>'+fmt(v.score[2],2)+'</td>';
        $("seedRows").append(tr);
      });
    });
    const changes=[0,1].map(j=>{const change=(averages[2][2]/averages[j][2]-1)*100;return Math.abs(change).toFixed(1)+"% "+(change<0?"lower":"higher")+" than "+names[ms[j]]});
    $("finding").textContent="At "+budget+" updates, GTF’s mean executed physics cost is "+changes[0]+" and "+changes[1]+".";
    const repeat=ms[2]==="free32"&&budget===16;
    $("replication").hidden=!repeat;
    if(repeat){
      const rep=records()[2].replication;
      $("replication").textContent="Independent forecast bank · On the same pencil demonstration, GTF’s 32-draw placement error changed from "+fmt(averages[2][0],0)+" to "+fmt(mean(rep.map(x=>x.score[0])),0)+" mm. Its cost changed from "+fmt(averages[2][2],2)+" to "+fmt(mean(rep.map(x=>x.score[2])),2)+".";
    }
    for(const b of $("budgets").children)isActive(b,+b.dataset.budget===budget);
  }
  function stop(){state.playing=false;cancelAnimationFrame(state.raf);video.pause();$("play").textContent="▶";$("play").setAttribute("aria-label","Play "+$("playAxis").value)}
  function syncVideo(t){
    const target=Math.min(3.98,t);
    if(video.readyState<1)return;
    if(!state.playing||$("playAxis").value==="updates"){
      if(!video.seeking&&Math.abs(video.currentTime-target)>.007)video.currentTime=target;
    }else if(!video.seeking&&Math.abs(video.currentTime-target)>.09)video.currentTime=target;
  }
  function draw(){
    if(!state.ready)return;
    const curves=records(),st=steps()[state.frame],t=(1+st+state.commit*150)*.01;
    if(state.task==="rearrange_blue_cup")CupFilm.updateClock(t);
    $("time").max=last();$("time").value=state.frame;$("update").value=state.update;
    $("updateValue").textContent=String(state.update).padStart(2,"0")+" / 16";
    $("clock").textContent=clock((st+1)*.01)+" / 3.00 s";
    $("refTime").textContent=(t>4?"Final frame · ":"")+clock(Math.min(t,3.98));
    syncVideo(t);
    panels.forEach((p,j)=>{
      ReplayStage.draw(p,state.update-1,state.frame,$("skeletons").checked,Math.min(399,Math.round(t*100)),$("framing").value==="follow");
      const commit=curves[j].commits[state.commit],goal=commit[state.update-1][3];
      const foot=p.article.querySelector(".scene-foot");
      const first=commit.findIndex((x,k,a)=>x[3]&&a.slice(k).every(v=>v[3]));
      foot.textContent=(goal?"✓ Grasp + lift":"— Grasp + lift")+(first<0?" · no sustained update":" · sustained from U"+(first+1));
      foot.classList.toggle("qualified",goal);
    });
    charts.forEach((chart,i)=>drawChart(chart,i,curves.map(r=>curve(r,i))));
    $("status").textContent="Seed 973503 · 300 planned steps · Replan "+(state.commit+1)+" of 3 · episode clock "+clock(t)+(panels.some(p=>!p.renderer)?" · WebGL unavailable, showing projected body positions":"");
  }
  function sourceVideo(){
    const camera=state.source==="camera"||state.task==="rearrange_blue_cup";
    $("humanViewWrap").hidden=state.task==="rearrange_blue_cup";
    $("humanView").value=camera?"camera":"mocap";
    $("sourceCaption").textContent=camera?(state.task==="pick_spoon_bowl"?"Right-side camera · hand and spoon":"OakInk2 camera footage"):
      (state.task==="pick_spoon_bowl"?"Motion capture · right hand and spoon":"Motion capture · right hand and pencil");
    video.src="data/"+state.task+(camera?"/reference.mp4":"/reference-human.mp4");video.load();
  }
  async function select(changeSource,startPlayback=false){
    stop();state.ready=false;const stamp=++state.ticket,task=state.task,ms=methods();
    $("status").classList.remove("error");$("status").textContent="Loading recorded trajectories…";
    $("taskTitle").textContent=titles[task];$("priorWrap").hidden=configs[task].length===1;
    $("prior").replaceChildren(...configs[task].map(m=>new Option(configLabels[m],m)));$("prior").value=state.prior;
    const cup=task==="rearrange_blue_cup";
    CupFilm.select(cup,films[task][0]);
    $("film").href=cup?"#cupFilm":films[task][0];
    $("film").textContent=cup?"Compare with the original blue-cup film":films[task][1]+" ↗";
    $("film").onclick=cup?event=>{event.preventDefault();stop();CupFilm.open()}:null;
    for(const b of $("tasks").children)isActive(b,b.dataset.task===task);
    $("commit").value=state.commit;
    $("scope").textContent="Position and orientation are RMSE over all 300 steps of the updated three-second plan. Each curve spans 16 updates."+(state.prior==="pose2"?" GTF’s optimizer cost uses double object-pose weight. Use the executed table for a common-cost comparison.":" Physics cost is the recorded three-second center cost.");
    if(cup)$("scope").textContent+=" The cup skeletons and plan curves come from an independent optimizer capture. Only the first 1.5, 1.5 and 1.0 seconds of the three final plans were executed in that repeat.";
    if(changeSource)sourceVideo();
    $("play").disabled=true;
    try{
      table();
      const [model,...chunks]=await Promise.all([ReplayStage.load(task+"/scene"),...ms.map(m=>ReplayStage.load(task+"/"+m+"/"+state.commit))]);
      if(stamp!==state.ticket)return;
      panels.forEach((p,j)=>{
        p.article.className="tile "+ms[j];p.article.querySelector("b").textContent=names[ms[j]];
        p.article.querySelector("small").textContent=subtitles[ms[j]];ReplayStage.bind(p,model,task,chunks[j]);
      });
      state.frame=Math.max(0,Math.min(last(),state.frame));state.ready=true;$("play").disabled=false;draw();
      if(startPlayback&&!matchMedia("(prefers-reduced-motion: reduce)").matches)playPause();
    }catch(e){if(stamp===state.ticket){$("status").textContent=e.message;$("status").classList.add("error")}}
  }
  function playPause(){
    if(state.playing){stop();return}
    if(!state.ready)return;
    const updates=$("playAxis").value==="updates",speed=+$("speed").value;
    if(updates&&state.update===16)state.update=1;
    if(!updates&&state.frame===last())state.frame=0;
    state.playing=true;$("play").textContent="Ⅱ";$("play").setAttribute("aria-label","Pause");
    const start=performance.now(),from=updates?state.update:state.frame,s=steps();
    draw();
    if(!updates){video.playbackRate=speed;video.play().catch(()=>{})}
    const tick=now=>{
      if(!state.playing)return;
      const dt=(now-start)*.001*speed;
      if(updates){const k=Math.min(16,from+Math.floor(dt/.4));if(k!==state.update){state.update=k;draw()}if(k===16){stop();return}}
      else{
        const target=s[from]+dt*100;
        const k=Math.max(0,s.findLastIndex(v=>v<=target));
        if(k!==state.frame){state.frame=k;draw()}if(k===last()){stop();return}
      }
      state.raf=requestAnimationFrame(tick);
    };state.raf=requestAnimationFrame(tick);
  }
  function init(){
    if(!d)throw Error("The dashboard data did not load. Open index.html alongside its data directory.");
    const query=new URLSearchParams(location.search);
    const taskLinks={spoon:"pick_spoon_bowl",cup:"rearrange_blue_cup",pencil:"rearrange_pencil"};
    if(Object.hasOwn(taskLinks,query.get("task"))){
      state.task=taskLinks[query.get("task")];state.prior=configs[state.task][0];
    }
    makePanels();
    for(const b of $("tasks").children)b.onclick=()=>{if(state.task===b.dataset.task)return;state.task=b.dataset.task;state.prior=configs[state.task][0];state.commit=0;state.update=1;state.frame=0;select(true)};
    $("humanView").onchange=()=>{stop();state.source=$("humanView").value;sourceVideo()};
    $("prior").onchange=()=>{state.prior=$("prior").value;select(false)};
    $("commit").onchange=()=>{state.commit=+$("commit").value;select(false)};
    $("update").oninput=()=>{stop();state.update=+$("update").value;draw()};
    $("time").oninput=()=>{stop();state.frame=+$("time").value;draw()};
    $("skeletons").onchange=$("framing").onchange=draw;$("play").onclick=playPause;$("playAxis").onchange=stop;
    $("speed").onchange=()=>{if(state.playing){stop();playPause()}};
    for(const b of $("budgets").children)b.onclick=()=>{state.budget=+b.dataset.budget;table()};
    video.addEventListener("loadeddata",draw);video.addEventListener("seeked",()=>{if(!state.playing&&state.ready)syncVideo((1+state.commit*150+steps()[state.frame])*.01)});
    window.addEventListener("resize",draw);
    window.dashboardState=state;
    const showFilm=state.task==="rearrange_blue_cup"&&query.get("view")==="film";
    select(true,!showFilm);
    if(showFilm)CupFilm.open();
  }
  try{init()}catch(e){$("status").textContent=e.message;$("status").classList.add("error")}
})();
