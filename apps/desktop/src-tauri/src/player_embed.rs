//! Native mpv `--wid` surface on Windows.
//!
//! `WebView2` does not punch a hole for a child HWND under the compositor
//! (audio-only). The spike fallback is a borderless owned popup that tracks
//! the player rectangle in screen coordinates.

#[cfg(windows)]
mod win32 {
    use std::sync::atomic::{AtomicBool, Ordering};
    use windows_sys::Win32::Foundation::{HWND, POINT};
    use windows_sys::Win32::Graphics::Gdi::ClientToScreen;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, RegisterClassW, SetWindowPos, ShowWindow, CS_HREDRAW,
        CS_VREDRAW, HWND_TOPMOST, SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_HIDE, SW_SHOW, WNDCLASSW,
        WS_EX_NOACTIVATE, WS_EX_TOOLWINDOW, WS_POPUP, WS_VISIBLE,
    };

    static CLASS_REGISTERED: AtomicBool = AtomicBool::new(false);

    fn class_name() -> Vec<u16> {
        "PlixMpvVideoSurface"
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect()
    }

    #[allow(clippy::unnecessary_wraps)] // Returns `Result` so callers share the same error type as `attach`.
    fn ensure_class_registered() -> Result<(), String> {
        if CLASS_REGISTERED.load(Ordering::Relaxed) {
            return Ok(());
        }
        let name = class_name();
        let wc = WNDCLASSW {
            style: CS_HREDRAW | CS_VREDRAW,
            lpfnWndProc: Some(def_window_proc),
            cbClsExtra: 0,
            cbWndExtra: 0,
            hInstance: unsafe { GetModuleHandleW(std::ptr::null()) },
            hIcon: std::ptr::null_mut(),
            hCursor: std::ptr::null_mut(),
            hbrBackground: std::ptr::null_mut(),
            lpszMenuName: std::ptr::null(),
            lpszClassName: name.as_ptr(),
        };
        let atom = unsafe { RegisterClassW(&wc) };
        if atom == 0 {
            // Already registered by a prior call in-process.
            CLASS_REGISTERED.store(true, Ordering::Relaxed);
            return Ok(());
        }
        CLASS_REGISTERED.store(true, Ordering::Relaxed);
        Ok(())
    }

    unsafe extern "system" fn def_window_proc(
        hwnd: HWND,
        msg: u32,
        wparam: usize,
        lparam: isize,
    ) -> isize {
        windows_sys::Win32::UI::WindowsAndMessaging::DefWindowProcW(hwnd, msg, wparam, lparam)
    }

    fn hwnd_from_isize(value: isize) -> HWND {
        value as HWND
    }

    fn hwnd_to_isize(hwnd: HWND) -> isize {
        hwnd as isize
    }

    pub struct VideoEmbedSurface {
        hwnd: isize,
        host_hwnd: isize,
    }

    impl VideoEmbedSurface {
        pub fn attach(host_hwnd: isize) -> Result<Self, String> {
            ensure_class_registered()?;
            let name = class_name();
            let module = unsafe { GetModuleHandleW(std::ptr::null()) };
            let hwnd = unsafe {
                CreateWindowExW(
                    WS_EX_NOACTIVATE | WS_EX_TOOLWINDOW,
                    name.as_ptr(),
                    std::ptr::null(),
                    WS_POPUP | WS_VISIBLE,
                    0,
                    0,
                    1,
                    1,
                    hwnd_from_isize(host_hwnd),
                    std::ptr::null_mut(),
                    module,
                    std::ptr::null(),
                )
            };
            if hwnd.is_null() {
                return Err("failed to create mpv video surface window".into());
            }
            Ok(Self {
                hwnd: hwnd_to_isize(hwnd),
                host_hwnd,
            })
        }

        pub fn wid(&self) -> isize {
            self.hwnd
        }

        pub fn set_bounds(&self, x: i32, y: i32, width: i32, height: i32) -> Result<(), String> {
            let mut origin = POINT { x, y };
            let ok = unsafe { ClientToScreen(hwnd_from_isize(self.host_hwnd), &mut origin) };
            if ok == 0 {
                return Err("ClientToScreen failed for mpv video surface".into());
            }
            let ok = unsafe {
                SetWindowPos(
                    hwnd_from_isize(self.hwnd),
                    HWND_TOPMOST,
                    origin.x,
                    origin.y,
                    width.max(1),
                    height.max(1),
                    SWP_NOACTIVATE | SWP_SHOWWINDOW,
                )
            };
            if ok == 0 {
                return Err("SetWindowPos failed for mpv video surface".into());
            }
            Ok(())
        }

        pub fn show(&self) {
            unsafe {
                ShowWindow(hwnd_from_isize(self.hwnd), SW_SHOW);
            }
        }

        pub fn hide(&self) {
            unsafe {
                ShowWindow(hwnd_from_isize(self.hwnd), SW_HIDE);
            }
        }
    }

    impl Drop for VideoEmbedSurface {
        fn drop(&mut self) {
            unsafe {
                DestroyWindow(hwnd_from_isize(self.hwnd));
            }
        }
    }
}

#[cfg(windows)]
pub use win32::VideoEmbedSurface;

#[cfg(not(windows))]
pub struct VideoEmbedSurface;

#[cfg(not(windows))]
#[allow(clippy::unused_self)] // Stub keeps instance methods matching the Windows `VideoEmbedSurface` API.
impl VideoEmbedSurface {
    pub fn attach(_host_hwnd: isize) -> Result<Self, String> {
        Err("embedded mpv video is not supported on this platform yet".into())
    }

    pub fn wid(&self) -> isize {
        0
    }

    pub fn set_bounds(&self, _x: i32, _y: i32, _width: i32, _height: i32) -> Result<(), String> {
        Err("embedded mpv video is not supported on this platform yet".into())
    }

    pub fn show(&self) {}

    pub fn hide(&self) {}
}
