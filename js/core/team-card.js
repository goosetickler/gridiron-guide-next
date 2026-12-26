/* Shared team scoreboard markup. Sport adapters retain their own labels and score policies. */
// Find the narrowest two-line layout without reading the DOM on each render.
function ggTeamNameWidth(name){
  const words=name.toUpperCase().split(/\s+/).map(word=>Array.from(word).reduce(
    (sum,ch)=>sum+("MW".includes(ch)?.98:"I".includes(ch)?.36:"JLT".includes(ch)?.62:.77),0));
  const total=words.reduce((sum,width)=>sum+width+.32,-.32);
  let best=total,left=0;
  for(const width of words.slice(0,-1)){
    left+=width;
    best=Math.min(best,Math.max(left,total-left-.32));
    left+=.32;
  }
  return best+.32;
}
window.ggTeamCard=Object.freeze({
  // Stable per matchup so score refreshes don't reshuffle the pulse timing.
  liveTiming(game){
    const key = [game.id, game.awayAbbr, game.homeAbbr].join(":");
    let seed = 2166136261;
    for (const ch of key) seed = Math.imul(seed ^ ch.charCodeAt(0), 16777619);
    const period = 1400 + (seed >>> 16) % 201;
    return `--live-period:${period}ms;--live-offset:-${(seed & 65535) % period}ms`;
  },
  kickoff(label){
    // Only emphasize a scheduled clock time. Leave TBD and date ranges intact.
    return label.replace(/^([A-Z]{3}) (\d{1,2}:\d{2}[^<]*)$/, '<span class="kickoff-time"><span>$1</span> $2</span>');
  },
  label(name){const width=ggTeamNameWidth(String(name??""));const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));return '<span class="team-name"><span class="team-name-fit" style="--gg-name-width:'+Math.max(1,width)+'">'+esc(name)+'</span></span>'},row({side,result="",label,stack,possession="",teamSide=false}){const home=side==="home";label='<div class="team-identity">'+label+stack.record+'</div>';return '<div class="team-row'+(home?' home':'')+(result?' '+result:'')+'"'+(teamSide?' data-team-side="'+(home?'home':'away')+'"':'')+'>'+(home?label:stack.icon)+possession+(home?stack.icon:label)+'</div>'},stack(logo,record=""){return {icon:'<div class="team-stack">'+logo+'</div>',record}},scoreboard(away,home,live=false){return '<div class="center-score">'+away+'<span class="vs">'+(live?'–':'@')+'</span>'+home+'</div>'},score({side,value,result="",key=null}){const esc=v=>String(v??"").replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));return '<span class="team-score '+esc(result)+'" data-score-side="'+esc(side)+'"'+(key===null?'':' data-gg-score-key="'+esc(key)+'"')+'>'+esc(value)+'</span>'}});
/* Shared media disclosure markup; preserve sport-specific icon geometry and launch handlers. */
window.ggMediaCard=Object.freeze({setExpanded(control,open){control.classList.toggle("expanded",open);control.querySelector(".media-expand")?.setAttribute("aria-expanded",String(open))},restore(previous,next){for(const control of previous.querySelectorAll(".media-control.expanded")){const type=control.classList.contains("watch")?"watch":"listen";const target=next.querySelector(".media-control."+type);const row=target?.closest(".media-actions");const panel=row?.querySelector('.media-panel[data-panel="'+type+'"]')||row?.querySelector(".media-panel:not([data-panel])");if(panel&&target.querySelector(".media-expand")){panel.hidden=false;this.setExpanded(target,true)}}},expand({label,icon,handler=""}){return '<button class="media-expand" type="button" aria-label="'+label+'" aria-expanded="false"'+(handler?' onclick="'+handler+'"':'')+'>'+icon+'</button>'},panel({content,type=""}){return '<div class="media-panel"'+(type?' data-panel="'+type+'"':'')+' hidden>'+content+'</div>'}});

/* Shared card refresh primitives. Adapters own structural-change decisions and sport-specific fields. */
window.ggCardRefresh=Object.freeze({text(node,value){if(!node)return;const next=String(value??"");if(node.textContent!==next)node.textContent=next},replace(previous,next){ggMediaCard.restore(previous,next);previous.replaceWith(next);return next},patchScores(previous,next){const scores=new Map([...previous.querySelectorAll("[data-gg-score-key]")].map(node=>[node.dataset.ggScoreKey,node]));for(const node of next.querySelectorAll("[data-gg-score-key]"))this.text(scores.get(node.dataset.ggScoreKey),node.textContent);const clock=next.querySelector(".game-clock-top");if(clock)this.text(previous.querySelector(".game-clock-top"),clock.textContent)}});

function ggFootballTeamRow(shortName, logoHtml, recordHtml, side, result, possessionHtml = "") {
      const labelHtml = ggTeamCard.label(shortName);
      const stackHtml = ggTeamCard.stack(logoHtml,recordHtml);
      return ggTeamCard.row({side,result,label:labelHtml,stack:stackHtml,possession:possessionHtml,teamSide:true});
}
