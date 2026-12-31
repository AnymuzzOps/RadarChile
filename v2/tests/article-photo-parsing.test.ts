import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFeed,parseArticleHtml,parseNewsSitemap } from '../src/worker/parsers.ts';
import type { SourceDefinition } from '../src/shared/types.ts';

const source:SourceDefinition={id:'test',name:'Medio',shortName:'Medio',type:'nacional',region:null,homepage:'https://medio.example/',feedUrl:'https://medio.example/feed/',feedKind:'rss',description:'fixture',verifiedAt:'2026-12-31'};
const url='https://medio.example/2026/12/30/noticia';
const jpg='https://medio.example/fotos/incendio-lampa.jpg';
const title='Incendio forestal en Lampa deja viviendas afectadas';
const date='Wed, 30 Dec 2026 12:00:00 GMT';
test('Reads explicit per-item RSS image, not the channel logo',()=>{
 const xml='<rss xmlns:media="http://search.yahoo.com/mrss/"><channel><image><url>https://medio.example/logo.jpg</url></image><item><title>'+title+'</title><link>'+url+'</link><pubDate>'+date+'</pubDate><media:content url="'+jpg+'" type="image/jpeg"/></item></channel></rss>';
 assert.equal(parseFeed(xml,source)[0].imageUrl,jpg);
});
test('Does not select an arbitrary image in HTML feed description',()=>{
 const xml='<rss><channel><item><title>'+title+'</title><link>'+url+'</link><pubDate>'+date+'</pubDate><description><![CDATA[<img src="https://medio.example/recomendado.jpg">]]></description></item></channel></rss>';
 assert.equal(parseFeed(xml,source)[0].imageUrl,null);
});
test('Article metadata supplies the related image; arbitrary body img and generic OG do not',()=>{
 const body='<title>'+title+'</title><img src="https://medio.example/otra-noticia.jpg">';
 assert.equal(parseArticleHtml(body,url,source).imageUrl,null);
 assert.equal(parseArticleHtml('<meta property="og:image" content="'+jpg+'">'+body,url,source).imageUrl,jpg);
 assert.equal(parseArticleHtml('<meta property="og:image" content="https://medio.example/default.jpg">'+body,url,source).imageUrl,null);
 assert.equal(parseArticleHtml('<meta property="og:image" content="'+jpg+'"><meta property="og:image:alt" content="Foto referencial">'+body,url,source).imageUrl,null);
});
test('Sitemap accepts article images but rejects referential captions',()=>{
 const xml='<urlset xmlns:image="http://www.google.com/schemas/sitemap-image/1.1" xmlns:news="http://www.google.com/schemas/sitemap-news/0.9"><url><loc>'+url+'</loc><news:news><news:publication_date>2026-12-30T12:00:00Z</news:publication_date><news:title>'+title+'</news:title></news:news><image:image><image:loc>'+jpg+'</image:loc><image:caption>Foto referencial</image:caption></image:image></url></urlset>';
 assert.equal(parseNewsSitemap(xml,source)[0].imageUrl,null);
});
