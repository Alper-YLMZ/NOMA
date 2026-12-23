function runChecks(){
  const db=Registry.blank();
  const valid={name:"Exemple",category:"Essai",reference:"B-205",quantity:0,threshold:1};
  const rejects=fn=>{try{fn()}catch{return}throw Error("Une entrée invalide a été acceptée.")};
  Services.save(db,valid,true);
  rejects(()=>Services.save(db,{...valid,reference:"b-205"},true));
  for(const quantity of [-1,0.5,"",null])rejects(()=>Registry.item({...valid,quantity},true));
  const row=db.items[0];
  if(!Services.low(row))throw Error("Alerte manquante.");
  Services.save(db,{...valid,quantity:1},true,row.id);
  if(Services.low(row))throw Error("Borne de seuil incorrecte.");
  Services.schedule(db,{itemId:row.id,title:"Contrôle",due:"2000-12-01"});
  if(!Services.overdue(db).length)throw Error("Retard non détecté.");
  Services.complete(db,{taskId:db.tasks[0].id,note:"Contrôle effectué",minutes:"25",day:UI.isoDay()});
  Services.archive(db,row.id);
  if(Registry.validate(db).entries.length!==1)throw Error("Historique perdu.");
  rejects(()=>Registry.validate({...db,tasks:[]}));
  rejects(()=>Registry.validate({...db,items:[]}));
  console.log("Contrôles réussis : saisies, seuils, historique, archivage et liens.");
  return true;
}
