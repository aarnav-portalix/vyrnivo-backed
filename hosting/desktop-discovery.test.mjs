import test from 'node:test';
import assert from 'node:assert/strict';
import {indexedInstagram} from '../worker/ig-index.mjs';
import {findReels} from '../worker/reels.mjs';

test('Instagram provider failure is not reported as successful empty search',async()=>{
 const req=new Request('https://example.com/api/search/instagram?q=fixture-unavailable');
 const r=await indexedInstagram(req,{fetcher:async()=>new Response('unavailable',{status:503})});
 assert.equal(r.status,503);
 assert.equal((await r.json()).diagnostics.availableProviders,0);
});
test('Instagram index returns relevant valid public listing',async()=>{
 const req=new Request('https://example.com/api/search/instagram?q=fixture-origami');
 const rss='<rss><channel><item><title>Fixture origami</title><link>https://www.instagram.com/reel/ABC123456/</link><description>Origami video</description></item></channel></rss>';
 const r=await indexedInstagram(req,{fetcher:async()=>new Response(rss)});
 assert.equal(r.status,200);
 assert.equal((await r.json()).items[0].url,'https://www.instagram.com/reel/ABC123456/');
});
test('Reel lookup returns direct link without querying index',async()=>{
 const req=new Request('https://example.com/api/search/instagram?q='+encodeURIComponent('https://www.instagram.com/reel/ABC123456/'));
 const r=await findReels(req,{searchIndex:async()=>{throw Error('must not be called')}});
 assert.equal(r.status,200);
 assert.equal((await r.json()).items.length,1);
});
test('Reel search distinguishes unavailable providers',async()=>{
 const req=new Request('https://example.com/api/search/instagram?q=fixture-unavailable-worker');
 const r=await findReels(req,{searchIndex:async()=>new Response('unavailable',{status:503})});
 assert.equal(r.status,503);
 assert.equal((await r.json()).diagnostics.availableSources,0);
});
