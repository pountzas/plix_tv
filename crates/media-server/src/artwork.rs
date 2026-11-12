use std::future::Future;
use std::pin::Pin;

use media_core::{MetadataError, MetadataProvider};

/// Poster bytes for a movie title. `None` means the scan should keep `posterUrl` null.
pub trait ArtworkSource: Send + Sync {
    fn poster_bytes<'a>(
        &'a self,
        title: &'a str,
        year: Option<u16>,
    ) -> Pin<Box<dyn Future<Output = Option<Vec<u8>>> + Send + 'a>>;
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
