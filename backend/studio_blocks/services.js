"use strict";

const Services=(()=>{
  function record(db,message) {
    db.log.unshift({at:new Date().toISOString(),action:message});
    db.log.length=Math.min(500,db.log.length);
  }
  function asset(db,key,includeArchived=false){
    const item=db.items.find(i=>i.id===key);
    if(!item||item.archived&&!includeArchived)throw Error("Objet indisponible ou archivé.");
    return item;
  }
  function save(db,input,withLevels,key=null){
    const fields=Registry.item(input,withLevels);
    if(db.items.some(i=>i.reference===fields.reference&&i.id!==key))
      throw Error("Cette référence existe déjà.");
    if(key)Object.assign(asset(db,key),fields);
    else db.items.push({id:Registry.id(),...fields,archived:false});
    record(db,(key?"Modification · ":"Ajout · ")+fields.reference+" · "+fields.name);
  }
  function remove(db,key){
    const row=asset(db,key);
    if(db.tasks.some(t=>t.itemId===key))throw Error("Des tâches sont associées à cet élément. Archivez-le.");
    db.items=db.items.filter(x=>x.id!==key);
    record(db,"Suppression · "+row.reference);
  }
  function archive(db,key){
    const row=asset(db,key,true);
    row.archived=!row.archived;
    record(db,(row.archived?"Archivage · ":"Réactivation · ")+row.reference);
  }
  function schedule(db,input){
    const row=asset(db,input.itemId);
    if(!UI.validDay(input.due))throw Error("Échéance invalide.");
    const title=Registry.clean(input.title,"Tâche",180);
    db.tasks.push({id:Registry.id(),itemId:row.id,title,due:input.due,done:false});
    record(db,"Planification · "+row.reference+" · "+title);
  }
  function complete(db,input){
    const task=db.tasks.find(t=>t.id===input.taskId);
    if(!task||task.done)throw Error("Cette tâche n’est plus ouverte.");
    const row=asset(db,task.itemId);
    if(!UI.validDay(input.day)||input.day>UI.isoDay())throw Error("Indiquez une date d’intervention non future.");
    const minutes=Registry.integer(input.minutes,"Durée",1);
    const note=Registry.clean(input.note,"Compte rendu",500);
    db.entries.unshift({id:Registry.id(),taskId:task.id,itemId:task.itemId,day:input.day,minutes,note});
    task.done=true;
    record(db,"Intervention · "+row.reference+" · "+task.title+" · "+minutes+" min");
  }
  const low=row=>row.quantity<row.threshold;
  const open=db=>{
    const active=new Set(db.items.filter(x=>!x.archived).map(x=>x.id));
    return db.tasks.filter(t=>active.has(t.itemId)&&!t.done).sort((a,b)=>a.due.localeCompare(b.due));
  };
  const overdue=(db,today=UI.isoDay())=>open(db).filter(t=>t.due<today);
  const title=row=>row.reference+" · "+row.name;
  return {save,remove,archive,schedule,complete,asset,record,low,open,overdue,title};
})();
