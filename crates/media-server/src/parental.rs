use axum::extract::Extension;
use media_core::title_allowed_for_viewer;
use media_db::{get_device, DeviceRecord};
use sqlx::SqlitePool;

use crate::auth::{BearerDevice, TrustedLocal};

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct ViewerPolicy {
    pub is_admin: bool,
    pub max_pegi: Option<i32>,
}

impl ViewerPolicy {
    #[must_use]
    pub fn trusted_local() -> Self {
        Self {
            is_admin: true,
            max_pegi: None,
        }
    }

    #[must_use]
    pub fn from_device(device: &DeviceRecord) -> Self {
        Self {
            is_admin: device.is_admin,
            max_pegi: device.max_pegi,
        }
    }

    #[must_use]
    pub fn allows_title(&self, title_pegi: Option<i32>) -> bool {
        title_allowed_for_viewer(self.is_admin, self.max_pegi, title_pegi)
    }
}

pub async fn viewer_policy(
    pool: &SqlitePool,
    trusted: Option<&Extension<TrustedLocal>>,
    bearer: Option<&Extension<BearerDevice>>,
) -> Result<ViewerPolicy, ()> {
    if trusted.is_some() {
        return Ok(ViewerPolicy::trusted_local());
    }
    let Some(Extension(device)) = bearer else {
        return Ok(ViewerPolicy {
            is_admin: false,
            max_pegi: None,
        });
    };
    let record = get_device(pool, &device.id)
        .await
        .map_err(|_| ())?
        .ok_or(())?;
    Ok(ViewerPolicy::from_device(&record))
}

pub async fn playback_allowed(
    pool: &SqlitePool,
    policy: ViewerPolicy,
    media_id: &str,
) -> Result<bool, ()> {
    let pegi = media_db::pegi_for_playback_media_id(pool, media_id)
        .await
        .map_err(|_| ())?;
    let Some(title_pegi) = pegi else {
        return Ok(false);
    };
    Ok(policy.allows_title(title_pegi))
}
