# Changelog

## Unreleased

### Player

- Moved playback to `/player` and retained the existing login, remote, library sync, Puff commands and install flow.
- Added a compact movable player, saved size, keyboard controls, playlist reordering and a web mini mode with the video visible.
- Brought in the supplied Jubeline logo and Puff, Pengu, Sun and Moon artwork. Added glass themes, a WebGL background and accessibility fallbacks.

### Settings and data

- Added six settings sections, remappable keys, speech output, personal provider keys, a local text model option and device controls.
- Separated local account caches. Added a migration and matching rollback for portable settings, active devices and account cleanup.
- Added a confirmed account deletion route and switched provider keys to request headers.

### Site and distribution

- Added the landing page, five platform choices, searchable guides and privacy, terms and license status pages.
- Added the Docker standalone build and healthcheck, Tauri desktop project and Capacitor Android and iOS projects.
- Added pull request checks and tag-triggered packaging, signing and release jobs. Distribution needs deployment, signing credentials and release access.
