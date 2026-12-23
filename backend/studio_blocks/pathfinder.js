"use strict";

function mount(project,main){
 const {el,button,icon,modal}=UI;
 const maps=project.stages.map(Board.generate);
 const keys={ArrowUp:"up",ArrowDown:"down",ArrowRight:"right",ArrowLeft:"left",z:"up",s:"down",q:"left",d:"right",w:"up",a:"left"};
 let index=0,baseScore=0,state=Board.fresh(maps[0]);
 const board=el("div",{id:"board",role:"img",tabindex:0});
 const badge=el("span",{id:"level"});
 const name=el("h2",{id:"stage"});
 const score=el("strong",{id:"score"}),budget=el("strong",{id:"budget"}),collect=el("strong",{id:"count"});
 const feedback=el("div",{id:"result",role:"status","aria-live":"polite"});
 const reset=button("Recommencer",()=>start(index),"quiet","restart");
 const intro=UI.header(project.meta,button("Règles du jeu",showHelp,"quiet"));
 const meters=el("div",{class:"meters"},[["Score",score],["À collecter",collect],["Pas restants",budget]].map(([label,value])=>
   el("div",{},el("span",{},label),value)));
 function showHelp(){
   const instructions=el("section",{},el("p",{},"Utilisez les flèches du clavier ou les boutons directionnels. Les murs et les bords bloquent le déplacement sans coûter de pas."),
     el("p",{},"Chaque déplacement coûte un pas. Récupérez les objets lumineux (+100 points chacun), puis atteignez la sortie. Chaque pas restant rapporte 10 points."),
     el("p",{},"Appuyez sur R pour recommencer le niveau. Les niveaux précédents restent acquis."),
     button("Jouer",()=>dialog.close(),"primary"));
   const dialog=modal("Comment jouer",instructions);
 }
 function start(n,restartAll=false){
   if(restartAll)baseScore=0;
   index=n;
   state=Board.fresh(maps[n],baseScore);
   render();
   board.focus({preventScroll:true});
 }
 function play(dir){
   if(Board.move(state,dir))render();
 }
 function draw(){
   const {map,player,pending}=state;
   const tiles=Array.from({length:map.width*map.height},(_,i)=>{
      const type=i===player?"player":map.blocks.has(i)?"wall":pending.has(i)?"beacon":i===map.exit?"exit":"empty";
      return el("span",{class:"cell "+type+(type==="exit"&&!pending.size?" ready":""),"data-kind":type,"data-cell":i});
   });
   board.style.setProperty("--columns",map.width);
   board.dataset.width=map.width;
   board.dataset.height=map.height;
   board.replaceChildren(...tiles);
   board.setAttribute("aria-label","Grille de "+map.width+" par "+map.height+". Joueur colonne "+(1+player%map.width)+
     ", ligne "+(1+Math.floor(player/map.width))+". Objets restants "+pending.size+".");
 }
 function render(){
    badge.textContent="Niveau "+(index+1)+" / "+maps.length;
    name.textContent=project.stages[index].name;
    score.textContent=state.score;
    budget.textContent=state.left;
    budget.classList.toggle("urgent",state.left<5);
    collect.textContent=state.pending.size;
    draw();
    const final=index===maps.length-1;
    feedback.dataset.phase=state.phase;
    if(state.phase==="won"){
       feedback.replaceChildren(el("h3",{},final?"Victoire !":"Niveau réussi !"),
         el("p",{},final?"Parcours terminé · "+state.score+" points":"Tous les objets ont été récupérés."),
         button(final?"Rejouer":"Niveau suivant",()=>{
            if(final)start(0,true);
            else{baseScore=state.score;start(index+1)}
         },"primary","next"));
    }else if(state.phase==="lost"){
       feedback.replaceChildren(el("h3",{},"Partie perdue"),el("p",{},"Il ne reste aucun pas. Essayez un autre chemin."),
         button("Réessayer",()=>start(index),"primary","restart"));
    }else{
       feedback.replaceChildren(el("p",{},state.pending.size?"Collectez les signaux dorés pour déverrouiller la sortie.":"Sortie ouverte ! Rejoignez le portail vert."));
    }
 }
 const pad=el("div",{class:"pad",role:"group","aria-label":"Déplacements"});
 for(const [key,text] of [["up","Haut"],["left","Gauche"],["down","Bas"],["right","Droite"]]){
    const b=button("",()=>play(key),"direction "+key);
    b.append(icon("next",24));b.setAttribute("aria-label",text);b.dataset.direction=key;
    pad.append(b);
 }
 const legend=el("div",{class:"legend"},[["player","Joueur"],["beacon",project.collectible],["exit",project.destination],["wall","Obstacle"]].map(
   ([type,text])=>el("span",{},el("i",{class:type,"aria-hidden":"true"}),text)));
 main.append(el("section",{class:"playfield"},board,legend),
    el("section",{class:"console flow"},intro,el("div",{class:"stage"},badge,name),meters,feedback,pad,reset));
 document.addEventListener("keydown",event=>{
   if(event.ctrlKey||event.metaKey||event.altKey||document.querySelector("dialog[open]"))return;
   if(event.key.toLowerCase()==="r"){start(index);return}
   const direction=keys[event.key];
   if(direction){event.preventDefault();if(!event.repeat)play(direction)}
 });
 let touch=null;
 board.addEventListener("pointerdown",e=>{touch=[e.clientX,e.clientY];board.setPointerCapture(e.pointerId)});
 board.addEventListener("pointercancel",()=>{touch=null});
 board.addEventListener("pointerup",e=>{
    if(!touch)return;
    const dx=e.clientX-touch[0],dy=e.clientY-touch[1];touch=null;
    if(Math.max(Math.abs(dx),Math.abs(dy))>=20)play(Math.abs(dx)>Math.abs(dy)?(dx>0?"right":"left"):(dy>0?"down":"up"));
 });
 render();
}
