import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {PassThrough} from 'node:stream';
import {readFile} from 'node:fs/promises';
import {probeVideoHeight} from './video-quality.mjs';

test('VXE measures 1080p equally for vertical and horizontal media',async()=>{
 for(const [width,height] of [[1080,1920],[1920,1080],[360,640]]){
  const spawnProcess=(_command,args)=>{
   assert.ok(args.includes('stream=width,height'));
   const proc=new EventEmitter();proc.stdout=new PassThrough();
   queueMicrotask(()=>{proc.stdout.end(JSON.stringify({streams:[{width,height}]}));proc.emit('close',0)});
   return proc;
  };
  assert.equal(await probeVideoHeight('fixture.mp4',{spawnProcess}),Math.min(width,height));
 }
});
test('VXE does not claim a resolution when probing fails',async()=>{
 const spawnProcess=()=>{const proc=new EventEmitter();proc.stdout=new PassThrough();queueMicrotask(()=>{proc.stdout.end('invalid');proc.emit('close',1)});return proc};
 assert.equal(await probeVideoHeight('fixture.mp4',{spawnProcess}),null);
});
test('PWA manifest contains valid generated PNG home-screen assets',async()=>{
 const manifest=JSON.parse(await readFile(new URL('../src/manifest.webmanifest',import.meta.url),'utf8'));
 assert.equal(manifest.display,'standalone');
 assert.equal(manifest.id,'/');
 for(const size of [180,192,512]){
  const png=await readFile(new URL('../dist/icon-'+size+'.png',import.meta.url));
  assert.deepEqual([...png.subarray(0,8)],[137,80,78,71,13,10,26,10]);
  assert.equal(png.readUInt32BE(16),size);
  assert.equal(png.readUInt32BE(20),size);
 }
 const worker=(await import('../dist/server/index.js')).default;
 const response=await worker.fetch(new Request('https://example.com/icon-192.png'));
 assert.equal(response.headers.get('content-type'),'image/png');
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(new URL('../dist/icon-192.png',import.meta.url)));
});
