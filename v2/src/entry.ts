// Public views share the current RadarChile edition, while technical legacy views remain explicit.
const path=location.pathname.replace(/\/$/,'')||'/';
if(path==='/'||path==='/index.html'){void import('./fusion/main');}
else if(path==='/ranking'){void import('./fusion/ranking');}
else if(path==='/observatorio'){void import('./fusion/observatory');}
else if(path==='/fuentes'){void import('./fusion/sources-page');}
else{void import('./client/main');}
