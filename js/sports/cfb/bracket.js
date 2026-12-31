// 2026–27 CFP selection order and fixed paths from the official bracket.
// Kickoff dates here are Eastern, including night games that cross midnight UTC.
const ggCfpTeams=["UGA","UTAH","ND","WAKE","TEX","TENN","MIA","BYU","IU","TTU","IOWA","BOIS"];
const ggCfpNames=["Georgia","Utah","Notre Dame","Wake Forest","Texas","Tennessee","Miami","BYU","Indiana","Texas Tech","Iowa","Boise State"];
const ggCfpDates=["20261218","20261219","20261230","20270101","20270114","20270115","20270125"];
function ggCfpWeek(start){
  const end=new Date(start+"T12:00:00");
  end.setDate(end.getDate()+6);
  return ggCfpDates.some(d=>d>=start.replaceAll("-","")&&d<=ggLocalDateKey(end).replaceAll("-",""));
}
function ggCfpDate(d){
  return new Date(d).toLocaleDateString("sv-SE",{timeZone:"America/New_York"}).replaceAll("-","");
}
// ESPN event IDs in bracket order, not kickoff order. Team names can be TBD.
const ggCfpSlots=[
  ["401874297","401874295","401874296","401874298"],
  ["401874321","401874342","401874320","401874299"],
  ["401874300","401874301"],["401874322"]
];
const ggCfpIds=new Set(ggCfpSlots.flat());
function ggCfpRounds(rows){
  const slots=new Map(rows.map(g=>[String(g.id),g]));
  function match(round,i,a,b,date,bowl){
    const g=slots.get(ggCfpSlots[round][i]);
    const live=g?.status==="in",final=g?.status==="post";
    const published=[g?.awayAbbr,g?.homeAbbr].filter(id=>ggCfpTeams.includes(id));
    // Keep bracket order even when the broadcaster reverses home and away.
    if(published.length===2){
      if(published.includes(a))b=published.find(id=>id!==a);
      else if(published.includes(b))a=published.find(id=>id!==b);
      else [a,b]=published;
    }else if(published.length===1&&!a&&!b)a=published[0];
    const sides=[a,b].map(id=>{
      const value=id===g?.awayAbbr?g?.awayScore:id===g?.homeAbbr?g?.homeScore:null;
      return {id,score:(live||final)&&/^\d+$/.test(String(value))?Number(value):null};
    });
    const [x,y]=sides.map(s=>s.score);
    const winner=final&&a&&b&&x!=null&&y!=null&&x!==y?(x>y?a:b):null;
    const time=g&&!g.kickoffTbd?new Date(g.dateTime):null;
    const stamp=time?time.toLocaleDateString("en-US",{month:"short",day:"numeric"})+" "+
      time.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"}).replace(":00","").replace(/\s*([AP])M$/i,(_,m)=>m.toLowerCase()):
      (date.slice(4,6)==="12"?"Dec ":"Jan ")+Number(date.slice(6));
    const network=g?.network&&g.network!=="TBD"?g.network:"";
    const label=[bowl,stamp,network].filter(Boolean).join(" ");
    return {sides,winner,live,label:live?"LIVE":winner?"FINAL":label};
  }
  const first=[[12,5],[9,8],[11,6],[10,7]].map(([a,b],i)=>
    match(0,i,ggCfpTeams[a-1],ggCfpTeams[b-1],ggCfpDates[i===1?0:1]));
  const quarters=first.map((g,i)=>match(1,i,g.winner,ggCfpTeams[[3,0,2,1][i]],
    ggCfpDates[i===3?2:3],["Rose","Peach","Cotton","Fiesta"][i]));
  const semis=[0,1].map(i=>match(2,i,quarters[i*2].winner,quarters[i*2+1].winner,ggCfpDates[4+i],["Orange","Sugar"][i]));
  return [{title:"First round",games:first},{title:"Quarterfinals",games:quarters},
    {title:"Semifinals",games:semis},{title:"Championship",games:[match(3,0,semis[0].winner,semis[1].winner,ggCfpDates[6])]}];
}
function ggCfpResults(schedule,esc,render,signal){
  const key="gg.cfp.results.2026";
  let active=false,busy=false;
  const checked=new Map();
  const known=new Map();
  function merge(rows){
    for(const g of rows){
      const id=String(g.id);
      if(!ggCfpIds.has(id))continue;
      const old=known.get(id);
      if(old?.status==="post"&&g.status!=="post" || old?.status==="in"&&g.status==="pre")continue;
      const next={...g};
      if(old){
        if(!next.network||next.network==="TBD"){next.network=old.network;next.broadcasts=old.broadcasts}
        if(next.kickoffTbd&&!old.kickoffTbd){next.dateTime=old.dateTime;next.kickoffTbd=false}
        for(const side of ["homeAbbr","awayAbbr"]){
          const prev=old[side];
          if(!ggCfpTeams.includes(next[side])&&ggCfpTeams.includes(prev)&&
            ![g.homeAbbr,g.awayAbbr].includes(prev))next[side]=prev;
        }
      }
      known.set(id,next);
    }
  }
  try{merge(JSON.parse(localStorage.getItem(key)||"[]"))}catch{}
  function paint(){
    const host=schedule.querySelector(".gg-cfp");
    if(!host)return;
    const left=host.querySelector(".gg-draw")?.scrollLeft||0;
    const rows=[...known.values()];
    function team(id){
      const i=ggCfpTeams.indexOf(id);
      const g=rows.find(x=>x.awayAbbr===id||x.homeAbbr===id);
      const side=g?.homeAbbr===id?"home":"away";
      const icon=ggTeamIcon({awayAbbr:id,awayColor:g?.[side+"Color"],awayAltColor:g?.[side+"AltColor"]},"away","cfb");
      return `<i>${i+1}</i>${icon}<span>${esc(ggCfpNames[i])}</span>`;
    }
    host.innerHTML=ggBracketMarkup(ggCfpRounds(rows),team,esc)+
      '<details class="data-credits"><summary>Data Credits</summary><small>2026–27 field and schedule · <a href="https://collegefootballplayoff.com/documents/download/2026/12/19/2027_CFP_Bracket_Horizontal_2026-1219_A.pdf" target="_blank" rel="noopener">College Football Playoff</a> · Scores via ESPN</small></details>';
    host.querySelector(".gg-draw").scrollLeft=left;
  }
  async function update(){
    if(busy||!active||signal?.aborted||document.hidden||navigator.onLine===false||!schedule.querySelector(".gg-cfp"))return;
    busy=true;
    try{
      const now=Date.now(),today=ggCfpDate(now);
      const request=createScheduleRequest();
      const dates=ggCfpDates.filter(d=>{
        const rows=[...known.values()].filter(g=>ggCfpDate(g.dateTime)===d);
        if(rows.filter(g=>g.status==="post").length>=(["20261219","20270101"].includes(d)?3:1))return false;
        const interval=d===today||rows.some(g=>g.status==="in")?30000:900000;
        return !checked.has(d)||now-checked.get(d)>=interval;
      });
      if(!dates.length)return;
      await Promise.allSettled(dates.map(async d=>{
        const raw=await ggScoreboardRequest(GG_LEAGUES.cfb.scoreboard+"?groups=80&limit=500&dates="+d,request);
        checked.set(d,now);
        merge(ggSoccerNormalize(raw,"cfb",true));
      }));
      try{localStorage.setItem(key,JSON.stringify([...known.values()]))}catch{}
      if(dates.length&&!signal?.aborted)paint();
    }finally{busy=false}
  }
  // Poll independently of the selected week's score changes.
  const timer=setInterval(update,30000);
  signal.addEventListener("abort",()=>clearInterval(timer),{once:true});
  document.addEventListener("visibilitychange",update,{signal});
  schedule.addEventListener("click",e=>{
    const tab=e.target.closest("[data-cfp-view]");
    if(tab){active=tab.dataset.cfpView==="playoffs";render()}
  },{signal});
  return (view,day,games,markup)=>{
    if(view!=="results"||day<"2026-12-07"||day>"2027-01-31")return false;
    merge(games);
    const nav=`<div class="results-inline-switch gg-cfp-switch" role="group" aria-label="NCAAF Results">${["weekly","playoffs"].map(v=>{
      const on=active===(v==="playoffs");
      return `<button type="button" data-cfp-view="${v}" aria-pressed="${on}" class="${on?"active":""}">${v==="weekly"?"Weekly Games":"Playoffs"}</button>`;
    }).join("")}</div>`;
    if(active){
      if(!schedule.querySelector(".gg-cfp"))schedule.innerHTML=nav+'<div class="gg-bracket gg-cfp"></div>';
      paint();void update();
    }else{
      ggPatchSchedule(schedule,markup);
      if(!schedule.querySelector(".gg-cfp-switch"))schedule.insertAdjacentHTML("afterbegin",nav);
    }
    return true;
  };
}
