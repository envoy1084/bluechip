// Starts the stores the server's tests run against (Docker Compose's PgBouncer, Valkey and S3-compatible storage), once
// per run, and makes the test bucket. Tests use Valkey's database 1, apart from development's 0.
import { AwsClient } from "aws4fetch"
import { execFileSync } from "node:child_process"
import * as Path from "node:path"
import { testStorage } from "../utils/TestConfig.ts"

export default async () => {
  execFileSync("docker", ["compose", "up", "-d", "--wait", "pgbouncer", "valkey", "storage"], {
    cwd: Path.join(import.meta.dirname, "../../../.."),
    stdio: "pipe"
  })
  const aws = new AwsClient({
    accessKeyId: testStorage.accessKeyId,
    secretAccessKey: testStorage.secretAccessKey,
    service: "s3",
    region: "auto"
  })
  const response = await aws.fetch(`${testStorage.endpoint}/${testStorage.bucket}`, { method: "PUT" })
  // 409: the bucket is there from an earlier run.
  if (!response.ok && response.status !== 409) {
    throw new Error(`stores: making the test bucket answered ${response.status}: ${await response.text()}`)
  }
}
