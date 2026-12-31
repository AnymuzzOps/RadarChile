/** Public routes share one React root; only explicit technical/legacy routes use the legacy client. */
export type PublicSection='portada'|'ranking'|'observatorio'|'alertas'|'fuentes'|'metodologia';
export function publicSection(pathname:string):PublicSection|null{
 const path=pathname.replace(/\/+$/,'')||'/';
 switch(path){
  case '/':case '/index.html':return 'portada';
  case '/ranking':return 'ranking';
  case '/observatorio':return 'observatorio';
  case '/alertas':return 'alertas';
  case '/fuentes':return 'fuentes';
  case '/metodologia':return 'metodologia';
  default:return null;
 }
}
export const publicSections:{id:PublicSection;href:string;label:string;title:string;subtitle:string}[]=[
 {id:'portada',href:'/',label:'Portada',title:'Radar Chile — Observatorio de cobertura mediática',subtitle:''},
 {id:'ranking',href:'/ranking',label:'Ranking',title:'Ranking completo',subtitle:'Las noticias de la edición actual, ordenadas por relevancia. Explora la cobertura de cada acontecimiento.'},
 {id:'observatorio',href:'/observatorio',label:'Observatorio',title:'Observatorio de las 5 noticias',subtitle:'Las cinco noticias más relevantes de la edición. Selecciona cualquiera para ver el análisis actualizado de su cobertura.'},
 {id:'alertas',href:'/alertas',label:'Alertas',title:'Alertas de cobertura',subtitle:'Medios con noticias sin coincidencia localizada o primeras publicaciones registradas después del plazo, comparados con evidencia.'},
 {id:'fuentes',href:'/fuentes',label:'Fuentes',title:'Fuentes y medios',subtitle:'Estado real de las últimas consultas del monitor de RadarChile.'},
 {id:'metodologia',href:'/metodologia',label:'Metodología',title:'Cómo medimos la cobertura mediática',subtitle:'Criterios, fuentes y límites de RadarChile para interpretar los resultados.'},
];
