//! Native retrieval of individually authorized media. No server relay, browser
//! cookies, private API credentials, proxy rotation or access-denial fallback.
use std::{fs::{self,File}, io::{Read,Seek,SeekFrom}, path::{Path,PathBuf}, process::{Command,Stdio}, sync::Mutex, time::{Duration,Instant}};
use tauri::{Manager,AppHandle,path::BaseDirectory};
use super::{safe_https,copy_validated};
use serde::Serialize;

#[derive(Serialize)]
pub(crate) struct PlatformSaved { name:String, bytes:u64, width:u32, height:u32, requested_quality:u32, has_audio:bool, video_codec:String, reported_max_quality:Option<u32> }
#[derive(Debug)]
struct VideoInfo { width:u32, height:u32, bytes:u64, has_audio:bool, video_codec:String }

const MAX_BYTES:u64=200*1024*1024;
static ACTIVE:Mutex<()>=Mutex::new(());
static COOLDOWNS:Mutex<[Option<Instant>;2]>=Mutex::new([None,None]);

fn shortcode(s:&str,min:usize,max:usize)->bool{
    (min..=max).contains(&s.len()) && s.bytes().all(|b|b.is_ascii_alphanumeric()||b==b'-'||b==b'_')
}
pub(crate) fn canonical_platform_url(raw:&str)->Result<(String,usize),String>{
    if raw.len()>4096 { return Err("Link is too long.".into()); }
    let u=safe_https(raw)?;
    let host=u.host_str().unwrap_or("");
    let parts:Vec<_>=u.path_segments().ok_or("Invalid media URL.")?.filter(|s|!s.is_empty()).collect();
    if ["youtube.com","www.youtube.com","m.youtube.com","music.youtube.com","youtu.be"].contains(&host){
        let id=if host=="youtu.be" && parts.len()==1 {Some(parts[0].to_owned())}
        else if host!="youtu.be" && parts.as_slice()==["watch"] {u.query_pairs().find(|(k,_)|k=="v").map(|(_,v)|v.into_owned())}
        else if host!="youtu.be" && parts.len()==2 && parts[0]=="shorts" {Some(parts[1].to_owned())}
        else {None};
        let id=id.filter(|s|shortcode(s,11,11)).ok_or("Enter a single YouTube video or Shorts URL.")?;
        return Ok((format!("https://www.youtube.com/watch?v={id}"),0))
    }
    if ["instagram.com","www.instagram.com"].contains(&host) && parts.len()==2 && ["reel","reels","p"].contains(&parts[0]) && shortcode(parts[1],3,30){
        let kind=if parts[0]=="p" {"p"}else{"reel"};
        return Ok((format!("https://www.instagram.com/{kind}/{}/",parts[1]),1))
    }
    Err("Enter a supported individual video or Reel link, not a playlist, account or private stream.".into())
}

fn quality_sort(quality:u32)->Result<String,String>{
    match quality {
        0|1=>Ok("res,fps,vbr,br,vcodec:h264,acodec:aac".into()),
        720|1080=>Ok(format!("res:{quality},fps,vbr,br,vcodec:h264,acodec:aac")),
        _=>Err("Choose Best available, 720p or 1080p.".into())
    }
}
fn reported_max_quality(log:&str)->Option<u32>{
    log.lines().filter_map(|line|serde_json::from_str::<serde_json::Value>(line.trim()).ok())
        .filter_map(|v|v.as_array().cloned()).flatten()
        .filter(|f| f["vcodec"].as_str().is_some_and(|v|v!="none"))
        .filter_map(|f|Some(f["width"].as_u64()?.min(f["height"].as_u64()?) as u32))
        .filter(|r|*r>0&&*r<=8192).max()
}
fn arguments(url:&str,node:&Path,ffmpeg:&Path,output:&Path,quality:u32,source:usize)->Vec<std::ffi::OsString>{
    let mut args:Vec<std::ffi::OsString>=[
        "--ignore-config","--no-plugin-dirs","--no-remote-components",
        "--no-cookies","--no-cookies-from-browser","--no-cache-dir",
        "--no-playlist","--max-downloads","1","--age-limit","17",
        "--match-filters","!is_live & duration <=? 1800",
        "--retries","0","--fragment-retries","0","--extractor-retries","0",
        "--abort-on-unavailable-fragments","--concurrent-fragments","1",
        "--socket-timeout","15","--max-filesize","200M",
        "--no-js-runtimes","--js-runtimes"
    ].iter().map(|v|std::ffi::OsString::from(*v)).collect();
    let mut runtime=std::ffi::OsString::from("node:");
    runtime.push(node.as_os_str());
    args.push(runtime);
    // Use the documented resolution sorter, rather than excluding streams
    // with hard dimension filters (which reject some portrait/aspect ratios).
    let formats=if quality==1{if source==1{"b[ext=mp4][vcodec!=none]/bv[ext=mp4]"}else{"b[ext=mp4][vcodec!=none][acodec!=none]"}}else if source==1{"bv*+ba/b/bv"}else{"bv*+ba/b"};
    args.extend(["--ffmpeg-location"].iter().map(|v|std::ffi::OsString::from(*v)));
    args.push(ffmpeg.as_os_str().to_owned());
    args.push("--format".into());
    args.push(formats.into());
    args.push("--format-sort-force".into());
    args.push("--format-sort".into());
    args.push(quality_sort(quality).expect("validated quality").into());
    args.push("--no-simulate".into());
    if quality!=1{
        args.push("--print-to-file".into());
        args.push("before_dl:%(formats.:.{width,height,vcodec})j".into());
        args.push(output.with_file_name("format-summary.jsonl").into_os_string());
    }
    args.extend(["--merge-output-format","mp4","--remux-video","mp4","--playlist-items","1","--no-progress","--no-warnings","--output"].iter().map(|v|std::ffi::OsString::from(*v)));
    args.push(output.as_os_str().to_owned());
    args.push("--".into());
    args.push(url.into());
    args
}

fn tail(path:&Path)->String{
    let mut out=Vec::new();
    if let Ok(mut f)=File::open(path){
        let n=f.metadata().map(|m|m.len()).unwrap_or(0);
        if f.seek(SeekFrom::Start(n.saturating_sub(16000))).is_ok(){
            let _=f.take(16000).read_to_end(&mut out);
        }
    }
    String::from_utf8_lossy(&out).into_owned()
}
fn denial(s:&str)->Option<&'static str>{
    let s=s.to_ascii_lowercase();
    if s.contains("http error 429")||s.contains("http status 429")||s.contains("status code 429")||s.contains("too many requests")||s.contains("rate-limit")||s.contains("rate limit"){
        Some("The platform rate-limited this request. Try again later; no alternate route was attempted.")
    }else if s.contains("http error 403")||s.contains("http status 403")||s.contains("status code 403")||s.contains("sign in")||s.contains("login required")||s.contains("not a bot")||s.contains("age-restrict")||s.contains("age restricted")||s.contains("private video")||s.contains("verify your age")||s.contains("authentication required"){
        Some("The platform refused access or requires account or age verification. Open the original source; Vyrnivo will not bypass this.")
    }else{None}
}
// Exit 101 can signal that the configured single-download limit was reached
// after writing the file. Do not treat other nonzero exits as success.
fn completed_exit(code:Option<i32>,logs:&str,file_exists:bool)->bool{
    if denial(logs).is_some() || !file_exists { return false; }
    if code==Some(0){return true;}
    let log=logs.to_ascii_lowercase();
    code==Some(101) && log.contains("maximum number of downloads reached") &&
        log.contains("--max-downloads") && !log.lines().any(|line|line.trim_start().starts_with("error:"))
}
fn failure_message(code:Option<i32>,logs:&str)->String{
    let s=logs.to_ascii_lowercase();
    let reason=if s.contains("no such option")||s.contains("unrecognized arguments")||s.contains("invalid option"){
        "ENGINE_ARGUMENT_ERROR: The packaged engine rejected its configuration."
    }else if s.contains("ffmpeg")&&(s.contains("conversion failed")||s.contains("error")||s.contains("not found")){
        "VXE_MERGE_FAILED: The media could not be merged or remuxed. No file was saved."
    }else if s.contains("requested format is not available")||s.contains("no video formats")||s.contains("no formats"){
        "FORMAT_UNAVAILABLE: The source did not offer a compatible MP4 or separate video/audio streams."
    }else if s.contains("timed out")||s.contains("connection reset")||s.contains("certificate verify failed")||s.contains("unable to resolve"){
        "NETWORK_ERROR: The source connection could not complete."
    }else if s.contains("maximum number of downloads reached"){
        "OUTPUT_MISSING: The engine reached its download limit without a verified output file."
    }else{
        "EXTRACTION_FAILED: No supported media file was returned."
    };
    format!("{reason} (Engine exit: {}).",code.map(|n|n.to_string()).unwrap_or_else(||"unknown".into()))
}
fn total_bytes(dir:&Path)->u64{
    fs::read_dir(dir).ok().into_iter().flatten().filter_map(Result::ok).filter_map(|e|e.metadata().ok()).map(|m|m.len()).sum()
}
fn probe_video(probe:&Path,media:&Path,source:usize)->Result<VideoInfo,String>{
    let bytes=fs::metadata(media).map_err(|_|"No eligible MP4 was returned by the source.")?.len();
    if !(12..=MAX_BYTES).contains(&bytes){return Err("The received file is empty or exceeds the 200 MB size limit.".into())}
    let mut file=File::open(media).map_err(|e|e.to_string())?;
    let mut signature=[0u8;12];
    file.read_exact(&mut signature).map_err(|_|"Incomplete MP4 file.")?;
    if &signature[4..8]!=b"ftyp"{return Err("The received file is not a recognized MP4 container.".into())}
    let mut cmd=Command::new(probe);
    cmd.args(["-v","error","-protocol_whitelist","file,pipe","-show_entries","stream=codec_type,codec_name,width,height:format=duration","-of","json"]).arg(media).stdin(Stdio::null());
    #[cfg(windows)] { use std::os::windows::process::CommandExt; cmd.creation_flags(0x08000000); }
    let output=cmd.output().map_err(|_|"FFprobe could not start.")?;
    if !output.status.success(){return Err("Media validation failed. No file was saved.".into())}
    let json:serde_json::Value=serde_json::from_slice(&output.stdout).map_err(|_|"Invalid media metadata.")?;
    let streams=json["streams"].as_array().ok_or("No media streams found.")?;
    let video=streams.iter().find(|s|s["codec_type"]=="video").ok_or("Missing video stream.")?;
    let has_audio=streams.iter().any(|s|s["codec_type"]=="audio");
    if !has_audio&&source==0{return Err("Missing audio stream. No file was saved.".into())}
    let video_codec=video["codec_name"].as_str().unwrap_or("unknown").to_owned();
    let width=video["width"].as_u64().filter(|n|*n>0&&*n<=8192).ok_or("Invalid video width.")? as u32;
    let height=video["height"].as_u64().filter(|n|*n>0&&*n<=8192).ok_or("Invalid video height.")? as u32;
    let duration=json["format"]["duration"].as_str().and_then(|s|s.parse::<f64>().ok()).filter(|n|n.is_finite()&&*n>0.0).ok_or("Invalid media duration.")?;
    if duration>1801.0{return Err("Video exceeds the supported duration.".into())}
    Ok(VideoInfo{width,height,bytes,has_audio,video_codec})
}

fn run_engine(exe:&Path,node:&Path,ffmpeg:&Path,probe:&Path,url:&str,source:usize,quality:u32,work:&Path)->Result<(VideoInfo,Option<u32>),String>{
    let _guard=ACTIVE.try_lock().map_err(|_|"Another media download is running.")?;
    {
        let state=COOLDOWNS.lock().map_err(|_|"Download state unavailable.")?;
        if state[source].is_some_and(|t|t>Instant::now()){
            return Err("This platform is temporarily rate-limited. Please try again later.".into())
        }
    }
    if ![exe,node,ffmpeg,probe].iter().all(|p|p.is_file()){return Err("The packaged native engine is missing. Reinstall a verified build.".into())}
    quality_sort(quality)?;
    let media=work.join("media.mp4");
    let template=work.join("media.%(ext)s");
    let log=work.join("engine.log");
    let stdout=File::create(&log).map_err(|e|e.to_string())?;
    let stderr=stdout.try_clone().map_err(|e|e.to_string())?;
    let mut cmd=Command::new(exe);
    cmd.args(arguments(url,node,ffmpeg,&template,quality,source)).current_dir(work).stdin(Stdio::null()).stdout(stdout).stderr(stderr);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        cmd.creation_flags(0x08000000);
    }
    let mut child=cmd.spawn().map_err(|_|"The native media engine could not start.")?;
    let started=Instant::now();
    let status=loop{
        match child.try_wait(){
            Ok(Some(s))=>break s,
            Ok(None)=>{},
            Err(_)=>{let _=child.kill();let _=child.wait();return Err("Media engine stopped unexpectedly.".into())}
        }
        if let Some(reason)=denial(&tail(&log)){
            let _=child.kill();let _=child.wait();
            if let Ok(mut state)=COOLDOWNS.lock(){state[source]=Some(Instant::now()+Duration::from_secs(1800))}
            return Err(reason.into())
        }
        if started.elapsed()>Duration::from_secs(300)||total_bytes(work)>MAX_BYTES*2+20*1024*1024{
            let _=child.kill();let _=child.wait();
            return Err("Media exceeded the five-minute processing or temporary storage limit.".into())
        }
        std::thread::sleep(Duration::from_millis(250));
    };
    let logs=tail(&log);
    if let Some(reason)=denial(&logs){
        if let Ok(mut state)=COOLDOWNS.lock(){state[source]=Some(Instant::now()+Duration::from_secs(1800))}
        return Err(reason.into())
    }
    if !completed_exit(status.code(), &logs, media.is_file()){
        return Err(failure_message(status.code(), &logs))
    }
    let info=probe_video(probe,&media,source)?;
    let mut summary=String::new();
    if let Ok(file)=File::open(work.join("format-summary.jsonl")){let _=file.take(512*1024).read_to_string(&mut summary);}
    Ok((info,reported_max_quality(&summary)))
}

#[tauri::command]
pub(crate) async fn save_platform_media(app:AppHandle,url:String,authorized:bool,quality:u32)->Result<Option<PlatformSaved>,String>{
    if !authorized{return Err("Confirm that the platform and rights holder authorize this download.".into())}
    let (url,source)=canonical_platform_url(&url)?;
    quality_sort(quality)?;
    let resource=app.path().resolve("engine",BaseDirectory::Resource).map_err(|_|"Cannot locate native engine resources.")?;
    let exe:PathBuf=resource.join("yt-dlp.exe");
    let node:PathBuf=resource.join("node.exe");
    let ffmpeg=resource.join("ffmpeg.exe");
    let probe=resource.join("ffprobe.exe");
    tauri::async_runtime::spawn_blocking(move||{
        let work=tempfile::tempdir().map_err(|e|e.to_string())?;
        let (info,reported_max_quality)=run_engine(&exe,&node,&ffmpeg,&probe,&url,source,quality,work.path())?;
        let media=work.path().join("media.mp4");
        let actual=info.width.min(info.height);
        if quality>1 && actual<quality{
            let detail=reported_max_quality.map(|n|format!("The source reported up to {n}p. ")).unwrap_or_default();
            let choice=rfd::MessageDialog::new().set_level(rfd::MessageLevel::Warning).set_title("Requested quality unavailable")
                .set_description(format!("Requested {quality}p; prepared {actual}p ({} × {}). {detail}Save this lower-resolution file instead?",info.width,info.height))
                .set_buttons(rfd::MessageButtons::YesNo).show();
            if choice!=rfd::MessageDialogResult::Yes{return Ok(None)}
        }
        let title=format!("Video ready — {} × {} — Save MP4",info.width,info.height);
        let filename=format!("vyrnivo-video-{}p.mp4",info.width.min(info.height));
        let Some(output)=rfd::FileDialog::new().set_title(&title).add_filter("MP4 video",&["mp4"]).set_file_name(filename).save_file() else{return Ok(None)};
        if !output.extension().and_then(|e|e.to_str()).is_some_and(|e|e.eq_ignore_ascii_case("mp4")){return Err("Save the video with an .mp4 extension.".into())}
        copy_validated(&media,&output,info.bytes)?;
        Ok(Some(PlatformSaved{name:output.file_name().unwrap_or_default().to_string_lossy().into_owned(),bytes:info.bytes,width:info.width,height:info.height,requested_quality:quality,has_audio:info.has_audio,video_codec:info.video_codec,reported_max_quality}))
    }).await.map_err(|e|e.to_string())?
}

#[cfg(test)]
mod tests{
    use super::*;
    #[cfg(windows)]
    #[test]
    fn bundled_engine_selects_hd_from_offline_fixture(){
        // Exercise the actual packaged executable instead of merely checking
        // argument strings. Synthetic metadata; no platform network calls.
        let engine=Path::new(env!("CARGO_MANIFEST_DIR")).join("engine");
        let exe=engine.join("yt-dlp.exe");
        let node=engine.join("node.exe");
        let ffmpeg=engine.join("ffmpeg.exe");
        assert!(exe.is_file()&&node.is_file()&&ffmpeg.is_file(),"Prepare bundled engine before native tests");
        let work=tempfile::tempdir().unwrap();
        let fixture=work.path().join("synthetic.info.json");
        let data=serde_json::json!({
            "id":"synthetic", "title":"VXE offline fixture", "extractor":"generic",
            "extractor_key":"Generic", "webpage_url":"https://example.invalid/fixture",
            "duration":2.0,"is_live":false,"age_limit":0,
            "formats":[
                {"format_id":"combined360","url":"https://example.invalid/360.mp4","ext":"mp4","protocol":"https","width":360,"height":640,"fps":30,"vcodec":"avc1.42001e","acodec":"mp4a.40.2","tbr":600},
                {"format_id":"video1080","url":"https://example.invalid/1080.mp4","ext":"mp4","protocol":"https","width":1080,"height":1920,"fps":30,"vcodec":"avc1.640028","acodec":"none","vbr":4000},
                {"format_id":"audio","url":"https://example.invalid/audio.m4a","ext":"m4a","protocol":"https","vcodec":"none","acodec":"mp4a.40.2","abr":128}
            ]
        });
        fs::write(&fixture,serde_json::to_vec(&data).unwrap()).unwrap();
        for (quality,expected) in [(0,"video1080+audio"),(1080,"video1080+audio"),(1,"combined360")]{
            let mut args=arguments("https://www.youtube.com/watch?v=Abcdef12345",&node,&ffmpeg,&work.path().join("media.%(ext)s"),quality,0);
            args.pop();args.pop(); // remove -- and external URL; use local metadata
            let out=Command::new(&exe).args(args).args(["--simulate","--no-check-formats","--print","%(format_id)s","--load-info-json"]).arg(&fixture).current_dir(work.path()).output().unwrap();
            let stdout=String::from_utf8_lossy(&out.stdout);
            let stderr=String::from_utf8_lossy(&out.stderr);
            assert!(matches!(out.status.code(),Some(0)|Some(101))&&stdout.lines().any(|s|s.trim()==expected),"Expected {expected}, stdout={stdout}, stderr={stderr}");
        }
    }
    #[test]
    fn individual_media_links_only(){
        assert_eq!(canonical_platform_url("https://youtu.be/Abcdef12345?si=abc").unwrap().0,"https://www.youtube.com/watch?v=Abcdef12345");
        assert!(canonical_platform_url("https://www.youtube.com/shorts/Abcdef12345").is_ok());
        assert!(canonical_platform_url("https://www.instagram.com/reel/ABC123/").is_ok());
        for u in ["https://www.youtube.com/playlist?list=abc","https://youtube.com.evil.test/watch?v=Abcdef12345","https://instagram.com/example/","https://127.0.0.1/","http://youtu.be/Abcdef12345"]{
            assert!(canonical_platform_url(u).is_err(),"{u}");
        }
    }
    #[test]
    fn recognizes_completed_single_download_without_accepting_other_failures(){
        let limit="[info] Maximum number of downloads reached, stopping due to --max-downloads";
        assert!(completed_exit(Some(101),limit,true));
        assert!(!completed_exit(Some(101),limit,false));
        assert!(!completed_exit(Some(101),"unrelated failure",true));
        assert!(!completed_exit(Some(1),limit,true));
        assert!(!completed_exit(Some(101),&format!("{limit}\nERROR: HTTP Error 403"),true));
        assert!(!completed_exit(Some(0),"HTTP Error 429",true));
        assert!(!completed_exit(Some(0),"",false));
        assert!(completed_exit(Some(0),"",true));
        assert!(failure_message(Some(2),"no such option").contains("ENGINE_ARGUMENT_ERROR"));
    }
    #[test]
    fn deny_access_and_limit_retries(){
        assert!(denial("HTTP Error 429: Too Many Requests").is_some());
        assert!(denial("Sign in to confirm your age").is_some());
        assert!(denial("HTTP Error 403").is_some());
        let args=arguments("https://www.youtube.com/watch?v=Abcdef12345",Path::new("node.exe"),Path::new("ffmpeg.exe"),Path::new("media.%(ext)s"),1080,0);
        let args:Vec<_>=args.iter().map(|a|a.to_string_lossy()).collect();
        for key in ["--ignore-config","--no-cookies","--no-cookies-from-browser","--no-remote-components","--age-limit"]{assert!(args.iter().any(|a|a==key))}
        let at=args.iter().position(|a|a=="--extractor-retries").unwrap();assert_eq!(args[at+1],"0");
        let at=args.iter().position(|a|a=="--format-sort").unwrap();assert_eq!(args[at+1],"res:1080,fps,vbr,br,vcodec:h264,acodec:aac");
        let fmt=args.iter().position(|a|a=="--format").unwrap();
        assert!(args[fmt+1].contains("+ba/b"));
        assert!(!args[fmt+1].contains("vcodec^=avc1"));
        assert!(args.iter().any(|a|a=="--remux-video"));
        assert!(denial("[info] Selected format 403+140").is_none());
        let ig=arguments("https://www.instagram.com/reel/ABC123/",Path::new("node.exe"),Path::new("ffmpeg.exe"),Path::new("media.%(ext)s"),720,1);
        let ig:Vec<_>=ig.iter().map(|a|a.to_string_lossy()).collect();
        let idx=ig.iter().position(|a|a=="--format").unwrap();assert_eq!(ig[idx+1],"bv*+ba/b/bv");
        let compatible=arguments("https://www.youtube.com/watch?v=Abcdef12345",Path::new("node.exe"),Path::new("ffmpeg.exe"),Path::new("media.%(ext)s"),1,0);
        let compatible:Vec<_>=compatible.iter().map(|a|a.to_string_lossy()).collect();
        let fmt=compatible.iter().position(|a|a=="--format").unwrap();
        assert_eq!(compatible[fmt+1],"b[ext=mp4][vcodec!=none][acodec!=none]");
        assert!(!compatible.iter().any(|a|a=="--print-to-file"));
        assert!(quality_sort(720).is_ok()); assert!(quality_sort(2160).is_err());
        assert!(quality_sort(0).unwrap().starts_with("res,"));
        assert_eq!(reported_max_quality(r#"[{"width":360,"height":640,"vcodec":"avc1"},{"width":1080,"height":1920,"vcodec":"vp9"},{"width":null,"height":null,"vcodec":"none"}]"#),Some(1080));
    }
}
