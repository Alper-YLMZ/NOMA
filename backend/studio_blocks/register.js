"use strict";

function mount(project,main){
 const {el,button,modal,confirmAction,control,input,select,number,table,stats,normalize,isoDay,dateLabel,setNotice}=UI;
 const levels=project.features.includes("levels"),tracking=project.features.includes("tasks");
 const backups=project.features.includes("backup")||tracking;
 const store=registryStore("register:v1:"+project.meta.name);
 const pretty=s=>s[0].toUpperCase()+s.slice(1);
 const label=pretty(project.singular), collection=pretty(project.plural);
 const msg=el("p",{class:"notice",role:"status"});
 const report=el("div",{id:"stats","aria-live":"polite"});
 const panel=el("div",{id:"panel",class:"surface flow"});
 const rows=el("div",{id:"rows"});
 const actions=el("div",{class:"actions"});
 let page="items",demo=null;
 const source=()=>demo||store.data;
 const search=input("search",{type:"search",placeholder:"Rechercher…",maxlength:140});
 const category=select("category",[["","Toutes"]]);
 const low=input("low",{type:"checkbox"});
 const sort=select("sort",[["name","Nom"],["reference","Référence"],["category","Catégorie"],
    ...(levels?[["quantity","Quantité croissante"],["threshold","Seuil croissant"]]:[])]);
 const itemsTools=el("div",{class:"toolbar"});
 const tools=el("div",{class:"toolbar"},control("Recherche",search),itemsTools);
 const matches=(...parts)=>normalize(parts.join(" ")).includes(normalize(search.value));
 const tell=(text,bad=false)=>setNotice(msg,text,bad);
 const empty=(text,tip="")=>el("div",{class:"empty"},el("strong",{},text),tip?el("span",{},tip):null);
 const state=(text,warning=false)=>el("span",{class:"pill"+(warning?" warn":"")},text);
 const activity=el("div",{class:"actions"});
 const viewNames=tracking?{items:collection,tasks:"Tâches",history:"Interventions",archive:"Archives",log:"Journal"}:{items:collection,log:"Journal"};
 const views=UI.tabs(Object.values(viewNames),i=>{
    page=Object.keys(viewNames)[i];search.value="";category.value="";low.checked=false;
    render();
 });
 function save(update,notice){
   const next=structuredClone(source());
   update(next);
   if(demo)demo=Registry.validate(next);
   else store.replace(next);
   tell(notice+(demo?" · Démonstration uniquement":""));
   render();
 }
 function tryAction(action){
    try{action()}catch(error){tell(error.message,true)}
 }
 function formDialog(title,fields,submit,handler){
   const error=el("p",{class:"notice error",role:"alert"});
   const form=el("form",{class:"flow"},fields,error,el("div",{class:"actions end"},
     button("Annuler",()=>dialog.close()),el("button",{type:"submit",class:"primary"},submit)));
   const dialog=modal(title,form);
   form.addEventListener("submit",e=>{
     e.preventDefault();
     try{handler(Object.fromEntries(new FormData(form)));dialog.close()}
     catch(ex){setNotice(error,ex.message,true)}
   });
 }
 function itemForm(row=null){
   const choices=[...new Set([...project.categories,...source().items.map(i=>i.category)])];
   const categoryList=el("datalist",{id:"categories"},choices.map(s=>el("option",{value:s})));
   const fields=[
     control("Référence",input("reference",{required:true,maxlength:48,value:row?.reference,placeholder:"Référence unique"})),
     control("Nom",input("name",{required:true,maxlength:120,value:row?.name})),
     control("Catégorie",input("category",{required:true,maxlength:56,list:"categories",value:row?.category})),categoryList
   ];
   if(levels)fields.push(el("div",{class:"grid"},
     control("Quantité",input("quantity",{required:true,type:"number",min:0,max:1000000000,step:1,value:row?.quantity??0})),
     control("Seuil",input("threshold",{required:true,type:"number",min:0,max:1000000000,step:1,value:row?.threshold??0}))),
     el("small",{},"L’alerte s’active uniquement si la quantité passe sous le seuil."));
   formDialog((row?"Modifier · ":"Ajouter · ")+label,fields,"Enregistrer",input=>{
     save(db=>Services.save(db,input,levels,row?.id),row?"Modifications enregistrées.":"Ajout enregistré.");
   });
 }
 function taskForm(itemId){
   const options=source().items.filter(i=>!i.archived).map(i=>[i.id,Services.title(i)]);
   if(!options.length)return tell("Ajoutez d’abord une fiche active.",true);
   const item=select("itemId",options);
   if(itemId)item.value=itemId;
   formDialog("Planifier une tâche",[
     control(label,item),
     control("Tâche",input("title",{required:true,maxlength:180})),
     control("Échéance",input("due",{type:"date",required:true,value:isoDay()}))
   ],"Planifier",input=>save(db=>Services.schedule(db,input),"Tâche planifiée."));
 }
 function entryForm(taskId){
   const db=source();
   const tasks=Services.open(db);
   if(!tasks.length)return tell("Aucune tâche ouverte à clôturer.",true);
   const choice=select("taskId",tasks.map(t=>[t.id,t.title+" · "+Services.asset(db,t.itemId).reference]));
   if(taskId)choice.value=taskId;
   formDialog("Enregistrer une intervention",[
     control("Tâche à clôturer",choice),
     control("Date de réalisation",input("day",{type:"date",required:true,value:isoDay(),max:isoDay()})),
     control("Durée en minutes",input("minutes",{required:true,type:"number",min:1,step:1})),
     control("Compte rendu",input("note",{required:true,maxlength:500})),
   ],"Clôturer la tâche",input=>save(db=>Services.complete(db,input),"Intervention enregistrée, tâche clôturée."));
 }
 function itemTable(db,archived=false){
   const list=db.items.filter(row=>row.archived===archived&&matches(row.reference,row.name,row.category)&&
     (archived||(!category.value||category.value===row.category)&&(!levels||!low.checked||Services.low(row))));
   const collator=new Intl.Collator("fr",{numeric:true,sensitivity:"base"});
   list.sort((a,b)=>collator.compare(a[sort.value],b[sort.value]));
   if(!list.length)return empty(archived?"Aucune archive":"Aucun résultat",
      db.items.length?"Modifiez les filtres ou la recherche.":"Ajoutez une première fiche pour commencer.");
   return table(["Référence",label,"Catégorie",...(levels?["Quantité","Seuil","État"]:[]),"Actions"],list.map(row=>{
     const buttons=el("div",{class:"actions"});
     if(!archived){
       buttons.append(button("Modifier",()=>itemForm(row),"quiet","edit"));
       if(tracking)buttons.append(button("Tâche",()=>taskForm(row.id),"quiet","plus"));
       else buttons.append(button("Supprimer",()=>confirmAction("Supprimer cette fiche ?",Services.title(row),
         "Supprimer",()=>tryAction(()=>save(next=>Services.remove(next,row.id),"Fiche supprimée."))),"quiet remove","trash"));
     }
     if(tracking)buttons.append(
       button(archived?"Réactiver":"Archiver",()=>{
          const run=()=>tryAction(()=>save(next=>Services.archive(next,row.id),archived?"Fiche réactivée.":"Fiche archivée. Son historique est conservé."));
          if(archived)run();
          else confirmAction("Archiver cette fiche ?",Services.title(row)+" · L’historique restera disponible.","Archiver",run);
       },"quiet"),
       button("Historique",()=>{views.select(2);search.value=row.reference;renderRows()},"quiet")
     );
     return [el("strong",{},row.reference),row.name,row.category,
        ...(levels?[number(row.quantity),number(row.threshold),Services.low(row)?state("Sous le seuil",true):state("Disponible")]:[]),
        buttons];
   }),collection);
 }
 function taskTable(db){
   const list=db.tasks.filter(t=>matches(t.title,Services.title(Services.asset(db,t.itemId,true))))
     .sort((a,b)=>Number(a.done)-Number(b.done)||a.due.localeCompare(b.due));
   return list.length?table(["Échéance",label,"Tâche","État","Action"],list.map(t=>{
     const row=Services.asset(db,t.itemId,true);
     const info=t.done?state("Clôturée"):row.archived?state("Archivée"):t.due<isoDay()?state("En retard",true):state("À venir");
     return [dateLabel(t.due),Services.title(row),t.title,info,
       !t.done&&!row.archived?button("Intervenir",()=>entryForm(t.id),"quiet","check"):"—"];
   }),"Tâches"):empty("Aucune tâche trouvée");
 }
 function historyTable(db){
    const assets=new Map(db.items.map(i=>[i.id,i]));
    const tasks=new Map(db.tasks.map(t=>[t.id,t]));
    const list=db.entries.filter(r=>matches(r.note,tasks.get(r.taskId).title,Services.title(assets.get(r.itemId))));
    return list.length?table(["Date",label,"Tâche","Durée","Compte rendu"],list.map(r=>[
      dateLabel(r.day),Services.title(assets.get(r.itemId)),tasks.get(r.taskId).title,number(r.minutes)+" min",r.note
    ]),"Historique des interventions"):empty("Aucune intervention trouvée");
 }
 function renderRows(){
   const data=source();
   if(page==="log"){
      const list=data.log.filter(e=>matches(e.action));
      rows.replaceChildren(list.length?table(["Horodatage","Action"],list.map(e=>[
        new Date(e.at).toLocaleString("fr-FR"),e.action
      ]),"Journal des actions"):empty("Le journal est vide"));
   }else if(page==="tasks")rows.replaceChildren(taskTable(data));
   else if(page==="history")rows.replaceChildren(historyTable(data));
   else rows.replaceChildren(itemTable(data,page==="archive"));
 }
 function render(){
    const db=source();
    const items=db.items.filter(x=>!x.archived);
    const values=[[collection,number(items.length),demo?"Démonstration":"Fiches actives","box"]];
    if(levels)values.push(["Unités",number(items.reduce((a,x)=>a+x.quantity,0)),"Quantité totale","chart"],
       ["Sous le seuil",number(items.filter(Services.low).length),"À réapprovisionner","time"]);
    if(tracking)values.push(["Tâches ouvertes",number(Services.open(db).length),"À programmer","calendar"],
       ["En retard",number(Services.overdue(db).length),"Échéance dépassée","time"],
       ["Interventions",number(db.entries.length),number(db.entries.reduce((a,r)=>a+r.minutes,0))+" minutes","history"]);
    report.replaceChildren(stats(values));
    const previous=category.value;
    category.replaceChildren(el("option",{value:""},"Toutes"),
       ...[...new Set(items.map(i=>i.category))].sort().map(v=>el("option",{value:v},v)));
    if([...category.options].some(o=>o.value===previous))category.value=previous;
    itemsTools.replaceChildren(control("Catégorie",category),control("Trier par",sort));
    if(levels)itemsTools.append(el("label",{class:"toggle"},low,"Sous le seuil"));
    itemsTools.hidden=page!=="items";
    activity.replaceChildren(button("Ajouter · "+label,()=>itemForm(),"primary","plus"));
    if(tracking)activity.append(button("Nouvelle tâche",()=>taskForm(),"","calendar"),button("Intervention",()=>entryForm(),"","check"));
    actions.replaceChildren();
    if(levels&&!tracking)actions.append(button(demo?"Quitter la démo":"Démonstration",()=>{
       if(demo){demo=null;tell("Retour à vos données.")}
       else{
          demo=Registry.blank();
          for(const row of project.samples)Services.save(demo,row,true);
          tell("Démonstration isolée · les modifications seront oubliées à la sortie.");
       }
       views.select(0);
    },"quiet"));
    if(backups){
       const file=input("backup",{hidden:true,type:"file",accept:".json,application/json"});
       file.addEventListener("change",async()=>{
           const f=file.files[0];file.value="";
           if(!f)return;
           try{
             if(f.size>800000)throw Error("Fichier trop volumineux.");
             const data=Registry.validate(JSON.parse(await f.text()));
             confirmAction("Restaurer la sauvegarde ?",data.items.length+" fiche(s) et "+data.entries.length+
                " intervention(s). Le registre actuel sera remplacé.","Restaurer",()=>tryAction(()=>{
                   Services.record(data,"Restauration · "+data.items.length+" fiche(s)");
                   if(demo)demo=data;else store.replace(data);
                   views.select(0);tell("Sauvegarde restaurée.");
                }));
           }catch{tell("Import refusé. Le fichier et ses relations doivent être valides. Le registre est inchangé.",true)}
       });
       actions.append(file,button("Importer",()=>file.click(),"quiet","up"),
          button("Exporter",()=>UI.download("registre.json",JSON.stringify(source(),null,2),"application/json"),"","down"));
    }
    demoBanner.hidden=!demo;
    renderRows();
 }
 const demoBanner=el("p",{class:"notice",hidden:true},"Mode démonstration · données séparées");
 const intro=UI.header(project.meta,actions);
 const heading=el("div",{class:"spread"},intro,activity);
 panel.append(views.nav,tools,rows);
 main.append(heading,demoBanner,msg,report,panel);
 search.addEventListener("input",renderRows);
 for(const field of [category,sort,low])field.addEventListener("change",renderRows);
 try{store.load();render()}catch(error){tell(error.message,true);panel.hidden=true}
}
