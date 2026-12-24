# Changelog

All notable changes to this integration are documented in this file. The format
follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project
uses [semantic versioning](https://semver.org/).

Describe each change under `## [Unreleased]` as you make it. The Release
workflow moves that section under the version it ships, and the section becomes
the notes of the version's GitHub Release.

## [Unreleased]

## [1.1.1] - 2026-12-24

### Security

- Runtime dependency `ws` updated to 8.23.4 (GHSA-37g9-w4hg-h9qr: memory exhaustion through unbounded automatic pong replies).

### Fixed

- A Happiest Baby server that never answers no longer blocks the integration for up to five minutes: every request now gives up after 15 seconds.

## [1.1.0] - 2026-12-10

### Added

- Happiest Baby Snoo integration: Cognito login with the Snoo app account, one Gladys device per bassinet (rocking, level, hold, white noise, sleep state, time left, safety clips), live state and commands over the cloud MQTT link, with a minimal built-in MQTT client.
- Scene triggers: sleep state changed, baby is crying, safety clip opened.
- Scene actions: set the rocking level, set the white noise, refresh the status.
- Dashboard widget showing the Snoo state with start/stop and white noise buttons.
- Manifest texts and documentation in English, French, German and Spanish; a cover drawn for the integration.

### Changed

- `@gladysassistant/integration-sdk` checked against the latest release (0.16.1, unchanged).

### Removed

- The template's demo devices, weather provider, demo scene entries and widget.

[Unreleased]: https://github.com/gboulvin/gladys-happiest-baby-snoo/compare/v1.1.1...HEAD
[1.1.1]: https://github.com/gboulvin/gladys-happiest-baby-snoo/compare/v1.1.0...v1.1.1
[1.1.0]: https://github.com/gboulvin/gladys-happiest-baby-snoo/releases/tag/v1.1.0
