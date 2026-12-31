import type { Article, Story } from './edition';

export interface StoryPhoto {
  url: string;
  articleUrl: string;
  articleRef: string | number;
  source: string;
  title: string;
}

// Avoid generic assets, tracking pixels, publicity and explicit context photographs.
const generic = /(?:^|[\W_])(?:logos?|favicon|icons?|avatar|sprites?|pixels?|placeholder|default|fallback|banner|publicidad|advertisement|branding|social-share|share-default|no-image|sin-imagen|referencial|ilustrativ[ao]|stock-photo|file-photo)(?:$|[\W_])/i;

export function articlePhotoUrl(raw: unknown, base?: string, caption?: string): string | null {
  if (typeof raw !== 'string' || !raw.trim() || (caption && (generic.test(caption)||/foto(?:grafía)? de (?:archivo|referencia)|imagen de (?:archivo|referencia)|stock photo|file photo/i.test(caption)))) return null;
  try {
    const url = new URL(raw.trim().replace(/&amp;/g, '&'), base);
    if (url.protocol !== 'https:' || url.username || url.password || url.port || !url.hostname.includes('.') ||
        /^\d+(?:\.\d+)+$/.test(url.hostname) || /\.(?:local|localhost)$/.test(url.hostname)) return null;
    let path = url.pathname;
    try { path = decodeURIComponent(path); } catch { /* invalid escape: guard the raw URL */ }
    if (generic.test(path) || /\.(?:svg|gif|ico|mp[34]|pdf|js|css)(?:$|\/)/i.test(path) ||
        /(?:^|[\W_])(?:[1-9]x[1-9]|spacer)(?:$|[\W_])/i.test(path)) return null;
    if (!path || path === '/') return null;
    url.hash = '';
    return url.href;
  } catch { return null; }
}

export function photoKey(url: string): string {
  try { const u = new URL(url); return u.hostname.toLowerCase() + u.pathname; } catch { return url; }
}

function titleTerms(title: string): Set<string> {
  const stop = new Set(['para','como','esta','este','sobre','desde','tras','ante','entre','donde','porque','noticia','noticias','chile','dijo','dice']);
  return new Set(title.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().split(/[^a-z0-9]+/).filter(w => w.length>=4 && !stop.has(w)));
}

export function photoTitleOverlap(a: string,b: string): number {
  if(a.trim()&&a.trim().toLowerCase()===b.trim().toLowerCase())return 1;
  const x=titleTerms(a),y=titleTerms(b);
  if(!x.size||!y.size)return 0;
  const overlap=[...x].filter(w=>y.has(w)).length;
  return overlap>=2||x.size===1&&overlap===1 ? overlap/Math.max(x.size,y.size) : 0;
}

export function chooseStoryPhoto(story: Pick<Story,'title'|'articles'|'evidence'>, blocked: ReadonlySet<string> = new Set()): StoryPhoto | undefined {
  const ranked = story.articles.map(a => ({a, url: articlePhotoUrl(a.photoUrl), relevance: photoTitleOverlap(story.title,a.title)}))
    .filter((v):v is {a:Article;url:string;relevance:number}=>Boolean(v.url)&&v.relevance>=.2&&!blocked.has(photoKey(v.url!)))
    .sort((x,y)=>y.relevance-x.relevance || Number(story.evidence.includes(y.a.ref))-Number(story.evidence.includes(x.a.ref)) ||
      Number(Boolean(x.a.official))-Number(Boolean(y.a.official)) || Date.parse(y.a.date)-Date.parse(x.a.date));
  const best=ranked[0];
  if(!best)return undefined;
  return {url:best.url,articleUrl:best.a.link,articleRef:best.a.ref,source:best.a.source,title:best.a.title};
}

// Suppress social/share placeholders repeatedly attached to unrelated events.
export function sharedStoryImages(stories: ReadonlyArray<Pick<Story,'id'|'articles'>>): Set<string> {
  const seen=new Map<string,Set<string>>();
  for(const story of stories) for(const a of story.articles) {
    const url=articlePhotoUrl(a.photoUrl);
    if(!url)continue;
    const key=photoKey(url),ids=seen.get(key)??new Set<string>();
    ids.add(story.id);seen.set(key,ids);
  }
  return new Set([...seen].filter(([,ids])=>ids.size>1).map(([key])=>key));
}

// Verify provenance again at presentation time, including older cached editions.
export function displayStoryPhoto(story: Story): StoryPhoto | undefined {
  const p=story.photo;
  if(!p||!articlePhotoUrl(p.url)||!/^https:\/\//i.test(p.articleUrl))return undefined;
  const a=story.articles.find(a=>a.ref===p.articleRef&&a.link===p.articleUrl&&a.source===p.source&&a.title===p.title&&articlePhotoUrl(a.photoUrl)===articlePhotoUrl(p.url));
  return a?p:undefined;
}
