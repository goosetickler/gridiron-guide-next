// 2026–27 CFP selection order and fixed paths from the official bracket.
// Kickoff dates here are Eastern, including night games that cross midnight UTC.
const ggCfpTeams=["UGA","UTAH","ND","WAKE","TEX","TENN","MIA","BYU","IU","TTU","IOWA","BOIS"];
const ggCfpNames=["Georgia","Utah","Notre Dame","Wake Forest","Texas","Tennessee","Miami","BYU","Indiana","Texas Tech","Iowa","Boise State"];
const ggCfpDates=["20261218","20261219","20261230","20270101","20270114","20270115","20270125"];
function ggCfpDate(d){
  return new Date(d).toLocaleDateString("sv-SE",{timeZone:"America/New_York"}).replaceAll("-","");
}
function ggCfpRounds(rows){
  function match(a,b,date,bowl){
    const g=a&&b&&rows.find(x=>ggCfpDate(x.dateTime)===date&&
      ((x.awayAbbr===a&&x.homeAbbr===b)||(x.awayAbbr===b&&x.homeAbbr===a)));
    const live=g?.status==="in",final=g?.status==="post";
    const sides=[a,b].map(id=>{
      const value=g?.[g?.awayAbbr===id?"awayScore":"homeScore"];
      return {id,score:(live||final)&&/^\d+$/.test(String(value))?Number(value):null};
    });
    const [x,y]=sides.map(s=>s.score);
    const winner=final&&x!=null&&y!=null&&x!==y?(x>y?a:b):null;
    const stamp=(date.slice(4,6)==="12"?"Dec ":"Jan ")+Number(date.slice(6));
    return {sides,winner,live,label:live?"LIVE":winner?"FINAL":[bowl,stamp].filter(Boolean).join(" · ")};
  }
  const first=[[12,5],[9,8],[11,6],[10,7]].map(([a,b],i)=>
    match(ggCfpTeams[a-1],ggCfpTeams[b-1],ggCfpDates[i===1?0:1]));
  const quarters=first.map((g,i)=>match(g.winner,ggCfpTeams[[3,0,2,1][i]],
    ggCfpDates[i===3?2:3],["Rose","Peach","Cotton","Fiesta"][i]));
  const semis=[0,1].map(i=>match(quarters[i*2].winner,quarters[i*2+1].winner,ggCfpDates[4+i],["Orange","Sugar"][i]));
  return [{title:"First round",games:first},{title:"Quarterfinals",games:quarters},
    {title:"Semifinals",games:semis},{title:"Championship",games:[match(semis[0].winner,semis[1].winner,ggCfpDates[6])]}];
}
function ggCfpResults(schedule,esc,render,signal){
  const key="gg.cfp.results.2026";
  let active=false,last=0,busy=false;
  const known=new Map();
  function merge(rows){
    for(const g of rows){
      if(!ggCfpTeams.includes(g.awayAbbr)||!ggCfpTeams.includes(g.homeAbbr)||!ggCfpDates.includes(ggCfpDate(g.dateTime)))continue;
      const id=[g.awayAbbr,g.homeAbbr].sort().join("-");
      if(known.get(id)?.status==="post"&&g.status!=="post")continue;
      known.set(id,g);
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
    if(busy||Date.now()-last<30000)return;
    busy=true;last=Date.now();
    try{
      const today=ggCfpDate(Date.now());
      const request=createScheduleRequest();
      const dates=ggCfpDates.filter(d=>d<=today&&[...known.values()].filter(g=>g.status==="post"&&ggCfpDate(g.dateTime)===d).length<(["20261219","20270101"].includes(d)?3:1));
      await Promise.allSettled(dates.map(async d=>{
        const raw=await ggScoreboardRequest(GG_LEAGUES.cfb.scoreboard+"?groups=80&limit=500&dates="+d,request);
        merge(ggSoccerNormalize(raw,"cfb"));
      }));
      try{localStorage.setItem(key,JSON.stringify([...known.values()]))}catch{}
      if(dates.length&&!signal?.aborted)paint();
    }finally{busy=false}
  }
  schedule.addEventListener("click",e=>{
    const tab=e.target.closest("[data-cfp-view]");
    if(tab){active=tab.dataset.cfpView==="playoffs";render()}
  },{signal});
  return (view,day,games,markup)=>{
    if(view!=="results"||day<"2026-12-07"||day>"2027-01-31")return false;
    merge(games);
    const nav=`<div class="results-inline-switch gg-cfp-switch" role="group" aria-label="NCAA Results">${["weekly","playoffs"].map(v=>{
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
