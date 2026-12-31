import test from 'node:test';
import assert from 'node:assert/strict';
import { assessPublicInterest,type InterestLevel } from '../src/shared/public-interest.ts';
import { rankForCover } from '../src/shared/edition-ranking.ts';
const domestic={sourceType:'nacional',region:'Nacional'};
const examples:[string,string,InterestLevel][]=[
 ['Crisis ambiental de Los Bronces y contaminación del Mapocho','Gobierno decreta alerta sanitaria y paralización por nuevos derrames; agricultores y vecinos afectados.','direct'],
 ['Incendio forestal en Lampa bajo alerta roja','Evacúan viviendas por la emergencia.','direct'],
 ['Arancel de Estados Unidos al cobre refinado: de la propuesta a la decisión','El 15% se aplica desde enero; la medida afecta las exportaciones chilenas y el empleo.','direct'],
 ['Incendio fatal en viviendas de Paine','Bomberos informó que cuatro personas fallecieron.','direct'],
 ['Caso Convenios: investigación y juicio de la arista Kimün','Tribunal condenó a acusados por fraude de fondos públicos del GORE.','context'],
 ['Schalper anunció 150 millones de dólares en inversión pública para enfrentar el desempleo','INE reporta más de un millón de cesantes en Chile.','direct'],
 ['Reajuste de peajes y TAG para 2027','Tarifas de autopistas aumentarán 4,8%.','direct'],
 ['MINSAL informa alerta alimentaria por listeria','El producto fue distribuido en tres regiones.','direct'],
 ['Sala Cuna Universal amplía acceso al beneficio','La nueva ley entra en vigencia y modifica el financiamiento.','direct'],
 ['Nueva alza de la PGU entra en vigencia en enero','Pensionados recibirán un aumento de sus ingresos.','direct'],
 ['Minvu da inicio a obras de reconstrucción en Lirquén','Más de 1.000 viviendas se levantarán en el sector destruido.','direct'],
 ['Nueva alerta sanitaria por brote en hospital regional','Pacientes y trabajadores podrían estar expuestos.','direct'],
 ['Corte de agua afectará a 2.500 familias de Santiago','Suspensión programada del suministro durante ocho horas.','direct'],
 ['Alud de nieve sepulta una aldea en Cachemira','Equipos de emergencia evacúan habitantes de una aldea de India, sin relación con Chile.','excluded'],
 ['Los argentinos se vuelcan a comprar dólares','Aumentó la compra de dólares en Argentina, sin consecuencias documentadas para Chile.','excluded'],
 ['Horarios de cierre de supermercados en Chile para Año Nuevo','Los comercios tendrán horarios modificados por el feriado.','excluded'],
 ['Resultados del torneo de fútbol','Se definió la final del campeonato.','excluded'],
 ['Cantante anuncia nuevo concierto en Santiago','Se publicaron entradas y el calendario del show.','excluded'],
 ['Diputados critican a ministro y cruzan acusaciones','Las bancadas intercambiaron declaraciones en el Congreso.','excluded'],
 ['Amplían detención de imputado por homicidio de un hombre en San Nicolás','Fiscalía de Chillán informó decisión cautelar en este caso individual.','excluded'],
 ['El año que se nos va: los hitos más vistos de 2026','Repaso del incendio forestal y crisis ambiental.','excluded'],
 ['¿Está preparada la minería chilena para operar bajo nuevas condiciones climáticas?','Especialistas revisan riesgos hídricos sin anunciar nueva medida.','context']
];
for(const [title,summary,level] of examples)test(title,()=>assert.equal(assessPublicInterest({...domestic,title,summary}).level,level));
test('A regional publisher may report a foreign event without a Chilean link',()=>assert.equal(assessPublicInterest({title:'Sismo en Japón provoca evacuaciones',summary:'Alerta de tsunami en Japón.',sourceType:'regional',region:'Los Ríos',urls:['https://regional.example/mundo/sismo']}).level,'excluded'));
test('Sports headline hidden in a general news page is not selected',()=>assert.equal(assessPublicInterest({title:'Un ascendido al rescate: el inesperado equipo que podría sacar de la U a Juan Martín Lucero',sourceType:'nacional',urls:['https://medio.example/chv-deportes/futbol-chileno/nota']}).level,'excluded'));
test('Importance remains score-ordered within direct events but context cannot displace them',()=>{
 const date='2026-12-31T12:00:00Z';
 const item=(id:string,score:number,level:InterestLevel,count=1)=>({id,score,updated:date,count,publicInterest:{level,area:'fixture',reason:'fixture'}});
 assert.deepEqual(rankForCover([item('context',99,'context'),item('offscope',100,'excluded'),item('direct-low',55,'direct'),item('direct-high',70,'direct'),item('official',65,'direct',0)],new Date(date)).map(s=>s.id),['direct-high','direct-low','official','context']);
});

test('Kimün stays as context even when a later judicial headline arrives; a distinct public emergency remains direct',()=>{assert.equal(assessPublicInterest({...domestic,title:'Caso Convenios: nuevo fallo por arista Kimün',summary:'Tribunal condena a acusados por malversación de fondos públicos'}).level,'context');assert.equal(assessPublicInterest({...domestic,title:'Alerta por contaminación de agua potable',summary:'Vecinos y familias afectadas'}).level,'direct');});
