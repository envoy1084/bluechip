/**
 * Admins' passkeys: an admin added from the command line enrolls a passkey of their own with a one-time invite code,
 * then signs in with it. Neither a user's passkey nor a user's session ever reaches the admin API.
 *
 * @since 0.0.0
 */
import * as HttpApiEndpoint from "effect/http-api/HttpApiEndpoint"
import * as HttpApiGroup from "effect/http-api/HttpApiGroup"
import * as HttpApiSchema from "effect/http-api/HttpApiSchema"
import * as Schema from "effect/Schema"
import { AdminAuthentication } from "../Auth.ts"
import { SignatureRejected } from "../Errors.ts"
import { AdminId } from "../Ids.ts"
import { AuthenticationCredential, Ceremony, RegistrationCredential } from "../WebAuthn.ts"

/**
 * A signed-in admin: `admin` may change things, `support` only look.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export class Admin extends Schema.Class<Admin>("@bluechip/domain/api/AdminAuthApi/Admin")({
  id: AdminId,
  name: Schema.String,
  role: Schema.Literals(["admin", "support"])
}) {}

/**
 * The one-time code of an enrollment link (`/admin/enroll?code=…`), valid 24 hours.
 *
 * @stability unstable
 * @category schemas
 * @since 0.0.0
 */
export const InviteCode = Schema.String.check(Schema.isMinLength(1), Schema.isMaxLength(128))

/**
 * Enrollment and sign-in for admins, each ceremony two calls as the users' (`options`, then the passkey's answer),
 * the second setting the `bluechip_admin` cookie; `me` is the signed-in admin, whose role the console follows;
 * `signOut` revokes the session and clears it. A wrong or used code, or a passkey that isn't an admin's, is
 * `SignatureRejected`.
 *
 * @stability unstable
 * @category groups
 * @since 0.0.0
 */
export class AdminAuthApi extends HttpApiGroup.make("adminAuth").add(
  HttpApiEndpoint.post("enrollOptions", "/admin/auth/enroll/options", {
    payload: Schema.Struct({ code: InviteCode }),
    success: Ceremony,
    error: SignatureRejected
  }),
  HttpApiEndpoint.post("enroll", "/admin/auth/enroll", {
    payload: Schema.Struct({ code: InviteCode, challengeId: Schema.String, credential: RegistrationCredential }),
    success: Admin,
    error: SignatureRejected
  }),
  HttpApiEndpoint.post("signInOptions", "/admin/auth/options", { success: Ceremony }),
  HttpApiEndpoint.post("signIn", "/admin/auth/verify", {
    payload: Schema.Struct({ challengeId: Schema.String, credential: AuthenticationCredential }),
    success: Admin,
    error: SignatureRejected
  }),
  HttpApiEndpoint.get("me", "/admin/auth/me", { success: Admin }).middleware(AdminAuthentication),
  HttpApiEndpoint.post("signOut", "/admin/auth/sign-out", { success: HttpApiSchema.NoContent })
    .middleware(AdminAuthentication)
) {}
