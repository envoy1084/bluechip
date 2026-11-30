# Deploying bluechip on Google Cloud

Both images on Cloud Run, with Cloud SQL, Memorystore and a bucket. Read [the main guide](./README.md) first for what
each piece is; every setting is in [`.env.example`](./.env.example).

| Piece    | Google Cloud                                                                            |
| -------- | --------------------------------------------------------------------------------------- |
| web      | Cloud Run service, port 80                                                              |
| server   | Cloud Run service, port 8080, one instance, CPU always allocated                        |
| Postgres | Cloud SQL for PostgreSQL 18, with the `vector` extension                                |
| Valkey   | Memorystore for Valkey                                                                  |
| bucket   | Cloud Storage with HMAC keys (`STORAGE_ENDPOINT=https://storage.googleapis.com`), or R2 |

## 1. Network and data

```sh
gcloud config set project <project>
REGION=us-central1

# Postgres: a private IP on the default VPC (it needs Private Service Access set up on the VPC once).
gcloud sql instances create bluechip-paper --database-version=POSTGRES_18 --region=$REGION \
  --tier=db-custom-2-7680 --network=default --no-assign-ip
gcloud sql users set-password postgres --instance=bluechip-paper --password='<owner password>'
gcloud sql databases create bluechip --instance=bluechip-paper
gcloud sql databases create bluechip_engine --instance=bluechip-paper

# Bucket, and an HMAC key for its S3 interface.
gcloud storage buckets create gs://bluechip-paper --location=$REGION
gcloud iam service-accounts create bluechip-server
gcloud storage hmac create bluechip-server@<project>.iam.gserviceaccount.com
gcloud storage buckets add-iam-policy-binding gs://bluechip-paper \
  --member=serviceAccount:bluechip-server@<project>.iam.gserviceaccount.com --role=roles/storage.objectAdmin
```

Create a Memorystore for Valkey instance in the same region and VPC from the console (one shard, the smallest node
is enough to start).

Use PostgreSQL 18 if Cloud SQL offers it in your region, else the newest (16 or later). Cloud SQL's `postgres` user may create the `vector` extension the first migration needs. The server connects to
Postgres directly: with one instance there's no need for PgBouncer, so `DATABASE_URL`, `MIGRATION_DATABASE_URL` and
`ENGINE_DATABASE_URL` all point at the instance's private IP (`postgres://postgres:<password>@<ip>:5432/bluechip`,
and `/bluechip_engine`). `VALKEY_URL` is `redis://<memorystore endpoint>:6379`.

## 2. Images

```sh
gcloud artifacts repositories create bluechip --repository-format=docker --location=$REGION
IMAGE=$REGION-docker.pkg.dev/<project>/bluechip
docker build -f apps/server/Dockerfile --build-arg APP_VERSION=$(git rev-parse --short HEAD) -t $IMAGE/server .
docker build -f apps/web/Dockerfile --build-arg VITE_NETWORK=sepolia \
  --build-arg VITE_API_URL=https://paper-api.bluechip.markets \
  --build-arg VITE_POSTHOG_PROJECT_API_KEY=<key> --build-arg VITE_POSTHOG_HOST=<host> -t $IMAGE/web .
docker push $IMAGE/server && docker push $IMAGE/web
```

## 3. Services

Put the server's settings in a file without the `VITE_*` lines and the database lines filled as above, as YAML
(`KEY: "value"`), then:

```sh
gcloud run deploy bluechip-server --image=$IMAGE/server --region=$REGION --port=8080 \
  --service-account=bluechip-server@<project>.iam.gserviceaccount.com \
  --network=default --subnet=default --vpc-egress=private-ranges-only \
  --min-instances=1 --max-instances=1 --no-cpu-throttling --memory=2Gi --timeout=3600 \
  --env-vars-file=server.env.yaml \
  --set-env-vars=NODE_ENV=production,ROLE=all,API_ORIGIN=https://paper-api.bluechip.markets,RUNNER_HOST=localhost \
  --allow-unauthenticated

gcloud run deploy bluechip-web --image=$IMAGE/web --region=$REGION --port=80 --allow-unauthenticated
```

- **One server instance, never throttled**: the durable engine, the chain watch and the crons run inside it. Scale
  by splitting roles into more services (see the main guide), not by raising `--max-instances`.
- **Secrets**: keep the keys in Secret Manager and pass them with `--set-secrets=AGENT_KEY_ENCRYPTION_KEY=…:latest`.
- **Domains**: map `paper.bluechip.markets` to `bluechip-web` and `paper-api.bluechip.markets` to `bluechip-server`
  (Cloud Run domain mappings, or a load balancer with serverless NEGs).

## 4. After the first deploy

Connect with `gcloud sql connect bluechip-paper --user=postgres`, make the server's user
(`CREATE USER bluechip_server PASSWORD '…' IN ROLE bluechip_app;`), switch `DATABASE_URL` to it, and redeploy. Turn
on Cloud SQL's automated backups, and keep `AGENT_KEY_ENCRYPTION_KEY` somewhere besides Secret Manager.
