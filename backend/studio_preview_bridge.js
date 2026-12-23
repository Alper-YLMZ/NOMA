// Runs in the project's opaque origin. No access to NOMA, host paths or browser storage.
(() => {
  "use strict";
  const endpoint = new URL("STATE_URL", location.origin);
  // Page diagnostics stay local. The host accepts a fixed category, known path and
  // line number only. Never copy a page's exception text into a prompt or a log.
  const seen = new Set();
  function diagnostic(kind, file = "", line = 0) {
    if (seen.size >= 8) return;
    let path = "";
    try {
      const url = new URL(file);
      const base = endpoint.pathname.slice(0, -5) + "app/";
      if (url.origin === location.origin && url.pathname.startsWith(base)) {
        path = decodeURIComponent(url.pathname.slice(base.length)).slice(0, 180);
      }
    } catch {}
    const stamp = [kind, path, line].join("/");
    if (seen.has(stamp)) return;
    seen.add(stamp);
    parent.postMessage({type:"preview-error",kind,path,line},location.origin);
  }
  addEventListener("error", event => {
    if (event.target !== window) {
      if (["IMG","SCRIPT","LINK"].includes(event.target?.tagName))
        diagnostic("resource",event.target.src||event.target.href);
      return;
    }
    const kind = ["TypeError","SyntaxError","RangeError","ReferenceError"].includes(event.error?.name)
      ? event.error.name : "script";
    diagnostic(kind,event.filename,event.lineno);
  },true);
  addEventListener("securitypolicyviolation", () => diagnostic("blocked"));
  addEventListener("unhandledrejection", () => diagnostic("promise"));
  // A Flask site is mounted at an unguessable subpath. Keep same-origin root
  // fetches under that mount, including /api/…, without adding a public alias.
  if ("FLASK_MOUNT") {
    const mount = "FLASK_MOUNT";
    const nativeFetch = window.fetch.bind(window);
    const open = XMLHttpRequest.prototype.open;
    const projectPath = value => {
      if (typeof value !== "string" || !/^\/(?![\\/])/.test(value) || value.startsWith(mount)) {
        return value;
      }
      const url = new URL(value, location.origin);
      if (url.origin !== location.origin) return value;
      return mount + url.pathname + url.search + url.hash;
    };
    window.fetch = (url, options) => nativeFetch(projectPath(url), options);
    XMLHttpRequest.prototype.open = function(method,url,...rest) {
      return open.call(this,method,projectPath(url),...rest);
    };
  }
  const local = (payload) => {
    const req = new XMLHttpRequest();
    req.open(payload ? "POST" : "GET", endpoint.href, false);
    req.send(payload ? JSON.stringify(payload) : null);
    if (req.status !== 200) throw new DOMException(
      "Écriture refusée. Rechargez la copie courante et vérifiez la taille des données.", "QuotaExceededError"
    );
    return JSON.parse(req.responseText);
  };
  let cache;
  const read = () => (cache ??= local(null)).values;
  const write = (values) => {
    const result = local({values, version: cache.version});
    cache = { values, version: result.version };
  };
  const storage = {
    get length() { return Object.keys(read()).length; },
    key(index) { return Object.keys(read())[index] ?? null; },
    getItem(key) { return Object.hasOwn(read(), key) ? read()[key] : null; },
    setItem(key, value) { write({...read(), [String(key)]: String(value)}); },
    removeItem(key) { const next = {...read()}; delete next[key]; write(next); },
    clear() { read(); write({}); }
  };
  Object.defineProperty(window, "localStorage", { value: storage });
  // Relay only small, declared text files. The top-level page validates each file
  // separately and never starts a download without an explicit click.
  const blobs = new Map();
  const create = URL.createObjectURL.bind(URL);
  const release = URL.revokeObjectURL.bind(URL);
  URL.createObjectURL = (blob) => {
    const url = create(blob);
    if (blob instanceof Blob && blob.size <= 524288) {
      if (blobs.size >= 24) blobs.delete(blobs.keys().next().value);
      blobs.set(url, blob);
    }
    return url;
  };
  URL.revokeObjectURL = (url) => { blobs.delete(url); release(url); };
  function offer(a) {
    const blob = blobs.get(a.href);
    if (!blob || !a.hasAttribute("download")) return false;
    const name = a.download;
    blob.text().then(text => parent.postMessage({type:"preview-file", name, text}, location.origin));
    return true;
  }
  // Programmatic clicks on detached anchors do not bubble through document.
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () {
    if (!offer(this)) click.call(this);
  };
  addEventListener("click", (event) => {
    const a = event.target.closest?.("a[download]");
    if (a && offer(a)) event.preventDefault();
  }, true);
})();
