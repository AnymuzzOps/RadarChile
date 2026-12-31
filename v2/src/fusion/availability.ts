import type { SourceState, Story } from '../shared/edition'
import { coverageState,COVERAGE_LABELS } from '../shared/coverage'
export function state(c?:SourceState) {
 if(!c?.checked)return 'Pendiente'
 if(c.status==='error')return 'Inaccesible'
 if(!c.success||Date.now()-Date.parse(c.success)>2*3600000)return 'Consulta vencida'
 return 'Disponible'
}
export function mark(s:Story,name:string,channels:SourceState[]){
 if(s.articles.some(a=>a.source===name&&!a.official))return 'Con cobertura'
 if(s.origin==='Kimün')return 'Sin detección'
 if(s.coverage?.[name]) return COVERAGE_LABELS[s.coverage[name]]
 const c=channels.find(x=>x.name===name)
 return COVERAGE_LABELS[coverageState(false,c?{last_fetch_at:c.checked,last_success_at:c.success,last_error:c.status==='error'?c.error||'error':null}:undefined,s.articles[0].date,new Date())]
}
