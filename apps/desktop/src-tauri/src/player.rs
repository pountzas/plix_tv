use thiserror::Error;

#[derive(Debug, Error, PartialEq, Eq)]
pub enum PlayerError {
    #[error("{0}")]
    Message(String),
}

pub trait MediaPlayer {
    fn load_with_start(
        &mut self,
        url: &str,
        start_ms: Option<u64>,
    ) -> Result<(), PlayerError>;
    fn load(&mut self, url: &str) -> Result<(), PlayerError> {
        self.load_with_start(url, None)
    }
    fn pause(&mut self) -> Result<(), PlayerError>;
    fn resume(&mut self) -> Result<(), PlayerError>;
    fn seek_ms(&mut self, position_ms: u64) -> Result<(), PlayerError>;
}

#[cfg(test)]
#[derive(Debug, Default, Clone, PartialEq, Eq)]
pub struct FakePlayer {
    pub loaded_url: Option<String>,
    pub paused: bool,
    pub seek_ms: Option<u64>,
}

#[cfg(test)]
impl FakePlayer {
    pub fn new() -> Self {
        Self::default()
    }
}

#[cfg(test)]
impl MediaPlayer for FakePlayer {
    fn load_with_start(
        &mut self,
        url: &str,
        start_ms: Option<u64>,
    ) -> Result<(), PlayerError> {
        self.loaded_url = Some(url.to_string());
        self.paused = false;
        self.seek_ms = start_ms;
        Ok(())
    }

    fn pause(&mut self) -> Result<(), PlayerError> {
        self.paused = true;
        Ok(())
    }

    fn resume(&mut self) -> Result<(), PlayerError> {
        self.paused = false;
        Ok(())
    }

    fn seek_ms(&mut self, position_ms: u64) -> Result<(), PlayerError> {
        self.seek_ms = Some(position_ms);
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn fake_player_load_stores_stream_url() {
        let mut player = FakePlayer::new();
        player
            .load("http://127.0.0.1:32400/stream/abc")
            .expect("load");
        assert_eq!(
            player.loaded_url.as_deref(),
            Some("http://127.0.0.1:32400/stream/abc")
        );
    }
}
