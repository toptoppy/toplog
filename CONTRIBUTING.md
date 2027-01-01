# Contributing

[English](CONTRIBUTING.md) | [ไทย](CONTRIBUTING.th.md)

Thanks for helping improve TopLog.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md) ([ไทย](CODE_OF_CONDUCT.th.md)).

## Development setup

1. Install JDK 21, Node.js 22, and Docker.
2. Copy `.env.example` to `.env.app`.
3. If host ports 5432, 8080, or 3000 are already taken, set `POSTGRES_HOST_PORT`, `BACKEND_HOST_PORT`, or `CONSOLE_HOST_PORT` in a `.env` file next to `docker-compose.yml`, or export them in the shell.
4. Follow [DEV.md](DEV.md) ([ไทย](DEV.th.md)) for host-native development, or run `docker compose up -d --build`.

## Tests

```bash
cd backend && ./gradlew test
cd console && npm ci && npm test && npm run build
```

## Pull requests

- Keep changes focused on one problem.
- Fill in the pull request template.
- Update public docs when setup, configuration, or behavior changes.
- Record user-facing changes in [CHANGELOG.md](CHANGELOG.md) ([ไทย](CHANGELOG.th.md)).
- Do not commit secrets, local `.env.app` files, or private planning notes.

## Security

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md) ([ไทย](SECURITY.th.md)).
