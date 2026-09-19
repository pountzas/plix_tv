# Plix TV plans

Implementation plans for the monorepo. Execute **Slice 1** first. CI/CD can start with Slice 1 desktop jobs; mobile OTA/versioning follows Slice 3.

| Order | Plan | Ships |
| --- | --- | --- |
| 1 | [Windows server + desktop](2026-09-19-slice-1-windows-desktop.md) | Sidecar, scan movies/TV, mpv via `/stream` |
| 2 | [LAN, pairing, tray](2026-09-19-slice-2-lan-pairing.md) | LAN bind, PIN, devices |
| 3 | [Expo Android phone](2026-09-19-slice-3-expo-phone.md) | Browse + local play |
| 4 | [Kotlin Android TV](2026-09-19-slice-4-android-tv.md) | D-pad + Media3 |
| 5 | [Phone-to-TV](2026-09-19-slice-5-cast-to-tv.md) | Server-mediated remote |
| 6 | [Direct play vs transcode](2026-09-19-slice-6-transcode.md) | Remux / FFmpeg HLS |
| 7 | [Metadata, music, Mac, iOS](2026-09-19-slice-7-metadata-clients.md) | Epic follow-ons |
| CI | [CI/CD, tests, OTA, versioning](2026-09-19-slice-ci-cd.md) | Actions, audits, EAS APK vs OTA |

TDD (`tdd-run.mjs`) and Context7 docs apply to every slice. Android `versionCode` bumps only on APK releases (TuRuToDo `decide-release`), not on JS OTA.
