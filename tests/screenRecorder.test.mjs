import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ScreenRecorder, chooseMime, timeText, filenameFor } from '../src/screenRecorder.mjs';
class Track extends EventTarget {
  constructor() {super(); this.readyState='live';this.stopped=false;}
  stop(){this.stopped=true;this.readyState='ended';}
  end(){this.readyState='ended';this.dispatchEvent(new Event('ended'));}
}
function stream(audio=true){
 const v=new Track(),a=new Track();return {v,a,getVideoTracks:()=>[v],getAudioTracks:()=>audio?[a]:[],getTracks:()=>audio?[v,a]:[v]};
}
class Recorder extends EventTarget {
 static isTypeSupported(t){return t.startsWith('video/webm');}
 constructor(s,opt={}){super();this.stream=s;this.mimeType=opt.mimeType||'video/webm';this.state='inactive';}
 start(){this.state='recording';} pause(){this.state='paused';} resume(){this.state='recording';}
 chunk(size=20){const e=new Event('dataavailable');e.data=new Blob([new Uint8Array(size)],{type:this.mimeType});this.dispatchEvent(e);}
 stop(){this.state='inactive';queueMicrotask(()=>{this.chunk(10);this.dispatchEvent(new Event('stop'));});}
}
function setup(opts={}){
 let now=1000;let made=0,revoked=[];const s=stream();let captures=0;const c=new ScreenRecorder({mediaDevices:{getDisplayMedia: async(o)=>{captures++;assert.equal(o.video.frameRate.max,30);assert.equal(o.audio,true);return s;}},Recorder,urls:{createObjectURL:()=>`blob:test-${++made}`,revokeObjectURL:u=>revoked.push(u)},now:()=>now,...opts});return {c,s,revoked,advance:x=>now+=x,captures:()=>captures};
}
test('format, filename and clock',()=>{assert.match(chooseMime(Recorder),/^video\/webm/);assert.match(filenameFor('video/mp4'),/\.mp4$/);assert.equal(timeText(3661000),'01:01:01');});
test('explicit start, pause, resume, stop release tracks and finalize',async()=>{const {c,s,advance,captures}=setup();assert.equal(captures(),0);await c.start();assert.equal(c.state,'recording');advance(2000);c.togglePause();assert.equal(c.state,'paused');advance(5000);assert.equal(c.totalMs(),2000);c.togglePause();advance(1000);assert.equal(c.totalMs(),3000);c.session.recorder.chunk(30);c.stop('',true);await Promise.resolve();assert.equal(c.state,'ready');assert.equal(c.result.size,40);assert.equal(c.intentDownload,true);assert.equal(s.v.stopped,true);assert.equal(s.a.stopped,true);});
test('permission cancellation is harmless',async()=>{const {c}=setup({mediaDevices:{getDisplayMedia:async()=>{throw new DOMException('cancel','NotAllowedError');}}});assert.equal(await c.start(),false);assert.equal(c.state,'error');assert.equal(c.session,null);});
test('unsupported browser explains fallback',async()=>{const {c}=setup({mediaDevices:{}});assert.equal(await c.start(),false);assert.match(c.message,/HP/);});
test('native stop sharing finalizes without auto-download',async()=>{const {c,s}=setup();await c.start();s.v.end();await Promise.resolve();assert.equal(c.state,'ready');assert.equal(c.intentDownload,false);assert.equal(s.a.stopped,true);});
test('memory cap stops and preserves available data',async()=>{const {c}=setup({maxBytes:25});await c.start();c.session.recorder.chunk(26);await Promise.resolve();assert.equal(c.state,'ready');assert.match(c.message,/Batas ukuran/);});
test('duration limit stops',async()=>{const {c,advance}=setup({maxMs:1000});await c.start();advance(1001);c.tick();await Promise.resolve();assert.equal(c.state,'ready');});
test('start prevented during recording and capture is one stream',async()=>{const {c,captures}=setup();await c.start();assert.equal(await c.start(),false);assert.equal(captures(),1);c.stop();await Promise.resolve();});
test('failed constructors release all capture tracks',async()=>{class Fail{constructor(){throw new Error('unsupported');}}const {c,s}=setup({Recorder:Fail});assert.equal(await c.start(),false);assert(s.a.stopped);assert(s.v.stopped);});
test('native stop event independently completes active recorder',async()=>{const {c,s,advance}=setup();await c.start();advance(1000);c.session.recorder.stop();await Promise.resolve();assert.equal(c.state,'ready');assert.equal(c.elapsed,1000);assert(s.v.stopped);});
