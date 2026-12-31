import test from 'node:test';
import assert from 'node:assert/strict';
import type { Article,Story } from '../src/shared/edition.ts';
import { articlePhotoUrl,chooseStoryPhoto,displayStoryPhoto,sharedStoryImages,photoTitleOverlap } from '../src/shared/story-photos.ts';

const a:Article={ref:'a',source:'Medio A',title:'Incendio forestal en Lampa deja viviendas afectadas',link:'https://a.example/noticia-a',date:'2026-12-30T12:00:00Z',photoUrl:'https://cdn.a.example/lampa-incendio.jpg'};
const b:Article={ref:'b',source:'Medio B',title:'Cierre de tránsito urbano por obras',link:'https://b.example/noticia-b',date:'2026-12-31T12:00:00Z',photoUrl:'https://cdn.b.example/cierre-vial.png'};
const story=(articles:Article[],id='s')=>({id,title:a.title,articles,evidence:articles.map(a=>a.ref)} as Story);
test('Only a publication-specific photo is eligible, with its exact link and credit',()=>{
 const s=story([a,b]);
 const p=chooseStoryPhoto(s);
 assert.deepEqual(p,{url:a.photoUrl,articleRef:a.ref,articleUrl:a.link,source:a.source,title:a.title});
 assert.equal(displayStoryPhoto({...s,photo:p}),p);
});
test('A removed article cannot supply the verified story image',()=>{
 const s=story([a,b]);
 const photo=chooseStoryPhoto(s);
 assert.equal(displayStoryPhoto({...s,articles:[b],photo}),undefined);
});
test('Never falls back to the legacy contextual photograph fields',()=>{
 const s={...story([]),image:'andes',credit:'Unsplash'};
 assert.equal(chooseStoryPhoto(s),undefined);
 assert.equal(displayStoryPhoto(s),undefined);
});
test('Default images, referential captions, insecure URLs and tracking pixels are ineligible',()=>{
 for(const url of ['https://cdn.example/default.jpg','https://cdn.example/logo-portal.png','https://cdn.example/imagen_referencial.jpg','https://cdn.example/pixel.gif','http://cdn.example/foto.jpg','data:image/jpeg;base64,000','https://127.0.0.1/foto.jpg'])assert.equal(articlePhotoUrl(url),null,url);
 assert.equal(articlePhotoUrl('https://cdn.example/photo-123.jpg',undefined,'Foto referencial'),null);
 assert.equal(articlePhotoUrl('https://cdn.example/lampa-incendio.jpg'),'https://cdn.example/lampa-incendio.jpg');
});
test('Suppress repeated photos across unrelated stories, even with resized query strings',()=>{
 const x=story([a],'x'),y=story([{...b,photoUrl:a.photoUrl+'?width=400'}],'y');
 const blocked=sharedStoryImages([x,y]);
 assert.equal(chooseStoryPhoto(x,blocked),undefined);
 assert.equal(chooseStoryPhoto(y,blocked),undefined);
});
test('Article title matching identifies publication metadata, not the homepage or a different news item',()=>{
 assert.ok(photoTitleOverlap(a.title,'Incendio forestal en Lampa deja varias viviendas afectadas | Medio A')>=.4);
 assert.equal(photoTitleOverlap(a.title,'Inicio | Noticias de Chile'),0);
 assert.equal(photoTitleOverlap(a.title,b.title),0);
});

test('A photo from a weakly related clustered title is not borrowed for the event',()=>{
 assert.equal(chooseStoryPhoto(story([b])),undefined);
});
