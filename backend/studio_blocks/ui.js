/* DOM primitives for offline applications. Text content never becomes markup. */
const UI = (() => {
  const paths = {
    plus: "M5 12h14M12 5v14", close: "M6 6l12 12M6 18 18 6", check: "m4 12 5 5L20 6",
    back:"M20 12H4m7-7-7 7 7 7", next: "M4 12h16m-7-7 7 7-7 7",
    diagonal:"M6 18 18 6H7m11 0v11", down:"M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5",
    up:"M12 16V4m-5 5 5-5 5 5M4 15v5h16v-5", search:"M16 16l5 5M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z",
    box:"m3 7 9-5 9 5v10l-9 5-9-5Zm0 0 9 5 9-5M12 12v10M7 5l9 5",
    chart:"M4 19V9m8 10V4m8 15v-6", time:"M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 6v6l4 2",
    edit:"M14 5l5 5M4 20l5-1L21 7 17 3 5 15Z", trash:"M4 6h16M9 6V3h6v3m-9 0 1 15h10l1-15M10 10v7m4-7v7",
    restart:"M4 8a9 9 0 1 1 0 8M4 3v5h5", history:"M4 4v5h5M4 9a9 9 0 1 1 0 6M12 7v5l-3 2",
    calendar:"M4 5h16v15H4zM8 3v4m8-4v4M4 10h16",
  };
  function icon(key, size = 18) {
    const svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    const path = document.createElementNS(svg.namespaceURI, "path");
    path.setAttribute("d", paths[key] || paths.next);
    svg.append(path);
    Object.entries({width:size,height:size,viewBox:"0 0 24 24",stroke:"currentColor",fill:"none",
      "stroke-width":1.8,"stroke-linecap":"round","stroke-linejoin":"round","aria-hidden":true})
      .forEach(([name, value]) => svg.setAttribute(name, value));
    return svg;
  }
  function el(tag, attrs, ...items) {
    const node = document.createElement(tag);
    for(const [key,val] of Object.entries(attrs || {})) {
      if(val == null || val === false) continue;
      if(key.startsWith("on") && typeof val === "function") node.addEventListener(key.slice(2), val);
      else node.setAttribute(key, val === true ? "" : String(val));
    }
    node.append(...items.flat(Infinity).filter(x=>x!=null && x!==false));
    return node;
  }
  const button = (label, action, style="", symbol) => el("button",{type:"button",class:style,onclick:action},symbol?icon(symbol):null,label);
  const control = (label,field,tip=null) => el("label",{class:"field"},el("span",{},label),field,tip?el("small",{},tip):null);
  function input(name,opts={}) {
    return el("input",{name,autocomplete:"off",...opts});
  }
  function select(name, options) {
    return el("select",{name},options.map(o=>Array.isArray(o)?el("option",{value:o[0]},o[1]):el("option",{value:o},o)));
  }
  function modal(title,body,wide=false) {
    const header = el("h2",{id:"dialog-"+Math.random().toString(36).slice(2)},title);
    const close = el("button",{type:"button",class:"quiet round","aria-label":"Fermer",onclick:()=>dialog.close()},icon("close"));
    const dialog = el("dialog",{"aria-labelledby":header.id,class:wide?"wide":""},el("div",{class:"spread"},header,close),body);
    dialog.addEventListener("close",()=>dialog.remove(),{once:true});
    document.body.append(dialog);
    dialog.showModal();
    (body.querySelector("input:not([readonly]),textarea,select") || close).focus();
    return dialog;
  }
  function confirmAction(title,text,label,action) {
    const body = el("div",{},el("p",{},text),el("div",{class:"actions end"},
      button("Annuler",()=>dialog.close()),button(label,()=>{action();dialog.close()},"danger")));
    const dialog=modal(title,body);
  }
  const normalize = s => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase().trim();
  const number = (value,digits=2) => value.toLocaleString("fr-FR",{maximumFractionDigits:digits});
  function stats(list) {
    return el("div",{class:"stats"},list.map(([name,value,caption,symbol])=>el("section",{class:"stat"},
      el("div",{class:"spread"},el("span",{},name),symbol?icon(symbol):null),el("strong",{},value),el("small",{},caption))));
  }
  function table(head,rows,label) {
    return el("div",{class:"table-wrap",tabindex:0,role:"region","aria-label":label},el("table",{},
      el("thead",{},el("tr",{},head.map(c=>el("th",{scope:"col"},c)))),
      el("tbody",{},rows.map(cols=>el("tr",{},cols.map(cell=>el("td",{},cell)))))));
  }
  function setNotice(target,text,error=false) {
    target.textContent = text;
    target.hidden = !text;
    target.classList.toggle("error",error);
  }
  function download(name,text,type) {
    const url=URL.createObjectURL(new Blob([text],{type:type+";charset=utf-8"}));
    const a=el("a",{href:url,download:name});
    document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),4000);
  }
  function isoDay(date=new Date()) {
    return [String(date.getFullYear()).padStart(4,"0"),String(date.getMonth()+1).padStart(2,"0"),String(date.getDate()).padStart(2,"0")].join("-");
  }
  function validDay(value) {
    if(typeof value!=="string"||!/^\d{4}-\d\d-\d\d$/.test(value) || value.startsWith("0000"))return false;
    const d=new Date(value+"T12:00:00Z");
    return Number.isFinite(d.getTime()) && d.toISOString().slice(0,10)===value;
  }
  const dateLabel = day=>validDay(day)?day.split("-").reverse().join("/"):"—";
  function tabs(labels,onchange) {
    const nav=el("nav",{class:"views","aria-label":"Sections"});
    const buttons=labels.map((s,index)=>button(s,()=>selectTab(index)));
    function selectTab(i){
      buttons.forEach((b,j)=>b.setAttribute("aria-current",i===j?"page":"false"));
      onchange(i);
    }
    buttons[0].setAttribute("aria-current","page");
    nav.append(...buttons);
    return {nav,select:selectTab};
  }
  function header(meta,actions=null) {
    const brand=el("div",{class:"brand"},el("span",{class:"monogram","aria-hidden":"true"},meta.name.charAt(0)),meta.name);
    document.querySelector("header").replaceChildren(brand,actions||el("span",{class:"local-dot"},"En local"));
    document.title=meta.name;
    return el("div",{class:"intro"},el("h1",{},meta.title),el("p",{},meta.description));
  }
  return {el,icon,button,control,input,select,modal,confirmAction,normalize,number,stats,table,setNotice,
          download,isoDay,validDay,dateLabel,tabs,header};
})();
