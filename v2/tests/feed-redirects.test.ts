import test from 'node:test';
import assert from 'node:assert/strict';
import { fetchText } from '../src/worker/parsers.ts';

const ALLOW = 'User-agent: *\nAllow: /\n';
const DENY = 'User-agent: *\nDisallow: /feed/\n';
const redirect = (location: string) => new Response(null, { status: 301, headers: { location } });
const text = (body: string) => new Response(body, { status: 200 });

function fixture(routes: Record<string, () => Response>) {
  const calls: string[] = [];
  const fetchMock = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push(url);
    assert.equal(init?.redirect, 'manual');
    assert.match(String((init?.headers as Record<string,string>)?.['user-agent']), /^RadarChile\//);
    const route = routes[url];
    assert.ok(route, 'Unexpected URL ' + url);
    return route();
  };
  return { calls, fetchMock };
}

test('follows feed 301 and checks the canonical URL robots first', async (t) => {
  const base = 'https://redirect.example';
  const www = 'https://www.redirect.example';
  const f = fixture({
    [base + '/robots.txt']: () => text(ALLOW),
    [base + '/feed']: () => redirect(www + '/feed/'),
    [www + '/robots.txt']: () => text(ALLOW),
    [www + '/feed/']: () => text('<rss/>'),
  });
  t.mock.method(globalThis, 'fetch', f.fetchMock);
  const result = await fetchText(base + '/feed');
  assert.equal(result.ok, true);
  assert.deepEqual(f.calls, [base+'/robots.txt',base+'/feed',www+'/robots.txt',www+'/feed/']);
});

test('follows a canonical robots.txt redirect and applies it to the original publisher', async (t) => {
  const base='https://robots-redirect.example', www='https://www.robots-redirect.example';
  const f = fixture({
    [base+'/robots.txt']: () => redirect(www+'/robots.txt'),
    [www+'/robots.txt']: () => text(DENY),
  });
  t.mock.method(globalThis, 'fetch', f.fetchMock);
  assert.equal((await fetchText(base+'/feed/')).error, 'ruta_excluida_por_robots');
  assert.deepEqual(f.calls,[base+'/robots.txt',www+'/robots.txt']);
});

test('blocks HTTPS feed redirect to a disallowed canonical path', async (t) => {
  const base='https://deny-redirect.example';
  const f=fixture({[base+'/robots.txt']:()=>text(DENY),[base+'/feed']:()=>redirect('/feed/')});
  t.mock.method(globalThis,'fetch',f.fetchMock);
  assert.equal((await fetchText(base+'/feed')).error,'ruta_excluida_por_robots');
  assert.deepEqual(f.calls,[base+'/robots.txt',base+'/feed']);
});

test('does not follow redirects outside the explicitly trusted publisher host or HTTPS', async (t) => {
  for (const [i, target] of ['https://evil.example/feed/','http://unsafe.example/feed/','https://127.0.0.1/feed/'].entries()) {
    const base='https://unsafe-'+i+'.example';
    const f=fixture({[base+'/robots.txt']:()=>text(ALLOW),[base+'/feed']:()=>redirect(target)});
    const m=t.mock.method(globalThis,'fetch',f.fetchMock);
    assert.equal((await fetchText(base+'/feed')).error,'redireccion_no_permitida');
    assert.deepEqual(f.calls,[base+'/robots.txt',base+'/feed']);
    m.mock.restore();
  }
});

test('robots 403 keeps both aliases blocked and does not fetch the feed',async(t)=>{
  const base='https://blocked.example', www='https://www.blocked.example';
  const f=fixture({[base+'/robots.txt']:()=>new Response(null,{status:403})});
  t.mock.method(globalThis,'fetch',f.fetchMock);
  assert.equal((await fetchText(base+'/feed/')).error,'robots_HTTP_403');
  assert.equal((await fetchText(www+'/feed/')).error,'pausa_por_estado_HTTP');
  assert.deepEqual(f.calls,[base+'/robots.txt']);
});

test('feed 429 is not retried or followed',async(t)=>{
  const base='https://limited.example';
  const f=fixture({[base+'/robots.txt']:()=>text(ALLOW),[base+'/feed/']:()=>new Response(null,{status:429,headers:{'retry-after':'86400'}})});
  t.mock.method(globalThis,'fetch',f.fetchMock);
  assert.equal((await fetchText(base+'/feed/')).status,429);
  assert.equal((await fetchText(base+'/feed/')).error,'pausa_por_estado_HTTP');
  assert.deepEqual(f.calls,[base+'/robots.txt',base+'/feed/']);
});

test('redirect loops are bounded',async(t)=>{
  const base='https://loop.example';
  const f=fixture({[base+'/robots.txt']:()=>text(ALLOW),[base+'/feed/']:()=>redirect('/feed/')});
  t.mock.method(globalThis,'fetch',f.fetchMock);
  assert.equal((await fetchText(base+'/feed/')).error,'demasiadas_redirecciones');
  assert.equal(f.calls.length,6); // robots and the initial request plus four hops
});
