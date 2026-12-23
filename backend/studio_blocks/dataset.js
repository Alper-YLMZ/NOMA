/* Quoted fields and physical line numbers are handled together so multiline text remains intact. */
const Dataset=(()=>{
  function delimiter(first){
    let inside=false, comma=0, semicolon=0;
    for(const c of first){
      if(c==='"')inside=!inside;
      if(!inside&&c===",")comma++;
      if(!inside&&c===";")semicolon++;
    }
    return semicolon>comma?";":",";
  }
  function parse(text){
    if(typeof text!=="string"||text.length>2_000_000)throw Error("Fichier texte de 2 Mo maximum.");
    text=text.replace(/^\uFEFF/,"").replace(/\r\n?/g,"\n");
    if(text.includes("\0")||text.includes("\uFFFD"))throw Error("Encodage invalide. Exportez le fichier en UTF-8.");
    const sep=delimiter(text.split("\n",1)[0]), rows=[];
    let quoted=false, closed=false, cell="", cells=[], line=1, begin=1;
    const finishCell=()=>{cells.push(cell);cell="";closed=false;if(cells.length>40)throw Error("Ligne "+begin+" · trop de colonnes.")};
    const finishRow=()=>{
      finishCell();
      if(cells.length>1||cells[0].trim())rows.push({line:begin,cells});
      if(rows.length>10001)throw Error("La limite est de 10 000 lignes par import.");
      cells=[];begin=line+1;
    };
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){
        if(c==='"'&&text[i+1]==='"'){cell+='"';i++}
        else if(c==='"'){quoted=false;closed=true}
        else cell+=c;
      }else if(c===sep)finishCell();
      else if(c==="\n")finishRow();
      else if(c==='"'&&!closed&&!cell){quoted=true}
      else if(c==='"'||closed&&!/\s/.test(c))throw Error("Ligne "+line+" · guillemets mal placés.");
      else if(!closed)cell+=c;
      if(c==="\n")line++;
    }
    if(quoted)throw Error("Ligne "+begin+" · champ entre guillemets non terminé.");
    if(cells.length||cell||closed)finishRow();
    return rows;
  }
  const normalized=s=>UI.normalize(s).replace(/[ _-]/g,"");
  function parseAmount(raw){
    const value=raw.trim().replace(",",".");
    if(!/^[+-]?\d+(?:\.\d{1,2})?$/.test(value))return null;
    const [main,cents=""]=value.replace(/^[+-]/,"").split(".");
    const amount=Number(main)*100+Number(cents.padEnd(2,"0"));
    return Number.isSafeInteger(amount)&&amount<=9e11?(value.startsWith("-")?-amount:amount):null;
  }
  function read(text,fields){
    const [header,...lines]=parse(text);
    const names=(header?.cells||[]).map(normalized);
    const labels=["date","categorie","libelle","montant"];
    const positions=fields.map((key,i)=>names.findIndex(n=>n===normalized(key)||n===labels[i]));
    if(names.length!==4||new Set(positions).size!==4||positions.includes(-1))
      throw Error("Ligne "+(header?.line||1)+" · en-tête invalide. Colonnes attendues : "+fields.join(", ")+".");
    if(!lines.length)throw Error("Le fichier ne contient aucune ligne de données.");
    const issues=[], rows=[];
    for(const {line,cells} of lines){
      if(cells.length!==names.length){issues.push("Ligne "+line+" · nombre de colonnes incorrect.");continue}
      const [date,group,label,raw]=positions.map(i=>cells[i].trim());
      const amount=parseAmount(raw);
      const errors=[];
      if(!UI.validDay(date))errors.push("date impossible ou format différent de AAAA-MM-JJ");
      if(!group||group.length>120)errors.push("catégorie vide ou trop longue");
      if(!label||label.length>500)errors.push("libellé vide ou trop long");
      if(amount===null)errors.push("montant invalide");
      if(errors.length)issues.push("Ligne "+line+" · "+errors.join(", ")+".");
      else rows.push({date,group,label,amount});
    }
    if(issues.length)throw Error(issues.slice(0,30).join("\n")+(issues.length>30?"\nEt "+(issues.length-30)+" autres erreurs.":""));
    return rows;
  }
  const filter=(rows,start,end,category)=>rows.filter(row=>
    (!start||row.date>=start)&&(!end||row.date<=end)&&(!category||category===row.group));
  function summarize(rows){
    let sum=0;
    const groups=new Map();
    for(const row of rows){
      sum+=row.amount;
      groups.set(row.group,(groups.get(row.group)||0)+row.amount);
    }
    return {count:rows.length,sum,average:rows.length?sum/rows.length:null,groups};
  }
  function exportRows(rows,fields){
    const quote=s=>'"'+(/^[\s]*[=@+\-＝＠＋－]/.test(s)?"'":"")+s.replaceAll('"','""')+'"';
    return "\uFEFF"+[fields.map(quote).join(","),
      ...rows.map(r=>[quote(r.date),quote(r.group),quote(r.label),(r.amount/100).toFixed(2)].join(","))].join("\r\n")+"\r\n";
  }
  return {parse,read,filter,summarize,exportRows};
})();
