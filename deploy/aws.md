# Deploying bluechip on AWS

Both images on ECS Fargate behind one load balancer, with RDS, ElastiCache and S3. Read [the main guide](./README.md)
first for what each piece is; every setting is in [`.env.example`](./.env.example).

| Piece    | AWS                                                                  |
| -------- | -------------------------------------------------------------------- |
| web      | ECS Fargate service, port 80                                         |
| server   | ECS Fargate service, port 8080, one task                             |
| proxy    | Application Load Balancer, HTTPS with an ACM certificate, host rules |
| Postgres | RDS for PostgreSQL, with pgvector                                    |
| Valkey   | ElastiCache for Valkey                                               |
| bucket   | S3 (`STORAGE_ENDPOINT=https://s3.<region>.amazonaws.com`), or R2     |

## 1. Network and data

All in one VPC, the tasks and data stores in private subnets:

- **RDS**: PostgreSQL 18 (or the newest RDS offers, 16 or later), private, a security group that lets the server's tasks in on 5432. Connect once as the
  master user and run `CREATE DATABASE bluechip_engine;`. The master user may create the `vector` extension the
  first migration needs.
- **ElastiCache**: a Valkey cache, same VPC, open to the server's tasks on 6379. `VALKEY_URL` is
  `redis://<primary endpoint>:6379` (`rediss://` with in-transit encryption on).
- **S3**: a private bucket (`bluechip-paper`), and an IAM user allowed `s3:GetObject`, `s3:PutObject`,
  `s3:DeleteObject` and `s3:ListBucket` on it. The server signs with an access key, not a task role: put the user's in
  `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY`, and set `STORAGE_REGION=<region>`.

The server connects to RDS directly: with one task there's no need for PgBouncer, so `DATABASE_URL`,
`MIGRATION_DATABASE_URL` and `ENGINE_DATABASE_URL` all point at the RDS endpoint
(`postgres://<master>:<password>@<endpoint>:5432/bluechip`, and `/bluechip_engine`).

## 2. Images

```sh
REGION=us-east-1
REPO=<account>.dkr.ecr.$REGION.amazonaws.com
aws ecr create-repository --repository-name bluechip-server
aws ecr create-repository --repository-name bluechip-web
aws ecr get-login-password | docker login --username AWS --password-stdin $REPO

docker build --platform linux/amd64 -f apps/server/Dockerfile \
  --build-arg APP_VERSION=$(git rev-parse --short HEAD) -t $REPO/bluechip-server .
docker build --platform linux/amd64 -f apps/web/Dockerfile --build-arg VITE_NETWORK=sepolia \
  --build-arg VITE_API_URL=https://paper-api.bluechip.markets \
  --build-arg VITE_POSTHOG_PROJECT_API_KEY=<key> --build-arg VITE_POSTHOG_HOST=<host> -t $REPO/bluechip-web .
docker push $REPO/bluechip-server && docker push $REPO/bluechip-web
```

## 3. Services

Create an ECS cluster, then a task definition and a service for each image:

- **server**: 1 vCPU, 2 GB, port 8080, health check `wget -q --spider http://127.0.0.1:8080/health`. Environment:
  the server's settings from `.env.example` (no `VITE_*`), plus `NODE_ENV=production`, `ROLE=all`,
  `API_ORIGIN=https://paper-api.bluechip.markets` and `RUNNER_HOST=localhost`. Keys come from Secrets Manager
  (`secrets` in the container definition). Service: **desired count 1**, deployment minimum 0% and maximum 100%, so a
  deploy stops the old task before the new one migrates.
- **web**: 0.25 vCPU, 512 MB, port 80, health check `/healthz`. No environment: its settings are build args.

**Load balancer**: one ALB with an HTTPS listener (an ACM certificate for both names), and two target groups:
`paper.bluechip.markets` → web (port 80, health `/healthz`), `paper-api.bluechip.markets` → server (port 8080, health
`/health`). Raise the ALB's idle timeout to 3600 s for the live event stream. Point both DNS names at the ALB.

- **One server task**: the durable engine, the chain watch and the crons run inside it. Scale by splitting roles into
  more services (see the main guide), not by raising the count.

## 4. After the first deploy

Connect to RDS (a bastion, or ECS Exec into the server task), make the server's user
(`CREATE USER bluechip_server PASSWORD '…' IN ROLE bluechip_app;`), switch `DATABASE_URL` to it and redeploy. Turn
on RDS automated backups, and keep `AGENT_KEY_ENCRYPTION_KEY` somewhere besides Secrets Manager.
