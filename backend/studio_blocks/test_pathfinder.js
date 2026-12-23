function runChecks(project){
  for(const [i,level] of project.stages.entries()){
    const map=Board.generate(level,i);
    const route=Board.solve(map);
    if(!route||route.length>map.budget)throw Error("Pas de chemin gagnant au niveau "+(i+1));
    const game=Board.fresh(map);
    if(Board.move(game,"left")||game.left!==map.budget)throw Error("Bord du terrain non respecté.");
    for(const direction of route)Board.move(game,direction);
    if(game.phase!=="won"||game.pending.size)throw Error("Victoire inaccessible.");
    const losing=Board.fresh(map);
    for(let n=0;n<map.budget;n++)Board.move(losing,n%2?"left":"right");
    if(losing.phase!=="lost")throw Error("Le décompte ne s'arrête pas.");
  }
  console.log("Contrôles des chemins, bordures et fins de partie réussis.");
  return true;
}
