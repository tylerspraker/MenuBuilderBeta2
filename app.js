/* In-browser spreadsheet builder → preview → website ZIP */
const $ = (q, c=document)=>c.querySelector(q);
const YEAR = new Date().getFullYear(); $("#year").textContent = YEAR;

const el = {
  brandName: $("#brandName"),
  colorPurple: $("#colorPurple"),
  colorYellow: $("#colorYellow"),
  colorRed: $("#colorRed"),
  sheet: $("#sheet"),
  addCol: $("#addCol"),
  delCol: $("#delCol"),
  addRow: $("#addRow"),
  delRow: $("#delRow"),
  toggleCategory: $("#toggleCategory"),
  downloadXlsx: $("#downloadXlsx"),
  buildPreview: $("#buildPreview"),
  plainX: $("#plainX"),
  ignorePrintDate: $("#ignorePrintDate"),
  ignoreKeyBlock: $("#ignoreKeyBlock"),
  preview: $("#preview"),
  downloadZip: $("#downloadZip"),
};

let selectedRowIndex = null;

// Initialize empty sheet with 4 columns: Item/Category + 3 allergens
function initSheet(cols=4, rows=6){
  const table = el.sheet;
  table.innerHTML = "";
  const thead = document.createElement("thead");
  const thr = document.createElement("tr");
  for(let c=0;c<cols;c++){
    const th = document.createElement("th");
    th.contentEditable = true;
    th.textContent = c===0 ? "Item / Category" : `Allergen ${c}`;
    thr.appendChild(th);
  }
  thead.appendChild(thr);
  table.appendChild(thead);

  const tbody = document.createElement("tbody");
  for(let r=0;r<rows;r++){
    const tr = document.createElement("tr");
    tr.addEventListener("click", ()=> selectRow(tr));
    for(let c=0;c<cols;c++){
      const td = document.createElement("td");
      if(c===0) td.contentEditable = true;
      else {
        td.contentEditable = true;
        td.addEventListener("click", (e)=> cycleToken(e, td));
      }
      tr.appendChild(td);
    }
    tbody.appendChild(tr);
  }
  table.appendChild(tbody);
}

function selectRow(tr){
  const rows = [...el.sheet.querySelectorAll("tbody tr")];
  rows.forEach(r => r.classList.remove("selected"));
  tr.classList.add("selected");
  selectedRowIndex = rows.indexOf(tr);
}

function cycleToken(ev, td){
  // cycle: "" → X → XR → XB → XK → ""
  ev.preventDefault();
  ev.stopPropagation();
  const seq = ["", "X", "XR", "XB", "XK"];
  const cur = (td.textContent || "").trim().toUpperCase();
  let idx = seq.indexOf(cur);
  if(idx === -1) idx = 0;
  idx = (idx + 1) % seq.length;
  td.textContent = seq[idx];
}

function addCol(){
  const cols = el.sheet.querySelector("thead tr").children.length;
  const th = document.createElement("th");
  th.contentEditable = true;
  th.textContent = `Allergen ${cols}`;
  el.sheet.querySelector("thead tr").appendChild(th);
  el.sheet.querySelectorAll("tbody tr").forEach(tr=>{
    const td = document.createElement("td"); td.contentEditable = true; td.addEventListener("click",(e)=>cycleToken(e, td));
    tr.appendChild(td);
  });
}

function delCol(){
  const cols = el.sheet.querySelector("thead tr").children.length;
  if(cols <= 2) return; // keep at least Item/Category + 1 allergen
  // remove last column
  const lastIdx = cols - 1;
  el.sheet.querySelector("thead tr").lastElementChild.remove();
  el.sheet.querySelectorAll("tbody tr").forEach(tr=> tr.children[lastIdx].remove());
}

function addRow(){
  const cols = el.sheet.querySelector("thead tr").children.length;
  const tr = document.createElement("tr");
  tr.addEventListener("click", ()=> selectRow(tr));
  for(let c=0;c<cols;c++){
    const td = document.createElement("td");
    td.contentEditable = true;
    if(c>0) td.addEventListener("click",(e)=>cycleToken(e, td));
    tr.appendChild(td);
  }
  el.sheet.querySelector("tbody").appendChild(tr);
}

function delRow(){
  if(selectedRowIndex==null) return;
  const rows = [...el.sheet.querySelectorAll("tbody tr")];
  if(!rows[selectedRowIndex]) return;
  rows[selectedRowIndex].remove();
  selectedRowIndex = null;
}

function toggleCategory(){
  if(selectedRowIndex==null) return;
  const rows = [...el.sheet.querySelectorAll("tbody tr")];
  const tr = rows[selectedRowIndex];
  const cell = tr.children[0];
  const v = (cell.textContent||"").trim();
  if(!v) return;
  if(/:\s*$/.test(v)) cell.textContent = v.replace(/:\s*$/, "");
  else cell.textContent = v + ":";
}

function readGridAsRows(){
  const header = [...el.sheet.querySelectorAll("thead th")].map(th=> (th.textContent||"").trim());
  const bodyRows = [...el.sheet.querySelectorAll("tbody tr")].map(tr => [...tr.children].map(td => (td.textContent||"").trim()));
  return [header, ...bodyRows];
}

/* ---------- Parsing and Preview ---------- */
function buildDataFromRows(rows, opts){
  const header = (rows[0]||[]).map(v=>v==null?"":String(v).trim());
  const allergenHeaders = header.slice(1).filter(Boolean);
  const items = [];
  let currentCategory = null;
  let startRow = 1;
  let endRow = rows.length;

  if(opts.ignoreKeyBlock){
    for(let r=startRow; r<rows.length; r++){
      const first = (rows[r]?.[0] || "").toString().trim();
      if(first.toLowerCase() === "key"){ endRow = r; break; }
    }
  }

  for(let r=startRow; r<endRow; r++){
    const row = rows[r] || [];
    const first = (row[0] == null ? "" : String(row[0]).trim());
    if(first === "") continue;
    if(opts.ignorePrintDate && /^print\s+date/i.test(first)) continue;
    if(/:\s*$/.test(first)){
      currentCategory = first.replace(/:\s*$/, "");
      continue;
    }
    const allergens = {};
    for(let c=1; c<header.length; c++){
      const headerName = header[c];
      if(!headerName) continue;
      let token = (row[c]==null ? "" : String(row[c]).trim()).toUpperCase();
      let present=false, reason=null;
      if(token.startsWith("X")){
        present = true;
        if(token === "XR") reason = "modifiable";
        else if(token === "XB") reason = "cross";
        else if(token === "XK") reason = "cannot";
        else if(token === "X"){
          if(opts.plainX === "modifiable") reason = "modifiable";
          else if(opts.plainX === "cross") reason = "cross";
          else reason = "cannot";
        }
      }
      allergens[headerName] = present ? {present:true, ...(reason?{reason}:{})} : {present:false};
    }
    items.push({ category: currentCategory || "Uncategorized", item: first.replace(/\*+$/,'').trim(), allergens });
  }
  return { allergens: allergenHeaders, items };
}

function reasonText(code){
  if(code==="modifiable") return "can be modified to avoid allergen";
  if(code==="cross") return "contains allergen because of cross contamination";
  if(code==="cannot") return "cannot be modified to avoid allergen";
  return null;
}
function hasPresent(it,a){ return it.allergens?.[a]?.present === true; }
function isFree(it,a){ return it.allergens?.[a]?.present === false; }

function renderPreview(data){
  const brand = el.brandName.value || "Cafe Tu Tu Tango";
  const colors = { purple: el.colorPurple.value, yellow: el.colorYellow.value, red: el.colorRed.value };
  const root = el.preview; root.innerHTML = "";

  const toolbar = document.createElement("div");
  toolbar.className = "row";
  const pills = document.createElement("div");
  pills.className = "row";
  const selected = new Set();

  const clear = document.createElement("button");
  clear.className = "pill"; clear.textContent = "Clear all";
  clear.disabled = true; clear.style.opacity=".5"; clear.style.cursor="not-allowed";
  clear.addEventListener("click", ()=>{ selected.clear(); update(); });
  pills.appendChild(clear);

  for(const a of data.allergens){
    const b = document.createElement("button");
    b.className = "pill"; b.textContent = a;
    b.addEventListener("click", ()=>{ if(selected.has(a)) selected.delete(a); else selected.add(a); update(); });
    pills.appendChild(b);
  }

  const search = document.createElement("input");
  search.className = "input";
  search.placeholder = "Search items…";
  search.addEventListener("input", update);

  toolbar.appendChild(pills);
  toolbar.appendChild(search);
  root.appendChild(toolbar);

  const mount = document.createElement("div");
  root.appendChild(mount);

  function groupByCategory(items){
    const m=new Map();
    for(const it of items){ const k=it.category||"Uncategorized"; if(!m.has(k))m.set(k,[]); m.get(k).push(it); }
    for(const [k,arr] of m){ arr.sort((a,b)=>a.item.localeCompare(b.item)); }
    return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0]));
  }

  function update(){
    clear.disabled = selected.size===0;
    clear.style.opacity = selected.size===0?".5":"1";
    clear.style.cursor = selected.size===0?"not-allowed":"pointer";

    const q = (search.value||"").toLowerCase().trim();
    const items = !q ? data.items : data.items.filter(x=>x.item.toLowerCase().includes(q) || (x.category||"").toLowerCase().includes(q));

    mount.innerHTML = "";
    if(selected.size===0){
      const card = document.createElement("div"); card.className = "card";
      card.innerHTML = "<p class='hint'>Pick allergen(s) to preview Contains vs Free columns.</p>";
      mount.appendChild(card); return;
    }

    const sel = [...selected];
    const contains = items.filter(x => sel.some(a => hasPresent(x,a)));
    const free = items.filter(x => sel.every(a => isFree(x,a)));

    const leg = document.createElement("div");
    leg.className="card";
    leg.innerHTML = '<div class="hint">Items marked with <strong>*</strong> include inline notes in <em>italics</em> (modifiable or cross contamination).</div>';
    mount.appendChild(leg);

    const grid = document.createElement("div");
    grid.className = "grid2";

    function renderList(title, list, badgeClass, withReasons){
      const sec = document.createElement("section");
      sec.className = "card";
      const h2 = document.createElement("h2");
      h2.textContent = `${title} (${list.length})`;
      sec.appendChild(h2);

      const groups = groupByCategory(list);
      for(const [cat, arr] of groups){
        const h = document.createElement("div");
        h.className = "label"; h.textContent = cat;
        sec.appendChild(h);

        const wrap = document.createElement("div");
        for(const it of arr){
          const chip = document.createElement("div"); chip.className = "badge " + badgeClass;
          const link = document.createElement("a"); link.href="#"; link.textContent = it.item;
          chip.appendChild(link);
          if(withReasons){
            const reasonSet = new Set();
            for(const a of sel){
              const cell = it.allergens?.[a];
              if(cell?.present===true){ const t = reasonText(cell?.reason); if(t) reasonSet.add(t); }
            }
            if(reasonSet.size){
              chip.appendChild(document.createTextNode(" * "));
              const em = document.createElement("em"); em.textContent = [...reasonSet].join("; ");
              chip.appendChild(em);
            }
          }
          wrap.appendChild(chip);
        }
        sec.appendChild(wrap);
      }

      grid.appendChild(sec);
    }

    renderList("Contains (any)", contains, "contain", true);
    renderList("Free of (all)", free, "free", false);
    mount.appendChild(grid);
  }

  update();
  // store last build for ZIP
  window.__BUILDER_LAST__ = { data, brand, colors };
}

/* ---------- XLSX Download ---------- */
function downloadXlsxFromGrid(){
  const rows = readGridAsRows();
  const ws = XLSX.utils.aoa_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, "Menu");
  const wbout = XLSX.write(wb, {bookType:"xlsx", type:"array"});
  saveAs(new Blob([wbout], {type:"application/octet-stream"}), "menu-allergens.xlsx");
}

/* ---------- Website ZIP builder (hardened site) ---------- */
async function buildZip(data, brand, colors){
  const zip = new JSZip();
  const root = zip.folder("site");
  root.folder("data").file("menu_allergens.json", JSON.stringify(data, null, 2));
  root.folder("assets").file("favicon.svg", `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="12" fill="${colors.purple}"/><circle cx="20" cy="20" r="8" fill="${colors.yellow}"/><circle cx="44" cy="44" r="8" fill="${colors.red}"/></svg>`);

  root.file("index.html", `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${brand} • Allergen Guide</title>
    <meta name="theme-color" content="${colors.purple}"/>
    <link rel="icon" href="./assets/favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="./style.css" />
    <script id="INLINE_DATA" type="application/json">${JSON.stringify(data)}</script>
  </head>
  <body>
    <header class="header" role="banner">
      <div class="inner container">
        <div class="brand" aria-label="Brand">
          <span class="logo-dot"></span>
          <span class="brand-name">${brand}</span>
          <span class="brand-sub">Allergen Guide</span>
        </div>
        <div id="searchWrap" class="search" role="search">
          <input id="search" class="focus-ring" placeholder="Search items…" aria-label="Search menu items" autocomplete="off" />
        </div>
      </div>
      <div class="allergen-bar container" role="toolbar" aria-label="Allergen filters">
        <div id="allergenButtons" class="pill-wrap"></div>
      </div>
    </header>

    <main class="content container" id="app" role="main"></main>

    <footer class="footer">© <span id="year"></span> ${brand} • Allergen info subject to change.</footer>

    <script src="./script.js" defer></script>
  </body>
</html>`);

  root.file("style.css", `:root{
  --purple:${colors.purple}; --yellow:${colors.yellow}; --red:${colors.red};
  --bg:#faf8fb; --card:#ffffff; --muted:#6b6b6b; --ink:#111;
  --ring:rgba(181,139,0,.45);
}
*{box-sizing:border-box} body{margin:0;background:var(--bg);color:var(--ink);font-family:ui-sans-serif,system-ui}
.container{max-width:980px;margin:0 auto;padding:16px}
.header{position:sticky;top:0;z-index:10;background:linear-gradient(180deg, var(--purple), #1f1233);color:#fff}
.header .inner{display:flex;gap:12px;align-items:center;padding:12px 16px;flex-wrap:wrap}
.brand{display:flex;gap:8px;align-items:center;font-weight:800}.logo-dot{width:12px;height:12px;border-radius:50%;background:var(--yellow)}
.brand-name{font-size:18px}.brand-sub{opacity:.9;font-weight:600;font-size:13px;padding-left:4px}
.search{flex:1 1 220px;display:flex;align-items:center;gap:8px;background:#fff;color:#111;border-radius:12px;padding:8px 12px;border:1px solid rgba(0,0,0,.08);position:relative}
.search input{border:none;outline:none;width:100%}
.allergen-bar{padding:12px 16px}.pill-wrap{display:flex;gap:8px;flex-wrap:wrap}
.pill{border:1px solid rgba(255,255,255,.25);color:#fff;background:transparent;padding:8px 12px;border-radius:999px;font-weight:600;font-size:13px;cursor:pointer}
.pill[aria-pressed="true"]{background:var(--yellow);color:#111;border-color:var(--yellow)}
.content{padding:16px}.columns{display:grid;grid-template-columns:1fr;gap:16px}@media(min-width:900px){.columns{grid-template-columns:1fr 1fr}}
.card{background:var(--card);border:1px solid rgba(0,0,0,.06);border-radius:16px;overflow:hidden;box-shadow:0 6px 18px rgba(0,0,0,.06)}
.card h2{margin:0;padding:12px 16px;font-size:16px;background:linear-gradient(0deg, rgba(0,0,0,.02), transparent)}
.count{font-weight:700;color:var(--muted);font-size:12px;margin-left:6px}.section{padding:8px 12px}
.accordion{border-top:1px dashed rgba(0,0,0,.08)}.acc-item{border-bottom:1px dashed rgba(0,0,0,.08)}
.acc-btn{width:100%;text-align:left;background:transparent;border:0;padding:12px;font-weight:700;color:var(--purple);display:flex;justify-content:space-between;align-items:center;cursor:pointer}
.acc-content{padding:0 12px 12px 12px}.badge{display:inline-block;padding:8px 10px;border-radius:12px;border:1px solid rgba(0,0,0,.08);margin:6px;background:#fff;font-size:14px;font-weight:600}
.badge.yes{border-color:rgba(139,28,28,.35);color:var(--red)}.badge.no{border-color:rgba(49,27,79,.25);color:var(--purple)}
#searchWrap{position:relative}.suggestions{position:absolute;left:0;right:0;top:100%;z-index:20;background:#fff;border:1px solid rgba(0,0,0,.12);border-radius:12px;margin-top:6px;box-shadow:0 10px 24px rgba(0,0,0,.15);max-height:300px;overflow:auto}
.sugg-item{display:flex;justify-content:space-between;align-items:center;padding:10px 12px;cursor:pointer;font-size:14px}
.sugg-item em{font-style:normal;background:rgba(181,139,0,.22);border-radius:6px;padding:1px 4px}
.sugg-item:hover,.sugg-item[aria-selected="true"]{background:rgba(0,0,0,.06)}.sugg-cat{color:var(--muted);font-size:12px;margin-left:8px}
.badge.contain{color:#fff;background:var(--red);border-color:transparent}.badge.free{color:#fff;background:var(--purple);border-color:transparent}
.back-link{display:inline-flex;align-items:center;gap:6px;font-weight:700;color:var(--purple);text-decoration:none}
.table{width:100%;border-collapse:separate;border-spacing:0}.table th,.table td{padding:10px 12px;border-bottom:1px solid rgba(0,0,0,.06);text-align:left;font-size:14px}
.footer{text-align:center;color:var(--muted);font-size:12px;padding:24px}.focus-ring:focus-visible{outline:3px solid var(--ring);outline-offset:2px;border-radius:12px}
.error{margin:16px 0;padding:12px;border-radius:12px;background:#fff3f3;border:1px solid rgba(139,28,28,.3);color:var(--red)}
`);

  root.file("script.js", `/* Hardened static site generated by Builder */
const DATA_URL = "./data/menu_allergens.json";
function slugify(s){return String(s||"").toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-+|-+$/g,"");}
const $=(q,c=document)=>c.querySelector(q);
function h(t,p={},...children){const e=document.createElement(t);for(const [k,v] of Object.entries(p)){if(k==="class")e.className=v;else if(k==="aria-pressed")e.setAttribute("aria-pressed",String(v));else if(k.startsWith("aria-")||k==="role"||k==="id"||k==="title"||k==="href")e.setAttribute(k,v);else if(k==="onClick")e.addEventListener("click",v);else e[k]=v;}for(const ch of children.flat()){if(ch==null)continue;e.appendChild(typeof ch==="string"?document.createTextNode(ch):ch);}return e;}
function reasonLabel(code){if(code==="modifiable")return "can be modified to avoid allergen";if(code==="cross")return "contains allergen because of cross contamination";if(code==="cannot")return "cannot be modified to avoid allergen";return null;}
async function loadData(){ try{ const r=await fetch(DATA_URL,{cache:"no-store"}); if(!r.ok) throw 0; const d=await r.json(); if(!Array.isArray(d.items)) throw 0; return d; }catch(_){ try{ const t=document.getElementById("INLINE_DATA"); const j=JSON.parse(t.textContent||"{}"); if(Array.isArray(j.items)) return j; }catch(__){} throw new Error("No data"); }}
async function main(){
  $("#year").textContent=new Date().getFullYear();
  let data; try{ data=await loadData(); }catch(e){ const m=$("#app"); m.innerHTML=""; m.appendChild(h("div",{class:"error"},"Failed to load data.")); return; }
  if(Array.isArray(data.items)){ data.items=data.items.filter(x=>!/^\\s*print\\s+date\\b/i.test(x.item||"")); }
  const state={allergens:data.allergens||[],items:data.items||[],selected:new Set(),query:""};
  const bySlug=new Map(); for(const it of state.items){ bySlug.set(slugify(it.item), it); }
  const btnWrap=$("#allergenButtons");
  function rebuildButtons(){
    btnWrap.innerHTML="";
    const clear=h('button',{class:'pill focus-ring',onClick:()=>{state.selected.clear();rebuildButtons();route();}},'Clear all');
    if(state.selected.size===0){ clear.setAttribute('disabled','true'); clear.style.opacity='.5'; clear.style.cursor='not-allowed'; }
    btnWrap.appendChild(clear);
    for(const a of state.allergens){
      const pressed=state.selected.has(a);
      const b=h("button",{class:"pill focus-ring","aria-pressed":pressed,onClick:()=>{ if(pressed)state.selected.delete(a); else state.selected.add(a); rebuildButtons(); route(); }},a);
      btnWrap.appendChild(b);
    }
  }
  const search=$("#search"); search.addEventListener("input",(e)=>{ state.query=e.target.value.toLowerCase(); route(); });
  function hasPresent(it,a){ return it.allergens?.[a]?.present===true; }
  function isFree(it,a){ return it.allergens?.[a]?.present===false; }
  function containsReasonInfo(it){ const sel=[...state.selected]; const set=new Set(); for(const a of sel){ const cell=it.allergens?.[a]; if(cell?.present===true){ const t=reasonLabel(cell?.reason||null); if(t) set.add(t);} } return [...set].join("; "); }
  function groupByCategory(items){const m=new Map(); for(const it of items){const k=it.category||"Uncategorized"; if(!m.has(k))m.set(k,[]); m.get(k).push(it);} for(const [k,a] of m){a.sort((x,y)=>x.item.localeCompare(y.item));} return [...m.entries()].sort((a,b)=>a[0].localeCompare(b[0]));}
  function renderListView(){
    const mount=$("#app"); mount.innerHTML="";
    const q=(state.query||"").trim();
    const items=!q? state.items : state.items.filter(x=>x.item.toLowerCase().includes(q)||(x.category||"").toLowerCase().includes(q));
    if(state.selected.size===0){
      mount.appendChild(h("div",{class:"card"}, h("h2",{},"Pick allergen(s)"), h("div",{class:"section"}, "Tap one or more allergen buttons to see items that contain ANY vs items free of ALL.")));
      return;
    }
    const sel=[...state.selected];
    const contains = items.filter(x=> sel.some(a=>hasPresent(x,a)));
    const free     = items.filter(x=> sel.every(a=>isFree(x,a)));
    const legend=h("div",{class:"card"}, h("div",{class:"section"}, "Items marked with ", h("strong",{},"*"), " include inline notes in ", h("em",{},"italics"), ": ", h("em",{},"can be modified to avoid allergen"), " or ", h("em",{},"contains allergen because of cross contamination"), "."));
    mount.appendChild(legend);
    const grid=h("div",{class:"columns"});
    function listCard(title,list,badgeClass,showReasons){
      const sec=h("section",{class:"card"});
      sec.appendChild(h("h2",{}, title, h("span",{class:"count"}, ` ${list.length} items`)));
      const section=h("div",{class:"section"});
      for(const [cat,arr] of groupByCategory(list)){
        section.appendChild(h("div",{class:"label"}, cat));
        for(const it of arr){
          const chip=h("div",{class:\`badge \${badgeClass}\`});
          const link=h("a",{href:"#item/"+slugify(it.item),title:"View details"}, it.item);
          chip.appendChild(link);
          if(showReasons){ const info=containsReasonInfo(it); if(info){ chip.appendChild(document.createTextNode(" * ")); const em=document.createElement("em"); em.textContent=info; chip.appendChild(em); } }
          section.appendChild(chip);
        }
      }
      sec.appendChild(section); grid.appendChild(sec);
    }
    listCard("Contains (any)", contains, "contain", true);
    listCard("Free of (all)", free, "free", false);
    mount.appendChild(grid);
  }
  function renderDetail(slug){
    const it=bySlug.get(slug);
    const mount=$("#app"); mount.innerHTML="";
    if(!it){ mount.appendChild(h("div",{class:"card"}, h("h2",{},"Item not found"))); return; }
    const card=h("div",{class:"card"});
    card.appendChild(h("h2",{}, it.item, h("span",{class:"count"}, \` \${it.category||"Uncategorized"}\`)));
    const sec=h("div",{class:"section"});
    sec.appendChild(h("a",{href:"#",class:"back-link"},"← Back to list"));
    const table=h("table",{class:"table",role:"table"});
    const thead=h("thead",{}, h("tr",{}, h("th",{},"Allergen"), h("th",{},"Status")));
    const tbody=h("tbody",{});
    for(const a of state.allergens){
      const cell=it.allergens?.[a];
      const present=cell?.present===true;
      const reason=reasonLabel(cell?.reason||null);
      const badgeClass=present?'badge contain':(cell?.present===false?'badge free':'badge');
      if(present && reason){
        const row=h('tr',{}); row.appendChild(h('td',{}, a));
        const td=h('td',{}); const span=h('span',{class:badgeClass});
        span.appendChild(document.createTextNode('Contains * '));
        const em=document.createElement('em'); em.textContent=reason; span.appendChild(em);
        td.appendChild(span); row.appendChild(td); tbody.appendChild(row);
      } else {
        const status=present?'Contains':(cell?.present===false?'Free':'Unknown');
        tbody.appendChild(h('tr',{}, h('td',{}, a), h('td',{}, h('span',{class:badgeClass}, status))));
      }
    }
    table.appendChild(thead); table.appendChild(tbody); sec.appendChild(table); card.appendChild(sec); mount.appendChild(card);
  }
  function route(){ const m=(location.hash||'').match(/^#item\/([a-z0-9\-]+)$/i); if(m){ renderDetail(m[1]); return; } renderListView(); }
  window.addEventListener("hashchange", route);
  rebuildButtons(); route();
}
main().catch(err=>{ const mount=document.getElementById("app"); mount.innerHTML=""; mount.appendChild(h("div",{class:"error"},"Unexpected error: "+String(err))); });
`);

  return zip;
}

/* ---------- Wire up ---------- */
function buildPreview(){
  const rows = readGridAsRows();
  const data = buildDataFromRows(rows, {
    plainX: el.plainX.value,
    ignorePrintDate: el.ignorePrintDate.checked,
    ignoreKeyBlock: el.ignoreKeyBlock.checked
  });
  renderPreview(data);
  el.downloadZip.disabled = false;
}

el.addCol.addEventListener("click", addCol);
el.delCol.addEventListener("click", delCol);
el.addRow.addEventListener("click", addRow);
el.delRow.addEventListener("click", delRow);
el.toggleCategory.addEventListener("click", toggleCategory);
el.buildPreview.addEventListener("click", buildPreview);
el.downloadXlsx.addEventListener("click", downloadXlsxFromGrid);
el.downloadZip.addEventListener("click", async ()=>{
  if(!window.__BUILDER_LAST__){ alert("Please Build preview first."); return; }
  const {data, brand, colors} = window.__BUILDER_LAST__;
  const zip = await buildZip(data, brand, colors);
  const blob = await zip.generateAsync({type:"blob"});
  saveAs(blob, (brand.toLowerCase().replace(/[^a-z0-9]+/g,'-') || "site") + "-allergen-site.zip");
});

initSheet(4, 8);
