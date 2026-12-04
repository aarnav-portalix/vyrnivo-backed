import React,{useEffect,useRef,useState} from 'react';
import {createRoot} from 'react-dom/client';
import './style.css';
import LegalCenter,{legalSections} from './Legal.jsx';
import HumanCheck from './HumanCheck.jsx';
import Vyron from './Vyron.jsx';
import {LocalConverter,InstallControl} from './WebTools.jsx';

const icons={
 convert:<><path d="M4 7h16m-4-4 4 4-4 4M20 17H4m4-4-4 4 4 4"/></>,
 vyron:<><path d="M7 9h10a4 4 0 0 1 3.9 3.1l1.1 4.7a2 2 0 0 1-3.1 2.1L15.5 16h-7l-3.4 2.9A2 2 0 0 1 2 16.8l1.1-4.7A4 4 0 0 1 7 9Z"/><path d="M7 12v4m-2-2h4m7-1h.01M19 15h.01"/></>,
 download:<><path d="M12 3v12m-5-5 5 5 5-5M5 17v4h14v-4"/></>,
 youtube:<><rect x="3" y="5" width="18" height="14" rx="5"/><path d="m10 9 5 3-5 3Z"/></>,
 instagram:<><rect x="3" y="3" width="18" height="18" rx="6"/><circle cx="12" cy="12" r="4"/><path d="M17.5 6.5h.01"/></>,
 search:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
 discover:<><circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 5 5"/></>,
 arrow:<path d="M4 12h16m-6-6 6 6-6 6"/>,
 check:<path d="m5 12 4 4L19 6"/>,
 info:<><circle cx="12" cy="12" r="9"/><path d="M12 11v5m0-8h.01"/></>,
 warning:<><path d="M12 3 2 21h20L12 3Z"/><path d="M12 9v5m0 3h.01"/></>,
 close:<path d="m6 6 12 12M6 18 18 6"/>,
 paste:<><rect x="8" y="5" width="12" height="16" rx="2"/><path d="M11 3h6v4h-6zm-6 6H4v12h11"/></>,
 copy:<><rect x="8" y="8" width="12" height="12" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/></>,
 play:<path d="m9 6 10 6-10 6z"/>,
 tune:<><path d="M4 7h16M4 17h16"/><circle cx="8" cy="7" r="3"/><circle cx="16" cy="17" r="3"/></>,
 music:<><path d="M9 17V5l11-2v12M9 9l11-2"/><circle cx="6" cy="17" r="3"/><circle cx="17" cy="15" r="3"/></>,
 video:<><rect x="3" y="5" width="18" height="14" rx="4"/><path d="m10 9 5 3-5 3Z"/></>,
 external:<><path d="M14 3h7v7m0-7L10 14M10 3H3v18h18v-7"/></>,
 engine:<><circle cx="12" cy="12" r="9"/><path d="m10 8 5 4-5 4z"/></>,
 about:<><circle cx="12" cy="12" r="10"/><path d="M12 11v6m0-10h.01"/></>,
 users:<><circle cx="9" cy="7" r="4"/><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"/></>,
 pro:<><path d="m12 2 3 7 7 3-7 3-3 7-3-7-7-3 7-3z"/></>,
 activity:<><path d="M2 12h4l3-7 6 14 3-7h4"/></>
};
function Icon({name,size=19,...props}){return <svg viewBox="0 0 24 24" width={size} height={size} fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>{icons[name]}</svg>;}
function saved(key,fallback){try{return JSON.parse(localStorage.getItem(key))??fallback}catch{return fallback}}
function persist(key,value){try{localStorage.setItem(key,JSON.stringify(value))}catch{}}
const pages=['download','discover','convert','vyron','pro','about'];
const faqs=[
 ['How do I download?','Paste an authorized link, choose a format, and press Download. Save or share the temporary file link when ready.'],
 ['Do YouTube downloads work?','Only eligible, authorized videos can be saved. Source access and rate limits still apply; a public link is not a guarantee of download availability.'],
 ['Can I download Instagram Reels?','Some public Reels work; private or restricted Reels may not.'],
 ['How long do files stay available?','Usually 10 minutes after preparation, or less if the server restarts.'],
 ['Why might I see human verification?','When the anti-bot check is enabled, you may need to verify before preparing a download.'],
 ['Do I need an account?','No. Vyrnivo currently works without signing in.']
];
const isYouTube=url=>/(?:youtube\.com|youtu\.be)/i.test(url||'');
const publicMediaKinds=new Set(['video','short','instagram']);
function nativeDiscoverUrl(platform,kind,query){
 const q=String(query||'').trim();
 if(platform==='instagram'){
  const hashtag=q.match(/^#([\p{L}\p{N}_]{2,80})$/u);
  if(hashtag)return 'https://www.instagram.com/explore/tags/'+encodeURIComponent(hashtag[1])+'/';
  return 'https://www.instagram.com/explore/search/keyword/?q='+encodeURIComponent(q);
 }
 const sp={videos:'EgIQAQ==',shorts:'EgIQCQ==',channels:'EgIQAg==',playlists:'EgIQAw=='};
 const url=new URL('https://www.youtube.com/results');
 url.searchParams.set('search_query',q);
 if(sp[kind])url.searchParams.set('sp',sp[kind]);
 return url.href;
}
const discoverTypes={youtube:[['all','All'],['videos','Videos'],['shorts','Shorts'],['channels','Channels'],['playlists','Playlists']],instagram:[['reels','All']]};
function friendlyError(message,source,code=''){
 const m=String(message||'');
 const reason=String(code||'');
 if(reason==='FREE_PROVIDER_MEDIA_UNAVAILABLE')return 'The backup could not access this media. Changing audio bitrate will not fix a blocked source; try another public link later.';
 if(reason==='SOURCE_RATE_LIMITED'||reason==='FREE_PROVIDER_RATE_LIMITED')return 'The source is rate-limiting downloads right now. Wait before retrying; changing quality will not bypass the limit.';
 if(reason==='SOURCE_ACCESS_DENIED'||reason==='SOURCE_VERIFICATION_REQUIRED')return 'This source requires access that Vyrnivo does not have. Try a different public link.';
 if(reason==='FREE_PROVIDER_TIMEOUT')return 'The backup service did not respond in time. Please retry later.';
 if(reason==='FREE_PROVIDER_FORMAT_UNSUPPORTED'||reason==='MEDIA_FORMAT_UNAVAILABLE')return 'That format is not available for this media. Choose a supported format.';
 if(reason==='SERVER_BUSY')return 'Another download is being prepared. Try again shortly.';
 if(/429|rate.limit|too many requests/i.test(m))return 'The source is rate-limiting this server. Try again later.';
 if(/403|sign.in|login|access.denied/i.test(m))return 'This source could not be accessed. Try another public link.';
 if(/processing|busy/i.test(m))return 'Another download is being prepared. Try again shortly.';
 if(/expired/i.test(m))return 'This download link has expired. Start again.';
 if(m.length>180)return 'Could not prepare this '+source+' media. Try another public link.';
 return m||('Could not download this '+source+' media.');
}
function AuroraVisual(){return <div className="motion-hero" aria-hidden="true">
 <div className="motion-grid"/>
 <div className="motion-heading"><span className="motion-word" data-text="VYRNIVO">VYRNIVO</span></div>
 </div>}
function Preview({item,onClose}){
 useEffect(()=>{const close=e=>{if(e.key==='Escape')onClose()};window.addEventListener('keydown',close);return()=>window.removeEventListener('keydown',close)},[onClose]);
 useEffect(()=>{
  if(item.kind!=='instagram')return;
  let live=true;
  const load=()=>{
   if(window.instgrm?.Embeds?.process){window.instgrm.Embeds.process();return}
   if(document.querySelector('script[data-vyrnivo-instagram]'))return;
   const tag=document.createElement('script');tag.src='https://www.instagram.com/embed.js';tag.async=true;tag.dataset.vyrnivoInstagram='yes';tag.onload=()=>{if(live)window.instgrm?.Embeds?.process()};document.body.appendChild(tag)
  };load();return()=>{live=false}
 },[item.url,item.kind]);
 return <div className="overlay" onClick={onClose}><section className="player" role="dialog" aria-modal="true" aria-label={item.title||'Video preview'} onClick={e=>e.stopPropagation()}>
  <div className="player-header"><h2>{item.title||'Video preview'}</h2><button className="round-btn" aria-label="Close preview" onClick={onClose}><Icon name="close"/></button></div>
  {item.kind==='instagram'
   ? <div className="instagram-frame"><blockquote key={item.url} className="instagram-media" data-instgrm-permalink={item.url} data-instgrm-version="14"><a href={item.url} target="_blank" rel="noopener noreferrer">Watch on Instagram</a></blockquote></div>
   : <iframe title={item.title} src={'https://www.youtube-nocookie.com/embed/'+item.id} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowFullScreen/>}
  <a className="player-original" href={item.url||'https://www.youtube.com/watch?v='+item.id} rel="noopener noreferrer" target="_blank">Open original <Icon name="external" size={15}/></a>
 </section></div>;
}
function App(){
 const initialPage=location.hash.slice(1);
 const [page,setPage]=useState(pages.includes(initialPage)?initialPage:legalSections.includes(initialPage)?'about':'download');
 const [legalSection,setLegalSection]=useState(legalSections.includes(initialPage)?initialPage:'privacy');
 const [url,setUrl]=useState('');
 const [authorized,setAuthorized]=useState(false);
 const [selectedResult,setSelectedResult]=useState(null);
 const [mode,setMode]=useState(()=>{const stored=saved('vyrnivo-mode','Video + audio');return ['Video + audio','Video only','Audio only'].includes(stored)?stored:'Video + audio'});
 const [quality,setQuality]=useState(()=>(['720p','1080p'].includes(saved('vyrnivo-quality','1080p'))?saved('vyrnivo-quality','1080p'):'1080p'));
 const [container,setContainer]=useState(()=>saved('vyrnivo-mode','Video + audio')==='Audio only'?'MP3':'MP4');
 const [audioBitrate,setAudioBitrate]=useState('120 kbps');
 const [more,setMore]=useState(false);
 const [status,setStatus]=useState(null);
 const [humanStatus,setHumanStatus]=useState({enabled:false,siteKey:null});
 const [humanCheckOpen,setHumanCheckOpen]=useState(false);
 const [statusExpanded,setStatusExpanded]=useState(false);
 const [presence,setPresence]=useState(null);
 const [searchSource,setSearchSource]=useState('youtube');
 const [searchKind,setSearchKind]=useState('all');
 const [searchUrl,setSearchUrl]=useState('');
 const [indexedSearchUrl,setIndexedSearchUrl]=useState('');
 const [suggestedProfile,setSuggestedProfile]=useState(null);
 const [job,setJob]=useState(null);
 const [busy,setBusy]=useState(false);
 const [formError,setFormError]=useState('');
 const [query,setQuery]=useState('');
 const [recentSearches,setRecentSearches]=useState(()=>saved('vyrnivo-recent-searches',[]));
 const [searching,setSearching]=useState(false);
 const [results,setResults]=useState([]);
 const [searched,setSearched]=useState('');
 const [searchError,setSearchError]=useState('');
 const [searchNote,setSearchNote]=useState('');
 const [preview,setPreview]=useState(null);
 const [toast,setToast]=useState(null);
 const [tick,setTick]=useState(Date.now());
 const notifyTimer=useRef(null);
 const searchAbort=useRef(null);
 const searchInputRef=useRef(null);
 const inputRef=useRef(null);
 const panelRef=useRef(null);
 const showToast=(message,type='info')=>{setToast({message,type});clearTimeout(notifyTimer.current);notifyTimer.current=setTimeout(()=>setToast(null),3500)};
 const refreshStatus=async()=>{try{const r=await fetch('/api/downloads/status');const s=await r.json();setStatus(r.ok?s:{enabled:false})}catch{setStatus({enabled:false})}};
 useEffect(()=>{let alive=true;fetch('/api/security/status').then(r=>{if(!r.ok)throw Error('Security status unavailable');return r.json()}).then(data=>{if(alive)setHumanStatus({enabled:data.enabled===true,siteKey:data.enabled===true?data.siteKey:null})}).catch(()=>{if(alive)setHumanStatus({enabled:false,siteKey:null})});return()=>{alive=false}},[]);
 useEffect(()=>{
  refreshStatus();
  const statusTimer=setInterval(refreshStatus,30000);
  const onHash=()=>{const next=location.hash.slice(1);setPage(pages.includes(next)?next:legalSections.includes(next)?'about':'download');if(legalSections.includes(next))setLegalSection(next)};
  window.addEventListener('hashchange',onHash);
  return()=>{clearInterval(statusTimer);window.removeEventListener('hashchange',onHash)};
 },[]);
 useEffect(()=>{
  const key='vyrnivo-active-browser-id';
  let id;
  try{id=localStorage.getItem(key)}catch{}
  if(!/^[a-f0-9-]{36}$/i.test(id||'')){
   id=crypto.randomUUID();
   try{localStorage.setItem(key,id)}catch{}
  }
  let live=true,pending=false;
  const heartbeat=async()=>{
   if(!live||pending||document.visibilityState==='hidden')return;
   pending=true;
   try{
    const r=await fetch('/api/presence/heartbeat',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({id})});
    if(!r.ok)throw Error('Presence unavailable');
    const data=await r.json();
    if(live)setPresence(data);
   }catch{if(live)setPresence(null)}
   finally{pending=false}
  };
  const timer=setInterval(heartbeat,25000);
  document.addEventListener('visibilitychange',heartbeat);
  window.addEventListener('focus',heartbeat);
  heartbeat();
  return()=>{live=false;clearInterval(timer);document.removeEventListener('visibilitychange',heartbeat);window.removeEventListener('focus',heartbeat)};
 },[]);
 useEffect(()=>{
  // Smooth mouse-only spotlight and micro-parallax. No React rerender per pointer event.
  const panel=panelRef.current;
  if(page!=='download'||!panel||!window.matchMedia('(hover:hover) and (pointer:fine) and (prefers-reduced-motion:no-preference)').matches)return;
  let frame=0;
  const move=e=>{
   const rect=panel.getBoundingClientRect();
   const x=Math.max(0,Math.min(1,(e.clientX-rect.left)/rect.width));
   const y=Math.max(0,Math.min(1,(e.clientY-rect.top)/rect.height));
   cancelAnimationFrame(frame);
   frame=requestAnimationFrame(()=>{
    panel.style.setProperty('--glow-x',Math.round(x*100)+'%');
    panel.style.setProperty('--glow-y',Math.round(y*100)+'%');
    panel.style.setProperty('--tilt-x',((.5-y)*2.4).toFixed(2)+'deg');
    panel.style.setProperty('--tilt-y',((x-.5)*2.4).toFixed(2)+'deg');
   });
  };
  const reset=()=>{
   cancelAnimationFrame(frame);
   panel.style.setProperty('--tilt-x','0deg');panel.style.setProperty('--tilt-y','0deg');
   panel.style.setProperty('--glow-x','50%');panel.style.setProperty('--glow-y','10%');
  };
  panel.addEventListener('pointermove',move,{passive:true});
  panel.addEventListener('pointerleave',reset);
  return()=>{panel.removeEventListener('pointermove',move);panel.removeEventListener('pointerleave',reset);cancelAnimationFrame(frame)};
 },[page]);
 useEffect(()=>persist('vyrnivo-mode',mode),[mode]);
 useEffect(()=>persist('vyrnivo-quality',quality),[quality]);
 useEffect(()=>persist('vyrnivo-recent-searches',recentSearches),[recentSearches]);
 useEffect(()=>{const onKey=e=>{if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'){e.preventDefault();nav('discover');requestAnimationFrame(()=>searchInputRef.current?.focus())}else if(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!['INPUT','TEXTAREA'].includes(document.activeElement?.tagName)){e.preventDefault();nav('discover');requestAnimationFrame(()=>searchInputRef.current?.focus())}};window.addEventListener('keydown',onKey);return()=>window.removeEventListener('keydown',onKey)},[]);
 useEffect(()=>{try{localStorage.removeItem('dw3lastJob')}catch{}},[]);
 useEffect(()=>{const t=setInterval(()=>setTick(Date.now()),1000);return()=>clearInterval(t)},[]);
 useEffect(()=>{
  if(!job?.id||job.state!=='processing')return;
  let alive=true;let requestInFlight=false;
  const poll=async()=>{
   if(requestInFlight||!alive)return;requestInFlight=true;
   try{
    const r=await fetch((job.engine==='converter'?'/api/converter/':'/api/downloads/')+job.id);
    const data=await r.json();
    if(alive){if(r.ok){setJob(data);if(data.state==='failed')refreshStatus()}else setJob(p=>({...p,state:'failed',error:data.error||'Download no longer available.'}))}
   }catch{if(alive)setFormError('Connection interrupted. You can try again.')}
   finally{requestInFlight=false}
  };
  poll();const interval=setInterval(poll,2400);
  return()=>{alive=false;clearInterval(interval)}
 },[job?.id,job?.state,job?.engine]);
 useEffect(()=>{if(job?.state==='ready'&&job.expiresAt<=tick)setJob(p=>p?.state==='ready'?{...p,state:'expired',downloadUrl:null}:p)},[tick,job?.state,job?.expiresAt]);
 const nav=next=>{if(!pages.includes(next))return;if(next!==page){searchAbort.current?.abort();setSearching(false)}setPage(next);location.hash=next;window.scrollTo({top:0,behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})};
 const openLegal=section=>{if(!legalSections.includes(section))return;setLegalSection(section);setPage('about');location.hash=section;requestAnimationFrame(()=>document.getElementById('legal-center')?.scrollIntoView({block:'start',behavior:'smooth'}))};
 const resetSearchView=()=>{searchAbort.current?.abort();setSearching(false);setResults([]);setSearched('');setSearchError('');setSearchNote('');setSearchUrl('');setIndexedSearchUrl('');setSuggestedProfile(null)};
 const switchSearchSource=next=>{
  if(next===searchSource)return;
  const kind=next==='instagram'?'reels':'all';
  setSearchSource(next);setSearchKind(kind);
  if(query.trim().length>=2&&searched)void runSearch(next,kind,query);
  else resetSearchView();
 };
 const switchSearchKind=next=>{
  if(next===searchKind)return;
  setSearchKind(next);
  if(query.trim().length>=2&&searched)void runSearch(searchSource,next,query);
  else resetSearchView();
 };
 const setDownloadMode=next=>{setJob(null);setMode(next);setContainer(next==='Audio only'?'MP3':'MP4');if(next==='Audio only')setQuality('Best available');else if(quality==='Best available')setQuality('720p')};
 async function pasteLink(){
  try{
   const clip=(await navigator.clipboard.readText()).trim();
   if(!/^https?:\/\//i.test(clip)){showToast('Copy a video link first.','warning');return}
   setUrl(clip);setAuthorized(false);setSelectedResult(null);setJob(null);setFormError('');inputRef.current?.focus()
  }catch{showToast('Tap the link field and use Paste.','warning')}
 }
 const freeBackupCompatible=(mode==='Video + audio'&&container==='MP4')||(mode==='Audio only'&&['MP3','M4A','WAV'].includes(container));
 const freeBackupReady=status?.freeFallbackEnabled&&freeBackupCompatible&&Number(status?.backupRetryAt||0)<=tick;
 const youtubeUnavailable=isYouTube(url)&&Number(status?.youtubeRetryAt)>tick;
 async function startDownload(e,verifiedToken=null){
  e?.preventDefault?.();
  if(mode!=='Audio only'&&!['720p','1080p'].includes(quality)){setQuality('720p');setFormError('That resolution is planned for Pro. Please choose 720p or 1080p.');return}
  const link=url.trim();
  if(!/^https:\/\//i.test(link)){setFormError('Paste a YouTube or Instagram video link.');inputRef.current?.focus();return}
  if(status?.enabled===false){setFormError('Downloader is offline. Try again shortly.');return}
  if(!authorized){setFormError('Confirm that the rights holder and source allow this download.');return}
  if(busy)return;
  if(humanStatus.enabled&&!verifiedToken){setHumanCheckOpen(true);return}
  setHumanCheckOpen(false);
  setBusy(true);setFormError('');setJob(null);
  try{
   const r=await fetch('/api/downloads',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({url:link,authorized,mode,quality:mode==='Audio only'?'Best available':quality,container:mode==='Audio only'&&!['MP3','M4A','WAV','Original audio'].includes(container)?'MP3':mode!=='Audio only'&&!['MP4','WebM','MKV'].includes(container)?'MP4':container,...(mode==='Audio only'?{audioBitrate:['WAV','Original audio'].includes(container)?'Source':audioBitrate}:{}),...(selectedResult?.url===link?{suggestedTitle:selectedResult.title}:{}),...(humanStatus.enabled?{turnstileToken:verifiedToken}:{})})});
   const data=await r.json();
   if(!r.ok){const err=Error(data.error||'Could not start download.');err.code=data.code;throw err;}
   setJob(data);
   if(data.state==='ready')showToast('Your file is ready.','success')
  }catch(e){setFormError(friendlyError(e.message,isYouTube(link)?'YouTube':'Instagram',e.code));refreshStatus()}
  finally{setBusy(false)}
 }
 async function copyLink(){
  try{await navigator.clipboard.writeText(location.origin+job.downloadUrl);showToast('Link copied!','success')}
  catch{showToast('Hold the Download button to copy its link.','warning')}
 }
 async function runSearch(source,kind,term){
  const q=term.trim();if(q.length<2){setSearchError('Enter at least two characters.');return}
  setRecentSearches(previous=>[q,...previous.filter(x=>x.toLowerCase()!==q.toLowerCase())].slice(0,5));
  searchAbort.current?.abort();
  const controller=new AbortController();searchAbort.current=controller;
  setSearching(true);setSearchError('');setSearchNote('');setResults([]);setSearched(q);setSearchUrl('');setIndexedSearchUrl('');setSuggestedProfile(null);
  try{
   const r=await fetch('/api/search/'+source+'?q='+encodeURIComponent(q)+'&kind='+encodeURIComponent(kind),{signal:controller.signal});
   const data=await r.json();
   if(controller.signal.aborted)return;
   if(!r.ok){setSearchUrl(nativeDiscoverUrl(source,kind,q));setSearchNote(data.notice||'');setSearchError(r.status===503?'Search providers are temporarily unavailable.':data.error||'Search unavailable.');return;}
   setResults(Array.isArray(data.items)?data.items:[]);
   setSearchNote(data.notice||'');
   setSearchUrl(data.searchUrl||nativeDiscoverUrl(source,kind,q));
   setIndexedSearchUrl(data.indexedSearchUrl||'');
   setSuggestedProfile(data.suggestedProfile||null);
  }catch(e){
   if(e.name!=='AbortError'&&!controller.signal.aborted)setSearchError('Live results are unavailable right now. Search directly on the original platform.');
  }finally{if(searchAbort.current===controller)setSearching(false)}
 }
 function search(e){e?.preventDefault?.();const q=query.trim();try{const u=new URL(q);if(u.protocol==='https:'&&/(^|\.)instagram\.com$/.test(u.hostname)&&/^\/(reel|reels|p)\//.test(u.pathname)){setUrl(q);setAuthorized(false);setSelectedResult(null);setJob(null);nav('download');showToast('Instagram link detected. Choose a format.');return}if(u.protocol==='https:'&&/(^|\.)(youtube\.com|youtu\.be)$/.test(u.hostname)&&(u.hostname==='youtu.be'||/\/watch|\/shorts\//.test(u.pathname))){setUrl(q);setAuthorized(false);setSelectedResult(null);setJob(null);nav('download');showToast('YouTube link detected. Choose a format.');return}}catch{}return runSearch(searchSource,searchKind,query)}
 const chooseResult=item=>{
  if(!publicMediaKinds.has(item.kind))return;
  setUrl(item.url||'https://www.youtube.com/watch?v='+item.id);setAuthorized(false);
  setSelectedResult({url:item.url,title:item.title});setJob(null);setFormError('');setPreview(null);nav('download');
  showToast('Link added. Choose a format and download.')
 };
 const isInstagram=searchSource==='instagram';
 const seconds=job?.expiresAt?Math.max(0,Math.ceil((job.expiresAt-tick)/1000)):0;
 const original=job?.error&&isYouTube(url)?url:null;
 const primaryBlocked=Number(status?.youtubeRetryAt)>tick;
 const backupBlocked=Number(status?.backupRetryAt)>tick;
 const remaining=until=>{const seconds=Math.max(0,Math.ceil((Number(until||0)-tick)/1000));return seconds>=60?Math.ceil(seconds/60)+' min':seconds+' sec'};
 const overallServiceLabel=status?.enabled===false?'Offline':primaryBlocked?'Some videos limited':'Ready to try';
 const formatDuration=seconds=>{
  const value=Math.max(0,Math.floor(seconds||0));
  return Math.floor(value/60)+':'+String(value%60).padStart(2,'0');
 };
 const elapsedProcessing=job?.createdAt?Math.max(0,Math.floor((tick-job.createdAt)/1000)):(job?.elapsedSeconds||0);
 const remainingEstimate=job?.state==='processing'
  &&['measured-transfer','reported-extractor','measured-conversion'].includes(job?.progressSource)
  &&Number.isFinite(job?.estimatedSecondsRemaining)
  &&Number.isFinite(job?.progressUpdatedAt)
  &&tick-job.progressUpdatedAt>=0&&tick-job.progressUpdatedAt<7000
  ?Math.max(0,Math.ceil(job.estimatedSecondsRemaining)):null;
 const processingMessages=[
  'Checking the source and available formats…',
  'Some sources take longer to respond. Your request is still being checked.',
  'Preparing the requested media format.',
  'Still working on your request. Progress will appear when the server reports it.',
  'Large files and conversions can take extra time. No need to restart yet.',
  'Thanks for waiting. If the source cannot be reached, we’ll show a clear error.'
 ];
 const processingMessage=processingMessages[Math.min(processingMessages.length-1,Math.floor(elapsedProcessing/12))];
 const measuredProgress=Number.isFinite(job?.progressPercent);
 const jobView=<>
     {job?.state==='processing'&&<div className="download-result pending" role="status" aria-live="polite">
       <div className="loading-spinner" aria-hidden="true"/>
       <div className="processing-copy"><strong>Preparing your file</strong><p>{job.stage||'Checking source…'}</p><p className="processing-reassurance">{processingMessage}</p>
        <div className="processing-time"><span>Elapsed <b>{formatDuration(elapsedProcessing)}</b></span>
        <span>{Number.isFinite(remainingEstimate)?<>Estimated <b>{formatDuration(remainingEstimate)}</b> remaining</>:measuredProgress?<b>{Math.round(job.progressPercent)}% {job.progressSource==='measured-transfer'?'transferred':'downloaded'}</b>:'Measuring progress…'}</span></div>
       </div>
       <div className="transfer-stats" aria-label="Live download measurements">
        <span><small>SPEED</small><b>{Number.isFinite(job.speedBytesPerSecond)&&job.speedBytesPerSecond>0?(job.speedBytesPerSecond/1048576).toFixed(2)+' MB/s':'Measuring'}</b></span>
        <span><small>TRANSFERRED</small><b>{Number.isFinite(job.transferredBytes)?(job.transferredBytes/1048576).toFixed(1)+' MB':'—'}{Number.isFinite(job.totalBytes)&&job.totalBytes>0?' / '+(job.totalBytes/1048576).toFixed(1)+' MB':''}</b></span>
        <span><small>PROGRESS</small><b>{measuredProgress?Math.round(job.progressPercent)+'%':'Unknown'}</b></span>
       </div>
       <div className="loading-track" aria-label={measuredProgress?'Reported transfer progress '+Math.round(job.progressPercent)+' percent':'Processing, progress unknown'}><span className={measuredProgress?'measured':'indeterminate'} style={measuredProgress?{width:Math.min(100,Math.max(0,job.progressPercent))+'%'}:{}}/></div>
       <p className="processing-note">{Number.isFinite(remainingEstimate)?'Based on the latest transfer report. Final processing can add time.':'Time remaining appears when measurable progress is available. Elapsed time is accurate.'}</p>
      </div>}
      {job?.state==='ready'&&<div className="download-result ready" role="status"><div className="ready-heading"><Icon name="check" size={21}/><div><strong>{job.sourceMetadata?.alternateVersion?'Licensed excerpt ready':'Ready to save'}</strong><p>{(job.bytes/1048576).toFixed(1)} MB · Expires in {Math.floor(seconds/60)}:{String(seconds%60).padStart(2,'0')}</p></div></div>{mode!=='Audio only'&&<p className="quality-delivered">{job.actualQuality?'Actual video resolution: '+job.actualQuality:'Actual video resolution could not be verified.'}{job.actualQuality&&Number.parseInt(job.actualQuality,10)<Number.parseInt(quality,10)&&' · Below selected quality; no upscaling applied.'}</p>}{mode==='Audio only'&&job.downloadUrl&&<div className="ready-audio-preview"><span>Listen before saving</span><audio controls preload="none" src={job.downloadUrl} aria-label="Preview completed audio"/></div>}{job.downloadName&&<div className="file-label" title={job.downloadName}><Icon name="download" size={14}/><span>{job.downloadName}</span></div>}<div className="ready-actions"><a href={job.downloadUrl} className="cta" download={job.downloadName||true}>Save file <Icon name="download" size={18}/></a><button type="button" onClick={copyLink} className="outline-btn"><Icon name="copy" size={17}/> Copy link</button></div>{job.sourceMetadata?.alternateVersion&&<div className="converter-license" role="note"><strong>{job.sourceMetadata.videoTitle} — not the full YouTube upload</strong><span>{job.sourceMetadata.attribution} · <a href={job.sourceMetadata.sourcePage} target="_blank" rel="noopener noreferrer">Source</a> · <a href={job.sourceMetadata.licenseUrl} target="_blank" rel="noopener noreferrer">{job.sourceMetadata.license}</a> · Converted by Vyrnivo</span></div>}</div>}
     {job?.state==='failed'&&<div className="message error" role="alert"><span>{friendlyError(job.error,isYouTube(url)?'YouTube':'Instagram',job.failureCode)} {mode!=='Audio only'&&isYouTube(url)&&quality==='2160p · 4K'?'4K may not be available for this video.':''}</span>{mode!=='Audio only'&&['MEDIA_FORMAT_UNAVAILABLE','FREE_PROVIDER_FORMAT_UNSUPPORTED'].includes(job.failureCode)&&<button type="button" onClick={()=>{setQuality('720p');setMore(true);setJob(null);setFormError('Quality changed to 720p. Try Download again.')}}>Try 720p</button>}{isYouTube(url)&&<a href={url} target="_blank" rel="noopener noreferrer">Watch on YouTube <Icon name="external" size={14}/></a>}</div>}
     {job?.state==='expired'&&<div className="message warning">Link expired. Submit the video again.</div>}

 </>;
 return <div className="app-shell">
  <div className="ambient" aria-hidden="true"><span/><span/></div>
  <header className="topbar">
   <a className="logo" href="#download" onClick={e=>{e.preventDefault();nav('download')}}><span className="logo-icon"><img src="/favicon.svg" width="39" height="39" alt=""/></span>vyrnivo<span className="logo-dot">.</span></a>
   <nav aria-label="Main navigation" className="tabs">
    {pages.map(p=><button key={p} type="button" className={'tab '+(page===p?'active':'')} aria-current={page===p?'page':undefined} onClick={()=>nav(p)}><Icon name={p} size={18}/><span>{p==='download'?'Download':p==='discover'?'Discover':p==='convert'?'Convert':p==='vyron'?'VYRON':p==='pro'?'Pro':'About'}</span></button>)}
   </nav>
   <InstallControl/>
  </header>
  <main className="content" id="main-content" data-page={page}>
   <div className="hero" key={page}><AuroraVisual/>
    <p className="kicker">{page==='download'?'YOUR MEDIA, YOUR WAY':page==='discover'?'FIND YOUR NEXT FAVORITE':page==='convert'?'LOCAL CONVERSION':page==='vyron'?'TAKE A PLAY BREAK':page==='pro'?'BUILT FOR POWER USERS':'BEYOND THE DOWNLOAD'}</p>
    <h1>{page==='download'?<>Save the <em>moment.</em></>:page==='discover'?<>Explore & <em>discover.</em></>:page==='convert'?<>Convert <em>audio.</em></>:page==='vyron'?<>Play <em>VYRON.</em></>:page==='pro'?<>Meet <em>Vyrnivo Pro.</em></>:<>About <em>Vyrnivo.</em></>}</h1>
    <p>{page==='download'?'Paste. Choose. Download.':page==='discover'?'Find videos, Shorts & creators.':page==='convert'?'Private file processing on your device.':page==='vyron'?'Sky Hop and Perfect Stack. Play anytime.':page==='pro'?'A better workflow, without taking away what makes Free great.':'The essentials about Vyrnivo.'}</p>
   </div>
   {page==='download'&&
     <section className="panel surface-interactive" ref={panelRef} aria-label="Video downloader">
     <form onSubmit={startDownload}>
      <div className="url-row"><Icon name="download" size={20}/><input ref={inputRef} type="url" inputMode="url" autoCapitalize="off" autoCorrect="off" autoComplete="url" spellCheck={false} value={url} onChange={e=>{setUrl(e.target.value);setAuthorized(false);setSelectedResult(null);setFormError('');setJob(null)}} placeholder="Paste a YouTube or Instagram link" aria-label="Video URL"/>
       {url?<button type="button" className="icon-action" aria-label="Clear URL" onClick={()=>{setUrl('');setAuthorized(false);setSelectedResult(null);setJob(null);setFormError('');inputRef.current?.focus()}}><Icon name="close" size={18}/></button>:<button type="button" className="paste-btn" onClick={pasteLink}><Icon name="paste" size={16}/> Paste</button>}
      </div>
      <div className="format-tabs" role="group" aria-label="Download format">
       {[['Video + audio','Video'],['Audio only','Audio'],['Video only','Video only']].map(([value,label])=><button type="button" key={value} className={'format-tab '+(mode===value?'active':'')} aria-pressed={mode===value} onClick={()=>setDownloadMode(value)}>{label}</button>)}
      </div>
      <label className="web-consent"><input type="checkbox" checked={authorized} onChange={e=>setAuthorized(e.target.checked)}/> I have permission from the rights holder and the source allows this download.</label>
      <div className="form-actions">
       <button className={'options-btn '+(more?'is-open':'')} type="button" aria-expanded={more} aria-controls="download-options" onClick={()=>setMore(v=>!v)}><Icon name="tune" size={18}/> {mode==='Audio only'?(['WAV','Original audio'].includes(container)?container:audioBitrate+' · '+container):quality} <span aria-hidden="true">{more?'−':'+'}</span></button>
       <button type="submit" className="cta" disabled={busy||!authorized||status?.enabled===false||youtubeUnavailable}>{busy?'Starting…':'Download'}<Icon name="arrow" size={19}/></button>
      </div>
      {more&&<div className="advanced" id="download-options">
       {mode!=='Audio only'&&<label>Maximum resolution<select value={quality} onChange={e=>{setQuality(e.target.value);setJob(null)}}>{['720p','1080p'].map(x=><option key={x}>{x}</option>)}</select><small className="quality-help">Up to the selected resolution, depending on what the source provides. The actual output is checked when possible. 4K is planned for Pro.</small></label>}
       <label>File type<select value={container} onChange={e=>{setContainer(e.target.value);setJob(null)}}>{(mode==='Audio only'?['MP3','M4A','WAV','Original audio']:['MP4','WebM','MKV']).map(x=><option key={x}>{x}</option>)}</select></label>{mode==='Audio only'&&<p className="audio-format-help">120 kbps is available in Free; 320 kbps is planned for Pro. Encoding cannot restore quality missing from the original audio.</p>}
       {mode==='Audio only'&&['MP3','M4A'].includes(container)&&<label>Audio quality<select aria-label="Audio quality" value={audioBitrate} onChange={e=>{setAudioBitrate(e.target.value);setJob(null)}}><option>120 kbps</option></select></label>}
      </div>}
     </form>
     {formError&&<div className="message error" role="alert"><span>{formError}</span>{original&&<a href={original} target="_blank" rel="noopener noreferrer">Watch on YouTube <Icon name="external" size={14}/></a>}</div>}
     {youtubeUnavailable&&!formError&&<div className="message warning" role="status">This source is temporarily restricted. Changing quality may not help; try again later.</div>}
     {status?.enabled===false&&<div className="message warning" role="alert">Downloader is offline. <button type="button" onClick={refreshStatus}>Retry</button></div>}
     <div className="live-dashboard" aria-label="Live downloader status">
      <div className="live-overview">
       <div className="live-service"><span className={'live-dot '+(status?.enabled===false?'off':primaryBlocked&&!status?.freeFallbackEnabled?'warning':'on')}/><span><strong>Downloader status</strong><small>{overallServiceLabel}</small></span></div>
       <div className="live-visitors" aria-label="Estimated active visitors"><Icon name="users" size={16}/><strong>{Number.isInteger(presence?.online)?presence.online:'—'}</strong><span>online</span></div>
       <button type="button" className="status-toggle" aria-expanded={statusExpanded} onClick={()=>setStatusExpanded(x=>!x)}>{statusExpanded?'Hide details':'Details'} <Icon name="activity" size={15}/></button>
      </div>
      {statusExpanded&&<div className="provider-details">
       <div className="provider-item"><div><strong>Download service</strong></div><span className={'provider-state '+(status?.enabled===false?'limited':'')}>{status?.enabled===false?'Offline':'Available to try'}</span></div>
       <div className="provider-item"><div><strong>Source access</strong></div><span className={'provider-state '+(primaryBlocked?'limited':'')}>{primaryBlocked?'Some videos limited':'Depends on the video'}</span></div>
       <p className="status-footnote">Availability and quality depend on the source. If a download fails, try another quality. Online count estimates browsers, not people.</p>
       <button type="button" className="refresh-status" onClick={refreshStatus}><Icon name="activity" size={15}/> Refresh status</button>
      </div>}
      <div className="discover-teaser"><span>Looking for something to download? Search videos and Reels in Discover.</span><button type="button" onClick={()=>nav('discover')}><Icon name="search" size={15}/> Open Discover <Icon name="arrow" size={15}/></button></div>
     </div>
     {jobView}
    </section>
    }

   {page==='convert'&&<LocalConverter/>}
   {page==='vyron'&&<Vyron processing={true}/>}
   <section className="support-section" aria-label="Support Vyrnivo">
    <div className="support-mark" aria-hidden="true">☕</div>
    <div><span className="support-eyebrow">OPTIONAL SUPPORT</span><h2>Enjoying Vyrnivo?</h2><p>Support the project with a coffee if you want to. Completely optional — downloads and VYRON stay free.</p><p className="support-disclaimer">Donations are not subscriptions and don't unlock Pro. A verified creator payment link will be added here when available.</p></div>
    <span className="support-coming">Coffee link coming soon</span>
   </section>

   {page==='pro'&&<section className="pro-page" aria-label="Vyrnivo Pro plan preview">
    <div className="pro-status"><Icon name="info" size={16}/> PRO IS A CONCEPT PREVIEW · NO PAYMENTS OR SUBSCRIPTIONS ARE ACTIVE</div>
    <div className="pro-cards">
     <article className="pro-card"><div className="pro-card-top"><span>FOR EVERYONE</span><h2>Free</h2><p>Everything you need to get started.</p></div><div className="pro-price">₹0 <small>/ forever</small></div><ul><li>Up to 1080p in the website's Free selector</li><li>120 kbps MP3/M4A audio encoding</li><li>Discover public media</li><li>Both VYRON games</li><li>No account required</li></ul><button type="button" onClick={()=>nav('download')}>Continue with Free</button></article>
     <article className="pro-card pro-featured"><div className="pro-card-top"><span>PLANNED UPGRADE</span><h2>Vyrnivo Pro</h2><p>For people who download and organize often.</p></div><div className="pro-price">₹99 <small>/ month · proposed</small></div><p className="pro-yearly">Proposed yearly option: ₹799 / year</p><ul><li>4K video downloads (source permitting) <em>planned</em></li><li>320 kbps audio encoding (source permitting) <em>planned</em></li><li>Faster processing on dedicated infrastructure <em>planned</em></li><li>Batch queues and saved presets <em>planned</em></li><li>Priority support <em>planned</em></li><li>Everything in Free</li></ul><div className="pro-unavailable">Coming later — not available for purchase</div></article>
    </div>
    <div className="pro-note"><h3>What Pro won't do</h3><p>4K, 320 kbps and faster processing require paid infrastructure and subscription enforcement that are not built yet. They are not currently available as Pro features. Source quality and access restrictions still apply. Free users keep both games and the core downloader.</p></div>
   </section>}

   {page==='about'&&<section className="about-intro"><h2>All the extras, neatly organized.</h2><p>Frequently asked questions, policies, and everything else about Vyrnivo.</p><div className="about-notes"><span>Free to use</span><span>10-minute file links</span><span>No account needed</span></div></section>}
   {page==='about'&&<section className="developer-section" id="developer" aria-labelledby="developer-title"><div className="developer-header"><span className="developer-eyebrow">THE PERSON BEHIND THE PROJECT</span><h2 id="developer-title">About the Developer</h2></div><p>Aarnav Fbav12 is the creator and developer behind Vyrnivo. A creative, ambitious builder with a strong interest in web development, interactive design, and digital experiences, he brings ideas to life through thoughtful interfaces and hands-on experimentation.</p><p>From responsive layouts and smooth interactions to practical tools and creative projects, his work reflects curiosity, persistence, and an eye for detail. Vyrnivo is part of his ongoing journey to build useful experiences that feel distinctive, intuitive, and enjoyable to use.</p><p>He also created <a className="developer-project-link" href="https://nexusdeck-two.vercel.app" target="_blank" rel="noopener noreferrer" aria-label="Play Nexus Deck arcade game (opens in new tab)">Nexus Deck <Icon name="external" size={14}/></a>, a small arcade game that showcases his interest in playful, interactive projects.</p><p className="developer-footnote">Independent developer · Creative projects · Always improving.</p></section>}
   {page==='about'&&<section className="faq" id="faq" aria-labelledby="faq-title">
    <div className="faq-head"><p className="faq-eyebrow">Need a hand?</p><h2 id="faq-title">Frequently asked questions</h2></div>
    <div className="faq-items">{faqs.map(([question,answer])=><details key={question} className="faq-item"><summary><span>{question}</span><span className="faq-plus" aria-hidden="true">+</span></summary><p>{answer}</p></details>)}</div>
   </section>}
   {page==='about'&&<section className="panel web-convert"><h2>Vyrnivo on every device</h2><p>The website is the main Vyrnivo experience. Install it from your browser on supported phones or computers, or keep using the browser without installing anything. The Windows native development preview is optional and separate.</p><p>VXE uses open-source media tools and platform-authorized sources. Online features depend on source availability; the local WAV converter works without a media download server.</p></section>}
   {page==='about'&&<LegalCenter selected={legalSection} onSelect={openLegal}/>} 
   {page==='discover'&&<section className="discover-hub" aria-label="Search videos and public Reels">
     <div className="discover-intro"><strong>Find your next video</strong><p>Explore YouTube and public Instagram results.</p></div>
     <div className="search-mode-tabs" role="group" aria-label="Search platform"><button type="button" className={searchSource==='youtube'?'active':''} aria-pressed={searchSource==='youtube'} onClick={()=>switchSearchSource('youtube')}><Icon name="youtube" size={16}/> YouTube</button><button type="button" className={searchSource==='instagram'?'active':''} aria-pressed={searchSource==='instagram'} onClick={()=>switchSearchSource('instagram')}><Icon name="instagram" size={16}/> Instagram</button></div>
    <div className="discover-filters" role="group" aria-label="Result type">{discoverTypes[searchSource].map(([value,label])=><button key={value} type="button" aria-pressed={searchKind===value} className={searchKind===value?'active':''} onClick={()=>switchSearchKind(value)}>{label}</button>)}</div>
    <section className="discovery" aria-label={isInstagram?'Instagram search':'YouTube search'}>
     <form className="search-panel" onSubmit={search}>
      <div className="search-input"><Icon name="search"/><input ref={searchInputRef} type="search" value={query} onChange={e=>{setQuery(e.target.value);resetSearchView()}} placeholder={isInstagram?(searchKind==='creators'?'Find creators by name or topic…':'Search Reels, topics, hashtags…'):(searchKind==='channels'?'Search YouTube channels…':searchKind==='shorts'?'Search Shorts…':'Search videos, channels and music…')} aria-label={isInstagram?'Search Instagram':'Search YouTube'}/></div>
      <button type="submit" className="cta" disabled={searching}>{searching?'Searching…':'Search'} <Icon name="arrow" size={18}/></button>
     </form>
     {!searched&&recentSearches.length>0&&<div className="recent-searches" aria-label="Recent searches"><span>Recent</span>{recentSearches.slice(0,3).map(q=><button key={q} type="button" onClick={()=>{setQuery(q);void runSearch(searchSource,searchKind,q)}}>{q}</button>)}<button type="button" className="recent-clear" onClick={()=>setRecentSearches([])} aria-label="Clear recent searches">Clear</button></div>}
     <div className="native-search-bar">
      <span><Icon name="shield-check" size={14}/> Public results may differ</span>
      <a href={nativeDiscoverUrl(searchSource,searchKind,query)} target="_blank" rel="noopener noreferrer">Search on {isInstagram?'Instagram':'YouTube'} <Icon name="external" size={14}/></a>
     </div>
     {searchError&&<div className="message error" role="alert">{searchError}</div>}
     {!!searchNote&&searched&&!searching&&<p className="search-source-note" role="status">{searchNote}</p>}
     {searching&&<div className="search-loading" role="status"><span className="loading-spinner"/> Searching…</div>}
     {!searching&&searched&&<div className="result-heading"><span>{results.length?results.length+' source matches for “'+searched+'”':'Results for “'+searched+'”'}</span>{results.length>0&&<button type="button" onClick={()=>{setResults([]);setSearched('');setQuery('')}}>Clear</button>}</div>}
     {!searching&&searched&&!results.length&&!searchError&&<div className="empty-results"><Icon name="search" size={24}/><strong>No public matches for “{searched}”</strong><p>{isInstagram?'Public indexes did not return matching Instagram results. This does not mean no Reels or creators exist.':'No matching public results were returned.'}</p><a className="outline-btn" href={nativeDiscoverUrl(searchSource,searchKind,searched)} target="_blank" rel="noopener noreferrer">Search on {isInstagram?'Instagram':'YouTube'} <Icon name="external" size={15}/></a></div>}
     {!!results.length&&<div className="results">
      {results.map(item=><article className="media-card" key={item.kind+'-'+item.id}>
       <div className="media-image">{publicMediaKinds.has(item.kind)?<button className="media-art-action" type="button" onClick={()=>setPreview(item)} aria-label={'Preview '+item.title}>{item.thumbnail?<img src={item.thumbnail} alt="" loading="lazy" decoding="async"/>:<span className="reel-art"><Icon name={isInstagram?'instagram':'video'} size={36}/><small>{item.kind==='instagram'?'REEL':'VIDEO'}</small></span>}<span className="play-bubble"><Icon name="play" size={18}/></span></button>:<a className="media-art-action" href={item.url} target="_blank" rel="noopener noreferrer" aria-label={'Open '+item.title}>{item.thumbnail?<img src={item.thumbnail} alt="" loading="lazy" decoding="async"/>:<span className="reel-art"><Icon name={isInstagram?'instagram':'youtube'} size={34}/><small>{item.kind==='creator'?'CREATOR':item.kind==='channel'?'CHANNEL':'PLAYLIST'}</small></span>}</a>}</div>
       <div className="media-content"><span className="media-kind">{item.kind==='short'?'SHORT':String(item.kind||'video').toUpperCase()}</span><h2 title={item.title}>{item.title}</h2><p>{item.creator||'Public search result'}</p><div className="media-actions">{publicMediaKinds.has(item.kind)?<><button type="button" className="outline-btn" onClick={()=>setPreview(item)}>Preview</button><button type="button" className="mini-primary" onClick={()=>chooseResult(item)}>Use link <Icon name="arrow" size={16}/></button><a className="source-open-link" href={item.url} target="_blank" rel="noopener noreferrer">View source <Icon name="external" size={13}/></a></>:<a className="outline-btn" href={item.url} target="_blank" rel="noopener noreferrer">{item.kind==='playlist'?'Open playlist':item.kind==='creator'?'Open creator':'Open channel'} <Icon name="external" size={14}/></a>}</div></div>
      </article>)}
     </div>}
    </section>
    </section>}
  </main>
  <footer className="footer"><span className="footer-brand">vyrnivo</span><span className="footer-credit">Built by Aarnav Fbav12 · Powered by VXE</span><nav className="footer-links" aria-label="Policies"><a href="#privacy" onClick={e=>{e.preventDefault();openLegal('privacy')}}>Privacy</a><a href="#terms" onClick={e=>{e.preventDefault();openLegal('terms')}}>Terms</a><a href="#copyright" onClick={e=>{e.preventDefault();openLegal('copyright')}}>Copyright</a><a href="#disclaimer" onClick={e=>{e.preventDefault();openLegal('disclaimer')}}>Notice</a></nav><span className="footer-note">Only save content you have permission to download.</span></footer>
  {humanCheckOpen&&humanStatus.enabled&&<HumanCheck siteKey={humanStatus.siteKey} onVerified={token=>startDownload(null,token)} onClose={()=>setHumanCheckOpen(false)}/>}
  {preview&&<Preview item={preview} onClose={()=>setPreview(null)}/>}
  {toast&&<div className={"toast toast-"+toast.type} role={toast.type==="warning"?"alert":"status"}><Icon name={toast.type==="success"?"check":toast.type==="warning"?"warning":"info"} size={18}/><span>{toast.message}</span></div>}
 </div>
}
createRoot(document.getElementById('root')).render(<App/>);

if(typeof window!=='undefined'&&'serviceWorker' in navigator){window.addEventListener('load',()=>{navigator.serviceWorker.register('/sw.js',{scope:'/'}).catch(()=>{})},{once:true})}
