// Trusted entry point. User sources enter only the WebAssembly filesystem over stdin.
import { loadPyodide } from "./pyodide.mjs";
import { fileURLToPath } from "node:url";
const root = fileURLToPath(new URL(".", import.meta.url));
const py = await loadPyodide({ indexURL: root, jsglobals: Object.create(null),
  stdout: text => console.error(text), stderr: text => console.error(text) });
const zip = await Deno.readFile(new URL("flask.zip", import.meta.url));
py.unpackArchive(zip, "zip", {extractDir:"/packages"});
await Deno.permissions.revoke({name:"read",path:root});
py.runPython("import sys; sys.path[:0]=['/work','/packages']");
const stream = Deno.stdin.readable.pipeThrough(new TextDecoderStream()).getReader();
let pending="";
async function next() {
  while (!pending.includes("\n")) {
    const {value,done}=await stream.read();
    if(done)return null;
    pending+=value;
    if(pending.length>16000000)throw Error("Message trop long.");
  }
  const i=pending.indexOf("\n"), line=pending.slice(0,i);
  pending=pending.slice(i+1);return JSON.parse(line);
}
const write = value => console.log(JSON.stringify(value));
function snapshot() {
  const values = {};
  let total = 0;
  for (const name of py.FS.readdir("/work")) {
    if (!/^[\w-]+(?:\.[\w-]+)*\.(?:sqlite3?|db)$/.test(name)) continue;
    const dest = "/work/" + name;
    const info = py.FS.lstat(dest);
    if (!py.FS.isFile(info.mode) || !info.size) continue;
    total += info.size;
    if (total > 1048576 || Object.keys(values).length >= 6) throw Error("Taille des bases limitée à 1 Mio.");
    const bytes = py.FS.readFile(dest);
    let bin = "";
    for (let i=0; i<bytes.length; i+=8192) bin += String.fromCharCode(...bytes.slice(i,i+8192));
    if (bin.startsWith("SQLite format 3\0")) values[name] = btoa(bin);
  }
  return values;
}
try {
  const {files,entry,databases = {},tests = []}=await next();
  py.FS.mkdir("/work");
  for (const [path,source] of Object.entries(files)) {
    const dir=path.split("/").slice(0,-1).join("/");
    if(dir)py.FS.mkdirTree("/work/"+dir);
    py.FS.writeFile("/work/"+path,source);
  }
  for (const [name, content] of Object.entries(databases)) {
    if (!/^[\w-]+(?:\.[\w-]+)*\.(?:sqlite3?|db)$/.test(name)) throw Error("Nom de base invalide.");
    py.FS.writeFile("/work/"+name, Uint8Array.from(atob(content), c => c.charCodeAt(0)));
  }
  py.FS.chdir("/work");
  if(tests.length){
    // Use a fresh filesystem without the preview database. Tests cannot commit to preview storage.
    py.globals.set("_tests",JSON.stringify(tests));
    const result=py.runPython([
      "import io, json, os, sys, importlib.util, unittest",
      "_suite=unittest.TestSuite()",
      "for _number, _path in enumerate(json.loads(_tests)):",
      "    _name='_local_test_'+str(_number)",
      "    _item=importlib.util.spec_from_file_location(_name,'/work/'+_path)",
      "    _mod=importlib.util.module_from_spec(_item)",
      "    sys.modules[_name]=_mod",
      "    _item.loader.exec_module(_mod)",
      "    _suite.addTests(unittest.defaultTestLoader.loadTestsFromModule(_mod))",
      "if not _suite.countTestCases(): raise ValueError('Aucun test unittest découvert.')",
      "_result=unittest.TextTestRunner(verbosity=2,stream=sys.stderr).run(_suite)",
      "json.dumps(dict(passed=_result.wasSuccessful() and _result.testsRun>len(_result.skipped),count=_result.testsRun,skipped=len(_result.skipped)))",
    ].join("\n"));
    write({ready:true,tests:JSON.parse(result)});
    Deno.exit(0);
  }
  py.globals.set("_entry",entry);
  py.runPython([
    "import runpy, io, base64, json, os",
    "from flask import Flask",
    "_ns=runpy.run_path('/work/'+_entry, run_name='noma_project')",
    "_app=next((v for v in _ns.values() if isinstance(v,Flask)), None)",
    "if _app is None: raise ValueError('Aucune application Flask dans le fichier choisi.')",
    "_client=_app.test_client()",
  ].join("\n"));
  write({ready:true});
  for(let req; (req=await next())!==null;) {
    py.globals.set("_request_json",JSON.stringify(req));
    const reply=JSON.parse(py.runPython([
      "_r=json.loads(_request_json)",
      "_response=_client.open(_r['path'], method=_r['method'], data=base64.b64decode(_r['body']),",
      "    content_type=_r['type'], environ_overrides={'SCRIPT_NAME':_r['mount']})",
      "_body=bytearray()",
      "for _i,_chunk in enumerate(_response.iter_encoded()):",
      " if _i>=10000 or len(_body)+len(_chunk)>524288: raise ValueError('Réponse trop longue.')",
      " _body.extend(_chunk)",
      "json.dumps(dict(status=_response.status_code,mime=_response.mimetype,body=base64.b64encode(_body).decode(),",
      "    location=_response.headers.get('Location')))",
    ].join("\n")));
    if (reply.status < 400) reply.databases = snapshot();
    write(reply);
  }
} catch(error){console.error(String(error).slice(-2000));Deno.exit(1);}
