// A stage can contain any number of byes, games or series. Adapters decide
// advancement and supply trusted markup for a participant and its seed.
function ggBracketMarkup(rounds, participant, escape){
  const tree=rounds.length>1;
  const count=Math.max(...rounds.map(r=>r.games.length));
  const columns=rounds.map(({title,games,reseed},i)=>{
    const next=rounds[i+1]?.games.length;
    const links=next?ggBracketLinks(games.length,next,reseed):"";
    return `
    <section class="gg-round">
      <h3>${escape(title)}</h3>
      <div class="gg-nodes">${links}
      ${games.map(({sides,label,live,winner})=>`
        <div class="gg-node"><div class="gg-match">
          <div>${sides.map(({id,placeholder,score})=>`
            <div class="gg-entry ${id&&winner===id?"won":""}">
              ${id?participant(id):`<span class="gg-slot" role="img" aria-label="${escape(placeholder||"To be determined")}">TBD</span>`}
              ${score!=null?`<strong>${escape(String(score))}</strong>`:""}
            </div>`).join("")}</div>
          ${label?`<small class="${live?"on-air":""}">${escape(label)}</small>`:""}
        </div></div>`).join("")}</div>
    </section>`;
  }).join("");
  if(!tree)return columns;
  const note=rounds.find(r=>r.note)?.note;
  return `<div class="gg-draw" tabindex="0" role="region" aria-label="Tournament bracket" style="--slots:${count}">${columns}</div>
    ${note?`<p>${escape(note)}</p>`:""}`;
}

// Shared spine for reseeded rounds. Fixed draws join adjacent winners in pairs.
function ggBracketLinks(from,to,reseed){
  const paths=[];
  for(let i=0;i<from;i++){
    const start=100*(i+.5)/from;
    const end=100*(Math.floor(i*to/from)+.5)/to;
    paths.push(`M0 ${start}H50V${end}H100`);
  }
  if(reseed)paths.push(`M50 ${50/from}V${100-50/from}`);
  return `<svg aria-hidden="true" class="gg-links" viewBox="0 0 100 100" preserveAspectRatio="none">
    <path d="${paths.join(" ")}" fill="none" stroke="currentColor" stroke-width="1.5" vector-effect="non-scaling-stroke"/></svg>`;
}
