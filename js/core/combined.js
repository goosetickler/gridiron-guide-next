// Never let a stale or partial NFL response undo a confirmed final.
// A subsequent final can still correct scores and records.
function ggTodayNflMerge(incoming,previous){
 const final=g=>["post","completed","final"].includes(g.status);
 const byId=new Map(previous.filter(final).map(g=>[String(g.id),g]));
 for(const g of incoming){
   const id=String(g.id);
   if(!byId.has(id)||final(g))byId.set(id,g);
 }
 return [...byId.values()];
}
// Derive the selector from All even while viewing Live, Favorites or Results.
function ggTodaySportCounts(all){
 const counts=new Map();
 for(const {id} of all)counts.set(id,(counts.get(id)||0)+1);
 return counts;
}
// Today shares the NFL shell's native controls and the individual league renderers.
(()=>{
 const $=id=>document.getElementById(id);
 const menu=$("previewSportMenu"),trigger=$("previewSport");
 const shortcut=document.createElement("button");
 shortcut.type="button";shortcut.dataset.combined="today";
 shortcut.innerHTML='<svg class="gg-league-icon" aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M6 3h12v5a6 6 0 0 1-12 0zM6 5H2v2a5 5 0 0 0 5 5m11-7h4v2a5 5 0 0 1-5 5M12 14v4m-4 3h8l-1-3H9z"/></svg><span>All Sports</span>';
 menu.prepend(shortcut);
 $("ggHome").onclick=()=>{
   window.scrollTo({top:0,behavior:"instant"});
   openToday(true);
 };
 shortcut.onclick=()=>openToday(false);
 function openToday(home){
   menu.hidden=true;trigger.setAttribute("aria-expanded","false");
   if(window.ggToday){
     setOpen(false);
     if(selected!==date(new Date())){
       selected="";filter="all";load();
     }else buttons.all.click();
     return;
   }
   const url=new URL("./index.html",location.href);
   url.search="?v=mobile22y&league=today&switch=1";
   if(!home)ggCarryFilter(url);
   window.webkit?.messageHandlers?.sportHeader?.postMessage(document.querySelector(".preview-selectors").getBoundingClientRect().bottom);
   location.href=url.href;
 };
 // Widget and waiver taps still belong to the full NFL dashboard.
 const query=new URLSearchParams(location.search);
 // Keep direct links intact. An internal switch selects this document only.
 if(query.get("switch")==="1"&&!query.has("ggOpen")){
   try{history.replaceState(history.state,"","?v=mobile22y")}catch{}
 }
 if(!window.ggToday){
   if(query.get("league")==="nfl"&&query.has("ggOpen")){
     const target=query.get("ggOpen");
     query.delete("ggOpen");
     try{history.replaceState(null,"","?"+query)}catch{}
     // The dashboard needs its season schedule before choosing a week.
     const openTarget=()=>{
       if(!allGames.length)return;
       ready.disconnect();
       if(target==="waivers")window.gridironGuideOpenWaiversFromNotification();
       else if(target)window.gridironGuideOpenGame(target);
     };
     const ready=new MutationObserver(openTarget);
     ready.observe($("schedule"),{childList:true,subtree:true});
     openTarget();
   }
   return;
 }
 function openNFL(target){
   const url=new URL("./index.html",location.href);
   url.searchParams.set("league","nfl");
   url.searchParams.set("ggOpen",target);
   location.replace(url.href);
   return true;
 }
 window.gridironGuideOpenGame=openNFL;
 window.gridironGuideOpenWaiversFromNotification=()=>openNFL("waivers");
 document.body.classList.add("combined-mode");
 const leagues=[...menu.querySelectorAll("[data-gg-league]")];
 for(const item of leagues)item.classList.remove("active");
 shortcut.classList.add("active");
 trigger.firstElementChild.innerHTML=shortcut.innerHTML;
 trigger.setAttribute("aria-label","All Sports");
 const picker=document.createElement("button"),days=document.createElement("div");
 picker.type="button";picker.className="selector-trigger";
 picker.setAttribute("aria-controls","todayDays");
 picker.innerHTML='<span></span><span class="selector-grab-handle" aria-hidden="true"></span>';
 const stamp=picker.firstElementChild;
 days.id="todayDays";days.className="results-nav-menu";
 // The NFL shell still updates its week control in the background.
 const weekTrigger=$("previewWeek");
 weekTrigger.style.setProperty("display","none","important");
 weekTrigger.after(picker,days);
 function setOpen(open){
   picker.setAttribute("aria-expanded",String(open));
   days.hidden=!open;
   if(open)fitDayLabels();
 }
 setOpen(false);
 picker.onclick=()=>setOpen(days.hidden);
 document.addEventListener("click",e=>{
   if(!picker.contains(e.target)&&!days.contains(e.target))setOpen(false);
 },true);
 document.addEventListener("keydown",e=>{
   if(e.key==="Escape"&&!days.hidden){setOpen(false);picker.focus()}
 });
 // The NFL shell may have stored the prior Thursday's week on Monday.
 function rememberTodayWeek(event){
   const league=event.target.closest("[data-gg-league]")?.dataset.ggLeague;
   if(!league)return;
   const chosen=syncDays();
   // NFL weeks end Monday. Other leagues start a fresh week on Monday.
   const anchor=new Date(chosen+"T12:00:00");
   if(league==="nfl"&&anchor.getDay()===1)anchor.setDate(anchor.getDate()-1);
   ggWeekSelection.set(ggDiscovery.monday(date(anchor)));
 }
 menu.addEventListener("click",rememberTodayWeek,true);
 let calendarStart="",selected="";
 function fitDayLabels(){
   const active=days.querySelector(".active");
   if(!active || !picker.clientWidth)return;
   // Use a consistent weekday style even when switching to a longer day.
   const sample="Wednesday, Sep 30";
   stamp.textContent=sample;
   const clearance=picker.getBoundingClientRect().right-stamp.getBoundingClientRect().right;
   const full=clearance>=30; // 12px inset, 12px chevron and 6px breathing room
   stamp.textContent=full?active.dataset.full:active.dataset.short;
   picker.setAttribute("aria-label",active.dataset.full);
   if(days.hidden)return;
   const first=days.firstElementChild;
   first.textContent=sample;
   const range=document.createRange();
   range.selectNodeContents(first);
   const fits=range.getBoundingClientRect().width<=first.clientWidth-20;
   for(const option of days.children)option.textContent=fits?option.dataset.full:option.dataset.short;
 }
 new ResizeObserver(fitDayLabels).observe(picker);
 document.fonts?.ready.then(fitDayLabels);
 function syncDays(){
   const now=new Date(),today=date(now);
   if(calendarStart!==today){
     calendarStart=today;
     setOpen(false);
     days.replaceChildren();
     // Local noon keeps calendar arithmetic independent of daylight saving.
     now.setHours(12,0,0,0);
     // End on Monday so Monday Night Football stays with the weekend.
     const daysUntilMonday=(8-now.getDay())%7;
     for(let n=0;n<=daysUntilMonday;n++,now.setDate(now.getDate()+1)){
       const option=document.createElement("button"),key=date(now);
       option.type="button";option.dataset.day=key;
       for(const weekday of ["short","long"]){
         option.dataset[weekday==="long"?"full":"short"]=now.toLocaleDateString("en-US",{weekday,month:"short",day:"numeric"});
       }
       option.textContent=option.dataset.short;
       option.setAttribute("aria-label",option.dataset.full);
       if(key===today)option.setAttribute("aria-current","date");
       option.onclick=()=>{
         setOpen(false);picker.focus();
         if(date(new Date())!==calendarStart){load();return}
         if(day===key)return;
         selected=key;load();resetPageScrollForNavigation();
       };
       days.append(option);
     }
   }
   const active=[...days.children].find(b=>b.dataset.day===selected)||days.firstElementChild;
   selected=active.dataset.day;
   for(const b of days.children){
     b.classList.toggle("active",b===active);
     b.setAttribute("aria-pressed",String(b===active));
   }
   fitDayLabels();
   return selected;
 }
 const feed=$("schedule"),nav=document.createElement("nav");
 nav.className="preview-filters combined-filters";
 nav.setAttribute("aria-label","All Sports games");
 document.querySelector(".preview-filters").after(nav);
 let filter=ggInitialFilter||"all",day="",generation=0,busy=false;
 const rows=new Map(),contexts=new Map(),failures=new Set();
 const date=ggDiscovery.key;
 const note=document.createElement("p");
 note.className="combined-note";
 note.setAttribute("role","status");
 feed.after(note);
 // Live is a subset of All. Reuse the mounted cards until the next
 // data/settings render, including their loaded images and expanded stats.
 let mountedCounts=null;
 function syncFilter(){
   for(const [key,btn] of Object.entries(buttons)){
     btn.classList.toggle("active",key===filter);
     if(btn.getAttribute("aria-pressed")!==String(key===filter))btn.setAttribute("aria-pressed",String(key===filter));
   }
   upcoming.classList.toggle("today-collapsed",filter==="live");
   for(const group of interleaved)if(group.hidden!==(filter==="live"))group.hidden=filter==="live";

 }
 // Let a filter tap and the following swipe finish before background
 // reconciliation. Bound the wait so sustained scrolling cannot starve scores.
 let quietUntil=0,queuedPaint=0;
 // Keep scrolling free of DOM and animation changes.
 function interacting(){quietUntil=performance.now()+240}
 nav.addEventListener("click",interacting,true);
 feed.addEventListener("touchstart",interacting,{passive:true});
 window.addEventListener("scroll",interacting,{passive:true});
 function backgroundRender(){
   if(queuedPaint)return;
   const deadline=performance.now()+750;
   function flush(){
     const wait=Math.min(deadline,quietUntil)-performance.now();
     if(wait>0){queuedPaint=setTimeout(flush,Math.ceil(wait));return}
     queuedPaint=0;
     render();
   }
   flush();
 }
 const buttons={};
 for(const [key,label] of Object.entries({all:"All",live:"Live",favorites:"Favorites",results:"Results"})){
   const btn=document.createElement("button");
   btn.type="button";btn.dataset.todayFilter=key;
   btn.innerHTML=label+" <span></span>";
   btn.onclick=()=>{
     // Ignore fractional offsets at the top of the feed.
     const resetScroll=scrollY>12;
     if(filter!==key){
       filter=key;
       if(mountedCounts&&(key==="all"||key==="live")){syncFilter();showNote(mountedCounts[key])}
       else render();
     }
     if(resetScroll)window.scrollTo(0,0);
   };
   buttons[key]=btn;nav.append(btn);
 }
 function context(id){
   if(!contexts.has(id))contexts.set(id,ggCardContext(id,{
     get games(){return rows.get(id)||[]},
     get radioVisible(){return showRadioBroadcasts},
     broadcastFilter:"all"
   }));
   return contexts.get(id);
 }
 // Keep one day's card nodes, including detached Favorites and Results.
 const cards=new Map(),upcoming=document.createElement("div");
 upcoming.className="today-upcoming";
 let batch=0;
 const interleaved=[];
 function updateCard(group,id,g){
   // Settings changes invalidate the cache separately from scoreboard data.
   const signature=JSON.stringify(g);
   if(group.signature===signature)return;
   const html=id==="nfl"?renderGameCard(g):context(id).card(g);
   if(group.original!==html){
     const before=group.original && group.isConnected && ggScoreMotion.snapshot(group);
     if(!patchLiveFields(group,html)){
       const next=document.createElement("template");
       next.innerHTML=html;
       if(group.firstElementChild)ggMediaCard.restore(group,next.content);
       group.replaceChildren(next.content);
       const expanded=group.querySelector('.gg-leader-toggle[aria-expanded=true]');
       if(expanded)context(id).fillLeaders(expanded.closest(".gg-leaders"));
     }
     group.original=html;
     if(before)ggScoreMotion.replay(group,before);
   }
   group.signature=signature;
 }
 // Patch text only when the rest of the generated card matches exactly.
 function patchLiveFields(group,html){
   if(!group.original||!group.classList.contains("today-active-game"))return false;
   const fields=/(<span [^>]*data-score-side="(?:away|home)"[^>]*>|<div class="game-clock-top"[^>]*>)[^<]*/g;
   if(group.original.replace(fields,"$1")!==html.replace(fields,"$1"))return false;
   const next=document.createElement("template");
   next.innerHTML=html;
   const selectors=['[data-score-side="away"]','[data-score-side="home"]','.game-clock-top'];
   for(const sel of selectors){
     const field=next.content.querySelector(sel);
     if(field)ggCardRefresh.text(group.querySelector(sel),field.textContent);
   }
   return true;
 }
 function render(){
   clearTimeout(queuedPaint);queuedPaint=0;
   const lists={all:[],live:[],favorites:[],results:[]};
   let favorites=[];
   try{favorites=JSON.parse(localStorage.getItem("gridironGuide.favoriteTeams.v1")||"[]")}catch{}
   for(const [id,games] of rows){
     for(const g of games){
       const item={id,g};
       if(["post","completed","final"].includes(g.status))lists.results.push(item);
       else if(ggDiscovery.remaining(g,id)){
         lists.all.push(item);
         if(["in","live"].includes(g.status))lists.live.push(item);
       }else continue;
       if(ggFavoriteEvent(id,g,favorites))lists.favorites.push(item);
     }
   }
   const counts=ggTodaySportCounts(lists.all);
   for(const button of leagues){
     const count=counts.get(button.dataset.ggLeague)||0;
     let pill=button.querySelector(".gg-sport-count");
     if(!pill){
       pill=document.createElement("span");
       pill.className="gg-sport-count has-events";
       button.append(pill);
     }
     const value=count?String(count):"";
     if(pill.textContent!==value)pill.textContent=value;
     pill.hidden=!count;
     pill.title="Remaining events for "+stamp.textContent;
   }
   syncFilter();
   for(const [key,btn] of Object.entries(buttons)){
     ggPaintCount(btn.firstElementChild,lists[key].length,false);
   }
   const shared=filter==="all"||filter==="live";
   const list=lists[shared?"all":filter].sort((a,b)=>Date.parse(a.g.dateTime)-Date.parse(b.g.dateTime)||a.id.localeCompare(b.id));
   const token=++batch;
   const wanted=new Set(list.map(({id,g})=>id+":"+g.id)),jobs=[],later=[];
   interleaved.length=0;
   for(const [key,group] of cards){
     if(!wanted.has(key)&&group.parentNode)group.remove();
   }
   let direct=0,pending=0;
   // Only group the trailing scheduled games. This preserves time order
   // even when a delayed start falls between two live games.
   let lastLive=list.length-1;
   if(shared)while(lastLive>=0&&!["in","live"].includes(list[lastLive].g.status))lastLive--;
   for(const [i,{id,g}] of list.entries()){
     const key=id+":"+g.id;
     let group=cards.get(key);
     if(!group){
       group=document.createElement("div");
       group.dataset.todayKey=key;group.dataset.sport=id;
       group.className=id==="nfl"?"combined-nfl":"combined-sport gg-soccer-mode gg-"+id+"-mode";
       cards.set(key,group);
     }
     const live=g.status==="in"||g.status==="live";
     group.classList.toggle("today-active-game",live);
     const trailing=i>lastLive;
     const parent=trailing?upcoming:feed;
     const index=trailing?pending++:direct++;
     const separate=shared&&!trailing&&!live;
     if(separate)interleaved.push(group);
     if(group.hidden!==(separate&&filter==="live"))group.hidden=separate&&filter==="live";
     if(parent.children[index]!==group)parent.insertBefore(group,parent.children[index]||null);
     (live?jobs:later).push({group,id,g});
   }
   if(pending){if(upcoming.parentNode!==feed)feed.append(upcoming)}
   else upcoming.remove();
   mountedCounts=shared?{all:lists.all.length,live:lists.live.length}:null;
   showNote(lists[filter].length);
   jobs.push(...later);
   let cursor=0;
   function paint(){
     if(token!==batch)return;
     // Yield between short batches. A newer render supersedes queued work.
     const start=performance.now();
     while(cursor<jobs.length){
       const {group,id,g}=jobs[cursor++];
       try{updateCard(group,id,g)}
       catch(error){console.error("Today card",id,error);failures.add(id)}
       if(cursor<jobs.length&&performance.now()-start>=4){
         requestAnimationFrame(paint);
         return;
       }
     }
     if(!busy&&feed.querySelector(".fantasy-block[open]"))hydrateFantasyBlocks(rows.get("nfl")||[]);
   }
   paint();
 }
 function showNote(index){
   const empty={all:"No upcoming or live events for this day.",live:"No live events right now.",favorites:"No favorite teams playing on this day. Choose teams in Settings.",results:"No completed events yet."};
   note.textContent=busy?(index?"":"Loading games…"):failures.size?"Couldn’t refresh "+[...failures].map(id=>({cfb:"NCAA",epl:"Premier League"}[id]||id.toUpperCase())).join(", ")+".":index?"":empty[filter];
   if(filter==="favorites"&&!index&&!busy){
     note.innerHTML=ggFavoritePrompt("");
   }
   note.hidden=!note.textContent;
 }
 feed.addEventListener("click",e=>{
   const group=e.target.closest(".combined-sport");
   if(!group)return;
   const media=e.target.closest(".media-expand");
   if(media){ggToggleMedia(media);return}
   const toggle=e.target.closest(".gg-leader-toggle");
   if(!toggle)return;
   const el=toggle.closest(".gg-leaders"),body=el.querySelector(".gg-leader-body");
   const ctx=context(group.dataset.sport),open=body.hidden;
   body.hidden=!open;toggle.setAttribute("aria-expanded",String(open));
   if(open){ctx.leaderOpen.add(el.dataset.leaderId);ctx.fillLeaders(el)}
   else ctx.leaderOpen.delete(el.dataset.leaderId);
 });
 async function schedule(id,d,request){
   if(id==="f1"){
     if(typeof ggF1Fetch==="function")return ggF1Fetch(d);
     return f1WeekendsFor(ggDiscovery.monday(d)).filter(([start])=>start<=d&&Date.parse(d)-Date.parse(start)<=172800000)
       .map(([start,place])=>({dateTime:start+"T12:00:00",date:start,id:"f1:"+start,raceName:place+" Grand Prix",session:"Race weekend",venue:place,status:"calendar",sessions:[]}));
   }
   if(ggEventSport(id))return ggTodayEvents(id,d,request,rows.get(id)||[]);
   if(id==="nfl"){
     const url=GG_LEAGUES.nfl.scoreboard+"?dates="+d.replaceAll("-","");
     const raw=await ggScoreboardRequest(url,request);
     if(!Array.isArray(raw.events))throw Error("Invalid NFL schedule");
     return normalizeEspn(raw,new Set()).filter(g=>date(g.dateTime)===d);
   }
   const games=await ggSoccerFetch(id,d,request);
   if(id==="nba")ggNbaMergeOfficial(games,await ggNbaOfficialGames(request));
   if(id==="nhl")ggNhlMergeOfficial(games,await ggNhlOfficialGames(request));
   return games;
 }
 let pendingNfl=null;
 function nflRows(){
   if(!rows.has("nfl")){
     const season=allGames.filter(g=>date(g.dateTime)===day);
     const cache=(ggDiscovery.cachedRows("nfl",ggDiscovery.week())||[]).filter(g=>date(g.dateTime)===day);
     const saved=eventSnapshot("nfl",day);
     const known=ggTodayNflMerge(saved,ggTodayNflMerge(season,cache));
     pendingNfl=known;
     // Kickoff only determines whether to wait for verification, never a result.
     rows.set("nfl",known.filter(g=>navigator.onLine===false||isFinalGame(g)||Date.parse(g.dateTime)>Date.now()));
   }
   if(feed.childElementCount)backgroundRender();
   else render();
 }
 // Keep one week of day-specific results apart from tournament-wide caches.
 function eventSnapshot(id,d,games){
   const key="gridironGuide.today.results.v1."+id;
   try{
     const saved=JSON.parse(localStorage.getItem(key)||"{}");
     if(!games)return Array.isArray(saved[d])?saved[d]:[];
     const finished=games.filter(g=>g.status==="post");
     if(!finished.length)return;
     for(const old of Object.keys(saved))if(old<date(new Date()))delete saved[old];
     saved[d]=finished;
     const data=JSON.stringify(saved);
     if(localStorage.getItem(key)!==data)localStorage.setItem(key,data);
   }catch{}
   return [];
 }
 // Cache successful feeds independently so a slow or failed sport
 // doesn't force another fetch for every other league on a return trip.
 const dayFeeds=new Map();
 function activeFeed(id,games,now){
   return games.some(g=>{
     if(["in","live"].includes(g.status))return true;
     if(!ggDiscovery.remaining(g,id,now))return false;
     const untilStart=Date.parse(g.dateTime)-now;
     return untilStart<=60000&&untilStart>=-6*3600000;
   });
 }
 async function load(fresh=false,tick=false){
   // A suspended request may still be pending when iOS resumes. Give the
   // new batch its own deduplication map and ignore older generations.
   const request=fresh?createScheduleRequest():ggScheduleRequest;
   const token=++generation,d=syncDays(),ids=leagues.map(b=>b.dataset.ggLeague);
   const sameDay=day===d;
   for(const key of dayFeeds.keys())if(key<calendarStart)dayFeeds.delete(key);
   if(!dayFeeds.has(d))dayFeeds.set(d,new Map());
   const cached=dayFeeds.get(d);
   if(!sameDay){
     mountedCounts=null;pendingNfl=null;rows.clear();cards.clear();
     feed.replaceChildren();upcoming.replaceChildren();
     for(const [id,entry] of cached)rows.set(id,entry.games);
   }
   if(!fresh){
     const now=Date.now();
     for(let i=ids.length-1;i>=0;i--){
       const entry=cached.get(ids[i]);
       if(!entry)continue;
       const active=activeFeed(ids[i],entry.games,now);
       // Poll active feeds on each tick, even if the last fetch took a few seconds.
       if(active&&tick)continue;
       if(now-entry.saved<(active?60000:15*60000))ids.splice(i,1);
     }
     if(sameDay&&!ids.length)return;
   }
   day=d;busy=ids.length>0;failures.clear();
   if(!sameDay&&!cached.size)for(const btn of Object.values(buttons))ggPaintCount(btn.firstElementChild,null,true);
   nav.setAttribute("aria-label","Games for "+stamp.textContent);
   for(const id of ids){
     if(id==="nfl"||rows.has(id))continue;
     if(id==="mma"||id==="tennis"){
       const saved=eventSnapshot(id,d);
       if(saved.length)rows.set(id,saved);
       if(id==="tennis")continue;
     }
     const cache=ggDiscovery.cachedRows(id,ggDiscovery.week());
     if(!rows.has(id)&&cache?.length)rows.set(id,cache.filter(g=>date(g.dateTime)===day));
   }
   if(!sameDay||!rows.has("nfl"))nflRows();
   if(!busy)return;
   // Show the first available sports without waiting for a slow feed.
   let paint=0;
   async function worker(){
     while(ids.length&&token===generation){
       const id=ids.shift();
       try{
         let games=await schedule(id,d,request);
         if(token!==generation)continue;
         if(id==="nfl"){
           games=ggTodayNflMerge(games,rows.get(id)||[]);
           pendingNfl=null;
           eventSnapshot(id,d,games);
           const updates=new Map(games.map(g=>[String(g.id),g]));
           allGames=allGames.filter(g=>!updates.has(String(g.id))).concat(games).sort(sortByDate);
           ensureSeasonalStreamingRights();
           buildScheduleWeeks();
           window.dispatchEvent(new Event("gg-discovery-update"));
         }
         if(id==="mma"||id==="tennis")eventSnapshot(id,d,games);
         rows.set(id,games);
         cached.set(id,{games,saved:Date.now()});
         if(!paint)paint=setTimeout(()=>{
           paint=0;
           if(token===generation&&busy)backgroundRender();
         },150);
       }catch(error){
         if(token!==generation)continue;
         failures.add(id);
         if(id==="nfl"&&pendingNfl){
           rows.set(id,pendingNfl);
           pendingNfl=null;
         }
       }
     }
   }
   await Promise.all(Array.from({length:4},worker));
   clearTimeout(paint);
   if(token===generation){
     busy=false;
     if(!failures.size)window.ggScheduleUpdated();
     backgroundRender();
   }
 }
 window.addEventListener("gg-today-nfl",()=>{
   for(const group of cards.values())if(group.dataset.sport==="nfl")group.signature=null;
   nflRows();
 });
 let lastResume=-Infinity;
 function resume(){
   if(document.hidden){lastResume=-Infinity;return}
   const now=performance.now();
   // WebKit can deliver visibility and native activation together.
   if(now-lastResume<1000&&calendarStart===date(new Date()))return;
   lastResume=now;
   load(true);
 }
 window.addEventListener("pageshow",event=>{if(event.persisted)resume()});
 const refresh=()=>{if(!document.hidden&&(calendarStart!==date(new Date())||(!busy&&navigator.onLine!==false)))load(false,true)};
 $("refreshBtn").setAttribute("aria-label","Refresh games");
 $("refreshBtn").addEventListener("click",e=>{e.stopImmediatePropagation();
   const button=e.currentTarget;
   if(button.disabled)return;
   button.disabled=true;button.setAttribute("aria-busy","true");
   load(true).finally(()=>{button.disabled=false;button.removeAttribute("aria-busy")})},true);
 document.addEventListener("visibilitychange",resume);
 window.addEventListener("online",resume);
 window.addEventListener("gridironGuideNativeResume",resume);
 new MutationObserver(()=>{if($("settingsOverlay").getAttribute("aria-hidden")==="true"){
   for(const group of cards.values())group.signature=null;
   render();
 }})
   .observe($("settingsOverlay"),{attributes:true,attributeFilter:["aria-hidden"]});
 setInterval(refresh,60000);
 load();
})();

// Pull invokes the same action as the toolbar. Never capture normal scrolling,
// multi-touch, open menus, or gestures that start partway down the list.
(()=>{
 const button=document.getElementById("refreshBtn");
 if(!button)return;
 const hint=document.createElement("div");
 hint.id="ggPullHint";
 hint.hidden=true;
 hint.setAttribute("role","status");
 hint.innerHTML='<svg viewBox="0 0 32 32" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><circle cx="16" cy="16" r="11" opacity=".18"/><circle class="pull-arc" cx="16" cy="16" r="11" pathLength="100" stroke-dasharray="100" transform="rotate(-90 16 16)"/><path d="M13 1.8L17 5l-4 3.2" stroke-linejoin="round"/></svg><span></span>';
 const arc=hint.querySelector(".pull-arc"),status=hint.querySelector("span");
 document.body.append(hint);
 // At the document origin, overscroll containment keeps the pull local
 // without a blocking touchmove listener on every card.
 const passivePull=!!window.ggToday&&CSS.supports("overscroll-behavior-y","none");
 const threshold=76;
 let start=null,armed=false,refreshing=false;
 const manual=document.getElementById("settingsRefresh");
 if(manual){
   const sync=()=>{
     const busy=button.getAttribute("aria-busy")==="true";
     manual.disabled=button.disabled||busy;
     manual.setAttribute("aria-busy",String(busy));
     manual.querySelector("span").textContent=busy?"Refreshing…":"Refresh schedule";
   };
   new MutationObserver(sync).observe(button,{attributes:true,attributeFilter:["disabled","aria-busy"]});
   sync();
   manual.addEventListener("click",()=>{
     if(refreshing||button.disabled||button.getAttribute("aria-busy")==="true")return;
     button.click();
   });
 }
 function refresh(){
   refreshing=true;
   hint.hidden=false;
   hint.className="refreshing";
   hint.style.transform="translate(-50%,12px)";
   arc.setAttribute("stroke-dashoffset","25");
   status.textContent="Refreshing";
   const began=performance.now();
   // All league handlers expose the lifetime of the request on the toolbar.
   const observer=new MutationObserver(finish);
   function finish(){
     if(button.getAttribute("aria-busy")==="true")return;
     observer.disconnect();
     setTimeout(()=>{
       refreshing=false;hint.hidden=true;hint.className="";status.textContent="";
     },Math.max(0,450-(performance.now()-began)));
   }
   button.click();
   if(button.getAttribute("aria-busy")==="true")observer.observe(button,{attributes:true,attributeFilter:["aria-busy"]});
   else finish();
 }
 function reset(){
   start=null;armed=false;
   if(!refreshing&&!hint.hidden){hint.hidden=true;hint.className="";status.textContent=""}
 }
 // The first card can snap a few pixels past the document origin.
 function atListTop(){
   if(scrollY<=1)return true;
   if(window.ggToday)return scrollY<=12;
   if(scrollY>48)return false;
   const edge=parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop)
     ||document.querySelector(".preview-filters")?.getBoundingClientRect().bottom+3;
   for(const card of document.querySelectorAll("#schedule .game-card, #schedule .results-final-card")){
     const rect=card.getBoundingClientRect();
     if(rect.height)return rect.top>=edge-2;
   }
   return false;
 }
 function move(e){
   if(!start)return;
   if(e.touches.length!==1||scrollY>start.limit||(!passivePull&&!e.cancelable))return reset();
   const t=e.touches[0],dy=t.clientY-start.y,dx=Math.abs(t.clientX-start.x);
   if(dy<0||dx>Math.max(7,dy))return reset();
   if(dy<4){armed=false;hint.hidden=true;return}
   if(!passivePull)e.preventDefault();
   if(hint.hidden)hint.style.top=(document.querySelector(".app-header")?.getBoundingClientRect().bottom||60)+"px";
   armed=dy>=threshold;
   hint.hidden=false;
   const progress=Math.min(1,dy/threshold);
   hint.classList.toggle("armed",armed);
   const label=armed?"Release to refresh":"Pull to refresh";
   if(status.textContent!==label)status.textContent=label;
   arc.setAttribute("stroke-dashoffset",String(80*progress-92));
   hint.style.setProperty("--turn",Math.round(360*progress-90)+"deg");
   hint.style.transform="translate(-50%,"+Math.min(24,dy*.32-10)+"px) scale("+(.72+.28*progress)+")";
 }
 document.addEventListener("touchstart",e=>{
   reset();
   if(refreshing||e.touches.length!==1||!atListTop()||button.disabled||button.getAttribute("aria-busy")==="true"||
      (e.target!==document.body&&e.target!==document.documentElement&&!e.target.closest("#schedule,main,.app-header,.combined-note"))||
      e.target.closest("input,select,textarea,.results-nav-menu,.media-panel,.settings-scroll-body")||
      document.querySelector('#settingsOverlay[aria-hidden="false"],.results-nav-menu:not([hidden]),.media-control.expanded'))return;
   const t=e.touches[0];
   start={x:t.clientX,y:t.clientY,limit:Math.max(0,scrollY)+1};
 },{passive:true});
 document.addEventListener("touchmove",move,{passive:passivePull});
 document.addEventListener("touchend",e=>{
   const run=armed&&!e.touches.length&&scrollY<=start.limit;
   reset();
   if(run){if(!passivePull&&e.cancelable)e.preventDefault();refresh()}
 },{passive:passivePull});
 document.addEventListener("touchcancel",reset,{passive:true});
 document.addEventListener("visibilitychange",reset);
})();
