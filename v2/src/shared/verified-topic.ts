const fold=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
/** Match each headline to the actual event, not merely its broad cluster. */
export function matchesVerifiedTopic(id:string,patterns:string[],headline:string):boolean{
 const text=fold(headline);
 if(id==='actual-los-bronces')return /los bronces|mapocho/.test(text)&&/derram|contamina|emergencia|anglo american|minera|crisis/.test(text);
 if(id==='actual-paine')return /incendio|fuego/.test(text)&&/\bpaine\b/.test(text)&&!/torres del paine/.test(text);
 if(id==='actual-listeria')return /listeria/.test(text)&&/queso de cabeza|hinojosa/.test(text);
 if(id==='actual-lampa')return /incendio|fuego|alerta roja/.test(text)&&/\blampa\b|lamparaiso/.test(text);
 return patterns.every(term=>text.includes(term));
}
export function samePreventiveAlert(title:string,headline:string):boolean{
 return !/boton rojo/.test(fold(title))||/boton rojo/.test(fold(headline));
}
