// One shell owns the pickers, settings and schedule. Only the active sport
// subscribes to UI events and starts timers for its view.
function ggSportScope(){
  const controller=new AbortController();
  const {signal}=controller;
  function onExit(cleanup){signal.addEventListener("abort",cleanup,{once:true})}
  return {
    signal,onExit,
    dispose:()=>controller.abort(),
    listen(target,type,handler,options){
      const opts=typeof options==="boolean"?{capture:options}:options;
      target.addEventListener(type,handler,{...opts,signal});
    },
    every(handler,delay){
      const timer=setInterval(handler,delay);
      onExit(()=>clearInterval(timer));
    }
  };
}

function ggStartNavigation(mountToday){
  const $=id=>document.getElementById(id);
  const menu=$("previewSportMenu"),trigger=$("previewSport");
  const filters=document.querySelector("#mobileDock .preview-filters");
  const tabs=[...filters.children];
  const choices=[...menu.querySelectorAll("[data-gg-league]")];
  const initial=window.ggToday?"today":window.ggSelectedLeague;
  let scope,current;
  function mount(id,filter,first=false){
    scope?.dispose();
    scope=ggSportScope();
    current=id;
    window.ggToday=id==="today";
    window.ggSelectedLeague=window.ggToday?"nfl":id;
    const nfl=id==="nfl";
    ggSelectTimestamp(id);
    if(!first){
      clearScoreRefresh();
      $("schedule").replaceChildren();
      $("inlineWeekPicker").hidden=true;
      $("toast").classList.remove("show");
      $("previewWeekMenu").replaceChildren();
      $("previewWeekMenu").hidden=true;
      $("previewWeek").setAttribute("aria-expanded","false");
      $("previewWeek").hidden=false;
      $("previewWeekLabel").textContent="Dates";
      $("refreshBtn").disabled=false;
      $("refreshBtn").removeAttribute("aria-busy");
      $("f1-source-credit").hidden=true;
      document.body.classList.remove("combined-mode","gg-soccer-mode","gg-nba-mode","gg-f1-mode");
      if(filters.classList.contains("gg-f1-filters")){
        filters.classList.remove("gg-f1-filters");
        filters.replaceChildren(...tabs);
      }
      ggFilterLoading(false);
      window.scrollTo({top:0,behavior:"instant"});
    }
    const favorite=document.querySelector(".gg-add-favorites");
    if(favorite)favorite.dataset.pickFavorites=window.ggToday?"":id;
    trigger.removeAttribute("aria-label");
    for(const item of choices)item.classList.toggle("active",item.dataset.ggLeague===id);
    menu.querySelector("[data-combined]").classList.toggle("active",window.ggToday);
    if(!nfl){
      const all=tabs[0];
      all.firstChild.textContent="All ";
      all.classList.remove("gg-picker");
      for(const attr of ["aria-haspopup","aria-label","aria-expanded"])all.removeAttribute(attr);
    }
    if(window.ggToday){
      mountToday(scope,filter);
    }else if(nfl){
      trigger.firstElementChild.textContent="NFL";
      if(!first)ggEnterNFL(filter);
    }else{
      ggMountLeague(scope,filter);
    }
    if(!first){
      window.dispatchEvent(new Event("gg-discovery-update"));
      window.dispatchEvent(new Event("gg-sport-change"));
    }
  }

  window.ggRefreshLeague=()=>scope?.refresh?.();
  window.ggSwitchSport=(id,filter=ggActiveFilter(),home=false,back=false)=>{
    if(id!=="today"&&!choices.some(item=>item.dataset.ggLeague===id))return;
    menu.hidden=true;
    trigger.setAttribute("aria-expanded","false");
    if(id===current){
      if(home||id==="today"){
        scope.home?.();
        window.scrollTo({top:0,behavior:"instant"});
      }
      return;
    }
    if(!back){
      const url=new URL(location.href);
      url.searchParams.delete("switch");
      url.searchParams.delete("filter");
      url.searchParams.delete("ggOpen");
      url.searchParams.set("league",id);
      history.pushState({ggSport:id},"",url);
    }
    mount(id,filter);
  };
  window.addEventListener("popstate",event=>{
    const id=event.state?.ggSport||initial;
    ggSwitchSport(id,ggActiveFilter(),false,true);
  });
  mount(initial,ggInitialFilter,true);
}
