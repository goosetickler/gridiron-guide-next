// Cross-sport shortcuts share the current document and its in-flight schedule requests.
(()=>{
 const byId=id=>document.getElementById(id);
 const menu=byId("previewSportMenu"), trigger=byId("previewSport");
 const leagues=[...menu.querySelectorAll("[data-gg-league]")];
 const labels={favorites:"Favorites",live:"Live Now",today:"All Sports Today"};
 const paths={favorites:"M12 2l3 6.5 7 .9-5.2 5 1.3 7-6.1-3.5-6.1 3.5 1.3-7-5.2-5 7-.9Z",live:"M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M8 8a6 6 0 0 0 0 8M16 8a6 6 0 0 1 0 8M12 11a1 1 0 1 0 .1 0Z",today:"M3 5h18v16H3zM3 10h18M8 3v4m8-4v4M8 15h2m4 0h2"};
 const feed=document.createElement("section");
 feed.id="ggCombined";
 feed.hidden=true;
 byId("schedule").before(feed);
 const caption=document.createElement("span");
 caption.className="combined-label";
 trigger.append(caption);
 const stamp=document.createElement("span");
 stamp.className="combined-stamp";
 byId("previewWeek").after(stamp);
 const anchor=menu.firstElementChild;
 let mode="",generation=0,busy=false,baseline="",today="";
 const rows=new Map(),failures=new Set();
 const date=ggDiscovery.key;
 const shift=(key,n)=>{const d=new Date(key+"T12:00:00");d.setDate(d.getDate()+n);return date(d)};
 const esc=s=>String(s??"").replace(/[&<>"]/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;"}[c]));
 const fmt=(d,opts)=>new Date(d).toLocaleString("en-US",opts);
 const names={cfb:"NCAA",epl:"Premier League",tennis:"Tennis"};
 const name=id=>names[id]||id.toUpperCase();
 function favorites(){
   try{return JSON.parse(localStorage.getItem("gridironGuide.favoriteTeams.v1")||"[]")}catch{return []}
 }
 function sizeHeader(){
   if(document.body.classList.contains("gg-soccer-mode")){
     document.body.style.setProperty("--gg-soccer-header",document.querySelector(".app-header").offsetHeight+"px");
   }
 }
 function active(){
   for(const b of menu.querySelectorAll("button")){
     const selected=mode?b.dataset.combined===mode:b.dataset.ggLeague===window.ggSelectedLeague;
     b.classList.toggle("active",selected);
     b.setAttribute("aria-pressed",String(selected));
   }
 }
 for(const [id,label] of Object.entries(labels)){
   const b=document.createElement("button");
   b.type="button";b.dataset.combined=id;
   b.innerHTML='<svg class="gg-league-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="'+paths[id]+'"/></svg><span>'+label+'</span>';
   menu.insertBefore(b,anchor);
   b.onclick=()=>{
     menu.hidden=true;trigger.setAttribute("aria-expanded","false");
     mode=id;
     caption.innerHTML=b.innerHTML;
     document.body.classList.add("combined-mode");
     feed.hidden=false;
     active();sizeHeader();window.scrollTo(0,0);load(true);
   };
 }
 function exit(){
   generation++;mode="";busy=false;feed.hidden=true;
   document.body.classList.remove("combined-mode");active();sizeHeader();
 }
 menu.addEventListener("click",e=>{
   if(mode&&e.target.closest("[data-gg-league]"))exit();
 },true);
 trigger.addEventListener("click",()=>{if(!menu.hidden){active();menu.scrollTop=0}});
 const clock={hour:"numeric",minute:"2-digit"};
 function card({g,id}){
   const live=g.status==="in",final=g.status==="post";
   const time=live?"LIVE":final?"Final":g.startDate?"Tournament":g.status==="calendar"?"Race weekend":fmt(g.dateTime,clock);
   const when=mode==="favorites"?fmt(g.dateTime,{weekday:"short"})+" · ":"";
   const title=g.eventName||[g.raceName,g.session].filter(Boolean).join(" · ");
   const side=k=>'<span>'+esc(g[k+"Team"]||g[k+"Abbr"]||"TBD")+'</span>';
   const score=(live||final)?esc(g.awayScore??"–")+" @ "+esc(g.homeScore??"–"):"@";
   const teams=title?'<strong>'+esc(title)+'</strong>':'<strong class="combined-teams">'+side("away")+'<b>'+score+'</b>'+side("home")+'</strong>';
   const net=(g.networks||g.broadcasts||[g.network]).filter(n=>typeof n==="string"&&n!=="TBD").slice(0,2).join(" · ");
   return '<button type="button" class="combined-game" data-id="'+esc(g.id)+'" data-league="'+id+'" data-state="'+esc(g.status)+'" data-day="'+date(g.dateTime)+'"><span class="combined-meta"><span>'+name(id)+'</span><span '+(live?'class="combined-live"':'')+'>'+esc(when+time)+'</span></span>'+teams+'<span class="combined-foot">'+esc(net||"View schedule")+' <span>›</span></span></button>';
 }
 function render(){
   const list=[];
   for(const [id,games] of rows){
     for(const g of games){
       if(!date(g.dateTime))continue;
       if(mode==="favorites"&&id!=="f1"&&!["home","away"].some(k=>window.ggIsFavorite?.(id,g[k+"Abbr"])))continue;
       if(mode==="live"&&g.status!=="in")continue;
       list.push({id,g});
     }
   }
   list.sort((a,b)=>Date.parse(a.g.dateTime)-Date.parse(b.g.dateTime));
   const empty=mode==="favorites"&&!favorites().length?"Choose favorite teams in Settings.":mode==="favorites"?"No favorite teams scheduled this week.":mode==="live"?"No live events right now.":"No events scheduled today.";
   const note=busy?"Updating schedules…":failures.size?"Couldn’t refresh "+[...failures].map(name).join(", ")+".":list.length?"":empty;
   const html=list.map(card).join("")+(note?'<p role="status">'+esc(note)+'</p>':"");
   if(html!==baseline){feed.innerHTML=html;baseline=html}
 }
 async function fetchRows(id,day,week,weekly){
   if(id==="f1"&&typeof ggF1Fetch!=="function"){
     return f1WeekendsFor(week).filter(([d])=>weekly||(d<=day&&shift(d,2)>=day)).map(([d,place])=>({dateTime:d+"T12:00:00",id:"f1:"+d,raceName:place+" Grand Prix",status:"calendar"}));
   }
   if(weekly&&id!=="f1"){
     try{return await ggSoccerWeekFetch(id,week,ggScheduleRequest)}catch{}
   }
   const days=weekly?Array.from({length:7},(_,i)=>shift(week,i)):[day];
   const games=new Map();
   for(const d of days){
     let batch;
     if(id==="f1")batch=await ggF1Fetch(d);
     else if(ggEventSport(id))batch=await ggEventFetch(id,d,ggScheduleRequest);
     else batch=await ggSoccerFetch(id,d,ggScheduleRequest);
     for(const g of batch)games.set(g.id,g);
   }
   return [...games.values()];
 }
 async function load(reset=false,force=false){
   if(!mode)return;
   const token=++generation,day=date(new Date()),week=ggDiscovery.week(),weekly=mode==="favorites";
   if(reset||day!==today){rows.clear();baseline="";feed.replaceChildren()}
   today=day;busy=true;failures.clear();
   stamp.textContent=weekly?ggWeekSelection.label(week):fmt(new Date(),{weekday:"short",month:"short",day:"numeric"});
   const ids=leagues.map(b=>b.dataset.ggLeague).filter(id=>!weekly||favorites().some(t=>t.league===id.toUpperCase()));
   for(const id of ids){
     const cached=ggDiscovery.cachedRows(id,week);
     if(!rows.has(id)&&cached?.length)rows.set(id,cached.filter(g=>weekly||date(g.dateTime)===day));
   }
   render();
   async function worker(){
     while(token===generation&&ids.length){
       const id=ids.shift();
       try{
         // Refresh only today's scores after the initial weekly load.
         const prior=rows.get(id);
         const daily=weekly&&!reset&&!force&&prior?.length&&id!=="f1";
         const games=await fetchRows(id,day,week,weekly&&!daily);
         if(daily)games.push(...prior.filter(g=>date(g.dateTime)!==day&&!games.some(next=>next.id===g.id)));
         if(token===generation)rows.set(id,games);
       }catch{if(token===generation)failures.add(id)}
       if(token===generation)render();
     }
   }
   await Promise.all(Array.from({length:3},worker));
   if(token===generation){busy=false;render()}
 }
 byId("refreshBtn").addEventListener("click",e=>{
   if(mode){e.stopImmediatePropagation();load(false,true)}
 },true);
 const refresh=()=>{if(mode&&!busy&&!document.hidden&&navigator.onLine!==false)load(date(new Date())!==today)};
 setInterval(refresh,60000);
 document.addEventListener("visibilitychange",refresh);
 window.addEventListener("online",refresh);
 new MutationObserver(()=>{if(mode==="favorites"&&byId("settingsOverlay").getAttribute("aria-hidden")==="true")load(true)})
   .observe(byId("settingsOverlay"),{attributes:true,attributeFilter:["aria-hidden"]});
 const targetKey="gg.combined.target";
 feed.onclick=e=>{
   const b=e.target.closest("[data-league]");
   if(!b)return;
   const {league,id,state,day}=b.dataset;
   const week=ggDiscovery.monday(league==="tennis"?today:day);
   const dest={league,id,state};
   try{sessionStorage.setItem(targetKey,JSON.stringify(dest))}catch{}
   ggWeekSelection.set(week);
   if(league===window.ggSelectedLeague){location.reload();return}
   menu.querySelector('[data-gg-league="'+league+'"]').click();
 };
 let target;
 try{target=JSON.parse(sessionStorage.getItem(targetKey));sessionStorage.removeItem(targetKey)}catch{}
 if(target?.league===window.ggSelectedLeague){
   const schedule=byId("schedule");
   let regional=false;
   const find=()=>{
     const item=[...schedule.querySelectorAll("[data-game-id],[data-gg-card-key]")].find(n=>n.dataset.gameId===target.id||n.dataset.ggCardKey===target.league+":"+target.id);
     if(item){
       observer.disconnect();
       requestAnimationFrame(()=>window.scrollBy(0,item.getBoundingClientRect().top-document.querySelector(".app-header").getBoundingClientRect().bottom-8));
     }else if(!regional&&schedule.querySelector(".game-card,.soccer-empty")&&target.state==="pre"){
       regional=true;document.querySelector('[data-nba-broadcast="regional"]')?.click();
     }
   };
   const observer=new MutationObserver(find);
   observer.observe(schedule,{childList:true,subtree:true});
   setTimeout(()=>observer.disconnect(),15000);
   if(target.state==="post")document.querySelector('[data-nba-broadcast="results"],[data-dashboard="results"]')?.click();
   else if(target.state==="in")document.querySelector('[data-nba-broadcast="live"],[data-dashboard="live"]')?.click();
   find();
 }
})();
