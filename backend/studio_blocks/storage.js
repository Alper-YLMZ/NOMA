"use strict";

// Serialize and validate in memory. Publish only after the browser confirms setItem.
function registryStore(key) {
  let last = null;
  let state = Registry.blank();
  let blocked = false;
  function load() {
    try {
      last=localStorage.getItem(key);
      state=last===null?Registry.blank():Registry.validate(JSON.parse(last));
    } catch {
      blocked=true;
      throw Error("Le registre local est illisible ou inaccessible. Les écritures sont bloquées pour préserver les données.");
    }
  }
  function replace(next) {
    if(blocked)throw Error("Le stockage local est indisponible.");
    const verified=Registry.validate(next);
    const serialized=JSON.stringify(verified);
    if(new Blob([serialized]).size>420000)throw Error("Cet espace local est plein. Exportez votre registre avant de continuer.");
    try{
      if(localStorage.getItem(key)!==last)throw Error();
      localStorage.setItem(key,serialized);
    }catch{
      throw Error("Enregistrement impossible. Vérifiez l’espace disponible et rechargez si un autre onglet est ouvert.");
    }
    last=serialized;
    state=verified;
  }
  return {load,replace,get data(){return state}, get blocked(){return blocked}};
}
