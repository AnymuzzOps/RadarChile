import type { Story } from './edition.ts';
/** Prioritize recent topics with actual press evidence, not official-only communiqués.
 * Severity/impact remain the score; number of media is only an evidence gate and tie-breaker.
 */
export function rankForCover<T extends Pick<Story,'score'|'updated'|'count'>>(stories:T[], now:Date):T[] {
 const rank=(items:T[])=>[...items].sort((a,b)=>b.score-a.score||Date.parse(b.updated)-Date.parse(a.updated)||b.count-a.count);
 const age=(s:T)=>now.getTime()-Date.parse(s.updated);
 const recent=stories.filter(s=>age(s)>=-300000&&age(s)<=72*3600000);
 const older=stories.filter(s=>!recent.includes(s)&&age(s)>=-300000);
 return [
   ...rank(recent.filter(s=>s.count>0)),
   ...rank(older.filter(s=>s.count>0)),
   ...rank(recent.filter(s=>s.count===0)),
   ...rank(older.filter(s=>s.count===0)),
 ];
}
