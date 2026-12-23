function runChecks(config) {
  const csv='\ufeffdate;categorie;libelle;montant\r\n2024-02-29;Essais;"Fixation; taille ""L""";12,05\r\n2025-01-18;Autre;Retour;-0,10';
  const rows=Dataset.read(csv,config.fields);
  if(rows.length!==2 || rows[0].label!=='Fixation; taille "L"' || Dataset.summarize(rows).sum!==1195)
    throw Error("Décodage ou addition invalide.");
  if(Dataset.filter(rows,"2025-01-01","","Autre").length!==1)throw Error("Filtre invalide.");
  let invalid=false;
  try {Dataset.read(csv.replace("2024","2023"),config.fields)}catch {invalid=true}
  if(!invalid)throw Error("Date non valide acceptée.");
  const exported=Dataset.exportRows(rows,config.fields);
  if(JSON.stringify(Dataset.read(exported,config.fields))!==JSON.stringify(rows))throw Error("Export non réversible.");
  console.log("Contrôles réussis : décodage, somme, filtre, dates et export.");
  return true;
}
