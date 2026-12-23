/* Adapter for the isolated Studio player. The browser uses the same boards and rules. */
if(typeof document==="undefined"){
 const levels=project.stages.map(Board.generate);
 let active=0,base=0,state;
 function reset(){
   if(state?.phase==="won"){
     active++;
     base=state.score;
     if(active===levels.length){active=0;base=0}
   }
   state=Board.fresh(levels[active],base);
 }
 globalThis.studioGame=keys=>{
   if(!state||keys.includes("start"))reset();
   else if(keys.length)Board.move(state,keys[0]);
   const {map,player,left,pending,phase,score}=state;
   const {width,height}=map;
   const cells=[];
   function tile(i,color){cells.push([i%width,Math.floor(i/width),color])}
   for(const pos of map.blocks)tile(pos,4);
   for(const pos of pending)tile(pos,3);
   if(player!==map.exit)tile(map.exit,pending.size?2:1);
   tile(player,5);
   const more=phase==="won"&&active<levels.length-1;
   let message;
   if(phase==="won")message=more?"Niveau réussi ! Entrée pour continuer.":"Victoire ! Entrée pour rejouer.";
   else if(phase==="lost")message="Partie perdue. Entrée pour réessayer.";
   else message="Niveau "+(active+1)+"/"+levels.length+" · "+left+" pas · "+(pending.size?
      "Rejoignez les "+pending.size+" signaux dorés.":"Rejoignez la sortie verte.");
   return {cells,width,height,score,message,next:more};
 };
}
