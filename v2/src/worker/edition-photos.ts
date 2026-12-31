import type { Edition, Article } from '../shared/edition';
import { SOURCES } from '../shared/sources';
import { articlePhotoUrl,chooseStoryPhoto,photoTitleOverlap,sharedStoryImages } from '../shared/story-photos.ts';
import { fetchText,parseArticleHtml } from './parsers';

function sourceFor(a:Article) {
  try {
    const link=new URL(a.link);
    if(link.protocol!=='https:'||link.username||link.password||link.port)return undefined;
    const hostname=link.hostname.replace(/^www\./,'');
    return SOURCES.find(s=>[s.homepage,s.feedUrl].some(raw=>new URL(raw).hostname.replace(/^www\./,'')===hostname));
  }catch{return undefined;}
}
function sameArticle(a:string,b:string):boolean {
  try{
    const x=new URL(a),y=new URL(b);
    const path=(u:URL)=>u.pathname.replace(/^\/amp\//,'/').replace(/\/$/,'');
    return x.hostname.replace(/^www\./,'')===y.hostname.replace(/^www\./,'')&&path(x)===path(y);
  }catch{return false;}
}

// Prioritize the five selected stories. Never browse unrelated sites, reuse an
// image from a different article, or override a publisher's robots/403 policy.
export async function enrichCoverPhotos(edition:Edition):Promise<void>{
  const stories=edition.cover.flatMap(id=>edition.stories.filter(s=>s.id===id));
  const blocked=sharedStoryImages(edition.stories);
  const used=new Set(blocked);
  for(const story of stories){
    story.photo=chooseStoryPhoto(story,used);
    if(story.photo)continue;
    // Use article-specific metadata only, within three eligible article requests per cover.
    const eligible=story.articles.filter(a=>!a.official&&sourceFor(a))
      .sort((a,b)=>photoTitleOverlap(story.title,b.title)-photoTitleOverlap(story.title,a.title)||
        Number(story.evidence.includes(b.ref))-Number(story.evidence.includes(a.ref))||Date.parse(b.date)-Date.parse(a.date));
    for(const a of eligible.slice(0,3)){
      const source=sourceFor(a);if(!source)continue;
      const response=await fetchText(a.link,10000);
      if(!response.ok)continue;
      const meta=parseArticleHtml(response.text,a.link,source);
      const url=articlePhotoUrl(meta.imageUrl);
      if(!url||photoTitleOverlap(a.title,meta.title)<.4||
         (meta.canonicalUrl&&!sameArticle(meta.canonicalUrl,a.link)))continue;
      a.photoUrl=url;
      story.photo=chooseStoryPhoto(story,used);
      if(story.photo)break;
    }
  }
  // If the same supposedly article-specific image was reused by unrelated articles,
  // suppress it rather than showing a likely default or stock picture.
  const finalBlocked=sharedStoryImages(edition.stories);
  for(const story of edition.stories)story.photo=chooseStoryPhoto(story,finalBlocked);
}
