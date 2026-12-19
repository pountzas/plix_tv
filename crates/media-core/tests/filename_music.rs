#![allow(clippy::expect_used, clippy::unwrap_used, clippy::panic)] // Integration tests use expect/unwrap for fixtures and assertions.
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

    assert_eq!(live.album, "");
    assert_eq!(parse_music_file_name("01 - Radiohead.mp3"), None);
    assert_eq!(parse_music_file_name("01 -  - Airbag.mp3"), None);
}

#[test]
fn parses_artist_and_title_without_a_track_number() {
    let track = parse_music_file_name("Radiohead - Airbag.mp3").expect("artist and title");
    assert_eq!(
        track,
        ParsedTrack {
            artist: "Radiohead".to_string(),
            album: String::new(),
            title: "Airbag".to_string(),
            track_number: None,
        },
    );
}

#[test]
fn parses_artist_album_title_without_a_track_number() {
    let track =
        parse_music_file_name("Radiohead - OK Computer - Airbag.mp3").expect("album in name");
    assert_eq!(
        track,
        ParsedTrack {
            artist: "Radiohead".to_string(),
            album: "OK Computer".to_string(),
            title: "Airbag".to_string(),
            track_number: None,
        },
    );

    let remaster = parse_music_file_name("Radiohead - OK Computer - Airbag - Remastered 2017.mp3")
        .expect("title keeps trailing segments");
    assert_eq!(remaster.album, "OK Computer");
    assert_eq!(remaster.title, "Airbag - Remastered 2017");
    assert_eq!(remaster.track_number, None);

    let non_numeric =
        parse_music_file_name("AA - Radiohead - Airbag.mp3").expect("no track number");
    assert_eq!(non_numeric.artist, "AA");
    assert_eq!(non_numeric.album, "Radiohead");
    assert_eq!(non_numeric.title, "Airbag");
    assert_eq!(non_numeric.track_number, None);
}
