// Dati di prova solo in memoria. Questa implementazione sostituisce apiFetch nel bundle offline.
import { INITIAL_PATIENTS } from "@/app/data/clients";
import { INITIAL_CHAT_MESSAGES, INITIAL_CONVERSATIONS } from "@/app/data/messaging";
import { INITIAL_COLUMNS } from "@/app/data/maintenance";
import { INITIAL_QUOTES } from "@/app/data/quotes";
import { DEFAULT_MODULES, effectivePermissions } from "@/lib/auth/permissions";
import { DEFAULT_TERMS } from "@/lib/terms";
import { addDays, toISODate } from "@/app/lib/calendar-dates";
import { formatEuro } from "@/app/lib/amount";
import { finderHit, finderWords, matchesWords } from "@/app/lib/finder";
import { clientCodeResolver } from "@/app/lib/quote-clients";

const today = toISODate(new Date());
const user = { id:"demo", firstName:"Toni", lastName:"Tomasello", email:"toni@example.test" };
const company = { name:"Studio Dental · Demo", role:"owner", sector:"dentale", id:"1", templateVersion:1 };
const terms = { ...DEFAULT_TERMS, clientPlural:"Pazienti", clientSingular:"Paziente",
  clientsSubtitle:"Anagrafica e schede dei pazienti", chatSubtitle:"Conversazioni e risposte suggerite da SegretarIA",
  tasksSubtitle:"Attività da svolgere, in corso e completate", agendaSubtitle:"Appuntamenti e promemoria dello studio",
  quotesSubtitle:"Proposte, bozze e conferme dei pazienti" };
const modules = { ...DEFAULT_MODULES, assets:false };
const colors = ["#e04a95","#4b2d20","#f59ac6","#735143"];
const patients = INITIAL_PATIENTS.map((p,i) => ({...p, avatar:"", attributes:{}, clientType:"dentale", email:"paziente"+i+"@example.test"}));
const types = ["Visita di controllo","Igiene dentale","Prima visita","Ortodonzia"].map((label,i) => ({
  id:String(i+1),key:"tipo"+i, label, color:colors[i], position:i, archivedAt:null, durationMinutes:45,
}));
const settings = {sector:"dentale",templateVersion:1,terms,modules,termOverrides:{},appointmentTypes:types,
  templates:[{key:"dentale",version:1,label:"Dentale",description:"Studio dentistico"}]};
const chats = INITIAL_CHAT_MESSAGES.map((chat,i) => ({...chat,color:colors[i%4]}));
const times = ["09:00","10:00","11:30","12:15","14:30","15:30","16:45","18:00"];
const names = ["Giulia Conti","Matteo Bianchi","Elena Rossi","Roberto Ferrero","Valentina Moretti","Paolo Mancini","Maria Greco","Giancarlo Marchetti"];
const events = [];
for(let d=-14; d<=14; d++) {
  const date = addDays(today,d);
  const number = d===0 ? 8 : new Date(date+"T12:00").getDay() === 0 ? 0 : 2+Math.abs(d)%5;
  times.slice(0,number).forEach((time,i) => {
    const index = (i+Math.abs(d))%8;
    const type = types[index%4];
    const end = new Date(date+"T"+time);
    end.setMinutes(end.getMinutes()+45);
    const ai = index%3===0;
    events.push({ id:date+"-"+i,date,time,endTime:end.toTimeString().slice(0,5),
      appointmentStatus:["confirmed","pending","paid","confirmed"][i%4],
      title:names[index],description:type.label+" · Sala "+(1+index%2),color:type.color,
      appointmentTypeId:type.id,isAiGenerated:ai,source:ai?"AI Secretary":"Manual" });
  });
}
const reminders = ["Confermare le visite di domani","Richiamare il laboratorio","Ordinare i kit per l’igiene","Verificare i consensi firmati"].map((text,i) => ({
  id:String(i),text,time:["09:30","11:00","14:00","17:00"][i],priority:["high","medium","medium","low"][i],status:"active",
}));
const tasks = INITIAL_COLUMNS.flatMap(col => col.tasks.map((t,position) => ({...t,columnId:col.id,position})));
const quotes = structuredClone(INITIAL_QUOTES);
const categories = [{id:"1",name:"Materiali di consumo",parentId:null}];
const itemType = {id:"1",key:"materiale",label:"Materiale",position:0,archivedAt:null,consumable:true,lotLabel:null};
const stock = ["Guanti in nitrile","Mascherine","Bicchieri monouso","Kit igiene"].map((name,i) => ({
  id:String(i+1),sku:"MAT-00"+(i+1),itemTypeId:"1",itemType,categoryId:"1",name,unit:"scatole",stock:3+5*i,
  reorderLevel:5,reorderQty:10,belowReorder:i===0,attributes:{},lots:[{quantity:3+5*i,lot:null,expiryDate:null}],movements:[],archivedAt:null,
  conversionFactor:1,issueUnit:null,vatRate:null,purchasePrice:null,salePrice:null,note:null,nextExpiryDate:null,
}));
const resources = {
  "/calendar/events":events,"/clients":patients,"/reminders":reminders,"/tasks":tasks,"/quotes":quotes,
  "/conversations":chats,"/inventory/items":stock,"/inventory/categories":categories,"/inventory/item-types":[itemType],
  "/settings/appointment-types":types,"/assets":[],"/clients/fields":[],
};
const members = [{...user,userId:user.id,isSelf:true,role:"owner",createdAt:today,customRoleId:null}];
const offline = () => { throw new Error("Funzione non disponibile nell’anteprima locale."); };

function find(text) {
  const words = finderWords(text);
  const hits = [];
  const add = (section, row, label, detail, ...extra) => {
    if (matchesWords(words, label, detail, ...extra)) hits.push(finderHit(section, row.id, label, detail, {day: section === "/agenda" ? row.date : undefined}));
  };
  patients.forEach(p => add("/clienti", p, p.name, p.phone || p.id, p.email, p.id));
  quotes.forEach(q => add("/preventivi", q, q.client, [q.type,q.amount,q.date].join(" · "), q.description));
  tasks.forEach(t => add("/attivita", t, t.title, t.description || "", t.assignedTo ?? ""));
  reminders.filter(r => r.status !== "archived").forEach(r => add("/promemoria", r, r.text, "Promemoria · " + r.time));
  stock.filter(s => !s.archivedAt).forEach(s => add("/magazzino", s, s.name, s.sku, s.note ?? ""));
  for (const chat of chats) {
    add("/chat", chat, chat.name, "Conversazione");
    for (const m of INITIAL_CONVERSATIONS[chat.id] ?? []) {
      if (m.from !== "ai-draft" && matchesWords(words, m.text)) hits.push(finderHit("/chat", chat.id, chat.name, m.text, {messageId:m.id}));
    }
  }
  const distance = e => Math.abs(Date.parse(e.date) - Date.parse(today));
  events.slice().sort((a,b) => distance(a)-distance(b)).forEach(e => add("/agenda", e, e.title, [e.date,e.time,e.description].join(" · ")));
  return hits;
}

function route(input, init={}) {
  const url = new URL(input,"https://demo.invalid");
  const path = decodeURIComponent(url.pathname.slice(4));
  const query = url.searchParams;
  const method = init.method ?? "GET";
  const body = JSON.parse(init.body ?? "{}");
  const id = crypto.randomUUID();
  if (path === "/finder") return find(body.query);
  if (path === "/me") return {user,company,role:"owner",profile:"titolare",permissions:effectivePermissions("owner",null,modules),terms,modules,roleTitle:"Titolare",customRole:null};
  if (path === "/badges") return {
    chat:chats.reduce((n,c)=>n+c.unread,0),tasks:tasks.filter(t=>t.priority==="high" && t.columnId!=="done").length,
    inventory:stock.filter(t=>t.belowReorder).length, quotes:quotes.filter(q=>q.status==="pending_ai").length,
    calendar:events.filter(e=>e.date===today && e.time>new Date().toTimeString().slice(0,5)).length,patients:0,
  };
  if (path === "/settings") return settings;
  if (path === "/settings/members") return {members,invitations:[]};
  if (path === "/settings/roles") return {roles:[],members};
  if (path === "/settings/terms") return Object.assign(terms,body);
  if (path === "/settings/modules") return Object.assign(modules,body);
  if (path === "/settings/template") return settings;
  if (path === "/calendar/status") return {google:{configured:false,connected:false},apple:{configured:false,connected:false}};
  if (path === "/appointment-types") return types;
  if (path.endsWith("/assets")) return [];
  const conversation = path.match(/^\/conversations\/([^/]+)\/(messages|read)$/);
  if (conversation) {
    const chat = chats.find(c=>c.id===conversation[1]);
    if (conversation[2]==="read") { chat.unread=0; return null; }
    const list = INITIAL_CONVERSATIONS[chat.id];
    if (method==="GET") return list;
    const message = {...body,id,time:new Date().toTimeString().slice(0,5)};
    INITIAL_CONVERSATIONS[chat.id] = [...list.filter(m=>m.from!=="ai-draft"),message];
    Object.assign(chat,{snippet:message.text,time:"Ora"});
    return message;
  }
  const key = Object.hasOwn(resources, path) ? path : Object.keys(resources).find(k=>path.startsWith(k+"/"));
  if (!key) return offline();
  const data = resources[key];
  const [,recordId,child] = path.slice(key.length).split("/");
  if (key === "/inventory/items" && child === "movements" && method === "POST") {
    const item = stock.find(row => row.id === recordId);
    if (!item || item.archivedAt) throw new Error("Articolo non disponibile");
    const outgoing = body.movementType === "scarico" || (body.movementType === "rettifica" && body.direction === "out");
    const quantity = (outgoing ? -1 : 1) * body.quantity;
    if (item.stock + quantity < 0) throw new Error("Giacenza insufficiente per lo scarico.");
    const movement = {...body,id,quantity,createdAt:new Date().toISOString()};
    item.stock += quantity;
    item.belowReorder = item.stock < item.reorderLevel;
    item.lots = item.stock ? [{quantity:item.stock,lot:null,expiryDate:null}] : [];
    item.movements.unshift(movement);
    return movement;
  }
  if (child) return offline();
  if (method==="GET" && !recordId) {
    if (key==="/quotes" && query.get("anagrafica")==="1") {
      const codeOf = clientCodeResolver(patients.map(p => ({id:p.id,code:p.id,name:p.name})));
      return quotes.map(q => ({...q,clientCode:codeOf(q)}));
    }
    if (key==="/calendar/events") return events.filter(e=>e.date>=query.get("from") && e.date<query.get("to"));
    if (key==="/inventory/items") return stock.filter(item=>
      (!item.archivedAt || query.has("includeArchived")) &&
      (!query.has("belowReorder") || item.belowReorder) && (!query.has("expiringWithinDays") || item.nextExpiryDate)
      && (!query.has("categoryId") || query.get("categoryId")===item.categoryId)
      && (!query.has("itemTypeId") || query.get("itemTypeId")===item.itemTypeId)
      && (item.name+item.sku).toLowerCase().includes((query.get("q")??"").toLowerCase()));
    return data;
  }
  if (key==="/quotes" && typeof body.amount==="number") body.amount=formatEuro(body.amount);
  if (method==="POST") {
    const defaults = {
      "/calendar/events":{time:body.startTime,color:types.find(t=>t.id===body.appointmentTypeId)?.color??colors[0],isAiGenerated:body.source==="AI Secretary"},
      "/clients":{avatar:"",initials:body.name?.split(" ").map(p=>p[0]).join("").slice(0,2),attributes:{},phone:"",email:"",treatments:[]},
      "/quotes":{date:new Date().toLocaleDateString("it-IT"),status:"quote_sent",isAiGenerated:false},
      "/tasks":{position:data.length,ai:false,columnId:"todo"},
      "/inventory/items":{itemType,stock:0,attributes:{},lots:[],movements:[],archivedAt:null,conversionFactor:1},
    };
    const created = {...defaults[key],...body,id};
    data.unshift(created);
    return created;
  }
  const index = data.findIndex(row => row.id===recordId);
  if(index<0) throw new Error("Elemento non trovato");
  if(method==="DELETE") {data.splice(index,1); return null;}
  if (key === "/inventory/items" && method === "PATCH") {
    if ("archived" in body) body.archivedAt = body.archived ? new Date().toISOString() : null;
    if ("reorderLevel" in body) body.belowReorder = data[index].stock < body.reorderLevel;
  }
  return Object.assign(data[index],body);
}

export async function apiFetch(input, init) {
  return structuredClone(route(input,init));
}

export function createSupabaseBrowserClient() {
  return {auth:{
    async signOut() { location.hash="/"; location.reload(); },
    async updateUser({data}) {
      Object.assign(user,{firstName:data.first_name,lastName:data.last_name});
      return {error:null};
    },
  }};
}
