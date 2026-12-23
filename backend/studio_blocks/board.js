/* Deterministic levels. Each candidate is solved on (position, remaining pickups) before play. */
const Board=(()=>{
 const directions={up:[0,-1],down:[0,1],left:[-1,0],right:[1,0]};
 function next(map,pos,key){
   const [dx,dy]=directions[key]||[0,0],x=pos%map.width+dx,y=Math.floor(pos/map.width)+dy;
   if(x<0||x>=map.width||y<0||y>=map.height)return pos;
   const cell=x+map.width*y;
   return map.blocks.has(cell)?pos:cell;
 }
 function solve(map){
   const queue=[[map.start,0,""]],seen=new Set();
   const goal=(1<<map.items.length)-1;
   let head=0;
   while(head<queue.length){
     const [cell,mask,path]=queue[head++];
     if(mask===goal&&cell===map.exit)return [...path].map(c=>Object.keys(directions)[Number(c)]);
     Object.keys(directions).forEach((key,i)=>{
        const pos=next(map,cell,key);
        if(pos===cell||(pos===map.exit&&mask!==goal))return;
        const item=map.items.indexOf(pos),changed=item<0?mask:mask|(1<<item);
        const id=pos*32+changed;
        if(!seen.has(id)){seen.add(id);queue.push([pos,changed,path+i])}
     });
   }
   return null;
 }
 function generate(stage,index){
   const size={small:6,medium:7,large:8}[stage.size]||6;
   const width=Math.min(10,size+1),height=size;
   let generator=(Number(stage.seed)^(index+31)*0x9e3779b9)>>>0;
   function random(){generator=(Math.imul(generator,1664525)+1013904223)>>>0;return generator/4294967296}
   const start=(height-1)*width,exit=width-1;
   const count=width*height;
   for(let round=0;round<150;round++){
      const candidates=Array.from({length:count},(_,i)=>i).filter(i=>![start,start+1,start-width,exit,exit-1].includes(i));
      for(let j=candidates.length-1;j>0;j--){
         const n=Math.floor(random()*(j+1));
         [candidates[j],candidates[n]]=[candidates[n],candidates[j]];
      }
      const items=candidates.splice(0,Math.min(5,index+2));
      const blocks=new Set(candidates.slice(0,round===149?1:Math.floor(count*(.16+Math.min(index,4)*.025))));
      const base={width,height,start,exit,items,blocks};
      const route=solve(base);
      if(!route||round<50&&route.length<width+height+index)continue;
      const budget=route.length+Math.max(3,8-index*2);
      return {...base,budget};
   }
   throw Error("Aucun chemin jouable trouvé.");
 }
 function fresh(map,score=0){
   return {map,player:map.start,left:map.budget,pending:new Set(map.items),score,phase:"playing"};
 }
 function move(state,key){
   if(state.phase!=="playing"||!directions[key])return false;
   const pos=next(state.map,state.player,key);
   if(pos===state.player||pos===state.map.exit&&state.pending.size)return false;
   state.player=pos;
   state.left--;
   if(state.pending.delete(pos))state.score+=100;
   if(pos===state.map.exit){
      state.score+=10*state.left;
      state.phase="won";
   }else if(!state.left)state.phase="lost";
   return true;
 }
 return {generate,solve,fresh,move};
})();
