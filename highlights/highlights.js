"use strict";
(() => {
  const scores = window.highlightScores;
  const $ = id => document.getElementById(id);
  const local = location.protocol === "file:" || location.pathname.includes("/research-highlights/");
  const dashboard = local ? "../retargeting-dashboard/" : "../";
  const colors = ["#446e99", "#b27230", "#007858"];
  const held = {pour_tube:"beaker", rearrange_toothbrush:"toothbrush", stir_beaker:"rod", uncap_alcohol_burner:"cap"};
  const development = {
    shake_conical_flask:["flask",973503], pour_tall_blue_mug:["mug",973503], wipe_board:["eraser",973504]
  };
  const chapterStarts = [1,4,8,16];
  const sample = $("sample");
  const chapterButtons = [...$("sample-chapters").children];
  function markChapter() {
    const active = Math.min(3, Math.floor(sample.currentTime / 3));
    chapterButtons.forEach((b,i) => b.setAttribute("aria-pressed", String(i === active)));
  }
  chapterButtons.forEach((button,i) => {
    button.onclick = () => {
      const go = () => { sample.currentTime = 3*i; markChapter(); };
      if (sample.readyState >= 1) go(); else sample.addEventListener("loadedmetadata",go,{once:true});
    };
    button.setAttribute("aria-label", "Jump to optimizer update " + chapterStarts[i]);
  });
  sample.addEventListener("timeupdate",markChapter);
  const dialog = $("samples-dialog");
  $("explorer").onclick = () => {
    sample.pause(); $("execution").pause();
    $("embed").src = dashboard + "samples.html?task=spoon";
    dialog.showModal();
  };
  $("close").onclick = () => dialog.close();
  dialog.addEventListener("close",() => $("embed").removeAttribute("src"));

  let task, budget;
  function budgets(t) {
    if (held[t]) return [4,8,16];
    return t === "pick_spoon_bowl" ? [8,16] : [16];
  }
  function recording(t,b) {
    if (held[t]) return {
      url:"media/" + held[t] + "-u" + b + ".mp4", rows:scores.heldout[b][t],
      caption:"The kinematic reference and three executed simulations are synchronized. The film uses optimizer seed 973506 and GTF forecast bank 42.",
      scope:"Held-out recording. The table averages three optimizer seeds per baseline and the same three seeds across two banks for GTF. All three methods use the selected update budget."
    };
    const common = "The table averages the same three optimizer seeds, 973503–973505. Each video shows the full four-second motion.";
    if (development[t]) {
      const [slug,seed] = development[t];
      return {url:"media/"+slug+"-u16.mp4",rows:scores.development_task_means[t],
        caption:"Original human demonstration and three executed simulations. Filmed optimizer seed " + seed + ".",scope:common};
    }
    const isCup = t === "rearrange_blue_cup";
    let rows = isCup ? scores.cup : scores.development_task_means[t];
    let url = dashboard + "data/" + t + "/comparison.mp4";
    if (b === 8) {
      url = dashboard + "history/spoon-path16-eight-updates.mp4";
      rows = scores.spoon_eight;
    }
    return {url,rows,caption:"Original human demonstration and three executed simulations. The film cycles through all three scored optimizer seeds in order.",scope:common};
  }
  function select(t,b) {
    task = t;
    const available = budgets(t);
    budget = available.includes(b) ? b : available[available.length-1];
    $("task").value = task;
    $("budgets").replaceChildren(...available.map(n => {
      const el = document.createElement("button"); el.textContent=n;
      el.setAttribute("aria-pressed",String(budget===n));
      el.setAttribute("aria-label",n+" optimizer updates per replan");
      el.onclick=() => select(task,n);
      return el;
    }));
    const r = recording(task,budget);
    const film = $("execution");
    film.pause();
    film.src = r.url;
    film.load();
    $("film-caption").textContent = r.caption;
    $("scope").textContent = r.scope;
    $("outcomes").replaceChildren(...r.rows.map((values,i) => {
      const row = document.createElement("tr");
      const method = document.createElement("th");
      method.scope = "row";
      const swatch = document.createElement("span"); swatch.className="swatch"; swatch.style.background=colors[i];
      method.append(swatch,scores.methods[i]); row.append(method);
      for (let m=0;m<3;m++) {
        const cell=document.createElement("td");
        const digits = m===0 ? 4 : (task==="rearrange_toothbrush" && m===1 ? 2 : 1);
        cell.textContent=values[m].toFixed(digits)+[""," mm","°"][m];
        if (values[m] === Math.min(...r.rows.map(s=>s[m]))) cell.className="best";
        row.append(cell);
      }
      return row;
    }));
  }
  $("task").onchange = e => select(e.target.value,budget);
  $("execution").addEventListener("play",() => sample.pause());
  sample.addEventListener("play",() => $("execution").pause());
  document.querySelectorAll("[data-watch]").forEach(b => b.onclick = () => {
    select(b.dataset.watch,Number(b.dataset.budget));
    location.hash = "executions";
    $("executions").scrollIntoView();
  });
  select("pick_spoon_bowl",8);
})();
