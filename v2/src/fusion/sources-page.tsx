import type {Edition} from '../shared/edition';
import { HealthPanel } from './health';
import { MediaComparison } from './coverage-gaps';
export function SourcesPage({edition}:{edition:Edition}){
 return <div className="editionSources"><MediaComparison edition={edition}/><HealthPanel channels={edition.channels} monitorEnabled={edition.monitorEnabled} monitorRoundMinutes={edition.monitorRoundMinutes} lastIngestAt={edition.lastIngestAt}/></div>;
}
