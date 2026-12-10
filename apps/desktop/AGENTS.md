## Tauri invoke errors

Tauri commands that return `Result<_, String>` make `invoke` reject with a plain string, not an `Error`. Read the message with a shared helper that prefers a non-empty string, then `Error.message`, then a fallback. In tests, mock `invoke` rejections as that same string, not `new Error(...)`.