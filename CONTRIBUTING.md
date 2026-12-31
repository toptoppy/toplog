# Contributing

Thanks for helping improve TopLog.

Please follow the [Code of Conduct](CODE_OF_CONDUCT.md).

## Development setup

1. Install JDK 21, Node.js 22, and Docker.
2. Copy `.env.example` to `.env.app`.
3. Follow [DEV.md](DEV.md) for host-native development, or run `docker compose up -d --build`.

## Tests

```bash
cd backend && ./gradlew test
cd console && npm ci && npm test && npm run build
```

## Pull requests

- Keep changes focused on one problem.
- Fill in the pull request template.
- Update public docs when setup, configuration, or behavior changes.
- Record user-facing changes in [CHANGELOG.md](CHANGELOG.md).
- Do not commit secrets, local `.env.app` files, or private planning notes.

## Security

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
