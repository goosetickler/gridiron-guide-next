(()=>{
 const mobile=matchMedia("(max-width:740px)");
 const bar=document.createElement("nav");
 bar.id="ggUtilities";
 bar.setAttribute("aria-label","App controls");
 const controls=["ggInbox","ggHome","settingsBtn"].map(id=>{
   const button=document.getElementById(id);
   const slot=document.createComment(id);
   button.before(slot);
   return {button,slot};
 });
 function sync(){
   if(mobile.matches){
     document.getElementById("mobileDock").append(bar);
     for(const {button} of controls)bar.append(button);
   }else{
     for(const {button,slot} of controls)slot.after(button);
     bar.remove();
   }
 }
 mobile.addEventListener("change",sync);
 sync();
})();
