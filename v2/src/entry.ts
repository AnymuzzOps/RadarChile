// The original RadarChile is the home. OpenCode's deeper views stay available on explicit routes.
if(location.pathname==='/' || location.pathname==='/index.html'){
  void import('./fusion/main');
}else{
  void import('./client/main');
}
