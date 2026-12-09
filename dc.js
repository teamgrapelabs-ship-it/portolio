/* Tiny runtime for the GrapeLabs portfolio components (.dc.html).
   Supports: {{path}} holes in text and attributes, <sc-for list as>, <sc-if value>,
   <dc-import name>, <helmet> head content, and class Component extends DCLogic. */
(function () {
  const defs = {};          // name -> Promise<{tpl, Component}>
  const helmetDone = {};

  class DCLogic {
    constructor(props) { this.props = props || {}; this.state = {}; this.__mounted = false; this.__queued = false; }
    setState(patch) {
      this.state = Object.assign({}, this.state, typeof patch === 'function' ? patch(this.state) : patch);
      if (this.__mounted && !this.__queued) { this.__queued = true; requestAnimationFrame(() => { this.__queued = false; if (this.__mounted) this.__render(); }); }
    }
    renderVals() { return {}; }
  }
  window.DCLogic = DCLogic;

  function load(name) {
    if (!defs[name]) {
      defs[name] = fetch('components/' + name + '.dc.html?v=' + (window.SITE_VERSION || ''), { cache: 'no-cache' }).then((r) => r.text()).then((txt) => {
        const doc = new DOMParser().parseFromString(txt, 'text/html');
        const x = doc.querySelector('x-dc');
        const helmet = x.querySelector('helmet');
        if (helmet && !helmetDone[name]) {
          helmetDone[name] = true;
          Array.from(helmet.children).forEach((el) => {
            if (el.tagName === 'LINK') { if (!document.querySelector('link[href="' + el.getAttribute('href') + '"]')) { const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = el.getAttribute('href'); document.head.appendChild(l); } }
            else if (el.tagName === 'STYLE') { const st = document.createElement('style'); st.textContent = el.textContent; document.head.appendChild(st); }
          });
        }
        if (helmet) helmet.remove();
        const sc = doc.querySelector('script[type="text/x-dc"]');
        const Component = sc ? new Function('DCLogic', sc.textContent + '\n;return Component;')(DCLogic) : class extends DCLogic {};
        return { tpl: Array.from(x.childNodes), Component };
      });
    }
    return defs[name];
  }

  const HOLE = /\{\{\s*([^}]+?)\s*\}\}/g;
  function look(scope, path) {
    path = path.trim();
    if (path === 'true') return true; if (path === 'false') return false;
    const parts = path.split('.');
    let v;
    for (let i = scope.length - 1; i >= 0; i--) { if (scope[i] && parts[0] in Object(scope[i])) { v = scope[i][parts[0]]; break; } }
    for (let i = 1; i < parts.length && v != null; i++) v = v[parts[i]];
    return v;
  }
  function fill(str, scope) {
    const m = str.match(/^\{\{\s*([^}]+?)\s*\}\}$/);
    if (m) return look(scope, m[1]);
    return str.replace(HOLE, (_, p) => { const v = look(scope, p); return v == null ? '' : String(v); });
  }

  // Build a fresh DOM fragment from template nodes
  function build(nodes, scope, out) {
    nodes.forEach((n) => {
      if (n.nodeType === 3) { out.push(document.createTextNode(n.nodeValue.indexOf('{{') >= 0 ? fill(n.nodeValue, scope) : n.nodeValue)); return; }
      if (n.nodeType !== 1) return;
      const tag = n.tagName.toLowerCase();
      if (tag === 'svg' || n.closest && n.closest('svg')) { /* keep namespace */ }
      if (tag === 'sc-for') {
        const list = fill(n.getAttribute('list'), scope) || [];
        const as = n.getAttribute('as');
        Array.from(list).forEach((item, i) => { const o = {}; o[as] = item; o[as + 'Index'] = i; build(Array.from(n.childNodes), scope.concat([o]), out); });
        return;
      }
      if (tag === 'sc-if') { if (fill(n.getAttribute('value'), scope)) build(Array.from(n.childNodes), scope, out); return; }
      if (tag === 'script') return;
      if (tag === 'dc-import') { const nm = fill(n.getAttribute('name'), scope); if (!nm) return; const h = document.createElement('dc-import'); h.setAttribute('name', nm); h.style.display = 'contents'; out.push(h); return; }
      const el = n.namespaceURI && n.namespaceURI !== 'http://www.w3.org/1999/xhtml' ? document.createElementNS(n.namespaceURI, n.tagName) : document.createElement(tag);
      el.__h = {};
      Array.from(n.attributes).forEach((a) => {
        const name = a.name;
        if (name.indexOf('hint-') === 0) return;
        const v = a.value.indexOf('{{') >= 0 ? fill(a.value, scope) : a.value;
        if (/^on[a-z]+$/i.test(name)) { if (typeof v === 'function') el.__h[name.slice(2).toLowerCase()] = v; return; }
        if (v === false || v == null) return;
        el.setAttribute(name, v === true ? '' : v);
      });
      const kids = [];
      build(Array.from((tag === 'template' ? n.content : n).childNodes), scope, kids);
      kids.forEach((k) => el.appendChild(k));
      out.push(el);
    });
    return out;
  }

  function bindEvents(el) {
    el.__bound = el.__bound || {};
    Object.keys(el.__h || {}).forEach((ev) => {
      if (!el.__bound[ev]) { el.__bound[ev] = true; el.addEventListener(ev, (e) => { const f = el.__h && el.__h[ev]; if (f) f(e); }); }
    });
  }

  // Patch old children of parent to match new nodes
  function patchChildren(parent, fresh) {
    const old = Array.from(parent.childNodes);
    fresh.forEach((nn, i) => {
      const on = old[i];
      if (!on) { parent.appendChild(nn); mountTree(nn); return; }
      if (on.nodeType !== nn.nodeType || on.nodeName !== nn.nodeName || (on.nodeName === 'DC-IMPORT' && on.getAttribute('name') !== nn.getAttribute('name'))) {
        unmountTree(on); parent.replaceChild(nn, on); mountTree(nn); return;
      }
      if (on.nodeType === 3) { if (on.nodeValue !== nn.nodeValue) on.nodeValue = nn.nodeValue; return; }
      if (on.nodeName === 'DC-IMPORT') return; // child component owns its subtree
      Array.from(on.attributes).forEach((a) => { if (!nn.hasAttribute(a.name)) on.removeAttribute(a.name); });
      Array.from(nn.attributes).forEach((a) => { if (on.getAttribute(a.name) !== a.value) on.setAttribute(a.name, a.value); });
      on.__h = nn.__h; bindEvents(on);
      patchChildren(on, Array.from(nn.childNodes));
    });
    for (let i = fresh.length; i < old.length; i++) { unmountTree(old[i]); parent.removeChild(old[i]); }
  }

  function mountTree(node) {
    if (node.nodeType !== 1) return;
    if (node.nodeName === 'DC-IMPORT') { mount(node.getAttribute('name'), node); return; }
    bindEvents(node);
    Array.from(node.childNodes).forEach(mountTree);
  }
  function unmountTree(node) {
    if (node.nodeType !== 1) return;
    if (node.__inst) { node.__inst.__mounted = false; if (node.__inst.componentWillUnmount) node.__inst.componentWillUnmount(); if (node.__inst.t) clearInterval(node.__inst.t); if (node.__inst.t2) clearInterval(node.__inst.t2); }
    Array.from(node.childNodes).forEach(unmountTree);
  }

  function mount(name, host) {
    return load(name).then(({ tpl, Component }) => {
      const inst = new Component({});
      host.__inst = inst;
      inst.__render = () => { const vals = inst.renderVals() || {}; patchChildren(host, build(tpl, [vals], [])); };
      inst.__mounted = true;
      inst.__render();
      if (inst.componentDidMount) inst.componentDidMount();
    });
  }

  window.DC = { mount };
})();
