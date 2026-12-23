function runChecks(config){
 for(const id of config.models){
    const inputs=Object.fromEntries(Equations.models[id].fields.map(([name,,,v])=>[name,v]));
    const out=Equations.calculate(id,inputs);
    if(out.plots.some(p=>p[3].length<20))throw Error("Courbe incomplète.");
    for(const bad of ["","0","-3","1e9999","NaN","x"]){
       let rejected=false;
       try{Equations.calculate(id,{...inputs,[Object.keys(inputs)[0]]:bad})}catch{rejected=true}
       if(!rejected)throw Error("Valeur non physique acceptée.");
    }
 }
 console.log("Contrôles des courbes et des données d’entrée réussis.");
 return true;
}
