"use strict";

function mount(project,main){
 const {el,control,input,button,setNotice}=UI;
 const inputs=new Map();
 const fmt=value=>Math.abs(value)>1e6||Math.abs(value)>0&&Math.abs(value)<1e-4?
      value.toExponential(4).replace(".",","):UI.number(value,6);
 const content=el("section",{class:"workspace"});
 const values=el("div",{class:"flow outputs","aria-live":"polite"});
 const reset=button("Valeurs initiales",()=>{inputs.delete(key);show(key)},"quiet","restart");
 let key=project.models[0];
 function show(id){
   key=id;
   const model=Equations.models[id];
   const form=el("form",{class:"surface flow",novalidate:true},
     el("div",{class:"spread"},el("h2",{},model.title),reset));
   for(const [name,label,units,initial] of model.fields){
     const field=input(name,{required:true,type:"text",inputmode:"decimal",maxlength:32,value:inputs.get(id)?.[name]??initial});
     form.append(control(label+" ("+units+")",field));
   }
   const error=el("div",{role:"alert",class:"notice error"});
   const action=el("button",{type:"submit",class:"primary"},"Calculer",UI.icon("next"));
   form.append(error,action,el("details",{},el("summary",{},"Hypothèses du calcul"),el("p",{},model.assumptions)));
   content.replaceChildren(form,values);
   function calculate(){
     const params=Object.fromEntries(new FormData(form));
     inputs.set(id,params);
     values.replaceChildren();
     try{
       const result=Equations.calculate(id,params);
       const cards=el("div",{class:"metrics"},result.results.map(([name,value,unit,formula])=>
           el("section",{class:"stat"},el("span",{},name),el("strong",{},el("output",{"data-value":value},fmt(value)), " ",el("span",{},unit)),el("small",{},formula))));
       values.append(cards,el("p",{class:"explanation"},result.explanation),
         ...result.plots.map(([title,x,y,samples,invert])=>el("section",{class:"surface plot"},el("h3",{},title),plot(x,y,samples,invert))));
       setNotice(error,"");
     }catch(e){setNotice(error,e.message,true)}
   }
   form.addEventListener("input",calculate);
   form.addEventListener("submit",event=>{event.preventDefault();calculate()});
   calculate();
 }
 function plot(xLabel,yLabel,points,invert=false){
   const ns="http://www.w3.org/2000/svg";
   function svg(tag,attrs,label){
     const node=document.createElementNS(ns,tag);
     Object.entries(attrs).forEach(([name,value])=>node.setAttribute(name,value));
     if(label!=null)node.textContent=label;
     return node;
   }
   const maxX=points.at(-1)[0], maxY=Math.max(...points.map(p=>p[1]));
   if(!(maxX>0&&maxY>0))throw Error("La courbe est hors de l’échelle numérique.");
   const X=x=>85+470*x, Y=y=>37+146*(invert?y:1-y);
   const root=svg("svg",{viewBox:"0 0 590 232",role:"img","aria-label":yLabel+" selon "+xLabel+", maximum "+fmt(maxY)});
   const label=(x,y,text,anchor="middle")=>svg("text",{x,y,"text-anchor":anchor,fill:"currentColor","font-size":15},text);
   const tick=x=>Math.abs(x)>1e4||Math.abs(x)>0&&Math.abs(x)<.01?x.toExponential(1).replace(".",","):UI.number(x,3);
   root.append(label(4,17,yLabel,"start"),label(555,228,xLabel,"end"));
   for(let i=0;i<=4;i++){
     const x=X(i/4),y=Y(i/4);
     root.append(svg("line",{x1:85,y1:y,x2:555,y2:y,stroke:"var(--line)"}),
       svg("line",{x1:x,y1:37,x2:x,y2:183,stroke:"var(--line)"}),
       label(77,y+5,tick(maxY*(i/4)),"end"),label(x,205,tick(maxX*(i/4))));
   }
   const xy=points.map(([x,y])=>X(x/maxX).toFixed(3)+","+Y(y/maxY).toFixed(3)).join(" ");
   root.append(svg("polygon",{points:"85,"+Y(0)+" "+xy+" 555,"+Y(0),fill:"var(--primary)",opacity:.08}),
     svg("polyline",{points:xy,fill:"none",stroke:"var(--primary)","stroke-width":3,"stroke-linejoin":"round"}));
   const peak=points.find(p=>p[1]===maxY);
   root.append(svg("circle",{cx:X(peak[0]/maxX),cy:Y(1),r:5,fill:"var(--primary)"}));
   return root;
 }
 const views=UI.tabs(project.models.map(k=>Equations.models[k].name),i=>show(project.models[i]));
 main.append(UI.header(project.meta),views.nav,content,el("small",{},"Pour l’apprentissage · les modèles sont idéalisés. Vérifiez les hypothèses et les unités."));
 show(key);
}
