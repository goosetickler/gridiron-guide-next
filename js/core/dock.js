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

function ggTrackIndicator(row){
 // Match the original 14% inset even when count badges change tab widths.
 function align(){
   const active=row.querySelector(":scope > button.active");
   if(!active || !active.offsetWidth){
     if(!row.offsetWidth)row.removeAttribute("data-indicator");
     return;
   }
   const rect=active.getBoundingClientRect();
   const x=rect.left-row.getBoundingClientRect().left+rect.width*.14;
   row.style.setProperty("--indicator-x",x+"px");
   row.style.setProperty("--indicator-width",rect.width*.72+"px");
   row.setAttribute("data-indicator","");
 }
 const resize=new ResizeObserver(align);
 resize.observe(row);
 for(const button of row.querySelectorAll(":scope > button"))resize.observe(button);
 const observer=new MutationObserver(align);
 observer.observe(row,{subtree:true,childList:true,attributes:true,attributeFilter:["class","hidden"]});
 align();
 return ()=>{resize.disconnect();observer.disconnect()};
}
ggTrackIndicator(document.querySelector("#mobileDock .preview-filters"));

// Calendar menus are rebuilt when switching leagues or refreshing counts.
(()=>{
 const months="January February March April May June July August September October November December".split(" ");
 function group(menu){
   let previous;
   for(const button of menu.querySelectorAll(":scope > button")){
     const month=months.find(name=>new RegExp("\\b"+name.slice(0,3),"i").test(button.textContent.split(/[–—]/)[0]));
     if(month && previous!==month && !button.previousElementSibling?.classList.contains("gg-month")){
       const heading=document.createElement("div");
       heading.className="gg-month";
       heading.textContent=month;
       button.before(heading);
     }
     previous=month;
   }
 }
 const observer=new MutationObserver(records=>{
   for(const record of records){
     if(record.target.matches("#previewWeekMenu,#todayDays") && [...record.addedNodes].some(n=>n.matches?.("button")))group(record.target);
   }
 });
 observer.observe(document.querySelector("#mobileDock"),{childList:true,subtree:true});
})();
