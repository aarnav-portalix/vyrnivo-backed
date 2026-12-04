import {spawn} from 'node:child_process';

/** Inspect the shorter video dimension for portrait and landscape; keep the existing API name for compatibility. */
export async function probeVideoHeight(path,{spawnProcess=spawn,timeoutMs=4500}={}){
 return new Promise(resolve=>{
  let output='',settled=false;
  const done=value=>{if(!settled){settled=true;resolve(value)}};
  let proc;
  try{
   proc=spawnProcess('ffprobe',['-v','error','-select_streams','v:0',
    '-show_entries','stream=width,height','-of','json',path],
    {stdio:['ignore','pipe','ignore']});
  }catch{return done(null)}
  proc.stdout?.on('data',chunk=>{output=(output+String(chunk)).slice(0,4096)});
  proc.on('error',()=>done(null));
  proc.on('close',code=>{
   let n=null;
   try{const {width,height}=JSON.parse(output).streams[0];if([width,height].every(v=>Number.isInteger(v)&&v>=120&&v<=10000))n=Math.min(width,height)}catch{}
   done(code===0?n:null);
  });
  const timer=setTimeout(()=>{proc.kill?.('SIGKILL');done(null)},timeoutMs);
  timer.unref?.();
  proc.on('close',()=>clearTimeout(timer));
 });
}
