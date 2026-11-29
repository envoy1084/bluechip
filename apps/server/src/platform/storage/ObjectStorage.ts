// Object storage for what doesn't belong in Postgres: exports today, archived months of the event log and the audit log
// later. One S3-compatible adapter (MinIO beside the server on Dokploy, or Cloudflare R2), signed with SigV4, and an
// in-memory one for tests of what stores objects.
import { AwsClient } from "aws4fetch"
import * as Config from "effect/Config"
import * as Context from "effect/Context"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import * as Option from "effect/Option"
import * as Redacted from "effect/Redacted"
import * as Ref from "effect/Ref"
import * as Schema from "effect/Schema"

/** A request to the store failed: unreachable, refused, or an answer other than the one expected. */
export class StorageError extends Schema.TaggedError<StorageError>("@bluechip/server/ObjectStorage/StorageError")(
  "StorageError",
  { operation: Schema.String, cause: Schema.Defect() }
) {}

/** An object: its bytes and their media type. */
export interface StoredObject {
  readonly body: Uint8Array
  readonly contentType: string
}

/** The object store, by key (`exports/<user>/<id>.csv`). */
export class ObjectStorage extends Context.Service<ObjectStorage, {
  readonly put: (key: string, object: StoredObject) => Effect.Effect<void, StorageError>
  /** The object at `key`, or none. */
  readonly get: (key: string) => Effect.Effect<Option.Option<StoredObject>, StorageError>
  /** Deletes the object at `key`; deleting one that isn't there succeeds. */
  readonly delete: (key: string) => Effect.Effect<void, StorageError>
  /** A URL anyone holding it may download the object from, for `seconds`. */
  readonly signedUrl: (key: string, seconds: number) => Effect.Effect<string, StorageError>
}>()("@bluechip/server/ObjectStorage") {
  /**
   * An S3-compatible bucket: `STORAGE_ENDPOINT` (`http://localhost:9000` for MinIO), `STORAGE_BUCKET`,
   * `STORAGE_REGION` (`auto` by default, as R2 takes), `STORAGE_ACCESS_KEY_ID` and `STORAGE_SECRET_ACCESS_KEY`.
   * Objects are addressed by path (`<endpoint>/<bucket>/<key>`), which MinIO and R2 both answer.
   */
  static readonly layerS3 = Layer.effect(
    ObjectStorage,
    Effect.gen(function*() {
      const config = yield* Config.all({
        endpoint: Config.String("STORAGE_ENDPOINT"),
        bucket: Config.String("STORAGE_BUCKET"),
        region: Config.String("STORAGE_REGION").pipe(Config.withDefault("auto")),
        accessKeyId: Config.String("STORAGE_ACCESS_KEY_ID"),
        secretAccessKey: Config.Redacted("STORAGE_SECRET_ACCESS_KEY")
      })
      const aws = new AwsClient({
        accessKeyId: config.accessKeyId,
        secretAccessKey: Redacted.value(config.secretAccessKey),
        service: "s3",
        region: config.region
      })
      const urlOf = (key: string) =>
        `${config.endpoint.replace(/\/$/, "")}/${config.bucket}/${key.split("/").map(encodeURIComponent).join("/")}`
      const request = (operation: string, key: string, init: RequestInit = {}) =>
        Effect.tryPromise({
          try: () => aws.fetch(urlOf(key), init),
          catch: (cause) => new StorageError({ operation, cause })
        })
      const expect = (operation: string, response: Response, statuses: ReadonlyArray<number>) =>
        statuses.includes(response.status)
          ? Effect.succeed(response)
          : Effect.flatMap(
            Effect.promise(() => response.text()),
            (text) => Effect.fail(new StorageError({ operation, cause: `${response.status}: ${text.slice(0, 200)}` }))
          )

      return ObjectStorage.of({
        put: (key, object) =>
          request("put", key, {
            method: "PUT",
            body: new Uint8Array(object.body),
            headers: { "content-type": object.contentType }
          }).pipe(Effect.flatMap((response) => expect("put", response, [200])), Effect.asVoid),
        get: (key) =>
          request("get", key).pipe(
            Effect.flatMap((response) => expect("get", response, [200, 404])),
            Effect.flatMap((response) =>
              response.status === 404
                ? Effect.succeed(Option.none())
                : Effect.promise(async () =>
                  Option.some({
                    body: new Uint8Array(await response.arrayBuffer()),
                    contentType: response.headers.get("content-type") ?? "application/octet-stream"
                  })
                )
            )
          ),
        delete: (key) =>
          request("delete", key, { method: "DELETE" }).pipe(
            Effect.flatMap((response) => expect("delete", response, [200, 204])),
            Effect.asVoid
          ),
        signedUrl: (key, seconds) =>
          Effect.tryPromise({
            try: async () => {
              const url = new URL(urlOf(key))
              url.searchParams.set("X-Amz-Expires", String(seconds))
              return (await aws.sign(url.toString(), { method: "GET", aws: { signQuery: true } })).url
            },
            catch: (cause) => new StorageError({ operation: "signedUrl", cause })
          })
      })
    })
  )

  /** Objects in memory, for the scope; signed URLs are `memory://<key>`. */
  static readonly layerMemory = Layer.effect(
    ObjectStorage,
    Effect.gen(function*() {
      const objects = yield* Ref.make<ReadonlyMap<string, StoredObject>>(new Map())
      return ObjectStorage.of({
        put: (key, object) => Ref.update(objects, (current) => new Map(current).set(key, object)),
        get: (key) => Effect.map(Ref.get(objects), (current) => Option.fromNullishOr(current.get(key))),
        delete: (key) =>
          Ref.update(objects, (current) => {
            const next = new Map(current)
            next.delete(key)
            return next
          }),
        signedUrl: (key) => Effect.succeed(`memory://${key}`)
      })
    })
  )
}
