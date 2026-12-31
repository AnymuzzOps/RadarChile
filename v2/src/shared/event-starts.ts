/** Exact event dates only when backed by a linked report; never infer occurrence
 * from publication timestamps. These are facts about particular event IDs, not keywords. */
export interface EventStart {
  day: string;
  label: string;
  sourceName: string;
  sourceUrl: string;
}
const starts:Record<string,EventStart> = {
  'actual-listeria':{day:'2026-12-30',label:'Alerta alimentaria pública emitida por Minsal',sourceName:'Ministerio de Salud',sourceUrl:'https://www.minsal.cl/minsal-informa-alerta-alimentaria-por-presencia-de-listeria-en-queso-de-cabeza-marca-cecinas-hinojosa-limitada-distribuido-en-3-regiones-del-pais/'},
  'actual-los-bronces':{day:'2026-11-25',label:'Primer derrame documentado y notificado a la SMA',sourceName:'SMA · expediente de fiscalización',sourceUrl:'https://snifa.sma.gob.cl/General/Descargar/1104458097#page=79'},
  'actual-lampa':{day:'2026-12-30',label:'Inicio del incendio forestal Lamparaíso',sourceName:'Cooperativa',sourceUrl:'https://cooperativa.cl/noticias/pais/desastres-naturales/incendios-forestales/incendio-forestal-en-lampa-consume-295-hectareas-y-se-mantiene-bajo/2026-12-31/123553.html'},
  'actual-paine':{day:'2026-12-31',label:'Incendio en Paine',sourceName:'T13',sourceUrl:'https://www.t13.cl/noticia/nacional/incendio-paine-dejo-tres-adultos-menor-edad-fallecidos-tres-casas-destruidas-31-12-2026'},
  'actual-kimun':{day:'2023-06-27',label:'Primera denuncia pública documentada; el veredicto fue el 30 de diciembre de 2026',sourceName:'Meganoticias',sourceUrl:'https://www.meganoticias.cl/nacional/418131-patricio-vallespin-los-lagos-gore-fundaciones-mega-investiga-27-06-2023.html'},
  'actual-cobre':{day:'2025-07-30',label:'Proclamación inicial que plantea gravar el cobre refinado en 2027; medida definitiva el 30 de diciembre de 2026',sourceName:'Casa Blanca · proclamación 10962',sourceUrl:'https://www.whitehouse.gov/presidential-actions/2025/07/adjusting-imports-of-copper-into-the-united-states/'},
};
export function eventStartFor(id:string):EventStart|undefined{return starts[id];}

type DatedEvidence={title:string;summary?:string;publishedAt:string;sourceName:string;url:string;official?:boolean};
const months:Record<string,number>={enero:1,febrero:2,marzo:3,abril:4,mayo:5,junio:6,julio:7,agosto:8,septiembre:9,setiembre:9,octubre:10,noviembre:11,diciembre:12};
const datePattern='(\\d{1,2})\\s+de\\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)(?:\\s+de\\s+(\\d{4}))?';
const eventNoun='incendio|siniestro|derrame|accidente|sismo|terremoto|temblor|inundacion|aluvion|explosion|choque|colision|emergencia|erupcion|brote|huelga|paro|movilizacion|protesta|manifestacion|investigacion|juicio|operativo';
const verbs='comenzo|empezo|se inicio|se produjo|ocurrio|se registro|iniciado|ocurrido|tuvo lugar|inicio|se abrio|arranco|fue declarado|fue declarada|se declaro';
const explicit=new RegExp('\\b('+eventNoun+')\\b[^.;!?]{0,55}?\\b(?:'+verbs+')\\s+(?:durante\\s+|el\\s+|este\\s+|pasado\\s+|la\\s+madrugada\\s+del\\s+)*(?:(?:lunes|martes|miercoles|jueves|viernes|sabado|domingo)\\s+)?'+datePattern,'gi');
const foldText=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
/** Extract an actual onset only from an explicit occurrence clause tied to the
 * event kind in the headline. A conflicting date is unknown, not averaged.
 * No date is inferred from publication alone. */
export function inferEventStart(title:string,articles:DatedEvidence[]):EventStart|undefined{
 const subject=foldText(title);
 const titleKind=subject.match(new RegExp('\\b('+eventNoun+')\\b','i'))?.[1];
 if(!titleKind)return undefined;
 const matches:{day:string;source:DatedEvidence}[]=[];
 for(const article of articles.slice(0,12)){
  if(!article.url.startsWith('https://')||!Number.isFinite(Date.parse(article.publishedAt)))continue;
  const articleTitle=foldText(article.title);
  if(!new RegExp('\\b'+titleKind+'\\b').test(articleTitle))continue;
  const text=foldText(article.title+'. '+(article.summary??'')).slice(0,1600);
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Santiago',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(article.publishedAt));
  const value=(kind:string)=>parts.find(p=>p.type===kind)?.value??'';
  const pubDay=value('year')+'-'+value('month')+'-'+value('day');
  for(const hit of text.matchAll(explicit)){
   if(hit[1]!==titleKind)continue;
   const dd=Number(hit[2]),mm=months[hit[3]];
   let yy=hit[4]?Number(hit[4]):Number(value('year'));
   const iso=()=>String(yy).padStart(4,'0')+'-'+String(mm).padStart(2,'0')+'-'+String(dd).padStart(2,'0');
   if(!hit[4]&&iso()>pubDay&&mm===12&&Number(value('month'))===1)yy--;
   const date=iso();const ts=Date.parse(date+'T00:00:00Z'), pub=Date.parse(pubDay+'T00:00:00Z');
   if(!Number.isFinite(ts)||new Date(ts).toISOString().slice(0,10)!==date||ts>pub||pub-ts>(hit[4]?1500:90)*86400000)continue;
   matches.push({day:date,source:article});
  }
 }
 if(!matches.length||new Set(matches.map(m=>m.day)).size!==1)return undefined;
 const best=matches.find(m=>m.source.official)??matches[0];
 return {day:best.day,label:'Fecha de inicio indicada explícitamente por la fuente',sourceName:best.source.sourceName,sourceUrl:best.source.url};
}
