/* Dimensional conversions occur once, on input. Formula results are never evaluated as code. */
const Equations=(()=>{
  const sample=(end,f)=>Array.from({length:101},(_,i)=>{
    const x=end*i/100;return [x,f(x)];
  });
  const models={
    "middle-load":{
      name:"Flexion",title:"Poutre sur deux appuis",
      assumptions:"Poutre droite et homogène, appuis simples, section constante, charge ponctuelle au milieu. Domaine élastique, petites déformations, poids propre négligé.",
      fields:[["P","Charge au centre","N",750],["L","Portée","m",3],
        ["E","Module de Young","GPa",210],["I","Moment quadratique","m⁴",0.000003]],
      compute({P,L,E,I}){
        const rigidity=E*1e9*I;
        const deflection=P*L**3/(48*rigidity)*1000;
        const flexion=x=>{
          const a=Math.min(x,L-x);
          return 1000*P*a*(3*L**2-4*a**2)/(48*rigidity);
        };
        return {
          results:[["Appui gauche",P/2,"N","R(A) = P / 2"],["Appui droit",P/2,"N","R(B) = P / 2"],
            ["Moment maximal",P*L/4,"N·m","M = P · L / 4"],["Flèche au milieu",deflection,"mm","δ = P · L³ / (48 · E · I)"]],
          explanation:"Par symétrie, chaque réaction équilibre la moitié de la charge. Le moment et la flèche sont maximaux au centre. E est converti en Pa (× 10⁹), puis la flèche en mm (× 1 000).",
          plots:[["Déformée", "Position (m)", "Flèche (mm)",sample(L,flexion),true],
                 ["Moment fléchissant","Position (m)","Moment (N·m)",sample(L,x=>P*Math.min(x,L-x)/2)]],
        };
      }
    },
    axial:{
      name:"Traction",title:"Contrainte axiale",
      assumptions:"Effort centré de traction, section uniforme. Le calcul donne la contrainte moyenne, hors concentrations locales.",
      fields:[["F","Effort axial","N",1500],["A","Aire de section","mm²",25]],
      compute({F,A}){
        return {
          results:[["Contrainte moyenne",F/A,"MPa","σ = F / A"],["En pascals",F/(A*1e-6),"Pa","1 MPa = 10⁶ Pa"]],
          explanation:"Une aire de 1 mm² correspond à 10⁻⁶ m². Le quotient d’une force en N par une aire en mm² s’exprime directement en MPa.",
          plots:[["Effort et contrainte","Force (N)","Contrainte (MPa)",sample(F,x=>x/A)]],
        };
      }
    },
    projectile:{
      name:"Trajectoire",title:"Tir parabolique",
      assumptions:"Lancement et arrivée au même niveau, accélération de la pesanteur constante, résistance de l’air négligée.",
      fields:[["v","Vitesse initiale","m/s",18],["angle","Angle avec l’horizontale","°",35],["g","Pesanteur","m/s²",9.81]],
      compute({v,angle,g}){
        if(angle>=90)throw Error("L’angle doit être strictement compris entre 0° et 90°.");
        const radians=angle*Math.PI/180;
        const vx=v*Math.cos(radians), vy=v*Math.sin(radians);
        const range=2*vx*vy/g;
        return {
          results:[["Portée",range,"m","R = v² · sin(2θ) / g"],
                   ["Hauteur maximale",vy**2/(2*g),"m","H = v² · sin²(θ) / (2g)"],
                   ["Durée du vol",2*vy/g,"s","T = 2v · sin(θ) / g"]],
          explanation:"L’angle passe des degrés aux radians (× π / 180). La vitesse horizontale reste constante. Au sommet, la vitesse verticale est nulle.",
          plots:[["Trajectoire","Distance (m)","Hauteur (m)",sample(range,x=>Math.max(0,vy*x/vx-g*(x/vx)**2/2))]],
        };
      }
    },
  };
  function relation(key,name,title,fields,result,expression,unit,equation,assumptions){
    models[key]={name,title,fields,assumptions,compute(values){
      const [x,y]=fields.map(field=>values[field[0]]);
      return {results:[[result,expression(x,y),unit,equation]],explanation:assumptions,
           plots:[[title,fields[0][1]+" ("+fields[0][2]+")",result+" ("+unit+")",sample(x,t=>expression(t,y))]]};
    }};
  }
  relation("ohm","Loi d’Ohm","Tension aux bornes d’une résistance",[["I","Intensité","A",0.02],["R","Résistance","Ω",330]],
            "Tension",(i,r)=>i*r,"V","U = R · I","Résistance ohmique constante, courant continu.");
  relation("power","Puissance","Puissance électrique",[["I","Intensité","A",2],["U","Tension","V",12]],
            "Puissance",(i,u)=>i*u,"W","P = U · I","Tension et courant continus.");
  relation("pressure","Pression","Pression moyenne",[["F","Force normale","N",30],["A","Surface","m²",0.3]],
            "Pression",(f,a)=>f/a,"Pa","p = F / A","Force normale uniformément répartie sur la surface.");
  relation("energy","Énergie","Énergie cinétique",[["v","Vitesse","m/s",8],["m","Masse","kg",2]],
            "Énergie",(v,m)=>0.5*m*v*v,"J","E = m · v² / 2","Translation en mécanique classique.");
  relation("speed","Vitesse","Vitesse moyenne",[["d","Distance","m",75],["t","Durée","s",5]],
            "Vitesse",(d,t)=>d/t,"m/s","v = d / t","La distance correspond au trajet entier pendant la durée indiquée.");
  relation("spring","Ressort","Loi de Hooke",[["x","Allongement","m",0.1],["k","Raideur","N/m",250]],
            "Force de rappel",(x,k)=>x*k,"N","|F| = k · x","Ressort linéaire en régime élastique, force en valeur absolue.");
  function calculate(id,raw){
    const model=models[id];
    if(!model)throw Error("Calcul inconnu.");
    const params={};
    for(const [name,title] of model.fields){
      const str=String(raw[name]??"").trim().replace(",",".");
      if(!str||!/^(\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(str)||
        !(Number(str)>0)||!Number.isFinite(Number(str)))throw Error(title+" · indiquez une valeur finie strictement positive.");
      params[name]=Number(str);
    }
    const result=model.compute(params);
    if(!result.results.every(r=>Number.isFinite(r[1])&&r[1]>0)||
       !result.plots.every(p=>p[3].every(([x,y])=>Number.isFinite(x)&&Number.isFinite(y))))
        throw Error("Ces valeurs dépassent les limites du calcul. Vérifiez les unités.");
    return result;
  }
  return {models,calculate};
})();
