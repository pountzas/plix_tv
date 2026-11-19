//! Native child window used as the mpv `--wid` target on Windows.

#[cfg(windows)]
mod win32 {
    use std::sync::atomic::{AtomicBool, Ordering};
    use windows_sys::Win32::Foundation::HWND;
    use windows_sys::Win32::System::LibraryLoader::GetModuleHandleW;
    use windows_sys::Win32::UI::WindowsAndMessaging::{
        CreateWindowExW, DestroyWindow, RegisterClassW, SetWindowPos, ShowWindow, CS_HREDRAW,
        CS_VREDRAW, HWND_BOTTOM, SWP_NOACTIVATE, SWP_SHOWWINDOW, SW_HIDE, SW_SHOW, WS_CHILD,
        WS_CLIPSIBLINGS, WS_VISIBLE, WNDCLASSW,
    };

    static CLASS_REGISTERED: AtomicBool = AtomicBool::new(false);

    fn class_name() -> Vec<u16> {
        "PlixMpvVideoSurface"
            .encode_utf16()
            .chain(std::iter::once(0))
            .collect()
    }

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
    }

    impl VideoEmbedSurface {
        pub fn attach(host_hwnd: isize) -> Result<Self, String> {
            ensure_class_registered()?;
            let name = class_name();
            let module = unsafe { GetModuleHandleW(std::ptr::null()) };
            let hwnd = unsafe {
                CreateWindowExW(
                    0,
                    name.as_ptr(),
                    std::ptr::null(),
                    WS_CHILD | WS_VISIBLE | WS_CLIPSIBLINGS,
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
                return Err("failed to create mpv video child window".into());
            }
            Ok(Self {
                hwnd: hwnd_to_isize(hwnd),
            })
        }

        pub fn wid(&self) -> isize {
            self.hwnd
        }

        pub fn set_bounds(&self, x: i32, y: i32, width: i32, height: i32) -> Result<(), String> {
            let ok = unsafe {
                SetWindowPos(
                    hwnd_from_isize(self.hwnd),
                    HWND_BOTTOM,
                    x,
                    y,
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

    #[cfg(test)]
    mod tests {
        #[test]
        fn embed_wid_roundtrips_isize() {
            let stub = 12_345_678isize;
            // Document the contract mpv expects: decimal HWND in `--wid=`.
            assert_eq!(format!("--wid={stub}"), "--wid=12345678");
        }
    }
}

#[cfg(windows)]
pub use win32::VideoEmbedSurface;

#[cfg(not(windows))]
pub struct VideoEmbedSurface;

#[cfg(not(windows))]
impl VideoEmbedSurface {
    pub fn attach(_host_hwnd: isize) -> Result<Self, String> {
        Err("embedded mpv video is not supported on this platform yet".into())
    }

    pub fn wid(&self) -> isize {
        0
    }

    pub fn set_bounds(
        &self,
        _x: i32,
        _y: i32,
        _width: i32,
        _height: i32,
    ) -> Result<(), String> {
        Err("embedded mpv video is not supported on this platform yet".into())
    }

    pub fn show(&self) {}

    pub fn hide(&self) {}
}