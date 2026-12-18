# ClearCents

ClearCents is an event-driven personal finance platform built with Java 25 and Spring Boot 4. It combines Spring Security, Spring Batch, PostgreSQL, Redis, Amazon SQS, and Amazon S3 across a containerized local environment (Docker Compose and LocalStack) and a Terraform-managed AWS deployment.

ClearCents enables users to manage financial accounts, record and categorize transactions, import CSV statements at scale, track monthly category budgets, inspect spending summaries, and receive persistent budget notifications. A lightweight React and TypeScript reference client is included to exercise the API workflows.

## Live Demo

**https://clearcents.vercel.app**

Visitors who are not signed in land on a read-only dashboard preview: the summary cards and charts are readable, the detail sections are blurred, and any click prompts a log-in. Sign in with the seeded demo account to use the full app:

| | |
|---|---|
| Username | `demo` (or `demo@clearcents.app`) |
| Password | `ClearCents#2026` |

The demo runs on a serverless stack (Vercel + Neon Postgres) described in [Vercel and Neon demo deployment](docs/deployment/vercel-neon.md). The full event-driven backend (Spring Boot, SQS, Spring Batch) deploys to AWS as described below.

## Screenshots

Signed-in views of each sidebar screen (dark theme, INR demo data). A light theme is available from the top bar.

| Dashboard | Accounts |
| --- | --- |
| ![Dashboard](docs/images/screens/dashboard.jpg) | ![Accounts](docs/images/screens/accounts.jpg) |

| Transactions | Budgets |
| --- | --- |
| ![Transactions](docs/images/screens/transactions.jpg) | ![Budgets](docs/images/screens/budgets.jpg) |

| CSV imports | Alerts |
| --- | --- |
| ![CSV imports](docs/images/screens/csv-imports.jpg) | ![Alerts](docs/images/screens/alerts.jpg) |

| Profile |
| --- |
| ![Profile](docs/images/screens/profile.jpg) |

## Core Capabilities

### Security and Identity

- Stateless JWT authentication via Spring Security with rotating, hashed, and persisted refresh tokens.
- Database-level locking to guard concurrent refresh-token rotation.
- BCrypt password hashing and role-based access control (`USER` and `ADMIN`).
- Redis-backed rate limiting across authentication endpoints, general API requests, and CSV import submissions.
- Configurable CORS policies, AWS Secrets Manager integration, and least-privilege IAM roles.

### Financial Accounts

- Create, update, and close financial accounts while preserving historical transactions.
- Track opening and current balances under pessimistic locking during balance mutations.
- Enforce per-user base currency isolation (`USD`, `EUR`, `GBP`, `CAD`, `AUD`, `INR`).

### Transactions

- Record income and expense transactions with asynchronous enrichment.
- Automatically categorize transactions using configurable matching rules cached in Redis, with support for manual category overrides.
- Filter and paginate transaction history by account, category, date range, and type.

### CSV Imports

- Upload CSV transaction files through the REST API with private storage in Amazon S3.
- Process large files asynchronously in restartable Spring Batch chunks.
- Track import status, processed row counts, and skipped row-level validation failures.
- Stage rejected rows transactionally and reconstruct downloadable rejected-row CSV files in S3.
- Recover interrupted or stale import jobs via database leases and fencing tokens without restarting from scratch.

### Budgets and Summaries

- Define monthly category budgets with configurable warning thresholds.
- Evaluate spending directly from processed transactions to detect on-track, warning, and over-budget states.
- Generate persistent budget notifications and track unread counts.
- Summarize monthly income versus expenses, spending by category, spending by account, and current budget usage.

## Architecture Overview

ClearCents is structured as two independently deployable Spring Boot applications operating within a single financial-management bounded context:

- **API Service (`services/api-service`)**: Owns HTTP endpoints, Spring Security, authentication, authorization, account and transaction commands, reporting queries, CSV uploads, Flyway schema migrations, and the transactional outbox relay.
- **Worker Service (`services/worker-service`)**: Consumes Amazon SQS messages, runs transaction categorization, evaluates budgets, creates notifications, and executes restartable Spring Batch CSV import jobs.
- **Event Contracts (`event-contracts`)**: Defines immutable asynchronous event payloads shared between the API and worker services without coupling their runtime codebases.
- **Reference Frontend (`frontend`)**: Provides a responsive React, TypeScript, and Vite client with dark and light themes, currency-aware amount inputs, and a guest preview mode.
- **Serverless demo API (`api`)**: A TypeScript Vercel Function backed by Neon Postgres that implements the same REST contract for the hosted demo.

Both services share one PostgreSQL database to keep multi-entity financial invariants and transactional outbox guarantees straightforward while preserving clear module boundaries for future service extraction.

![ClearCents application architecture](docs/images/application-architecture.png)

For component details and data flows, see the [Architecture Overview](docs/architecture/overview.md).

### Reliability and Concurrency Model

ClearCents treats at-least-once delivery, duplicate messages, worker crashes, and concurrent updates as expected operating conditions:

- Transactional outbox pattern with `SKIP LOCKED` batch claiming and relay ownership tracking.
- Idempotent SQS consumers backed by a `processed_message` uniqueness table inside the business transaction.
- Bounded retries with dead-letter queues (DLQs) and SQS visibility-timeout heartbeat extensions for long-running batch imports.
- Database processing leases with fencing tokens, pessimistic account locking, and optimistic entity locking.
- Chunk-level transactional Spring Batch checkpoints and deterministic rejected-file reconstruction.

See [Reliability and Concurrency](docs/architecture/reliability-and-concurrency.md) for the full design.

## Technology Stack

| Layer | Technologies |
|---|---|
| Backend | Java 25, Spring Boot 4, Spring MVC, Spring Data JPA, Spring Batch |
| Security | Spring Security, JWT, rotating hashed refresh tokens, BCrypt, Redis rate limiting |
| Messaging & Storage | Amazon SQS, Amazon S3, Spring Cloud AWS, transactional outbox |
| Data & Caching | PostgreSQL 17, Redis 7, Flyway |
| Local Emulation | Docker, Docker Compose, LocalStack |
| Cloud Infrastructure | Terraform, Amazon ECS (Fargate), ECR, RDS, ElastiCache, VPC, ALB, CloudFront, Secrets Manager, IAM |
| Observability | Spring Boot Actuator, Micrometer, Amazon CloudWatch logs, metrics, dashboards, and alarms |
| Testing | JUnit 5, Mockito, Testcontainers (PostgreSQL, LocalStack), k6 |
| Reference Client | React, TypeScript, Vite, Tailwind CSS, Recharts |
| Hosted Demo | Vercel (static site + Functions), Neon Postgres, GitHub Actions |

## Repository Structure

```text
clearcents-platform/
|-- event-contracts/          Shared immutable event payloads
|-- services/
|   |-- api-service/          REST API, security, uploads, outbox relay, Flyway migrations
|   +-- worker-service/       SQS consumers, categorization, budgets, Spring Batch imports
|-- frontend/                 React and TypeScript client
|-- api/                      Vercel Function API used by the hosted demo
|-- scripts/                  Neon migration and demo-data seed scripts
|-- infrastructure/           Local Docker Compose and LocalStack initialization
|-- deployment/terraform/     AWS infrastructure as code
|-- performance-tests/        k6 smoke and load test scenarios
+-- docs/                     Architecture, setup, configuration, and operations guides
```

## Getting Started

### Prerequisites

- Java 25 (JDK 25)
- Docker Desktop
- A LocalStack Auth Token (available from the [LocalStack documentation](https://docs.localstack.cloud/aws/getting-started/auth-token/))
- Node.js and npm (optional, required only for the reference frontend)

### Run the Backend Locally

1. Navigate to the project root and create your local environment file:

```bash
cd clearcents-platform
cp infrastructure/.env.example infrastructure/.env
```

2. Add your LocalStack Developer Auth Token to `infrastructure/.env`:

```properties
LOCALSTACK_AUTH_TOKEN=replace-with-your-localstack-auth-token
```

3. Start PostgreSQL, Redis, LocalStack, the API service, and the worker service:

```bash
docker compose \
  --env-file infrastructure/.env \
  --file infrastructure/docker-compose.yml \
  up --build
```

4. Once running, verify the services:

- API base URL: `http://localhost:8080`
- Swagger UI: `http://localhost:8080/swagger-ui/index.html`
- Readiness probe: `http://localhost:8080/actuator/health/readiness`

For IDE-based Java debugging and detailed troubleshooting, see [Local Development](docs/getting-started/local-development.md) and [Configuration](docs/getting-started/configuration.md).

### Run the Reference Frontend

In a separate terminal:

```bash
cd frontend
cp .env.example .env.local
npm install
npm run dev
```

Point `frontend/.env.local` at the API you want to use:

```properties
# Local Spring Boot API
VITE_API_PROXY_TARGET=http://localhost:8080

# ...or the hosted demo API (sign in with the demo account above)
# VITE_API_PROXY_TARGET=https://clearcents.vercel.app
```

Open `http://localhost:5173` in your browser.

### Verification and Tests

Run the full backend verification suite (requires Docker for Testcontainers integration tests):

```bash
./mvnw verify
```

On Windows PowerShell:

```powershell
.\mvnw.cmd verify
```

If you modify the frontend, run linting and production type-check/build checks:

```bash
cd frontend
npm ci
npm run lint
npm run build
```

## Deployment

### Vercel and Neon (hosted demo)

Every push to `main` runs lint, type-check, and build in GitHub Actions and then deploys to Vercel; pull requests get preview URLs. See [Vercel and Neon demo deployment](docs/deployment/vercel-neon.md) for setup, the required `VERCEL_TOKEN` secret, and the database scripts (`npm run db:migrate`, `npm run db:seed`).

### AWS

The `deployment/terraform/` directory provisions the AWS infrastructure, including a multi-AZ VPC foundation, Application Load Balancer, ECS Fargate services, Amazon RDS for PostgreSQL, Amazon ElastiCache for Redis, SQS queues and DLQs, private S3 storage, CloudFront distribution, ECR repositories, Secrets Manager, least-privilege IAM roles, and CloudWatch monitoring.

Review [AWS Deployment](docs/deployment/aws-deployment.md) before provisioning the stack in an AWS account.

## Documentation

- [Documentation Index](docs/README.md)
- [Local Development](docs/getting-started/local-development.md)
- [Configuration Reference](docs/getting-started/configuration.md)
- [Architecture Overview](docs/architecture/overview.md)
- [Reliability and Concurrency](docs/architecture/reliability-and-concurrency.md)
- [Architecture Decisions](docs/architecture/decisions/README.md)
- [AWS Deployment](docs/deployment/aws-deployment.md)
- [Vercel and Neon Demo Deployment](docs/deployment/vercel-neon.md)
- [Engineering Case Study](docs/portfolio/engineering-case-study.md)
- [Roadmap](docs/roadmap.md)
- [Contributing Guide](CONTRIBUTING.md)
- [Security Policy](SECURITY.md)

## License

ClearCents is licensed under the [Apache License 2.0](LICENSE).
