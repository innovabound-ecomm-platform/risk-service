# Risk Service

Risk assessment and fraud detection service for the e-commerce platform.

## Overview

The risk service provides:

- **Risk Assessment**: Evaluate order risk based on multiple signals
- **Block/Allow Lists**: Manage IP, email, device, and other blocklists
- **Risk Rules**: Configure custom risk rules and scoring
- **Settings**: Configure risk thresholds and features

## Port

- **3016** (development)

## API Endpoints

### Risk Assessment

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/risk/assess` | Assess risk for an order |
| GET | `/api/risk/decisions` | List risk decisions |
| GET | `/api/risk/decisions/:id` | Get decision by ID |

### Lists (Block/Allow)

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/risk/lists` | List entries |
| POST | `/api/risk/lists` | Add entry |
| DELETE | `/api/risk/lists/:id` | Remove entry |
| POST | `/api/risk/lists/check` | Check if value is listed |

### Rules

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/risk/rules` | List rules |
| POST | `/api/risk/rules` | Create rule |
| GET | `/api/risk/rules/:id` | Get rule |
| PATCH | `/api/risk/rules/:id` | Update rule |
| DELETE | `/api/risk/rules/:id` | Delete rule |

### Settings

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/risk/settings` | Get settings |
| PATCH | `/api/risk/settings` | Update settings |

### Health

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/health` | Liveness check |
| GET | `/health/ready` | Readiness check (database) |

## Documentation

- **Swagger UI**: http://localhost:3016/api-docs
- **OpenAPI JSON**: http://localhost:3016/api-docs.json
- **ReDoc**: http://localhost:3016/redoc

## Development

```bash
# Install dependencies
pnpm install

# Run in development
pnpm dev

# Build
pnpm build

# Type check
pnpm check-types
```

## Environment Variables

| Variable | Default | Description |
|----------|---------|-------------|
| NODE_ENV | development | Environment |
| PORT | 3016 | Server port |
| RISK_DATABASE_URL | - | PostgreSQL connection string |
| AUTH_SERVICE_URL | http://localhost:8003 | Auth service URL |

## Database

Uses `@innovabound-ecomm-platform/risk-db` with Prisma ORM.

### Models

- **RiskSignal**: Individual risk signals detected
- **RiskDecision**: Final risk decisions for orders
- **RiskChallenge**: Challenges (3DS, OTP) for verification
- **ListEntry**: Block/allow list entries
- **RiskRule**: Configurable risk rules
- **DeviceFingerprint**: Device fingerprint data
- **IPIntelligence**: IP address intelligence
- **VelocityBucket**: Velocity tracking buckets
- **FraudReport**: Fraud reports and investigations
- **RiskSettings**: Global risk configuration
