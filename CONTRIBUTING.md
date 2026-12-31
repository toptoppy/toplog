# Contributing

Thanks for helping improve TopLog.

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
- Update public docs when setup, configuration, or behavior changes.
- Do not commit secrets, local `.env.app` files, or private planning notes.

## Security

Report vulnerabilities privately as described in [SECURITY.md](SECURITY.md).
