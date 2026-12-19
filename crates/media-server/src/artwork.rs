use std::future::Future;
use std::pin::Pin;

use media_core::{MetadataError, MetadataProvider};

/// TMDB search match from an artwork provider: optional poster bytes and catalog id.
#[derive(Debug, Clone, PartialEq, Eq)]
pub struct ArtworkLookup {
    pub poster_bytes: Option<Vec<u8>>,
    pub tmdb_id: Option<i32>,
}

impl ArtworkLookup {
    #[must_use]
    pub fn empty() -> Self {
        Self {
            poster_bytes: None,
            tmdb_id: None,
        }
    }
}

/// Poster bytes for a movie title. `None` means the scan should keep `posterUrl` null.
pub trait ArtworkSource: Send + Sync {
    /// When `want_poster` is false, implementations must still resolve `tmdb_id` but must not
    /// download poster bytes (scan passes `needs_poster` from the in-memory cache).
    fn lookup_movie<'a>(
        &'a self,
        title: &'a str,
        year: Option<u16>,
        want_poster: bool,
    ) -> Pin<Box<dyn Future<Output = ArtworkLookup> + Send + 'a>> {
        Box::pin(async move {
            let poster_bytes = if want_poster {
                self.poster_bytes(title, year).await
            } else {
                None
            };
            ArtworkLookup {
                poster_bytes,
                tmdb_id: None,
            }
        })
    }

    fn lookup_show<'a>(
        &'a self,
        title: &'a str,
        want_poster: bool,
    ) -> Pin<Box<dyn Future<Output = ArtworkLookup> + Send + 'a>> {
        Box::pin(async move {
            let poster_bytes = if want_poster {
                self.show_poster_bytes(title).await
            } else {
                None
            };
            ArtworkLookup {
                poster_bytes,
                tmdb_id: None,
            }
        })
    }

    fn poster_bytes<'a>(
        &'a self,
        title: &'a str,
        year: Option<u16>,
    ) -> Pin<Box<dyn Future<Output = Option<Vec<u8>>> + Send + 'a>>;

    /// TV show poster bytes. The default skips show artwork (e.g. movie-only fakes in tests).
    fn show_poster_bytes<'a>(
        &'a self,
        _title: &'a str,
    ) -> Pin<Box<dyn Future<Output = Option<Vec<u8>>> + Send + 'a>> {
        Box::pin(async move { None })
    }
}

/// Calls [`MetadataProvider::find_movie`], then downloads `poster_bytes_url`.
/// A miss or a download error becomes `None` so the scan can continue.
pub struct ProviderArtwork<P, D> {
    pub provider: P,
    pub download: D,
}

impl<P, D> ArtworkSource for ProviderArtwork<P, D>
where
    P: MetadataProvider + Send + Sync,
    D: Fn(&str) -> Result<Vec<u8>, MetadataError> + Send + Sync,
{
    fn poster_bytes<'a>(
        &'a self,
        title: &'a str,
        year: Option<u16>,
    ) -> Pin<Box<dyn Future<Output = Option<Vec<u8>>> + Send + 'a>> {
        let bytes = match self.provider.find_movie(title, year) {
            Ok(Some(found)) => match (self.download)(&found.poster_bytes_url) {
                Ok(bytes) if !bytes.is_empty() => Some(bytes),
                _ => None,
            },
            _ => None,
        };
        Box::pin(async move { bytes })
    }
}
