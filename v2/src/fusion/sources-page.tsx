import { createRoot } from 'react-dom/client';
import { EditionPage } from './edition-page';
import { HealthPanel } from './health';
createRoot(document.getElementById('root')!).render(<EditionPage title="Fuentes y medios" subtitle="Estado real de las últimas consultas del monitor de RadarChile." section="fuentes">{edition=><div className="editionSources"><HealthPanel channels={edition.channels} monitorEnabled={edition.monitorEnabled} monitorRoundMinutes={edition.monitorRoundMinutes} lastIngestAt={edition.lastIngestAt}/></div>}</EditionPage>);
