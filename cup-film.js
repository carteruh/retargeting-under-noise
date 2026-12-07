"use strict";
const CupFilm = (() => {
  const el = id => document.getElementById(id);
  const player = el("cupPlayer"), details = el("cupFilmDetails");
  const data = window.cupFilmFrames;
  const methods = [["iid","SPIDER"], ["eigendexplore","EigenDEXplore"], ["forecast","GTF · 16"]];
  const rows = methods.map(([arm, label]) => {
    const row = el("filmRows").insertRow();
    const heading = document.createElement("th");
    heading.scope = "row";
    heading.textContent = label;
    row.append(heading);
    return {arm, cells:[row.insertCell(), row.insertCell(), row.insertCell()]};
  });
  let source = "", planTime = 0, currentFrame = -1;

  function show(time) {
    const count = data.framesPerSeed;
    const index = Math.max(0, Math.min(count*data.runs.length-1, Math.floor(time*data.fps+1e-6)));
    if (currentFrame === index) return;
    currentFrame = index;
    const seedIndex = Math.floor(index/count), frame = index%count;
    el("filmSeed").value = String(seedIndex);
    el("filmClock").textContent = ((frame+1)*data.simulatedDt).toFixed(2)+" / 4.00 s in simulation";
    for (const {arm,cells} of rows) {
      const run = data.runs[seedIndex].methods[arm];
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
  function select(active, film) {
    el("cupFilm").hidden = !active;
    if (active) source = film;
    else { player.pause(); details.open = false; }
  }
  function open() {
    details.open = true;
    el("cupFilm").scrollIntoView({block:"start"});
  }
  return {select, open, updateClock};
})();
