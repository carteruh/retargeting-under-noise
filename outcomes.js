"use strict";
const Outcomes = (() => {
  const $ = id => document.getElementById(id);
  const names = {iid:"SPIDER", eigendexplore:"EigenDEXplore", forecast:"GTF"};
  const subtitles = {forecast:"16 · Full object path"};
  const state = {task:"", budget:16};
  const methods = () => ["iid","eigendexplore",window.sharedGTF.arm];
  const records = () => methods().map(arm => window.retargetData[state.task].methods[arm]);
  const mean = arr => arr.reduce((a,b)=>a+b,0)/arr.length;
  const fmt = (v,i) => Number(v).toFixed(i===2?4:1);
  const isActive = (button,value) => button.setAttribute("aria-pressed",String(value));
  const threshold=(series,limit)=>{
    for(let k=1;k<series.length;k++)if(series.slice(k).every(v=>v<=limit))return k;
    return null;
  };
  function table(){
    const budget=state.budget,ms=methods(),rows=records().map(r=>r[budget]);
    const averages=rows.map(rs=>[0,1,2].map(i=>mean(rs.map(r=>r.score[i]))));
    const cols=[0,1,2].map(k=>Math.min(...averages.map(a=>a[k])));
    const bestGrasp=Math.max(...rows.map(rs=>rs.filter(r=>r.score[3]).length));
    $("rows").replaceChildren();$("seedRows").replaceChildren();
    for(let j=0;j<3;j++){
      const tr=document.createElement("tr"),m=ms[j],ng=rows[j].filter(r=>r.score[3]).length;
      const reached=rows[j].map((r,s)=>threshold(r.first,rows[0][s].first[budget]*1.05)??"—").join(" · ");
      tr.innerHTML='<th scope="row" class="'+m+'"><i class="dot"></i>'+names[m]+(j===2?" · "+subtitles[m]:"")+'</th><td>'+reached+'</td>'+
        averages[j].map((v,i)=>'<td class="'+(v===cols[i]?"best":"")+'">'+fmt(v,i)+(i===0?" mm":i===1?"°":"")+'</td>').join("")+
        '<td class="'+(ng===bestGrasp?"best":"")+'">'+ng+' / 3</td>';
      $("rows").append(tr);
    }
    rows[0].forEach((base,s)=>{
      const limit=base.first[budget]*1.05;
      ms.forEach((m,j)=>{
        const v=rows[j][s],tr=document.createElement("tr"),e=threshold(v.first,limit);
        tr.innerHTML='<td>'+String(973503+s)+'</td><td class="'+m+'"><i class="dot"></i>'+names[m]+'</td><td>'+(e??"—")+'</td><td>'+fmt(v.score[0],0)+' mm</td><td>'+fmt(v.score[1],1)+'°</td><td>'+fmt(v.score[2],2)+'</td>';
        $("seedRows").append(tr);
      });
    });
    const changes=[0,1].map(j=>{const change=(averages[2][2]/averages[j][2]-1)*100;return Math.abs(change).toFixed(1)+"% "+(change<0?"lower":"higher")+" than "+names[ms[j]]});
    $("finding").textContent="At "+budget+" updates, GTF’s mean executed physics cost is "+changes[0]+" and "+changes[1]+".";
    const repeat=window.sharedGTF.repeat?.[state.task];
    $("replication").hidden=budget!==16||!repeat;
    if(repeat && budget===16){
      $("replication").textContent="Independent forecast draws · With the same setting and three optimizer seeds, position RMSE was "+fmt(repeat.pos_mm,0)+" mm, orientation RMSE was "+fmt(repeat.ori_deg,1)+"° and physics cost was "+fmt(repeat.cost,2)+".";
    }
    for(const b of $("budgets").children)isActive(b,+b.dataset.budget===budget);
  }
  function init(taskLinks){
    for(const row of window.sharedGTF.ranks){
      const line=$("sharedRanks").insertRow();
      const label=document.createElement("th");label.scope="row";label.textContent=row.setting;line.append(label);
      for(const v of [...Object.values(taskLinks).map(t=>row.tasks[t]),row.worst]){
        const cell=line.insertCell();cell.textContent=v.toFixed(3);
        if(row.setting===window.sharedGTF.selected)cell.className="best";
      }
    }
    for(const b of $("budgets").children)b.onclick=()=>{state.budget=+b.dataset.budget;table()};
  }
  function select(task){state.task=task;table();}
  return {init,select};
})();
