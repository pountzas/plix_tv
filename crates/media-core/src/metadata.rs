use thiserror::Error;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MetadataMatch {
    pub title: String,
    pub year: Option<u16>,
    pub poster_bytes_url: String,
}

#[derive(Debug, Error)]
pub enum MetadataError {
    #[error("metadata lookup failed: {0}")]
    LookupFailed(String),
}

pub trait MetadataProvider {
    /// # Errors
    ///
    /// Returns [`MetadataError::LookupFailed`] when the provider cannot complete the lookup.
    fn find_movie(
        &self,
        title: &str,
        year: Option<u16>,
    ) -> Result<Option<MetadataMatch>, MetadataError>;
}

pub struct FakeMetadataProvider {
    pub title: String,
    pub poster_url: String,
}

impl MetadataProvider for FakeMetadataProvider {
    fn find_movie(
        &self,
        title: &str,
        year: Option<u16>,
    ) -> Result<Option<MetadataMatch>, MetadataError> {
        if title != self.title {
            return Ok(None);
        }
        Ok(Some(MetadataMatch {
            title: self.title.clone(),
            year,
            poster_bytes_url: self.poster_url.clone(),
        }))
    }
}
