import feed from "../../data/vietnam-buses.json" with { type: "json" };
import { $, esc, normalize } from "../core/format.js";
import { directions } from "../core/transit.js";

const { stops, routes } = feed;
const networks = [...new Set(routes.map(row=>row[1]))].sort((a,b)=>a.localeCompare(b,"vi"));
const byStop = new Map();
const names = {};
for(const [id, [name]] of Object.entries(stops)) names[id]=normalize(name);
const catalog = routes.map(([id,network,ref,name,operator,ids],i)=>{
  for(const key of new Set(ids)){
    if(!byStop.has(key)) byStop.set(key,[]);
    byStop.get(key).push(i);
  }
  return {id,network,ref,name,operator,ids,i,words:normalize([network,ref,name,operator].join(" "))};
});
const title=r=>'<b>'+esc(r.ref||"–")+'</b><span>'+esc(r.name.trim()==="–"?"OSM "+r.id:r.name)+'<small>'+esc(r.network)+' · '+r.ids.length+' mapped stops</small></span>';

export function directoryPanel(){
 return '<details class="vn-lines bus-picker"><summary>Vietnam bus directory · '+routes.length+'</summary>'+
 '<p>Routes by direction from OpenStreetMap. Coverage and stop order may be incomplete. Check service before travel.</p>'+
 '<select class="pinput" id="vnNet" aria-label="Network"><option value="">All networks</option>'+networks.map(n=>'<option value="'+esc(n)+'">'+esc(n)+'</option>').join("")+'</select>'+
 '<input class="pinput" id="vnQuery" type="search" placeholder="Line, operator or stop" aria-label="Line, operator or stop">'+
 '<div id="vnList"></div><a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap contributors · 01/01/2027</a></details>';
}

export function bindDirectory(selectPair){
 const list=$("vnList"),q=$("vnQuery"),net=$("vnNet");
 if(!list)return;
 let limit=15;
 function results(){
  const query=normalize(q.value).replace(/^bus\s+/,"");
  const found=catalog.filter(r=>(!net.value||net.value===r.network)&&
    (/^\d+$/.test(query) ? Number(r.ref)===Number(query) || normalize(r.ref).startsWith(query) : r.words.includes(query)||r.ids.some(k=>names[k].includes(query))));
  found.sort((a,b)=>Number(normalize(b.ref)===query)-Number(normalize(a.ref)===query)||a.ref.localeCompare(b.ref,"vi",{numeric:true}));
  list.innerHTML='<p role="status">'+(found.length?found.length+' route records':'No matching bus records')+'</p><div class="line-options">'+found.slice(0,limit).map(r=>'<button type="button" data-record="'+r.i+'">'+title(r)+'</button>').join("")+
    (found.length>limit?'<button type="button" id="vnMore">Show more</button>':'')+'</div>';
 }
 function show(r){
  const d=directions.find(x=>x.relation===r.id);
  const ids=d?d.stops.map(s=>s.id):r.ids;
  list.innerHTML='<button id="vnBack" type="button">Back to list</button><div class="vn-title">'+title(r)+'</div>'+
   (r.operator?'<p>'+esc(r.operator)+'</p>':'')+
   '<a href="https://www.openstreetmap.org/relation/'+r.id+'" target="_blank" rel="noopener">View route map ↗</a>'+
   (d?'<button id="vnPlan" type="button">Plan this direction</button>':'<p>Directory only. No verified timetable or fare.</p>')+
   (ids.length<2?'<p>Stop sequence unavailable.</p>':'<ol>'+ids.map(k=>{
    const [name,lat,lon]=stops[k]||[];
    if(!lat)return '';
    const shared=(byStop.get(k)||[]).map(j=>catalog[j]).filter(x=>x.id!==r.id&&(!x.ref||x.ref!==r.ref));
    return '<li><a target="_blank" rel="noopener" href="https://www.google.com/maps/search/?api=1&query='+lat+','+lon+'">'+esc(name||"OSM "+k)+' ↗</a>'+
     (shared.length?'<details><summary>Other routes here · '+shared.length+'</summary>'+shared.map(x=>'<button type="button" data-record="'+x.i+'">'+esc(x.ref)+' · '+esc(x.name)+'</button>').join("")+'</details>':'')+'</li>';
   }).join("")+'</ol>');
  if(d)$("vnPlan").onclick=()=>selectPair(d.stops[0].station,d.stops.at(-1).station,d.line);
  $("vnBack").focus({preventScroll:true});
  list.scrollIntoView({block:"nearest"});
 }
 list.onclick=e=>{
   const b=e.target.closest("button");
   if(!b)return;
   if(b.dataset.record!=null)show(catalog[Number(b.dataset.record)]);
   else if(b.id==="vnBack") results();
   else if(b.id==="vnMore"){const y=list.querySelector(".line-options").scrollTop;limit+=15;results();list.querySelector(".line-options").scrollTop=y}
 };
 q.oninput=net.onchange=()=>{limit=15;results()};
 list.parentElement.ontoggle=()=>{if(!list.childElementCount)results()};
}
