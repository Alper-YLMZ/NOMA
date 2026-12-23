"use strict";

function mount(project,main){
 const {el,icon,button,input,control,modal}=UI;
 const {meta,features,works}=project;
 const inquiry=features.includes("inquiry");
 const header=document.querySelector("header");
 header.id="accueil";
 const link=(name,id,cls="")=>el("a",{href:"#"+id,class:cls},name);
 const brand=link(meta.name,"accueil","wordmark");
 brand.prepend(el("i",{"aria-hidden":true}));
 const nav=el("nav",{"aria-label":"Navigation principale"},link("Accueil","accueil"),link("Réalisations","realisations"));
 if(inquiry)nav.append(link("Contact","contact"));
 header.append(brand,nav);
 const cta=link("Découvrir les pièces","realisations","action primary");
 cta.append(icon("next"));
 const hero=works.find(w=>w.scene==="table"||w.scene==="desk")||works[0];
 const visual=el("figure",{},Interior(hero,0,true),el("figcaption",{},hero.title,el("span",{},hero.material)));
 const welcome=el("section",{class:"welcome","aria-labelledby":"headline"},el("div",{class:"copy"},
     el("span",{class:"overline"},meta.title),el("h1",{id:"headline"},project.motto),el("p",{},project.intro),cta),visual);
 const gallery=el("div",{class:"works"});
 const filters=el("div",{class:"filters",role:"group","aria-label":"Filtrer les réalisations"});
 const count=el("span",{class:"overline",role:"status"});
 const portfolio=el("section",{id:"realisations",tabindex:-1,"aria-labelledby":"collection"},
   el("div",{class:"spread"},el("h2",{id:"collection"},project.label),count),filters,gallery);
 main.append(welcome,portfolio);

 function showDetails(work,index){
    const sheet=el("section",{},Interior(work,index),el("p",{class:"overline"},work.category+" · "+work.material),el("p",{},work.description));
    const dialog=modal(work.title,sheet,true);
    if(inquiry)sheet.append(button("Parler de cette pièce",()=>{
       dialog.close();
       if(!message.value.trim())message.value="Je souhaite en savoir plus sur « "+work.title+" ». ";
       message.dispatchEvent(new Event("input",{bubbles:true}));
       location.hash="contact";
       visitor.focus();
    },"primary","next"));
 }
 const cards=works.map((work,index)=>{
    const card=el("button",{type:"button",class:"piece","data-category":work.category,onclick:()=>showDetails(work,index)},
      el("span",{class:"image"},Interior(work,index)),
      el("span",{class:"spread"},el("span",{class:"piece-title"},work.title),icon("diagonal",20)),
      el("span",{class:"muted"},work.category+" · "+work.material));
    gallery.append(card);
    return card;
 });
 const categories=[null,...new Set(works.map(work=>work.category))];
 const choices=categories.map((category,i)=>{
     const option=button(category||"Toutes",()=>filter(i),"quiet");
     filters.append(option);
     return option;
 });
 function filter(i){
    choices.forEach((b,j)=>b.setAttribute("aria-pressed",String(i===j)));
    cards.forEach((card,j)=>{card.hidden=i!==0&&works[j].category!==categories[i]});
    const number=cards.filter(card=>!card.hidden).length;
    count.textContent=String(number).padStart(2,"0")+" pièce"+(number>1?"s":"");
 }
 filter(0);

 const visitor=input("nom",{required:true,minlength:2,maxlength:80,autocomplete:"name"});
 const email=input("email",{type:"email",required:true,maxlength:200,autocomplete:"email"});
 const message=el("textarea",{name:"message",rows:5,required:true,minlength:10,maxlength:1200});
 const feedback=el("div",{class:"notice",role:"status",tabindex:-1});
 if(inquiry){
   const form=el("form",{class:"flow"},el("div",{class:"split"},
       control("Votre nom",visitor),control("Adresse e-mail",email)),
       control("Votre projet",message,"10 caractères minimum"),
       el("div",{},el("button",{class:"primary",type:"submit"},"Valider ma demande",icon("next"))),feedback);
   for(const field of [visitor,email,message])field.addEventListener("input",()=>{
      feedback.textContent="";
      const value=field.value.trim();
      field.setCustomValidity(!value?"Veuillez compléter ce champ.":field.minLength>0&&value.length<field.minLength?"Ce texte est trop court.":"");
   });
   form.addEventListener("invalid",()=>{feedback.textContent=""},true);
   form.addEventListener("submit",event=>{
      event.preventDefault();
      if(!form.reportValidity())return;
      feedback.textContent="Merci, "+visitor.value.trim()+". Demande validée localement. Aucun message n’a été envoyé et vos coordonnées ne sont pas conservées.";
      form.reset();
      feedback.focus();
   });
   main.append(el("section",{id:"contact",class:"split",tabindex:-1,"aria-labelledby":"inquiry"},
       el("div",{class:"flow"},el("span",{class:"overline"},"Contact"),el("h2",{id:"inquiry"},"Parlons de votre projet"),
          el("p",{},"Cet atelier est fictif. Le formulaire vérifie votre demande sur cet appareil, sans transmission ni enregistrement.")),form));
 }
 document.body.append(el("footer",{class:"frame spread"},el("strong",{},meta.name),link("Haut de page","accueil")));
}
