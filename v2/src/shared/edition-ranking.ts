import type { Story } from './edition.ts';
/** Rank all topics in the current edition by importance, not a hard 72-hour
 * recency gate. The caller selects the seven-day current window; urgency is
 * already incorporated in the score. Keep press-backed cases above official-only. */
export function rankForCover<T extends Pick<Story,'score'|'updated'|'count'|'publicInterest'>>(stories:T[], now:Date):T[] {
 const valid=stories.filter(s=>{const age=now.getTime()-Date.parse(s.updated);return s.publicInterest?.level!=='excluded'&&Number.isFinite(age)&&age>=-300000;});
 const rank=(items:T[])=>[...items].sort((a,b)=>b.score-a.score||Date.parse(b.updated)-Date.parse(a.updated)||b.count-a.count);
 const relevant=valid.filter(s=>s.publicInterest?.level!=='context'), context=valid.filter(s=>s.publicInterest?.level==='context');
 return [...rank(relevant.filter(s=>s.count>0)),...rank(relevant.filter(s=>s.count===0)),...rank(context.filter(s=>s.count>0)),...rank(context.filter(s=>s.count===0))];
}
