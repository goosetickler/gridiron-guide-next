(()=>{
 const dock=document.getElementById("mobileDock"), mobile=matchMedia("(max-width:740px)");
 window.ggDockTop=()=>mobile.matches?dock.getBoundingClientRect().top:innerHeight;
 for(const [id,label] of [["ggInbox","Inbox"],["settingsBtn","Settings"]]){
   const span=document.createElement("span");
   span.textContent=label;
   document.getElementById(id).append(span);
   const sync=()=>span.hidden=!mobile.matches;
   mobile.addEventListener("change",sync);
   sync();
 }
})();
