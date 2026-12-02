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

#[tauri::command]
async fn convert_to_wav() -> Result<Option<Conversion>, String> {
    tauri::async_runtime::spawn_blocking(|| {
        let Some(input) = rfd::FileDialog::new().add_filter("Media files", &["mp3","m4a","aac","wav","flac","ogg","mp4","mkv","webm"]).pick_file() else { return Ok(None); };
        let default_name = format!("{}.wav", input.file_stem().unwrap_or_default().to_string_lossy());
        let Some(output) = rfd::FileDialog::new().add_filter("WAV audio", &["wav"]).set_file_name(default_name).save_file() else { return Ok(None); };
        if output.extension().and_then(|e| e.to_str()).map(|e| !e.eq_ignore_ascii_case("wav")).unwrap_or(true) { return Err("Save the output with a .wav extension.".into()); }
        convert(&input, &output).map(Some)
    }).await.map_err(|e| e.to_string())?
}
fn main() {
    tauri::Builder::default().invoke_handler(tauri::generate_handler![convert_to_wav]).run(tauri::generate_context!()).expect("Vyrnivo Desktop failed to start");
}

#[cfg(test)]
mod tests {
    use super::*;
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
