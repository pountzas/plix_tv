//! PEGI-based parental visibility for per-device limits.

/// Whether a title is visible/playable for this viewer policy.
///
/// Admins and devices without a cap see everything. Non-admin devices with a cap
/// hide unrated titles and titles above the cap.
#[must_use]
pub fn title_allowed_for_viewer(
    viewer_is_admin: bool,
    viewer_max_pegi: Option<i32>,
    title_pegi: Option<i32>,
) -> bool {
    if viewer_is_admin || viewer_max_pegi.is_none() {
        return true;
    }
    let Some(max) = viewer_max_pegi else {
        return true;
    };
    let Some(age) = title_pegi else {
        return false;
    };
    age <= max
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn admin_sees_unrated_and_high_ratings() {
        assert!(title_allowed_for_viewer(true, Some(12), None));
        assert!(title_allowed_for_viewer(true, Some(12), Some(18)));
    }

    #[test]
    fn no_cap_non_admin_sees_everything() {
        assert!(title_allowed_for_viewer(false, None, None));
        assert!(title_allowed_for_viewer(false, None, Some(18)));
    }

    #[test]
    fn capped_viewer_blocks_unrated_and_above_cap() {
        assert!(!title_allowed_for_viewer(false, Some(12), None));
        assert!(!title_allowed_for_viewer(false, Some(12), Some(16)));
        assert!(!title_allowed_for_viewer(false, Some(12), Some(18)));
        assert!(title_allowed_for_viewer(false, Some(12), Some(12)));
        assert!(title_allowed_for_viewer(false, Some(16), Some(12)));
        assert!(title_allowed_for_viewer(false, Some(16), Some(16)));
    }
}
