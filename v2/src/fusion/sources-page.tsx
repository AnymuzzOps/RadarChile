import type {Edition} from '../shared/edition';
import { HealthPanel } from './health';
export function SourcesPage({edition}:{edition:Edition}){
 return <div className="editionSources"><HealthPanel channels={edition.channels} monitorEnabled={edition.monitorEnabled} monitorRoundMinutes={edition.monitorRoundMinutes} lastIngestAt={edition.lastIngestAt}/></div>;
}
