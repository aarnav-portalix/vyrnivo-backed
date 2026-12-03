import React,{useState,useEffect,useRef} from 'react';

function encodeWav(buffer){
 const channels=buffer.numberOfChannels, frames=buffer.length, bytes=frames*channels*2;
 if(channels<1||channels>8||bytes>100*1024*1024)throw Error('Decoded audio exceeds the 100 MB output limit.');
 const out=new ArrayBuffer(44+bytes),d=new DataView(out);
 const text=(offset,value)=>{for(let i=0;i<value.length;i++)d.setUint8(offset+i,value.charCodeAt(i))};
 text(0,'RIFF');d.setUint32(4,36+bytes,true);text(8,'WAVE');text(12,'fmt ');d.setUint32(16,16,true);
 d.setUint16(20,1,true);d.setUint16(22,channels,true);d.setUint32(24,buffer.sampleRate,true);d.setUint32(28,buffer.sampleRate*channels*2,true);d.setUint16(32,channels*2,true);d.setUint16(34,16,true);text(36,'data');d.setUint32(40,bytes,true);
 const samples=Array.from({length:channels},(_,i)=>buffer.getChannelData(i));
 let p=44;for(let i=0;i<frames;i++)for(let j=0;j<channels;j++){const x=Math.max(-1,Math.min(1,samples[j][i]));d.setInt16(p,x<0?x*32768:x*32767,true);p+=2}
 return new Blob([out],{type:'audio/wav'});
}
export function LocalConverter(){
 const [file,setFile]=useState(null),[busy,setBusy]=useState(false),[result,setResult]=useState(null),[error,setError]=useState('');
 const object=useRef(null),alive=useRef(true);
 useEffect(()=>{alive.current=true;return()=>{alive.current=false;if(object.current)URL.revokeObjectURL(object.current)}},[]);
 function clear(){if(object.current)URL.revokeObjectURL(object.current);object.current=null;setResult(null);setError('')}
 async function convert(){
  if(!file||busy)return;clear();setBusy(true);let context;
  try{
   if(file.size>30*1024*1024)throw Error('Choose an audio file up to 30 MB.');
   const Audio=window.AudioContext||window.webkitAudioContext;if(!Audio)throw Error('This browser does not support local audio conversion.');
   context=new Audio();const buffer=await context.decodeAudioData(await file.arrayBuffer());
   const blob=encodeWav(buffer);
   if(!alive.current)return;
   const name=(file.name.replace(/\.[^.]+$/,'')||'vyrnivo')+'.wav';
   object.current=URL.createObjectURL(blob);setResult({url:object.current,name,blob,rate:buffer.sampleRate,channels:buffer.numberOfChannels});
  }catch(e){if(alive.current)setError(e?.name==='EncodingError'?'This browser could not decode that format. Try MP3, AAC or WAV.':String(e?.message||e))}
  finally{if(context)await context.close().catch(()=>{});if(alive.current)setBusy(false)}
 }
 async function share(){if(!result)return;try{const file=new File([result.blob],result.name,{type:'audio/wav'});if(navigator.canShare?.({files:[file]}))await navigator.share({files:[file]});else setError('File sharing is unavailable here. Use Save WAV instead.')}catch(e){if(e?.name!=='AbortError')setError('Could not share this file. Use Save WAV instead.')}}
 return <section className="panel web-convert" aria-label="Local audio converter"><h2>Convert audio</h2><p>Convert a file you own or are authorized to use into 16-bit PCM WAV, directly on this device.</p><label className="local-file-label">Choose audio file<input type="file" accept="audio/*,.mp3,.m4a,.wav,.flac,.ogg" disabled={busy} onChange={e=>{clear();setFile(e.target.files?.[0]||null)}}/></label><p className="local-note">30 MB input limit · Browser-supported codecs · No uploads</p><button type="button" className="cta" onClick={convert} disabled={!file||busy}>{busy?'Processing…':'Convert to WAV'}</button>{error&&<p className="message error" role="alert">{error}</p>}{result&&<div className="download-result ready" role="status"><strong>Ready to save</strong><p>{result.name} · {(result.blob.size/1048576).toFixed(2)} MB · {result.rate} Hz · {result.channels} channel(s)</p><audio controls src={result.url} preload="metadata"/><div className="ready-actions"><a className="cta" href={result.url} download={result.name}>Save WAV</a>{typeof navigator.share==='function'&&<button className="outline-btn" onClick={share}>Share file</button>}</div></div>}</section>
}
export function InstallControl(){
 const [prompt,setPrompt]=useState(null),[installed,setInstalled]=useState(()=>window.matchMedia('(display-mode: standalone)').matches||navigator.standalone===true),[help,setHelp]=useState(false);
 const ios=/iPad|iPhone|iPod/.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);
 const android=/Android/i.test(navigator.userAgent);
 useEffect(()=>{const onPrompt=e=>{e.preventDefault();setPrompt(e)};const onInstall=()=>{setInstalled(true);setPrompt(null);setHelp(false)};const media=window.matchMedia('(display-mode: standalone)');const update=()=>setInstalled(media.matches||navigator.standalone===true);window.addEventListener('beforeinstallprompt',onPrompt);window.addEventListener('appinstalled',onInstall);media.addEventListener?.('change',update);return()=>{window.removeEventListener('beforeinstallprompt',onPrompt);window.removeEventListener('appinstalled',onInstall);media.removeEventListener?.('change',update)}},[]);
 async function install(){if(prompt){try{await prompt.prompt();await prompt.userChoice}catch{}finally{setPrompt(null)}}else setHelp(true)}
 if(installed)return null;
 return <><button type="button" className="outline-btn app-install" onClick={install}>Install app</button>{help&&<div className="overlay" onClick={()=>setHelp(false)}><section className="player install-help" role="dialog" aria-modal="true" aria-label="Install Vyrnivo" onClick={e=>e.stopPropagation()}><div className="player-header"><h2>Install Vyrnivo</h2><button className="round-btn" aria-label="Close installation instructions" onClick={()=>setHelp(false)}>×</button></div>{ios?<p>Open vyrnivo.net in Safari. Tap Share, choose Add to Home Screen, enable Open as Web App if shown, then tap Add.</p>:android?<p>Open vyrnivo.net in Chrome. Open the browser menu and choose Install app or Add to Home screen.</p>:<p>Open the website in Chrome or Edge and choose Install Vyrnivo from the address bar or browser menu, if available. The website works without installation.</p>}<p>No store account or extra hosting required. Online discovery and downloads still require internet access.</p></section></div>}</>
}
