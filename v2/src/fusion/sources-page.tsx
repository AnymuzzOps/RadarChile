import type {Edition} from '../shared/edition';
import { HealthPanel } from './health';
import { MediaComparison } from './coverage-gaps';
import { coverageAlerts } from '../shared/media-audit';
import { AlertTriangle,ArrowUpRight } from 'lucide-react';
export function SourcesPage({edition}:{edition:Edition}){
 const alerts=coverageAlerts(edition);
 return <div className="editionSources"><a className="coverageAlertCta" href="/alertas"><AlertTriangle size={21}/><div><strong>Alertas de cobertura</strong><small>{alerts.alertCases} noticias con alertas · {alerts.missingMedia} medios sin coincidencia · {alerts.lateMedia} con registro posterior. Ver nombres y evidencia.</small></div><ArrowUpRight size={18}/></a><MediaComparison edition={edition}/><HealthPanel channels={edition.channels} monitorEnabled={edition.monitorEnabled} monitorRoundMinutes={edition.monitorRoundMinutes} lastIngestAt={edition.lastIngestAt}/></div>;
}
