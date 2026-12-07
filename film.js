"use strict";
const ExecutionFilm = (() => {
  const el = id => document.getElementById(id);
  const player = el("executionPlayer"), details = el("executionFilmDetails");
  let data;
  const methods = [["iid","SPIDER"], ["eigendexplore","EigenDEXplore"], ["gtf","GTF"]];
  const rows = methods.map(([arm, label]) => {
    const row = el("filmRows").insertRow();
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = label;
    row.append(heading);
    return {arm, heading, cells:[row.insertCell(), row.insertCell(), row.insertCell()]};
  });
  let source = "", planTime = 0, currentFrame = -1;

  function show(time) {
    if (!data || !player.hasAttribute("src")) return;
    const count = data.framesPerSeed;
    const index = Math.max(0, Math.min(count*data.runs.length-1, Math.floor(time*data.fps+1e-6)));
    if (currentFrame === index) return;
    currentFrame = index;
    const seedIndex = Math.floor(index/count), frame = index%count;
    el("filmSeed").value = String(seedIndex);
    el("filmClock").textContent = ((frame+1)*data.simulatedDt).toFixed(2)+" / 4.00 s in simulation";
    for (const {arm,cells} of rows) {
      const run = data.runs[seedIndex].methods[arm==="gtf"?data.arm:arm];
      const [pos, angle] = run.frames[frame];
      cells[0].textContent = pos.toFixed(1)+" mm";
      cells[1].textContent = angle.toFixed(1)+"°";
      cells[2].textContent = run.cost.toFixed(4);
    }
  }
  function seek(seed, frame) {
    player.pause();
    const time = (seed*data.framesPerSeed+frame+.05)/data.fps;
    player.currentTime = time;
    show(time);
  }
  function updateClock(seconds) {
    planTime = seconds;
    el("matchClock").disabled = seconds>4 || player.readyState<1;
    el("matchClock").title = seconds>4 ? "The original execution ends at four seconds." : "";
  }
  el("filmSeed").onchange = () => seek(+el("filmSeed").value, Math.max(0,currentFrame)%data.framesPerSeed);
  el("matchClock").onclick = () => seek(+el("filmSeed").value,
    Math.max(0,Math.min(data.framesPerSeed-1,Math.round(planTime/data.simulatedDt)-1)));
  player.onloadedmetadata = () => updateClock(planTime);
  player.onseeked = () => show(player.currentTime);
  if ("requestVideoFrameCallback" in player) {
    const onFrame = (_, meta) => { show(meta.mediaTime); player.requestVideoFrameCallback(onFrame); };
    player.requestVideoFrameCallback(onFrame);
  } else player.ontimeupdate = () => show(player.currentTime);
  details.ontoggle = () => {
    if (details.open && source && !player.hasAttribute("src")) {
      player.src = source;
      player.preload = "metadata";
      player.load();
      show(0);
    }
    if (!details.open) player.pause();
  };
  function select(task, arm, title, captured) {
    const next = window.replayFilms[task];
    if (!next || next.arm!==arm) throw Error("The filmed and selected GTF configurations differ.");
    if (data===next) return;
    details.open=false;
    player.pause();
    player.removeAttribute("src");
    player.load();
    currentFrame=-1;
    data=next;
    source="data/"+task+"/comparison.mp4";
    el("fullFilm").href=source;
    rows[2].heading.textContent="GTF · "+data.label;
    el("filmSeed").value="0";
    el("filmTitle").textContent=title+" · filmed executions";
    el("filmScope").textContent="Three four-second executions with "+data.label+" and 16 optimizer updates per replan. The skeletons above come from a separate optimizer repeat. For seed 973503, GTF’s whole-episode position RMSE was "+data.runs[0].methods[arm].rmse.toFixed(1)+" mm in the film and "+captured.toFixed(1)+" mm in the repeat.";
  }
  function open() {
    details.open = true;
    el("executionFilm").scrollIntoView({block:"start"});
  }
  return {select, open, updateClock};
})();
