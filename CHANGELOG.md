# Changelog

[English](CHANGELOG.md) | [ไทย](CHANGELOG.th.md)

All notable changes to TopLog are documented in this file.

The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

### Changed

- Public docs now match the current product: supported languages are `en` and `th`, the seeded sample blog uses English with default language `en`, Compose host ports and native `PORT` / `DATABASE_URL` / `BACKEND_API_URL` are documented, and the backend and console READMEs name the current stack.
- The cookbook AI recipe now uses the current Studio labels: **AI provider**, **Test connection**, **AI Translate**, and **Save as draft**.

## [1.8.4] - 2027-01-01

### Added

- English operator cookbook at `docs/COOKBOOK.md`, paired with `docs/COOKBOOK_TH.md`.
- Thai versions of the contributing guide, security policy, changelog, code of conduct, and the backend and console READMEs.
- Language switchers on each bilingual guide pair.

### Changed

- The Thai README links both English and Thai documents.
- The postcss override follows the direct postcss dependency so Dependabot can update it.
- Project defaults and README showcases use English as the primary language. Thai documentation remains available.
- Cookbook examples create blogs with `defaultLanguage` `en`.
- Seeded trail posts 13, 14, and 16 are rewritten to English when the original V10 sample text is still present.
- Flyway V20 updates the sample post text from Kotlin 2.1 to Kotlin 2.5 when the original seed text is still present.
- Local Compose host ports can be changed with `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT`, and `CONSOLE_HOST_PORT`.
- The backend stack is Kotlin 2.5.0, Ktor 3.6.3, and Flyway 13.15.0. Backend tests use JUnit 6.1.3.
- Dependabot allows Kotlin 2.5.x and Ktor 3.x updates, and still holds later compiler, Tailwind 4, and other major bumps.
- App version, production image defaults, and operator docs were aligned with v1.8.4.

### Fixed

- Multipart uploads release Ktor parts with `release()`.

## [1.8.3] - 2027-01-01

### Added

- Thai translations of the setup, deployment, architecture, and local development guides.
- Contributor Covenant, issue templates, a pull request template, and this changelog.
- Flyway V18 updates the sample post text from Kotlin 2.0 to Kotlin 2.1 when the original seed text is still present.

### Changed

- Dependabot groups Gradle, npm, and GitHub Actions updates, and holds Kotlin compiler bumps at 2.1.x.
- GitHub Actions used by the security and image publish workflows were updated.
- Console and backend patch and minor dependencies were updated, including java-jwt, logback, TipTap packages, and Kotlin 2.1.21.
- JWT defaults, production cookbook steps, and public README screenshots were aligned with the current stack.
- App version, production image defaults, and operator docs were aligned with v1.8.3.

### Fixed

- Studio search now attaches the Ctrl+K shortcut before the Search Studio button is visible.

## [1.8.2] - 2026-12-31

### Changed

- App version, production image defaults, and operator docs were aligned with v1.8.2.
- The public repository README, license notes, and setup docs were cleaned up for publishing.

### Fixed

- Studio publishing and editor review findings, including public blog links and editor workflow issues.

## [1.8.1] - 2026-12-31

### Fixed

- Reader tag contrast after retiring the Blog dark theme.
- Studio public blog links now resolve from the publishing domain.

## [1.8.0] - 2026-12-10

### Added

- Studio search and theme refresh.
- Reader archive, theme, and comment polish.

### Fixed

- Local preview links for public blog posts.

## [1.7.1] - 2026-12-10

### Changed

- Docker publish workflow now prints backend and console image digests.

## [1.7.0]

### Added

- Thai publishing checks, post series, excerpts, and `modifiedAt`.
- Astryx UI for auth and admin surfaces.

## [1.6.0] - 2026-11-12

### Added

- Meta Astryx UI overhaul, split translation workbench, and bilingual SEO.

## [1.0.0] - 2026-11-01

### Added

- Initial production release of the self-hosted multi-tenant blog platform.

[Unreleased]: https://github.com/toptoppy/toplog/compare/v1.8.4...HEAD
[1.8.4]: https://github.com/toptoppy/toplog/compare/v1.8.3...v1.8.4
[1.8.3]: https://github.com/toptoppy/toplog/compare/v1.8.2...v1.8.3
[1.8.2]: https://github.com/toptoppy/toplog/compare/v1.8.1...v1.8.2
[1.8.1]: https://github.com/toptoppy/toplog/compare/v1.8.0...v1.8.1
[1.8.0]: https://github.com/toptoppy/toplog/compare/v1.7.1...v1.8.0
[1.7.1]: https://github.com/toptoppy/toplog/compare/v1.7.0...v1.7.1
[1.7.0]: https://github.com/toptoppy/toplog/compare/v1.6.0...v1.7.0
[1.6.0]: https://github.com/toptoppy/toplog/compare/v1.0.0...v1.6.0
[1.0.0]: https://github.com/toptoppy/toplog/releases/tag/v1.0.0
