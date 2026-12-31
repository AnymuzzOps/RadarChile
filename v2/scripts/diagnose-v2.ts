import { SOURCES } from '../src/shared/sources';
import { fetchSourceItems } from '../src/worker/parsers';
const out:unknown[]=[];
for(let i=0;i<SOURCES.length;i+=4){
  await Promise.all(SOURCES.slice(i,i+4).map(async source=>{
    const r=await fetchSourceItems(source,{now:new Date(),maxAgeDays:7,hydrationBudget:{remaining:source.feedKind==='html'?2:0}});
    out.push({id:source.id,ok:r.error===null,status:r.status,items:r.items.length,error:r.error});
  }));
}
console.log('RADAR_V2_SOURCE_DIAGNOSTIC '+JSON.stringify(out));
