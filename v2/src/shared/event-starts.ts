/** Exact event dates only when backed by a linked report; never infer occurrence
 * from publication timestamps. These are facts about particular event IDs, not keywords. */
export interface EventStart {
  day: string;
  label: string;
  sourceName: string;
  sourceUrl: string;
}
const starts:Record<string,EventStart> = {
  'actual-los-bronces':{day:'2026-11-25',label:'Primer derrame documentado y notificado a la SMA',sourceName:'SMA · expediente de fiscalización',sourceUrl:'https://snifa.sma.gob.cl/General/Descargar/1104458097#page=79'},
  'actual-lampa':{day:'2026-12-30',label:'Inicio del incendio forestal Lamparaíso',sourceName:'Cooperativa',sourceUrl:'https://cooperativa.cl/noticias/pais/desastres-naturales/incendios-forestales/incendio-forestal-en-lampa-consume-295-hectareas-y-se-mantiene-bajo/2026-12-31/123553.html'},
  'actual-paine':{day:'2026-12-31',label:'Incendio en Paine',sourceName:'T13',sourceUrl:'https://www.t13.cl/noticia/nacional/incendio-paine-dejo-tres-adultos-menor-edad-fallecidos-tres-casas-destruidas-31-12-2026'},
  'actual-kimun':{day:'2026-12-30',label:'Fecha del veredicto, no del inicio del caso',sourceName:'Poder Judicial',sourceUrl:'https://www.pjud.cl/prensa-y-comunicaciones/noticias-del-poder-judicial/151436'},
  'actual-cobre':{day:'2026-12-30',label:'Anuncio de la medida; el arancel entra en vigor el 1 de enero',sourceName:'BioBioChile',sourceUrl:'https://www.biobiochile.cl/noticias/internacional/eeuu/2026/12/31/trump-fija-arancel-del-15-al-cobre-refinado-importado-desde-enero-de-2027-y-enciende-alertas-en-chile.shtml'},
};
export function eventStartFor(id:string):EventStart|undefined{return starts[id];}
