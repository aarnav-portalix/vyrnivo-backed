#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]
use std::{fs::File, path::Path, io::ErrorKind};
use symphonia::core::{audio::SampleBuffer, codecs::DecoderOptions, formats::FormatOptions, io::MediaSourceStream, meta::MetadataOptions, probe::Hint, errors::Error as DecodeError};
use serde::Serialize;

#[derive(Serialize)]
struct Conversion { name: String, sample_rate: u32, channels: u16, bytes: u64 }

fn convert(input: &Path, output: &Path) -> Result<Conversion, String> {
    let err = |e: std::io::Error| e.to_string();
    let file = File::open(input).map_err(err)?;
    if file.metadata().map_err(err)?.len() > 200 * 1024 * 1024 { return Err("Input exceeds the 200 MB limit.".into()); }
    if output.exists() { return Err("Choose a new output filename; existing files are not overwritten.".into()); }
    let mut hint = Hint::new();
    if let Some(ext) = input.extension().and_then(|e| e.to_str()) { hint.with_extension(ext); }
    let stream = MediaSourceStream::new(Box::new(file), Default::default());
    let probed = symphonia::default::get_probe().format(&hint, stream, &FormatOptions::default(), &MetadataOptions::default()).map_err(|e| e.to_string())?;
    let mut format = probed.format;
    let track = format.tracks().iter().find(|t| t.codec_params.codec != symphonia::core::codecs::CODEC_TYPE_NULL && (t.codec_params.sample_rate.is_some() || t.codec_params.channels.is_some())).ok_or("No supported audio track found.")?;
    let id = track.id;
    let mut decoder = symphonia::default::get_codecs().make(&track.codec_params, &DecoderOptions::default()).map_err(|e| e.to_string())?;
    let parent = output.parent().ok_or("Invalid output folder.")?;
    let temp = tempfile::NamedTempFile::new_in(parent).map_err(err)?;
    let mut writer = None;
    let mut signature = (0u32, 0u16);
    let mut samples_written = 0u64;
    loop {
        let packet = match format.next_packet() {
            Ok(p) => p,
            Err(DecodeError::IoError(e)) if e.kind() == ErrorKind::UnexpectedEof => break,
            Err(e) => return Err(e.to_string()),
        };
        if packet.track_id() != id { continue; }
        let decoded = decoder.decode(&packet).map_err(|e| e.to_string())?;
        let spec = *decoded.spec();
        let channels = spec.channels.count() as u16;
        if channels == 0 || channels > 32 || spec.rate == 0 { return Err("Unsupported audio layout.".into()); }
        if writer.is_none() {
            signature = (spec.rate, channels);
            writer = Some(hound::WavWriter::new(std::io::BufWriter::new(temp.reopen().map_err(err)?), hound::WavSpec { channels, sample_rate: spec.rate, bits_per_sample: 16, sample_format: hound::SampleFormat::Int }).map_err(|e| e.to_string())?);
        }
        if signature != (spec.rate, channels) { return Err("Audio layout changed during conversion.".into()); }
        let mut buffer = SampleBuffer::<i16>::new(decoded.capacity() as u64, spec);
        buffer.copy_interleaved_ref(decoded);
        samples_written += buffer.samples().len() as u64;
        if samples_written * 2 > 512 * 1024 * 1024 { return Err("WAV output would exceed 512 MB.".into()); }
        if let Some(w) = writer.as_mut() { for sample in buffer.samples() { w.write_sample(*sample).map_err(|e| e.to_string())?; } }
    }
    if samples_written == 0 { return Err("No audio samples found.".into()); }
    writer.take().ok_or("No audio output.")?.finalize().map_err(|e| e.to_string())?;
    drop(writer);
    let bytes = temp.as_file().metadata().map_err(err)?.len();
    temp.persist_noclobber(output).map_err(|e| e.to_string())?;
    Ok(Conversion { name: output.file_name().unwrap_or_default().to_string_lossy().into_owned(), sample_rate: signature.0, channels: signature.1, bytes })
}

// Copy a fully prepared file atomically to its chosen destination, without
// clobbering existing files even if the destination appears during the copy.
fn copy_validated(source:&Path,output:&Path,expected:u64)->Result<(),String>{
    if expected==0{return Err("No completed file to save.".into())}
    if output.exists(){return Err("Choose a new filename. Existing files are not overwritten.".into())}
    let parent=output.parent().ok_or("Invalid save folder.")?;
    let mut temp=tempfile::NamedTempFile::new_in(parent).map_err(|e|e.to_string())?;
    let mut input=File::open(source).map_err(|e|e.to_string())?;
    let bytes=std::io::copy(&mut input,&mut temp).map_err(|e|e.to_string())?;
    if bytes!=expected{return Err("The local save was incomplete.".into())}
    temp.as_file().sync_all().map_err(|e|e.to_string())?;
    temp.persist_noclobber(output).map_err(|e|e.to_string())?;
    Ok(())
}

#[tauri::command]
async fn convert_to_wav() -> Result<Option<Conversion>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(input) = rfd::FileDialog::new().add_filter("Media files", &["mp3","m4a","aac","wav","flac","ogg","mp4","mkv","webm"]).pick_file() else { return Ok(None); };
        let default_name = format!("{}.wav", input.file_stem().unwrap_or_default().to_string_lossy());
        let work=tempfile::tempdir().map_err(|e|e.to_string())?;
        let prepared=work.path().join("converted.wav");
        let mut result=convert(&input,&prepared)?;
        let Some(output) = rfd::FileDialog::new().set_title("Conversion complete — Save WAV").add_filter("WAV audio", &["wav"]).set_file_name(default_name).save_file() else { return Ok(None); };
        if output.extension().and_then(|e| e.to_str()).map(|e| !e.eq_ignore_ascii_case("wav")).unwrap_or(true) { return Err("Save the output with a .wav extension.".into()); }
        copy_validated(&prepared,&output,result.bytes)?;
        result.name=output.file_name().unwrap_or_default().to_string_lossy().into_owned();
        Ok(Some(result))
    }).await.map_err(|e| e.to_string())?
}

#[derive(Serialize)]
struct SavedFile { name: String, bytes: u64 }

fn safe_https(raw: &str) -> Result<reqwest::Url, String> {
    let url = reqwest::Url::parse(raw).map_err(|_| "Enter a valid HTTPS URL.")?;
    if url.scheme() != "https" || !url.username().is_empty() || url.password().is_some() ||
        url.port().is_some() || url.host_str().is_none() {
        return Err("Only HTTPS links without credentials or custom ports are supported.".into());
    }
    Ok(url)
}

fn source_link(raw: &str) -> Result<reqwest::Url, String> {
    let url = safe_https(raw)?;
    match url.host_str().unwrap_or("") {
        "youtube.com" | "www.youtube.com" | "m.youtube.com" | "youtu.be" | "music.youtube.com" |
        "instagram.com" | "www.instagram.com" | "studio.youtube.com" | "takeout.google.com" |
        "vyrnivo.net" | "www.vyrnivo.net" => Ok(url),
        _ => Err("This link is not a supported source.".into())
    }
}

#[tauri::command]
fn open_source(url: String) -> Result<(), String> {
    let target = source_link(&url)?;
    open::that(target.as_str()).map_err(|e| e.to_string())
}

fn discovery_url(source:&str,query:&str)->Result<String,String>{
    let mut url=match source{
        "youtube"=>reqwest::Url::parse("https://www.youtube.com/results"),
        "instagram"=>reqwest::Url::parse("https://www.instagram.com/explore/search/keyword/"),
        _=>return Err("Unsupported search source.".into())
    }.map_err(|e|e.to_string())?;
    url.query_pairs_mut().append_pair(if source=="youtube"{"search_query"}else{"q"},query);
    Ok(url.into())
}

fn http_client() -> Result<reqwest::blocking::Client, String> {
    reqwest::blocking::Client::builder()
        // Only follow an ordinary canonical-domain redirect for the same API
        // path/query; never follow authentication or arbitrary redirects.
        .redirect(reqwest::redirect::Policy::custom(|attempt|{
            let Some(previous)=attempt.previous().last() else{return attempt.stop()};
            let next=attempt.url();
            if attempt.previous().len()<2 && next.scheme()=="https" &&
                ["vyrnivo.net","www.vyrnivo.net"].contains(&next.host_str().unwrap_or("")) &&
                next.path()==previous.path() && next.query()==previous.query() &&
                next.username().is_empty() && next.password().is_none() && next.port().is_none(){
                attempt.follow()
            }else{attempt.stop()}
        }))
        .connect_timeout(std::time::Duration::from_secs(10))
        .timeout(std::time::Duration::from_secs(35))
        .user_agent("Vyrnivo Desktop/0.4")
        .build().map_err(|e| e.to_string())
}

#[tauri::command]
async fn discover(source: String, query: String, kind: String) -> Result<serde_json::Value, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let query = query.trim();
        if query.chars().count() < 2 || query.chars().count() > 200 { return Err("Enter a search of 2–200 characters.".into()); }
        let search_url=discovery_url(&source,query)?;
        let (endpoint, kind) = match source.as_str() {
            "youtube" => ("https://vyrnivo.net/api/search/youtube", match kind.as_str() {
                "all" | "videos" | "shorts" => kind.as_str(), _ => "all"
            }),
            "instagram" => ("https://vyrnivo.net/api/search/instagram", "reels"),
            _ => return Err("Unsupported search source.".into())
        };
        // Direct links do not require the remote index. This identifies a
        // supplied URL, not a promise that the media is accessible.
        if let Ok((url,index))=platform::canonical_platform_url(query){
            if (source=="instagram"&&index==1)||(source=="youtube"&&index==0){
                return Ok(serde_json::json!({"items":[{"id":url,"url":url,"title":if index==1{"Instagram video link"}else{"YouTube video link"},"kind":"direct-link","creator":"Link you entered"}],"searchUrl":search_url,"notice":"Exact link entered. Availability is checked when you request an authorized download."}));
            }
        }
        let empty=|notice:String|serde_json::json!({"items":[],"searchUrl":search_url,"notice":notice});
        let client=http_client()?;
        let response=match client.get(endpoint).query(&[("q",query),("kind",kind)]).send(){
            Ok(r)=>r,
            Err(_)=>return Ok(empty("Vyrnivo search could not connect. Open the original platform to search the same term.".into()))
        };
        if !response.status().is_success(){
            let status=response.status().as_u16();
            let bytes=std::io::Read::take(response,64*1024);
            let data:serde_json::Value=serde_json::from_reader(bytes).unwrap_or_default();
            let reason=if status==503&&source=="instagram"{"Instagram public search providers unavailable"}else if status==429{"Search rate-limited; try later"}else{"Search service unavailable"};
            let mut result=empty(format!("{reason} (HTTP {status}). Open the original platform for this search."));
            if let Some(d)=data.get("diagnostics"){result["diagnostics"]=d.clone();}
            return Ok(result);
        }
        let bytes=std::io::Read::take(response,2_000_001);
        let data:serde_json::Value=match serde_json::from_reader(bytes){
            Ok(d)=>d,Err(_)=>return Ok(empty("Search service returned an invalid response.".into()))
        };
        let mut seen=std::collections::HashSet::new();
        let items:Vec<_>=data["items"].as_array().into_iter().flatten().filter(|item|{
            let Some(raw)=item["url"].as_str() else{return false};
            let Ok(u)=source_link(raw) else{return false};
            let host=u.host_str().unwrap_or("");
            let correct=if source=="instagram"{["instagram.com","www.instagram.com"].contains(&host)}
                else{["youtube.com","www.youtube.com","m.youtube.com","youtu.be","music.youtube.com"].contains(&host)};
            correct&&seen.insert(u.to_string())
        }).take(40).cloned().collect();
        let notice=data["notice"].as_str().unwrap_or(if items.is_empty(){"No indexed results. Open the original platform to search."}else{"Public search listings. Availability may vary."});
        let original=data["searchUrl"].as_str().and_then(|s|source_link(s).ok()).filter(|u|{
            if source=="instagram"{["instagram.com","www.instagram.com"].contains(&u.host_str().unwrap_or(""))}
            else{["youtube.com","www.youtube.com","m.youtube.com","youtu.be"].contains(&u.host_str().unwrap_or(""))}
        }).map(|u|u.to_string()).unwrap_or(search_url);
        Ok(serde_json::json!({"items":items,"notice":notice,"searchUrl":original}))
    }).await.map_err(|e| e.to_string())?
}

fn direct_media_url(raw: &str) -> Result<(reqwest::Url, String), String> {
    let url = safe_https(raw)?;
    let host = url.host_str().unwrap_or("");
    if host.parse::<std::net::IpAddr>().is_ok() || !host.contains('.') || host.ends_with(".local") ||
        host.ends_with(".localhost") || host.ends_with(".internal") || host.ends_with(".lan") ||
        ["youtube.com","youtu.be","googlevideo.com","youtube-nocookie.com","instagram.com","cdninstagram.com","fbcdn.net"].iter().any(|domain| host == *domain || host.ends_with(&format!(".{domain}"))) {
        return Err("Use a direct media file from an authorized file host, not a social-platform page or restricted stream.".into());
    }
    let ext = url.path().rsplit('/').next().unwrap_or("").rsplit('.').next().unwrap_or("").to_ascii_lowercase();
    if !["mp4","webm","mov","mkv","mp3","m4a","aac","wav","flac","ogg","opus"].contains(&ext.as_str()) {
        return Err("Enter a direct HTTPS media file URL ending in a supported audio or video extension.".into());
    }
    Ok((url, ext))
}

fn public_ip(ip: std::net::IpAddr) -> bool {
    match ip {
        std::net::IpAddr::V4(a) => {
            let [x,y,_,_] = a.octets();
            !(a.is_private() || a.is_loopback() || a.is_link_local() || a.is_broadcast() ||
              a.is_documentation() || a.is_unspecified() || a.is_multicast() ||
              x == 0 || x >= 224 || (x == 100 && (64..=127).contains(&y)) ||
              (x == 198 && (y == 18 || y == 19)))
        },
        std::net::IpAddr::V6(a) => {
            if let Some(v4) = a.to_ipv4_mapped() { return public_ip(v4.into()); }
            (a.segments()[0] & 0xe000) == 0x2000 && (a.segments()[0], a.segments()[1]) != (0x2001,0x0db8)
        }
    }
}

#[tauri::command]
async fn save_direct_media(url: String, authorized: bool) -> Result<Option<SavedFile>, String> {
    if !authorized { return Err("Confirm that you have permission to save this media.".into()); }
    tauri::async_runtime::spawn_blocking(move || {
        use std::io::{Read, Write};
        use std::net::ToSocketAddrs;
        let (url, ext) = direct_media_url(&url)?;
        let host = url.host_str().ok_or("Invalid host.")?;
        let addrs: Vec<_> = (host,443).to_socket_addrs().map_err(|_| "Could not resolve the media host.")?.collect();
        if addrs.is_empty() || addrs.iter().any(|a| !public_ip(a.ip())) { return Err("Private or local media hosts are not supported.".into()); }
        let client = reqwest::blocking::Client::builder().no_proxy().resolve_to_addrs(host,&addrs)
            .redirect(reqwest::redirect::Policy::none()).connect_timeout(std::time::Duration::from_secs(10))
            .timeout(std::time::Duration::from_secs(180)).user_agent("Vyrnivo Desktop/0.2")
            .build().map_err(|e|e.to_string())?;
        let mut response = client.get(url).send().map_err(|_| "Could not reach the media host.")?;
        if !response.status().is_success() { return Err(format!("The source returned HTTP {}. No alternative access route was attempted.", response.status().as_u16())); }
        let media_type = response.headers().get(reqwest::header::CONTENT_TYPE).and_then(|h| h.to_str().ok()).unwrap_or("");
        if !media_type.starts_with("audio/") && !media_type.starts_with("video/") { return Err("The source did not return an audio or video file.".into()); }
        const MAX: u64 = 200*1024*1024;
        let expected = response.content_length();
        if expected.is_some_and(|n| n > MAX) { return Err("File exceeds the 200 MB limit.".into()); }
        let mut temp = tempfile::NamedTempFile::new().map_err(|e|e.to_string())?;
        let mut total = 0u64;
        let mut buf = [0u8;65536];
        loop {
            let n = response.read(&mut buf).map_err(|_| "Media transfer interrupted.")?;
            if n == 0 { break; }
            total += n as u64;
            if total > MAX { return Err("File exceeds the 200 MB limit.".into()); }
            temp.write_all(&buf[..n]).map_err(|e|e.to_string())?;
        }
        if total == 0 || expected.is_some_and(|n| n != total) { return Err("The media file is empty or incomplete.".into()); }
        let default_name = format!("vyrnivo-media.{ext}");
        let Some(output) = rfd::FileDialog::new().set_title("Download complete — Save media").add_filter("Media file", &[ext.as_str()]).set_file_name(default_name).save_file() else { return Ok(None); };
        if output.exists() || !output.extension().and_then(|e|e.to_str()).map(|e|e.eq_ignore_ascii_case(&ext)).unwrap_or(false) {
            return Err("Choose a new filename with the original media extension.".into());
        }
        copy_validated(temp.path(),&output,total)?;
        Ok(Some(SavedFile {name:output.file_name().unwrap_or_default().to_string_lossy().into_owned(),bytes:total}))
    }).await.map_err(|e|e.to_string())?
}

#[tauri::command]
fn paste_media_url() -> Result<String, String> {
    let mut clipboard = arboard::Clipboard::new().map_err(|_| "Clipboard unavailable. Use Ctrl+V in the link field.")?;
    let text = clipboard.get_text().map_err(|_| "Copy a media link first.")?;
    let text = text.trim();
    if text.len() > 4096 { return Err("Clipboard link is too long.".into()); }
    safe_https(text)?;
    Ok(text.to_owned())
}

mod platform;
fn main() {
    tauri::Builder::default().invoke_handler(tauri::generate_handler![convert_to_wav, discover, open_source, save_direct_media, paste_media_url, platform::save_platform_media]).run(tauri::generate_context!()).expect("Vyrnivo Desktop failed to start");
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn discovery_preserves_original_query(){
        let ig=discovery_url("instagram","Roblox Rivals").unwrap();
        let url=reqwest::Url::parse(&ig).unwrap();
        assert_eq!(url.host_str(),Some("www.instagram.com"));
        assert!(url.query_pairs().any(|(k,v)|k=="q"&&v=="Roblox Rivals"));
        assert!(discovery_url("other","test").is_err());
    }
    #[test]
    fn validates_source_links_and_direct_media() {
        assert!(source_link("https://www.youtube.com/watch?v=test").is_ok());
        assert!(source_link("https://youtube.com.evil.test/").is_err());
        assert!(direct_media_url("https://example.com/sample.mp4").is_ok());
        assert!(direct_media_url("https://www.youtube.com/watch?v=test").is_err());
        assert!(direct_media_url("https://127.0.0.1/sample.mp4").is_err());
        assert!(direct_media_url("https://user:pass@example.com/sample.mp4").is_err());
        assert!(!public_ip("192.168.1.1".parse().unwrap()));
        assert!(!public_ip("::1".parse().unwrap()));
        assert!(!public_ip("100.64.0.1".parse().unwrap()));
    }
    #[test]
    fn saves_only_complete_prepared_files_without_overwrite(){
        let dir=tempfile::tempdir().unwrap();
        let source=dir.path().join("prepared");let target=dir.path().join("saved");
        std::fs::write(&source,b"prepared media").unwrap();
        assert!(copy_validated(&source,&target,999).is_err());assert!(!target.exists());
        copy_validated(&source,&target,14).unwrap();
        assert_eq!(std::fs::read(&target).unwrap(),b"prepared media");
        assert!(copy_validated(&source,&target,14).is_err());
    }
    #[test]
    fn converts_generated_audio_and_refuses_overwrite() {
        let dir = tempfile::tempdir().unwrap();
        let input = dir.path().join("source.wav");
        let output = dir.path().join("result.wav");
        let mut w = hound::WavWriter::create(&input, hound::WavSpec{channels:1,sample_rate:8000,bits_per_sample:16,sample_format:hound::SampleFormat::Int}).unwrap();
        for i in 0..800 { w.write_sample((i as i16 % 20) * 20).unwrap(); }
        w.finalize().unwrap();
        let r = convert(&input,&output).unwrap();
        assert_eq!(r.sample_rate,8000);
        assert_eq!(r.channels,1);
        let reader = hound::WavReader::open(&output).unwrap();
        assert_eq!(reader.duration(),800);
        assert!(convert(&input,&output).is_err());
    }
}
