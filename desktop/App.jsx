import React,{useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
function App(){
 const [busy,setBusy]=useState(false),[result,setResult]=useState(null),[error,setError]=useState('');
 async function convert(){if(busy)return;setBusy(true);setError('');setResult(null);try{
 const invoke=window.__TAURI__?.core?.invoke;if(!invoke)throw Error('Open the installed desktop application to convert files.');
 const r=await invoke('convert_to_wav');if(r)setResult(r);
 }catch(e){setError(String(e?.message||e));}finally{setBusy(false)}}
 return <main><header><img src="./favicon.svg" alt=""/><strong>vyrnivo<span>.</span></strong><small>DESKTOP PREVIEW</small></header><section><div className="eyebrow">VXE / LOCAL ENGINE</div><h1>Your media.<br/>Your device.</h1><p>Convert audio from supported files you own or have permission to use. Processing stays on your device.</p><article><div className="label">LOCAL CONVERTER</div><h2>Export lossless PCM WAV</h2><p>Choose an MP3, M4A, WAV, FLAC, OGG or supported MP4 file, then choose where to save its audio. Codec support varies. Files up to 200 MB.</p><button disabled={busy} onClick={convert}>{busy?'Processing or waiting for file selection…':'Choose file and convert →'}</button>{error&&<div role="alert" className="error">{error}</div>}{result&&<div role="status" className="success"><b>WAV saved successfully</b><p>{result.name} · {result.sample_rate} Hz · {result.channels} channel(s) · {(result.bytes/1048576).toFixed(2)} MB</p></div>}</article><aside>Preview: online video fetching is not included. YouTube and Instagram links remain subject to platform access restrictions.</aside></section><footer>Vyrnivo Desktop · v0.1.0 · vyrnivo.net</footer></main>
}
createRoot(document.getElementById('root')).render(<App/>);
