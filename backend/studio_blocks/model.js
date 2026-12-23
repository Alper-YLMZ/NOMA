"use strict";

const Registry = (() => {
  const clean = (value, label, max=120) => {
    if(typeof value !== "string" || !value.trim() || value.length>max || /[\u0000-\u001f]/.test(value))
      throw Error(label+" · indiquez un texte de 1 à "+max+" caractères.");
    return value.trim();
  };
  const id = () => window.crypto.randomUUID?.() || Array.from(crypto.getRandomValues(new Uint32Array(4)),x=>x.toString(16)).join("-");
  function integer(raw,label,minimum=0){
    const value=typeof raw==="string" && /^\d+$/.test(raw.trim())?Number(raw):raw;
    if(!Number.isSafeInteger(value)||value<minimum||value>1_000_000_000)
      throw Error(label+" · un entier entre "+minimum+" et 1 000 000 000 est requis.");
    return value;
  }
  function blank(){return {version:1,items:[],tasks:[],entries:[],log:[]}}
  const code=value=>clean(value,"Référence",48).normalize("NFKC").toUpperCase();
  function item(input, withLevels){
    return {reference:code(input.reference),name:clean(input.name,"Nom"),
      category:clean(input.category,"Catégorie",56),
      quantity:withLevels?integer(input.quantity,"Quantité"):0,
      threshold:withLevels?integer(input.threshold,"Seuil"):0};
  }
  function validate(value){
    const fail=()=>{throw Error("Sauvegarde incompatible ou incohérente. Aucune modification effectuée.")};
    const obj=x=>x!==null&&typeof x==="object"&&!Array.isArray(x);
    if(!obj(value)||value.version!==1)fail();
    const seen=new Set(),refs=new Set(),assets=new Set(),tasks=new Map(),completed=new Set();
    function checkId(record){
       if(!obj(record)||typeof record.id!=="string"||!/^[a-z0-9-]{8,80}$/i.test(record.id)||seen.has(record.id))fail();
       seen.add(record.id);
    }
    const result=blank();
    for(const key of ["items","tasks","entries","log"]){
      if(!Array.isArray(value[key])||value[key].length>5000)fail();
    }
    for(const row of value.items){
      checkId(row);
      const fields=item(row,true);
      if(refs.has(fields.reference)||typeof row.archived!=="boolean"||
        !Number.isInteger(row.quantity)||!Number.isInteger(row.threshold))fail();
      refs.add(fields.reference);assets.add(row.id);
      result.items.push({id:row.id,...fields,archived:row.archived});
    }
    for(const row of value.tasks){
      checkId(row);
      if(!assets.has(row.itemId)||!UI.validDay(row.due)||typeof row.done!=="boolean")fail();
      tasks.set(row.id,row);
      result.tasks.push({id:row.id,itemId:row.itemId,title:clean(row.title,"Tâche",180),due:row.due,done:row.done});
    }
    for(const row of value.entries){
      checkId(row);
      const task=tasks.get(row.taskId);
      if(!task||!task.done||completed.has(row.taskId)||task.itemId!==row.itemId||
        !UI.validDay(row.day)||!Number.isInteger(row.minutes))fail();
      completed.add(row.taskId);
      result.entries.push({id:row.id,taskId:row.taskId,itemId:row.itemId,day:row.day,
        minutes:integer(row.minutes,"Durée",1),note:clean(row.note,"Intervention",500)});
    }
    if([...tasks.values()].some(t=>t.done!==completed.has(t.id)))fail();
    for(const row of value.log){
      if(!obj(row)||typeof row.at!=="string"||!Number.isFinite(Date.parse(row.at))||row.at.length>40)fail();
      result.log.push({at:row.at,action:clean(row.action,"Action",380)});
    }
    return result;
  }
  return {id,blank,clean,integer,item,validate};
})();
