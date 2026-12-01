import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { campusArLaunch } from '../src/lib/campus-ar.ts';

test('native AR supports iPhone and iPad desktop user agents only with Quick Look support', () => {
  assert.deepEqual(campusArLaunch('iPhone', 5, true, 'http://localhost:3000'), { kind: 'ios', href: '/ar/compass-campus.usdz' });
  assert.equal(campusArLaunch('Macintosh', 5, true, 'https://example.com')?.kind, 'ios');
  assert.equal(campusArLaunch('iPhone', 5, false, 'https://example.com'), null);
  assert.equal(campusArLaunch('Macintosh', 0, true, 'https://example.com'), null);
});

test('Android AR needs HTTPS and has a browser fallback', () => {
  assert.equal(campusArLaunch('Android', 5, false, 'http://localhost:3000'), null);
  const launch = campusArLaunch('Android', 5, false, 'https://example.com');
  assert.equal(launch?.kind, 'android');
  assert.match(launch?.href ?? '', /compass-campus\.glb/);
  assert.match(launch?.href ?? '', /browser_fallback_url=/);
});

test('campus assets have native model signatures', () => {
  const glb = readFileSync(new URL('../public/ar/compass-campus.glb', import.meta.url));
  assert.equal(glb.toString('ascii', 0, 4), 'glTF');
  assert.equal(glb.readUInt32LE(8), glb.length);
  const usdz = readFileSync(new URL('../public/ar/compass-campus.usdz', import.meta.url));
  assert.equal(usdz.toString('hex', 0, 4), '504b0304');
});

test('explicit local detail selection uses the detailed asset paths', () => {
  assert.equal(campusArLaunch('iPhone', 5, true, 'http://localhost:3000', true)?.href, '/ar/compass-campus-detail-day.usdz');
  assert.match(campusArLaunch('Android', 5, false, 'https://example.com', true)?.href ?? '', /compass-campus-detail-day\.glb/);
});

test('selected map scene controls detailed native asset for both platforms',()=>{
 for(const mode of ['day','sunset','night'] as const){
  assert.equal(campusArLaunch('iPhone',5,true,'https://example.com',true,mode)?.href,`/ar/compass-campus-detail-${mode}.usdz`);
  assert.ok(campusArLaunch('Android',5,false,'https://example.com',true,mode)?.href.includes(`compass-campus-detail-${mode}.glb`));
 }
});
