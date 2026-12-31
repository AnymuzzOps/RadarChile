import { createRoot } from 'react-dom/client';
import { useState } from 'react';
import { ArrowUpRight, Newspaper, ChartNoAxesColumn } from 'lucide-react';
import type { Edition } from '../shared/edition';
import { coverageInsight,formatDay } from '../shared/coverage-insight';
import { CoverageInsight } from '../client/components/CoverageInsight';
import { CoverageByDate } from '../client/components/CoverageByDate';
import { EditionPage } from './edition-page';
import { StoryImage } from './story-image';
import { displayStoryPhoto } from '../shared/story-photos';
import { day,plural } from './utils';

function Observatory({edition}:{edition:Edition}){
 const stories=edition.cover.map(id=>edition.stories.find(s=>s.id===id)).filter(s=>s!==undefined);
 const [selection,setSelection]=useState(()=>new URLSearchParams(location.search).get('caso')??'');
 const story=stories.find(s=>s.id===selection)??stories[0];
 if(!story)return <p className="editionNotice">Aún no hay acontecimientos de portada registrados.</p>;
 return <>
  <div className="editionListHead"><strong>Las {stories.length} noticias de la edición</strong><span>El monitor vuelve a evaluar la portada con cada actualización.</span></div>
  <div className="editionObservatoryCards" role="group" aria-label="Selecciona una de las cinco noticias">
   {stories.map((s,i)=>{
    const insight=coverageInsight(s.id,s.articles,s.origin==='Kimün',s.eventStart);
    return <button type="button" key={s.id} className={'editionObservatoryCard '+(story.id===s.id?'isSelected':'')} aria-pressed={story.id===s.id} onClick={()=>{setSelection(s.id);history.replaceState(null,'','?caso='+encodeURIComponent(s.id));}}>
     <span className="editionObsImage"><StoryImage story={s} className="editionObsPhoto"/><strong>{String(i+1).padStart(2,'0')}</strong><span>{s.score}/100</span></span>
     <span className="editionObsText"><small>{s.category}{displayStoryPhoto(s)?' · Foto: '+displayStoryPhoto(s)?.source:''}</small><b>{s.title}</b><span>{insight.start?'Inicio '+day(insight.start.day+'T15:00:00Z'):insight.first?'Primer registro '+day(insight.first.day+'T15:00:00Z'):'Inicio sin confirmar'} · {plural(s.count,'medio')}</span></span>
    </button>;
   })}
  </div>
  <section className="editionObsSelected" key={story.id}>
   <div className="editionObsSelectedHead"><div><span className="editionEyebrow">ANÁLISIS DE COBERTURA · NOTICIA {stories.indexOf(story)+1} DE {stories.length}</span><h2>{story.title}</h2><p>{story.summary}</p></div><a className="editionRankAction" href={'/?caso='+encodeURIComponent(story.id)+'&vista=cobertura'}><ChartNoAxesColumn size={17}/>Ficha completa <ArrowUpRight size={14}/></a></div>
   <CoverageInsight id={story.id} articles={story.articles} archive={story.origin==='Kimün'} eventStart={story.eventStart}/>
   <CoverageByDate id={story.id} articles={story.articles} priority={story.score} archive={story.origin==='Kimün'} eventStart={story.eventStart}/>
   <details className="editionObsEvidence"><summary><Newspaper size={17}/> Publicaciones vinculadas ({story.articles.length})</summary><div className="editionObsLinks">{story.articles.map(a=><a key={a.ref} href={a.link} target="_blank" rel="noopener noreferrer"><div><small>{a.source} · {day(a.date)}{a.official?' · Oficial':''}</small><b>{a.title}</b></div><ArrowUpRight size={16}/></a>)}</div></details>
  </section>
 </>;
}
createRoot(document.getElementById('root')!).render(<EditionPage title="Observatorio de las 5 noticias" subtitle="Las cinco noticias más relevantes de la edición. Selecciona cualquiera para ver el análisis actualizado de su cobertura." section="observatorio">{edition=><Observatory edition={edition}/>}</EditionPage>);
