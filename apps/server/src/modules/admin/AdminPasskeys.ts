// Admins' passkeys: enrolled with an invite's one-time code, then signing in. Only `admin_passkeys` is ever searched
// for a sign-in's credential, so a user's passkey can't sign in as an admin, and a removed admin can do neither.
import { Admin } from "@bluechip/domain/api/AdminAuthApi"
import { SignatureRejected } from "@bluechip/domain/Errors"
import type { AdminId } from "@bluechip/domain/Ids"
import type { AuthenticationCredential, RegistrationCredential } from "@bluechip/domain/WebAuthn"
import { Ceremony } from "@bluechip/domain/WebAuthn"
import { and, eq, gt, inArray, isNull } from "drizzle-orm"
import * as Context from "effect/Context"
import * as DateTime from "effect/DateTime"
import * as Effect from "effect/Effect"
import * as Layer from "effect/Layer"
import { typeid } from "typeid-js"
import { Database } from "../../platform/db/Database.ts"
import { Challenges } from "../auth/Challenges.ts"
import { WebAuthn } from "../auth/WebAuthn.ts"
import { AdminAuth, hashOf } from "./AdminAuth.ts"
import { adminInvites, adminPasskeys, admins } from "./tables.ts"

// SimpleWebAuthn leaves unset options as `undefined`, which is not JSON; send them as the browser will read them.
const toJson = (options: object): Record<string, unknown> => JSON.parse(JSON.stringify(options))

/** A signed-in admin, and their new session's token for the cookie. */
export interface AdminSignIn {
  readonly admin: Admin
  readonly token: string
  readonly expiresAt: DateTime.Utc
}

/** Admins' passkey ceremonies: enrolling with an invite, and signing in. */
export class AdminPasskeys extends Context.Service<AdminPasskeys, {
  /** Options for creating the invited admin's passkey; a wrong, used or expired code is refused. */
  readonly enrollOptions: (code: string) => Effect.Effect<Ceremony, SignatureRejected>
  /** Verifies the new passkey, keeps it, uses up the invite and opens a session. */
  readonly enroll: (
    code: string,
    challengeId: string,
    credential: typeof RegistrationCredential.Type
  ) => Effect.Effect<AdminSignIn, SignatureRejected>
  /** Options for signing in with any discoverable passkey for this site. */
  readonly signInOptions: Effect.Effect<Ceremony>
  /** Verifies an admin's passkey's signature, records its counter and opens a session. */
  readonly signIn: (
    challengeId: string,
    credential: typeof AuthenticationCredential.Type
  ) => Effect.Effect<AdminSignIn, SignatureRejected>
}>()("@bluechip/server/AdminPasskeys") {
  static readonly layer = Layer.effect(
    AdminPasskeys,
    Effect.gen(function*() {
      const db = yield* Database
      const auth = yield* AdminAuth
      const challenges = yield* Challenges
      const webAuthn = yield* WebAuthn

      const liveAdmins = db.select({ id: admins.id }).from(admins).where(isNull(admins.removedAt))

      const invited = Effect.fn("AdminPasskeys.invited")(function*(code: string) {
        const [admin] = yield* db.select({ id: admins.id, name: admins.name, role: admins.role }).from(adminInvites)
          .innerJoin(admins, eq(admins.id, adminInvites.adminId))
          .where(and(
            eq(adminInvites.codeHash, hashOf(code)),
            isNull(adminInvites.usedAt),
            gt(adminInvites.expiresAt, yield* DateTime.now),
            isNull(admins.removedAt)
          )).pipe(Effect.orDie)
        if (admin === undefined) return yield* new SignatureRejected({ reason: "invalid" })
        return new Admin({ id: admin.id as AdminId, name: admin.name, role: admin.role })
      })

      const signedIn = Effect.fn("AdminPasskeys.signedIn")(function*(admin: Admin, via: "enroll" | "passkey") {
        const { expiresAt, token } = yield* auth.open(admin.id)
        yield* Effect.logInfo("admin signed in").pipe(Effect.annotateLogs({ "admin.id": admin.id, via }))
        return { admin, token, expiresAt }
      })

      const enrollOptions = Effect.fn("AdminPasskeys.enrollOptions")(function*(code: string) {
        const admin = yield* invited(code)
        const exclude = yield* db.select({
          credentialId: adminPasskeys.credentialId,
          transports: adminPasskeys.transports
        })
          .from(adminPasskeys).where(eq(adminPasskeys.adminId, admin.id as `admin_${string}`)).pipe(Effect.orDie)
        const options = yield* webAuthn.registrationOptions(admin.name, { exclude })
        const challengeId = yield* challenges.issue("admin", options.challenge)
        return new Ceremony({ challengeId, options: toJson(options) })
      })

      const enroll = Effect.fn("AdminPasskeys.enroll")(function*(
        code: string,
        challengeId: string,
        credential: typeof RegistrationCredential.Type
      ) {
        const admin = yield* invited(code)
        const challenge = yield* challenges.consume("admin", challengeId)
        const passkey = yield* webAuthn.verifyRegistration(credential, challenge)

        // The invite is used up in the passkey's own transaction, so of two enrollments racing one code only one wins.
        const now = yield* DateTime.now
        const enrolled = yield* db.transaction((tx) =>
          Effect.gen(function*() {
            const [used] = yield* tx.update(adminInvites).set({ usedAt: now })
              .where(and(
                eq(adminInvites.codeHash, hashOf(code)),
                isNull(adminInvites.usedAt),
                gt(adminInvites.expiresAt, now),
                inArray(adminInvites.adminId, liveAdmins)
              ))
              .returning({ adminId: adminInvites.adminId })
            if (used === undefined) return false

            yield* tx.insert(adminPasskeys).values({
              id: typeid("adminpasskey").toString() as `adminpasskey_${string}`,
              adminId: used.adminId,
              credentialId: passkey.credentialId,
              coseKey: passkey.coseKey,
              publicKey: passkey.publicKey,
              counter: passkey.counter,
              transports: [...passkey.transports],
              createdAt: now,
              lastUsedAt: now
            })
            return true
          })
        ).pipe(Effect.orDie)
        if (!enrolled) return yield* new SignatureRejected({ reason: "invalid" })

        yield* Effect.logInfo("admin passkey enrolled").pipe(Effect.annotateLogs({ "admin.id": admin.id }))
        return yield* signedIn(admin, "enroll")
      })

      const signInOptions = Effect.gen(function*() {
        const options = yield* webAuthn.authenticationOptions
        const challengeId = yield* challenges.issue("admin", options.challenge)
        return new Ceremony({ challengeId, options: toJson(options) })
      }).pipe(Effect.withSpan("AdminPasskeys.signInOptions"))

      const signIn = Effect.fn("AdminPasskeys.signIn")(function*(
        challengeId: string,
        credential: typeof AuthenticationCredential.Type
      ) {
        const challenge = yield* challenges.consume("admin", challengeId)
        const [passkey] = yield* db.select({
          id: adminPasskeys.id,
          credentialId: adminPasskeys.credentialId,
          coseKey: adminPasskeys.coseKey,
          counter: adminPasskeys.counter,
          adminId: admins.id,
          name: admins.name,
          role: admins.role
        }).from(adminPasskeys)
          .innerJoin(admins, eq(admins.id, adminPasskeys.adminId))
          .where(and(eq(adminPasskeys.credentialId, credential.id), isNull(admins.removedAt)))
          .pipe(Effect.orDie)
        if (passkey === undefined) return yield* new SignatureRejected({ reason: "unknownPasskey" })

        const counter = yield* webAuthn.verifyAuthentication(credential, challenge, passkey)
        yield* db.update(adminPasskeys).set({ counter, lastUsedAt: yield* DateTime.now })
          .where(eq(adminPasskeys.id, passkey.id)).pipe(Effect.orDie)
        return yield* signedIn(
          new Admin({ id: passkey.adminId as AdminId, name: passkey.name, role: passkey.role }),
          "passkey"
        )
      })

      return AdminPasskeys.of({ enrollOptions, enroll, signInOptions, signIn })
    })
  )
}
