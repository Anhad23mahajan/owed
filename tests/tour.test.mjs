import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {steps,placement} from '../owed/tour.js';

const rect = (left,top,width,height) =>
  ({left,top,width,height,right:left+width,bottom:top+height});

test('Each menu shortcut opens a distinct point within the tour',()=>{
  const html=readFileSync(new URL('../owed/index.html',import.meta.url),'utf8');
  const ids=steps.map(([id])=>id);
  const links=Array.from(html.matchAll(/data-tour-start="([^"]+)"/g),m=>m[1]);
  assert.equal(new Set(ids).size,steps.length);
  assert.deepEqual(links,['demo','check','personal','rules']);
  assert.ok(links.every(x=>ids.includes(x)));
  for(const [,page,selector,title,copy] of steps){
    assert.ok(['demo','personal','activity','rules'].includes(page));
    assert.ok(selector && title && copy);
  }
});
test('Pointer stays on the control and the card fits above, below or to the side',()=>{
  for(const [vw,vh] of [[320,568],[360,640],[390,844],[768,1024],[1165,747],[1440,900],[640,320],[568,320],[844,390]]){
    for(const ww of [38,128,225]){
      for(const x of [14,(vw-ww)/2,vw-ww-14]){
        for(const y of [11,Math.floor(vh/2)-22,vh-56]){
          const r=rect(x,y,ww,43);
          const w=Math.min(358,vw-24), h=280;
          const p=placement(r,w,h,vw,vh);
          const shown=Math.min(h,p.limit);
          assert.ok(p.left>=12 && p.top>=12 && p.left+w<=vw-12 && p.top+shown<=vh-12);
          assert.ok(p.left+w<=r.left-22 || p.left>=r.right+22 ||
            p.top+shown<=r.top-22 || p.top>=r.bottom+22);
          assert.ok(shown>0);
          if(['below','above'].includes(p.side)) {
            assert.ok(p.left+p.tip>=r.left && p.left+p.tip<=r.right);
          } else {
            assert.ok(p.top+p.tip>=r.top && p.top+p.tip<=r.bottom);
          }
        }
      }
    }
  }
});
test('Uses horizontal space on a short landscape screen',()=>{
  assert.equal(placement(rect(32,160,150,45),358,238,740,360).side,'right');
  assert.equal(placement(rect(615,160,95,45),358,238,740,360).side,'left');
});
