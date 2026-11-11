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

#[test]
fn music_file_name_edge_cases() {
    let live = parse_music_file_name("05 - The Beatles - Hey Jude - Remastered 2009.mp3")
        .expect("title with dash");
    assert_eq!(live.artist, "The Beatles");
    assert_eq!(live.title, "Hey Jude - Remastered 2009");
    assert_eq!(live.track_number, Some(5));

    let spaced = parse_music_file_name("01 -  Radiohead  - Airbag.mp3").expect("extra spaces");
    assert_eq!(spaced.artist, "Radiohead");
    assert_eq!(spaced.title, "Airbag");

    assert_eq!(parse_music_file_name("AA - Radiohead - Airbag.mp3"), None);
    assert_eq!(parse_music_file_name("01 - Radiohead.mp3"), None);
    assert_eq!(parse_music_file_name("01 -  - Airbag.mp3"), None);
}
