import type { PublicInterest } from './public-interest';
import type { StoryPhoto } from './story-photos';
import type { CoverageState } from './coverage';
import type { EventStart } from './event-starts';
export interface Article {ref:string|number;source:string;title:string;link:string;date:string;observed?:string;official?:boolean;dateOnly?:boolean;photoUrl?:string}
export interface SourceState {
 name:string;official:boolean;regional:boolean;url:string;checked:string|null;success:string|null;changed:string|null;next:string;status:string;method:string;fetched:number;inserted:number;failures:number;error:string;interval:number;activity?:{n:number;avgMinutes:number|null}
}
export interface Story {id:string;category:string;region:string;title:string;short:string;image:string;summary:string;evidence:(string|number)[];scores:number[];reason:string;refs:(string|number)[];articles:Article[];media:string[];cut:string;origin:string;credit:string;license:string;original:string;attribution:string;score:number;updated:string;count:number;automatic?:boolean;publicInterest?:PublicInterest;photo?:StoryPhoto;eventStart?:EventStart;coverage?:Record<string,CoverageState>}
export interface Edition {stories:Story[];cover:string[];cut:string;commit:string;total:number;channels:SourceState[];direct?:boolean;lastIngestStatus?:string|null;monitorEnabled?:boolean;monitorRoundMinutes?:number;lastIngestAt?:string|null;rankingComplete?:boolean}
