use media_core::{parse_media_file_name, ParsedEpisode, ParsedMediaName, ParsedMovie};

#[test]
fn parses_movie_title_and_year() {
    let name = parse_media_file_name("Dune.Part.Two.2024.mkv");
    assert_eq!(
        name,
        ParsedMediaName::Movie(ParsedMovie {
            title: "Dune Part Two".to_string(),
            year: Some(2024),
        }),
    );
}

#[test]
fn parses_movie_folder_style_name() {
    let name = parse_media_file_name("Dune Part Two (2024).mkv");
    assert_eq!(
        name,
        ParsedMediaName::Movie(ParsedMovie {
            title: "Dune Part Two".to_string(),
            year: Some(2024),
        }),
    );
}

#[test]
fn parses_show_season_episode() {
    let name = parse_media_file_name("The.Bear.S02E04.mkv");
    assert_eq!(
        name,
        ParsedMediaName::Episode(ParsedEpisode {
            show_title: "The Bear".to_string(),
            season: 2,
            episode: 4,
        }),
    );
}

#[test]
fn skips_unparsable_sxxexx_and_uses_later_match() {
    let name = parse_media_file_name("Show.S99999E01.S02E04.mkv");
    assert_eq!(
        name,
        ParsedMediaName::Episode(ParsedEpisode {
            show_title: "Show".to_string(),
            season: 2,
            episode: 4,
        }),
    );
}

#[test]
fn returns_unrecognized_for_random_file() {
    let name = parse_media_file_name("vacation_photos_2023.zip");
    assert_eq!(name, ParsedMediaName::Unrecognized);
}

#[test]
fn parses_yify_style_scene_movie_with_quality_tags() {
    let name = parse_media_file_name("Movie.Name.2019.1080p.BluRay.x264-[YTS.MX].mp4");
    assert_eq!(
        name,
        ParsedMediaName::Movie(ParsedMovie {
            title: "Movie Name".to_string(),
            year: Some(2019),
        }),
    );
}

#[test]
fn parses_scene_and_yify_movie_file_names() {
    let cases = [
        (
            "Movie.Name.2019.1080p.BluRay.x264-[YTS.MX].mp4",
            "Movie Name",
            2019_u16,
        ),
        (
            "Movie Name (2019) [1080p] [WEBRip] [5.1] [YTS.MX].mkv",
            "Movie Name",
            2019,
        ),
        (
            "Movie.Name.2019.720p.WEB-DL.DDP5.1.H.264-GROUP.mkv",
            "Movie Name",
            2019,
        ),
        (
            "Inception.2010.1080p.BluRay.x265.AAC5.1-[YIFY].mp4",
            "Inception",
            2010,
        ),
        (
            "The.Matrix.1999.2160p.UHD.BluRay.x265-SEPSiS.mkv",
            "The Matrix",
            1999,
        ),
        (
            "Kill_Bill_Vol.2.2004.720p.BluRay.H264.AAC-RARBG.mp4",
            "Kill Bill Vol 2",
            2004,
        ),
    ];

    for (file_name, expected_title, expected_year) in cases {
        let name = parse_media_file_name(file_name);
        assert_eq!(
            name,
            ParsedMediaName::Movie(ParsedMovie {
                title: expected_title.to_string(),
                year: Some(expected_year),
            }),
            "unexpected parse for {file_name:?}",
        );
    }
}
