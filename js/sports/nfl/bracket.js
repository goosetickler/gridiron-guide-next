function ggConferenceHeader(title,conf){
  return `<header class="gg-conf-head"><span>${title}</span>
    <div class="results-inline-switch" role="group" aria-label="Conference">${["AFC","NFC"].map(c=>`<button type="button" data-results-conference="${c}" class="${conf===c?"active":""}" aria-pressed="${conf===c}">${c}</button>`).join("")}</div></header>`;
}

// Match the published postseason schedule first. Reseed only after all
// Wild Card winners are known. Never advance a live leader.
function ggNflBracket(field,conf,post,members=field){
  function conference(c){
    const ids=field[c], seed=id=>ids.indexOf(id)+1;
    const gamesFor=week=>post.filter(g=>g.week===week&&members[c].includes(g.away)&&members[c].includes(g.home));
    function match(away,home,awayHint,homeHint){
      const game=post.find(g=>away&&home&&g.away===away&&g.home===home);
      return {sides:[{id:away,placeholder:awayHint,score:game?.a},{id:home,placeholder:homeHint,score:game?.h}],
        label:game?.label,live:game?.live,winner:game?.winner};
    }
    function round(week,pairs){
      const actual=gamesFor(week);
      const out=actual.map(g=>match(g.away,g.home));
      for(const pair of pairs){
        if(out.length>=pairs.length)break;
        if(actual.some(g=>pair.includes(g.away)||pair.includes(g.home)))continue;
        out.push(match(...pair));
      }
      while(out.length<pairs.length)out.push(match());
      return out;
    }
    const wild=round(1,[[ids[6],ids[1]],[ids[5],ids[2]],[ids[4],ids[3]]]);
    const winners=wild.map(g=>g.winner).filter(Boolean).sort((a,b)=>seed(a)-seed(b));
    const div=round(2,winners.length===3?[[winners[2],ids[0]],[winners[1],winners[0]]]:
      [[null,ids[0],"Lowest remaining seed"],[null,null,"Wild Card winner","Wild Card winner"]]);
    const finalists=div.map(g=>g.winner).filter(Boolean).sort((a,b)=>seed(a)-seed(b));
    const title=round(3,finalists.length===2?[[finalists[1],finalists[0]]]:
      [[div[0].winner,div[1].winner,"Divisional winner","Divisional winner"]]);
    return {wild,div,title};
  }
  const {wild,div,title}=conference(conf);
  const sb=post.find(g=>g.week===5);
  return [
    {title:"First-round bye",games:[{sides:[{id:field[conf][0]}],label:"BYE"}]},
    {title:"Wild Card",games:wild},
    {title:"Divisional",games:div,note:wild.every(g=>g.winner)?"":"The No. 1 seed hosts the lowest remaining seed."},
    {title:conf+" Championship",games:title},
    {title:"Super Bowl",games:[{sides:["AFC","NFC"].map((c,i)=>({
      id:sb?[sb.away,sb.home][i]:conference(c).title[0].winner,
      placeholder:c+" champion",score:i?sb?.h:sb?.a})),label:sb?.label,winner:sb?.winner,live:sb?.live}]}
  ];
}

let ggSeedRequest=0;
function renderNflPlayoffs(host){
  const year=getSeasonYear(), esc=escapeHtml;
  const valid=data=>data?.season===year&&Number.isFinite(Date.parse(data.checked))&&
    ["AFC","NFC"].every(c=>{
      const ids=data.field?.[c];
      return Array.isArray(ids)&&ids.length>=7&&new Set(ids).size===ids.length&&
        ids.every(id=>Object.values(NFL_DIVISIONS[c]).flat().includes(id));
    });
  const key="gg.seeds."+year;
  let data=ggBundledSeeds;
  try{
    const cached=JSON.parse(localStorage.getItem(key));
    if(valid(cached)&&(!valid(data)||cached.checked>data.checked))data=cached;
  }catch{}
  if(Date.now()-ggSeedRequest>300000){
    ggSeedRequest=Date.now();
    const url=location.protocol==="https:"?"./data/":"https://raw.githubusercontent.com/goosetickler/gridiron-guide-next/main/data/";
    fetch(url+"nfl-seeds-"+year+".json",{cache:"no-store"}).then(r=>r.json()).then(next=>{
      if(!valid(next)||(valid(data)&&next.checked<=data.checked))return;
      ggBundledSeeds=next;
      try{localStorage.setItem(key,JSON.stringify(next))}catch{}
      if(host.isConnected&&host.dataset.display==="playoffs")renderNflPlayoffs(host);
    }).catch(()=>{ggSeedRequest=0});
  }
  if(!valid(data)){host.innerHTML='<p class="division-note">Waiting for NFL playoff seeds.</p>';return}
  const field=data.field;
  const post=allGames.filter(g=>Number(g.seasonType)===3&&Number(g.seasonYear||year)===year&&
    [1,2,3,5].includes(Number(g.weekNumber))&&[g.awayAbbr,g.homeAbbr].every(id=>NFL_TEAMS.some(t=>t.id===id))).map(g=>{
    const final=isFinalGame(g),live=isLiveGame(g),show=(final||live)&&hasScore(g);
    const a=show?Number(g.awayScore):null,h=show?Number(g.homeScore):null;
    const time=new Date(g.dateTime);
    const label=final?"FINAL":live?"LIVE":isNaN(time)?"":time.toLocaleDateString("en-US",{month:"short",day:"numeric"})+"\n"+time.toLocaleTimeString("en-US",{hour:"numeric",minute:"2-digit"});
    return {week:Number(g.weekNumber),away:g.awayAbbr,home:g.homeAbbr,a,h,live,label,
      winner:final&&show&&a!==h?(a>h?g.awayAbbr:g.homeAbbr):null};
  });
  const conf=resultsConferenceView;
  const participant=id=>{
    const name=NFL_TEAMS.find(t=>t.id===id)?.name||id;
    const seed=Math.max(field.AFC.indexOf(id),field.NFC.indexOf(id))+1;
    return `<i>${seed||""}</i>${renderTeamHelmet(id,name,"away",isFavoriteTeam("NFL",id))}<span>${esc(name.split(" ").pop())}</span>${!post.length&&data.records?.[id]?`<b>${esc(data.records[id])}</b>`:""}`;
  };
  const rounds=ggNflBracket(field,conf,post,Object.fromEntries(["AFC","NFC"].map(c=>[c,Object.values(NFL_DIVISIONS[c]).flat()])));
  const bye=rounds.shift();
  rounds[0].games.unshift(...bye.games);
  rounds[0].reseed=true;
  rounds[0].title="Wild Card";
  delete rounds[1].note;
  rounds[2].title=conf+" title";
  const previous=host.querySelector(".gg-draw")?.scrollLeft||0;
  const checked=new Date(data.checked).toLocaleDateString("en-US",{month:"short",day:"numeric"});
  host.innerHTML=`<div class="gg-bracket">${ggConferenceHeader(year+" Playoffs",conf)}
    <nav class="gg-round-nav" aria-label="Playoff rounds">${rounds.map(r=>`<button type="button">${esc(r.title)}</button>`).join("")}</nav>
    ${ggBracketMarkup(rounds,participant,esc)}
    ${!post.length&&field[conf].length>7?ggBracketMarkup([{title:"On the bubble",games:[{sides:field[conf].slice(7).map(id=>({id}))}]}],participant,esc):""}
    <footer>Seeds via <a href="https://www.nfl.com/standings/playoff-picture" target="_blank" rel="noopener">NFL.com</a> · Checked ${checked}</footer></div>`;
  const draw=host.querySelector(".gg-draw");
  const nav=host.querySelector(".gg-round-nav");
  const tabs=[...nav.children];
  const columns=[...draw.children];
  const step=()=>columns[1].offsetLeft-columns[0].offsetLeft;
  const sync=()=>{
    const x=draw.scrollLeft, width=step();
    tabs.forEach((tab,i)=>{
      const middle=i*width+columns[i].offsetWidth/2-x;
      tab.setAttribute("aria-pressed",String(middle>=0&&middle<=draw.clientWidth));
    });
    const range=draw.scrollWidth-draw.clientWidth;
    nav.scrollLeft=range>0?x/range*(nav.scrollWidth-nav.clientWidth):0;
  };
  tabs.forEach((tab,i)=>tab.onclick=()=>draw.scrollTo({
    left:i*step(),behavior:matchMedia("(prefers-reduced-motion: reduce)").matches?"instant":"smooth"
  }));
  draw.scrollLeft=previous;
  draw.onscroll=sync;
  new ResizeObserver(sync).observe(draw);
  sync();
}
let ggBundledSeeds={"season":2026,"checked":"2026-12-20T13:26+00:00","source":"https://www.nfl.com/standings/playoff-picture","field":{"AFC":["BUF","DEN","JAX","CIN","KC","CLE","PIT","NE","HOU","LV"],"NFC":["SF","CHI","NYG","CAR","DET","MIN","SEA","LAR","GB","WSH"]},"records":{"DEN":"10-3","JAX":"9-4","CIN":"9-4","KC":"9-4","CLE":"8-5","PIT":"8-5","NE":"7-6","HOU":"5-8","LV":"5-8","BUF":"12-2","CHI":"11-3","NYG":"7-5-1","CAR":"7-6","DET":"10-3","MIN":"10-3","SEA":"9-5","LAR":"7-6","GB":"7-6","WSH":"6-6-1","SF":"13-1"}};
