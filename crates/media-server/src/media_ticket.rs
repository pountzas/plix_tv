use std::collections::HashMap;
use std::sync::{Arc, Mutex};
use std::time::Duration;

use media_db::find_device_by_token_hash;
use sqlx::SqlitePool;
use time::OffsetDateTime;
use uuid::Uuid;

use crate::routes::pairing::hash_token;

const DEFAULT_TICKET_TTL: Duration = Duration::from_secs(6 * 60 * 60);

#[derive(Clone, Debug)]
struct TicketRecord {
    device_id: String,
    expires_at_unix: i64,
}

#[derive(Clone)]
pub struct MediaTicketStore {
    tickets: Arc<Mutex<HashMap<String, TicketRecord>>>,
    ttl: Duration,
}

impl Default for MediaTicketStore {
    fn default() -> Self {
        Self::new()
    }
}

impl MediaTicketStore {
    pub fn new() -> Self {
        Self {
            tickets: Arc::new(Mutex::new(HashMap::new())),
            ttl: DEFAULT_TICKET_TTL,
        }
    }

    pub fn with_ttl(ttl: Duration) -> Self {
        Self {
            tickets: Arc::new(Mutex::new(HashMap::new())),
            ttl,
        }
    }

    fn prune_expired(store: &mut HashMap<String, TicketRecord>) {
        let now = OffsetDateTime::now_utc().unix_timestamp();
        store.retain(|_, record| record.expires_at_unix > now);
    }

    pub fn issue(&self, device_id: &str) -> (String, String) {
        let ticket = Uuid::new_v4().to_string();
        let expires_at = OffsetDateTime::now_utc()
            + time::Duration::seconds(i64::try_from(self.ttl.as_secs()).unwrap_or(0));
        let expires_at_unix = expires_at.unix_timestamp();
        let expires_at_rfc3339 = expires_at
            .format(&time::format_description::well_known::Rfc3339)
            .unwrap_or_else(|_| expires_at.unix_timestamp().to_string());

        let record = TicketRecord {
            device_id: device_id.to_string(),
            expires_at_unix,
        };
        let mut store = self.tickets.lock().expect("media ticket lock");
        Self::prune_expired(&mut store);
        store.insert(hash_token(&ticket), record);

        (ticket, expires_at_rfc3339)
    }

    pub fn revoke_device(&self, device_id: &str) {
        let mut store = self.tickets.lock().expect("media ticket lock");
        store.retain(|_, record| record.device_id != device_id);
    }

    fn lookup_valid(&self, ticket_hash: &str) -> Option<String> {
        let now = OffsetDateTime::now_utc().unix_timestamp();
        let mut store = self.tickets.lock().expect("media ticket lock");
        match store.get(ticket_hash) {
            Some(record) if record.expires_at_unix > now => Some(record.device_id.clone()),
            Some(_) => {
                store.remove(ticket_hash);
                None
            }
            None => None,
        }
    }

    #[doc(hidden)]
    pub fn expire_all(&self) {
        let mut store = self.tickets.lock().expect("media ticket lock");
        for record in store.values_mut() {
            record.expires_at_unix = 0;
        }
    }

    pub async fn authenticate_ticket(
        &self,
        pool: &SqlitePool,
        ticket: &str,
    ) -> Result<String, TicketAuthError> {
        let ticket_hash = hash_token(ticket);
        if let Some(device_id) = self.lookup_valid(&ticket_hash) {
            return Ok(device_id);
        }

        let device = find_device_by_token_hash(pool, &ticket_hash)
            .await
            .map_err(|_| TicketAuthError::DbError)?;
        if device.is_some() {
            return Err(TicketAuthError::DeviceTokenInQuery);
        }
        Err(TicketAuthError::Invalid)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum TicketAuthError {
    Invalid,
    DeviceTokenInQuery,
    DbError,
}

pub fn access_ticket_from_uri(uri: &axum::http::Uri) -> Option<String> {
    let query = uri.query()?;
    for pair in query.split('&') {
        let Some((key, value)) = pair.split_once('=') else {
            continue;
        };
        if key == "accessTicket" && !value.is_empty() {
            return Some(value.to_string());
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn access_ticket_skips_pairs_without_equals() {
        let uri: axum::http::Uri = "/images/x?flag&accessTicket=abc".parse().expect("uri");
        assert_eq!(access_ticket_from_uri(&uri).as_deref(), Some("abc"));
    }
}
