/** Volume of detected articles, not an estimate of audience or homepage placement. */
import type { Article } from './edition.ts';
const dayFormatter = new Intl.DateTimeFormat('en-CA', { timeZone:'America/Santiago', year:'numeric', month:'2-digit', day:'2-digit' });
export function localDay(value:string):string {
  const parts=dayFormatter.formatToParts(new Date(value));
  const part=(type:string)=>parts.find(p=>p.type===type)?.value;
  return [part('year'),part('month'),part('day')].join('-');
}
export function coverageByDay(articles:Pick<Article,'source'|'date'|'link'|'official'>[], documentedStart?:string) {
  const dates=new Map<string,Map<string,number>>(), totals=new Map<string,number>(), seen=new Set<string>();
  for (const a of articles) {
    if(a.official || !Number.isFinite(Date.parse(a.date)) || !a.link) continue;
    const key=a.source+'|'+a.link.replace(/#.*$/,'');
    if(seen.has(key)) continue;
    seen.add(key);
    const day=localDay(a.date);
    const values=dates.get(day)??new Map<string,number>();
    values.set(a.source,(values.get(a.source)??0)+1);dates.set(day,values);
    totals.set(a.source,(totals.get(a.source)??0)+1);
  }
  // Extend the domain back to the documented occurrence even when no press
  // article was captured that day. No synthetic publications are introduced.
  const validStart=typeof documentedStart==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(documentedStart)&&Number.isFinite(Date.parse(documentedStart+'T00:00:00Z'))&&new Date(documentedStart+'T00:00:00Z').toISOString().slice(0,10)===documentedStart;
  const sorted=[...new Set([...dates.keys(),...(validStart?[documentedStart!]:[])])].sort();
  const days:{day:string;total:number;sources:{name:string;count:number}[]}[]=[];
  if(sorted.length) {
    // Enumerate calendar dates in UTC, after conversion to Chile date, so DST does not skip days.
    for(let d=Date.parse(sorted[0]+'T00:00:00Z'),end=Date.parse(sorted.at(-1)!+'T00:00:00Z');d<=end;d+=86400000) {
      const day=new Date(d).toISOString().slice(0,10);
      const sources=[...(dates.get(day)??[])].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'es'));
      days.push({day,total:sources.reduce((sum,s)=>sum+s.count,0),sources});
    }
  }
  const peak=days.reduce<(typeof days)[number]|null>((best,d)=>d.total>0&&(!best||d.total>best.total)?d:best,null);
  return {days,peak,totals:[...totals].map(([name,count])=>({name,count})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name,'es'))};
}

/** Preserve the complete chronological domain, but group long histories into
 * readable weekly/monthly buckets. Exact day counts and the daily peak remain
 * available separately; every bucket contains its own day records. */
export function coveragePeriods(days:ReturnType<typeof coverageByDay>['days']){
 const unit=days.length>365?'mes':days.length>90?'semana':'día';
 const groups=new Map<string,typeof days>();
 for(const day of days){
   const date=new Date(day.day+'T00:00:00Z');
   if(unit==='semana')date.setUTCDate(date.getUTCDate()-((date.getUTCDay()+6)%7));
   const key=unit==='mes'?day.day.slice(0,7):unit==='semana'?date.toISOString().slice(0,10):day.day;
   groups.set(key,[...(groups.get(key)??[]),day]);
 }
 return {unit,periods:[...groups.values()].map(group=>{
  const sources=new Map<string,number>();
  for(const d of group)for(const s of d.sources)sources.set(s.name,(sources.get(s.name)??0)+s.count);
  const best=group.reduce((a,b)=>b.total>a.total?b:a);
  return {day:group[0].day,end:group.at(-1)!.day,days:group,selectDay:best.day,total:group.reduce((a,d)=>a+d.total,0),sources:[...sources].map(([name,count])=>({name,count}))};
 })};
}
