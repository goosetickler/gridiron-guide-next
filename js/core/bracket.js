// A stage can contain any number of byes, games or series. Adapters decide
// advancement and supply trusted markup for a participant and its seed.
function ggBracketMarkup(rounds, participant, escape){
  return rounds.map(({title,note,games})=>`
    <section class="gg-round">
      <h3>${escape(title)}</h3>
      ${note?`<p>${escape(note)}</p>`:""}
      ${games.map(({sides,label,live,winner})=>`
        <div class="gg-match">
          <div>${sides.map(({id,placeholder,score})=>`
            <div class="gg-entry ${id&&winner===id?"won":""}">
              ${id?participant(id):`<span class="gg-slot">${escape(placeholder||"TBD")}</span>`}
              ${score!=null?`<strong>${escape(String(score))}</strong>`:""}
            </div>`).join("")}</div>
          ${label?`<small class="${live?"on-air":""}">${escape(label)}</small>`:""}
        </div>`).join("")}
    </section>`).join("");
}
