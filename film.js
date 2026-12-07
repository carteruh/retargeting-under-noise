"use strict";
(() => {
  const $ = id => document.getElementById(id);
  const tasks = {spoon:"pick_spoon_bowl", cup:"rearrange_blue_cup", pencil:"rearrange_pencil"};
  const titles = {spoon:"Spoon lift from a cup", cup:"Blue cup transfer", pencil:"Pencil repositioning"};
  const names = ["SPIDER", "EigenDEXplore", "GTF"];
  const methods = ["iid", "eigendexplore", window.sharedGTF.arm];
  const colors = ["#467db3", "#ab711c", "#16825e"];
  const tiles = [], charts = [];
  let task, film, player, seed = 0, frame = -1, activeReplan = -1;
  const trial = () => film.runs[seed];
  const last = () => film.framesPerSeed - 1;
  const costFormat = value => value.toFixed(4);
  const frameFormat = [value => value.toFixed(1)+" mm", value => value.toFixed(1)+"°", costFormat];

  function tile(label, method) {
    const tile = document.createElement("article");
    tile.className = "tile "+method;
    const heading = document.createElement("div");
    heading.className = "panehead";
    const dot = document.createElement("i");
    dot.className = "method-dot";
    const name = document.createElement("b");
    name.textContent = label;
    heading.append(dot, name);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 376;
    canvas.setAttribute("aria-label", label+" film frame");
    const foot = document.createElement("div");
    foot.className = "scene-foot";
    const episode = document.createElement("div");
    episode.className = "episode-cost";
    tile.append(heading, canvas, foot, episode);
    $("filmedPanels").append(tile);
    return {ctx:canvas.getContext("2d"),foot,episode};
  }

  // Keep the curves fixed while a frame or an optimizer update moves the cursor.
  function plot(host, label, format, firstLabel, lastLabel) {
    const card = document.createElement("article");
    card.className = "chart film-chart";
    const title = document.createElement("h3");
    title.textContent = label;
    const values = document.createElement("div");
    values.className = "values";
    const fields = names.map((name,i) => {
      const span = document.createElement("span"), dot = document.createElement("i"), text = document.createElement("b");
      span.className = "metric-value";
      span.style.setProperty("--tone", colors[i]);
      span.title = name;
      span.append(dot,text); values.append(span);
      return text;
    });
    const graph = document.createElementNS("http://www.w3.org/2000/svg","svg");
    graph.setAttribute("viewBox","0 0 320 68"); graph.setAttribute("preserveAspectRatio","none");
    graph.setAttribute("role","img"); graph.setAttribute("aria-label",label);
    const svg = (tag,attrs) => {
      const item = document.createElementNS(graph.namespaceURI,tag);
      for (const [k,v] of Object.entries(attrs)) item.setAttribute(k,v);
      graph.append(item); return item;
    };
    svg("path",{d:"M2 33H318 M2 64H318",stroke:"#dbe3da",fill:"none"});
    const paths = colors.map(stroke=>svg("polyline",{fill:"none",stroke,"stroke-width":1.6,"vector-effect":"non-scaling-stroke"}));
    const cursor = svg("line",{y1:1,y2:64,stroke:"#495c52","stroke-dasharray":"2 3"});
    const dots = colors.map(fill=>svg("circle",{r:2.7,fill}));
    const axis = document.createElement("div");
    axis.className = "film-axis";
    axis.innerHTML = "<span></span><span></span>";
    axis.firstChild.textContent = firstLabel; axis.lastChild.textContent = lastLabel;
    card.append(title,values,graph,axis); host.append(card);
    let series, coords;
    const x = (index,n) => 2+316*index/(n-1);
    function bind(next) {
      series = next;
      const min = Math.min(0,...next.flat()), span = Math.max(1e-9,Math.max(...next.flat())-min);
      coords = next.map(arr=>arr.map((v,i)=>[x(i,arr.length),64-61*(v-min)/span]));
      coords.forEach((points,i)=>paths[i].setAttribute("points",points.map(p=>p.join(",")).join(" ")));
    }
    function mark(index) {
      coords.forEach((points,i)=>{
        const [cx,cy] = points[index];
        dots[i].setAttribute("cx",cx); dots[i].setAttribute("cy",cy);
        fields[i].textContent = format(series[i][index]);
      });
      const cx = coords[0][index][0];
      cursor.setAttribute("x1",cx); cursor.setAttribute("x2",cx);
    }
    function clear(){graph.style.visibility="hidden";fields.forEach(v=>v.textContent="—")}
    function reveal(){graph.style.visibility="visible"}
    return {bind,mark,clear,reveal};
  }

  tiles.push(tile("Human reference","ref"), ...names.map((name,i)=>tile(name,methods[i])));
  ["Object position error","Object orientation error","Executed physics cost"].forEach((name,i)=>{
    charts.push(plot($("frameCharts"),name,frameFormat[i],"0 s","4 s"));
  });
  const updatePlot = plot($("optimizerChart"),"Three-second plan cost",costFormat,"Update 1","16");

  function updateMarker() {
    const u = Number($("update").value);
    $("updateValue").textContent = "Update "+String(u).padStart(2,"0")+" / 16";
    if(activeReplan>=0) updatePlot.mark(u-1);
  }
  function clearFrame() {
    frame = -1; activeReplan = -1;
    tiles.forEach(({ctx,foot,episode})=>{ctx.clearRect(0,0,376,376); foot.textContent="—";episode.textContent=""});
    [...charts,updatePlot].forEach(c=>c.clear());
    $("filmClock").textContent="— / 4.00 s"; $("replanLabel").textContent="Current replan";
    $("update").disabled=true;
  }
  function bindSeed(index) {
    clearFrame(); seed=index; $("filmSeed").value=String(index);
    const runs=methods.map(m=>trial().methods[m]);
    tiles[0].episode.textContent="Demonstrated object motion";
    runs.forEach((r,i)=>tiles[i+1].episode.textContent="Episode cost "+costFormat(r.cost));
    charts[0].bind(runs.map(r=>r.frames.map(p=>p[0])));
    charts[1].bind(runs.map(r=>r.frames.map(p=>p[1])));
    charts[2].bind(runs.map(r=>r.frameCost));
  }
  function paint(index) {
    if(index<0 || index>last() || player.seeking || player.readyState<2) return;
    frame=index;
    const run=trial(), step=(frame+1)*film.stepsPerFrame;
    const replan=run.replanEnds.findIndex(end=>step<=end);
    film.tiles.forEach((rect,i)=>{
      tiles[i].ctx.drawImage(player,...rect,0,0,376,376);
      if(i===0) tiles[i].foot.textContent=task==="cup"?"OakInk2 · egocentric camera":"OakInk2 · right-hand motion capture";
      else {
        const [p,a]=run.methods[methods[i-1]].frames[frame];
        tiles[i].foot.textContent=frameFormat[0](p)+"  ·  "+frameFormat[1](a);
      }
    });
    if(replan!==activeReplan){
      activeReplan=replan;
      updatePlot.bind(methods.map(m=>run.methods[m].updateCost[replan]));
      updatePlot.reveal(); $("update").disabled=false;
      $("replanLabel").textContent="Seed "+run.seed+" · Replan "+(replan+1)+" of "+run.replanEnds.length;
      updateMarker();
    }
    charts.forEach(c=>{c.mark(frame);c.reveal()});
    $("filmTime").value=String(frame);
    const time=((frame+1)*film.simulatedDt).toFixed(2);
    $("filmTime").setAttribute("aria-valuetext",time+" seconds");
    $("filmClock").textContent=time+" / 4.00 s";
    const filmSeconds=(seed*film.framesPerSeed+frame+0.15)/film.fps;
    $("fullFilm").href=player.currentSrc+"#t="+filmSeconds.toFixed(3);
    $("status").textContent="Seed "+run.seed+" · 16 updates per replan · GTF uses 16 forecasts and the full reference object path";
  }

  function jump(index) {
    const dst=(seed*film.framesPerSeed+index+0.15)/film.fps;
    if(player.readyState<1)return;
    if(Math.abs(player.currentTime-dst)<0.0001&&!player.seeking) paint(index);
    else player.currentTime=dst;
  }
  function relativeFrame(mediaTime) {
    return Math.floor(mediaTime*film.fps+1e-5)-seed*film.framesPerSeed;
  }
  function playLabel() {
    $("filmPlay").textContent=player.paused?"▶":"Ⅱ";
    $("filmPlay").setAttribute("aria-label",player.paused?"Play execution":"Pause execution");
  }
  function selectTask(slug) {
    if (task===slug) return;
    if (player) player.pause();
    task=slug; const key=tasks[slug];
    film=window.replayFilms[key];
    if (!film || film.arm!==methods[2] || film.task!==key) throw Error("Movie and measurements differ for "+slug);
    const node=$("executionPlayer").cloneNode(false);
    node.removeAttribute("src"); $("executionPlayer").replaceWith(node); player=node;
    const source="data/"+key+"/comparison.mp4";
    $("fullFilm").href=source; $("samplesLink").href="samples.html?task="+slug;
    const url=new URL(location.href); url.searchParams.set("task",slug);
    if(location.protocol!=="file:")history.replaceState(null,"",url);
    $("taskTitle").textContent=titles[slug];
    for(const b of $("tasks").children) b.setAttribute("aria-pressed",String(b.dataset.task===key));
    $("filmSeed").replaceChildren(...film.runs.map((r,i)=>new Option(r.seed,String(i))));
    $("filmTime").max=String(last()); $("filmTime").value="0"; $("update").value="16";
    $("filmPlay").disabled=false;
    $("filmTime").disabled=$("filmSeed").disabled=true;
    $("status").classList.remove("error");
    $("status").textContent="Loading scored film…";
    bindSeed(0); updateMarker(); Outcomes.select(key); playLabel();
    node.onloadeddata=()=>{
      if(player!==node)return;
      $("filmPlay").disabled=$("filmTime").disabled=$("filmSeed").disabled=false;
      if(!node.seeking && relativeFrame(node.currentTime)===0)paint(0);
    };
    node.onseeked=()=>{
      if(player===node && node.paused) paint(relativeFrame(node.currentTime));
    };
    node.onplay=node.onpause=()=>{if(player===node)playLabel()};
    node.onended=()=>{if(player===node)jump(last())};
    node.onerror=()=>{
      if(player!==node)return;
      clearFrame(); $("filmPlay").disabled=$("filmTime").disabled=$("filmSeed").disabled=true;
      $("status").classList.add("error"); $("status").textContent="Film unavailable. Try the original film link.";
    };
    function presented(time) {
      if(node!==player || node.paused || node.seeking)return;
      const index=relativeFrame(time);
      if(index>=last()){node.pause();jump(last())}
      else if(index!==frame)paint(index);
    }
    if("requestVideoFrameCallback" in node) {
      const next=(_,meta)=>{if(player===node){presented(meta.mediaTime);node.requestVideoFrameCallback(next)}};
      node.requestVideoFrameCallback(next);
    } else node.ontimeupdate=()=>presented(node.currentTime);
    node.src=source; node.playbackRate=Number($("filmSpeed").value); node.load();
  }
  $("filmSeed").onchange=()=>{
    const previous=Math.max(0,frame);
    player.pause(); bindSeed(Number($("filmSeed").value)); jump(previous);
  };
  $("filmTime").oninput=()=>{player.pause();jump(Number($("filmTime").value))};
  $("filmPlay").onclick=()=>{
    if(!player.paused){player.pause();return}
    if(frame===last())jump(0);
    player.play().catch(()=>playLabel());
  };
  $("filmSpeed").onchange=()=>{player.playbackRate=Number($("filmSpeed").value)};
  $("update").oninput=updateMarker;
  for(const [slug,key] of Object.entries(tasks)){
    document.querySelector('[data-task="'+key+'"]').onclick=()=>selectTask(slug);
  }
  Outcomes.init(tasks);
  const initial=new URLSearchParams(location.search).get("task");
  try { selectTask(Object.hasOwn(tasks,initial)?initial:"spoon"); }
  catch(e){$("status").textContent=e.message;$("status").classList.add("error");}
})();
