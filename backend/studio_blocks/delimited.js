"use strict";

function mount(project,main){
 const {el,header,control,button,input,select,number,table,stats,setNotice,download,dateLabel}=UI;
 const {fields}=project;
 let original=[],current=[],ticket=0,offset=0;
 const order = new Intl.Collator("fr",{numeric:true});
 const notice=el("p",{class:"notice",role:"status"});
 const file=input("file",{type:"file",accept:".csv,text/csv",id:"file","aria-label":"Fichier CSV"});
 file.hidden=true;
 const choose=button("Choisir un fichier CSV",()=>file.click(),"primary","up");
 const active=el("span",{id:"current",role:"status"},"Aucun fichier actif");
 const from=input("start",{type:"date"}),to=input("end",{type:"date"}),group=select("group",[["","Toutes"]]);
 const reset=button("Réinitialiser",()=>{from.value=to.value=group.value="";filter()},"quiet","restart");
 const exportButton=button("Exporter le CSV",()=>download("resultats.csv",Dataset.exportRows(current,fields),"text/csv"),"primary","down");
 const tools=el("section",{class:"surface toolbar"},control("Du",from),control("Au",to),
   control("Catégorie",group),reset,exportButton);
 const summary=el("div",{id:"summary","aria-live":"polite"});
 const chart=el("section",{class:"surface flow",id:"chart"});
 const list=el("section",{class:"surface flow",id:"results"});
 const content=el("div",{class:"flow",hidden:true},tools,summary,el("div",{class:"report"},chart,list));
 const upload=el("div",{class:"surface upload"},el("div",{},el("h2",{},"Importer un tableau"),
   el("p",{},"CSV UTF-8 · virgule ou point-virgule · 2 Mo maximum"),el("small",{},"Colonnes · "+fields.join(" / "))),
   el("div",{},file,choose,active));
 const warning=el("div",{role:"alert",class:"notice error",hidden:true});
 main.append(header(project.meta),upload,warning,notice,content);
 file.addEventListener("change",async()=>{
    const source=file.files[0];file.value="";
    if(!source)return;
    const run=++ticket;
    setNotice(notice,"Lecture du fichier…");
    setNotice(warning,"");
    try{
       if(source.size>2_000_000)throw Error("Fichier trop volumineux.");
       const rows=Dataset.read(await source.text(), fields);
       if(run!==ticket)return;
       const groups=[...new Set(rows.map(r=>r.group))].sort(order.compare);
       group.replaceChildren(el("option",{value:""},"Toutes"),...groups.map(g=>el("option",{value:g},g)));
       original=rows;
       from.value=to.value="";
       active.textContent="Fichier actif · "+source.name;
       content.hidden=false;
       filter();
       setNotice(notice,rows.length+" ligne(s) importée(s).");
    }catch(error){
       if(run!==ticket)return;
       setNotice(notice,"");
       setNotice(warning,"Import refusé. "+error.message+(original.length?"\nLe tableau précédent est conservé.":""),true);
    }
 });
 for(const field of [from,to,group])field.addEventListener("change",filter);
 function filter(){
   const invalid=from.value&&to.value&&to.value<from.value;
   setNotice(notice,invalid?"Choisissez une date de fin postérieure ou égale à la date de début.":"",!!invalid);
   current=invalid?[]:Dataset.filter(original,from.value,to.value,group.value);
   const report=Dataset.summarize(current);
   exportButton.disabled=!report.count;
   summary.replaceChildren(stats([
     ["Lignes",number(report.count),"Sur "+number(original.length)+" importées","box"],
     ["Somme",number(report.sum/100),"Total de la sélection","chart"],
     ["Moyenne",report.average==null?"—":number(report.average/100),"Par ligne","chart"],
   ]));
   chart.replaceChildren(el("h2",{},"Par catégorie"));
   const series=[...report.groups].sort((a,b)=>b[1]-a[1]);
   const magnitude=series.reduce((n,x)=>Math.max(n,Math.abs(x[1])),1);
   if(!series.length)chart.append(el("p",{},"Aucune valeur à tracer."));
   for(const [name,value] of series.slice(0,40)){
     const bar=el("div",{class:value<0?"negative bar":"bar"});
     bar.style.width=Math.abs(value)*100/magnitude+"%";
     chart.append(el("div",{class:"series"},el("div",{class:"spread"},el("span",{},name),el("strong",{},number(value/100))),
       el("div",{class:"track","aria-hidden":"true"},bar)));
   }
   if(series.length>40)chart.append(el("small",{},"Les 40 catégories principales sont affichées."));
   offset=0;
   render();
 }
 function render(){
    list.replaceChildren(el("h2",{},"Détail des lignes"));
    if(!current.length){list.append(el("p",{class:"empty"},"Aucun résultat pour cette sélection."));return}
    const rows=current.slice(offset,offset+30).map(r=>[dateLabel(r.date),r.group,r.label,number(r.amount/100)]);
    list.append(table(fields,rows,"Résultats filtrés"));
    if(current.length>30){
      const prev=button("Précédent",()=>{offset-=30;render()});
      const next=button("Suivant",()=>{offset+=30;render()});
      prev.disabled=offset===0;next.disabled=offset+30>=current.length;
      list.append(el("div",{class:"spread"},prev,el("span",{},(offset+1)+"–"+(offset+rows.length)+" / "+current.length),next));
    }
 }
}
