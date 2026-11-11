use media_core::{parse_music_file_name, ParsedTrack};

#[test]
fn parses_track_number_artist_title() {
    let track = parse_music_file_name("01 - Radiohead - Airbag.mp3");
    assert_eq!(
        track,
        Some(ParsedTrack {
            artist: "Radiohead".to_string(),
            album: String::new(),
            title: "Airbag".to_string(),
            track_number: Some(1),
        }),
    );
    assert_eq!(parse_music_file_name("notes.txt"), None);
}
