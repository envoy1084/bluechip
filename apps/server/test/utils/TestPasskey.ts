// A software passkey for API tests, on Node's crypto: a P-256 key, its COSE key (as registration would store it) and
// its uncompressed point (as Kernel's validator takes it), and assertions over a ceremony's challenge for the test
// origin: `none` attestation's flags (user present and verified), ES256 DER signatures with low S, a counter. It can
// also answer a registration ceremony, with `none` attestation.
import type { AuthenticationCredential, RegistrationCredential } from "@bluechip/domain/WebAuthn"
import { createHash, generateKeyPairSync, randomBytes, sign } from "node:crypto"
import type { Hex } from "viem"

const N = BigInt("0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551")

const b64url = (bytes: Uint8Array) => Buffer.from(bytes).toString("base64url")

// DER's integer: big-endian, no leading zero unless the top bit is set.
const derInteger = (value: bigint) => {
  let bytes = Buffer.from(value.toString(16).padStart(64, "0"), "hex")
  while (bytes.length > 1 && bytes[0] === 0 && (bytes[1]! & 0x80) === 0) bytes = bytes.subarray(1)
  if ((bytes[0]! & 0x80) !== 0) bytes = Buffer.concat([Buffer.from([0]), bytes])
  return Buffer.concat([Buffer.from([0x02, bytes.length]), bytes])
}

// A DER signature with its S made low (`s ≤ n/2`), as WebAuthn verifiers on chain take it.
const lowS = (der: Buffer) => {
  const rLength = der[3]!
  const r = BigInt(`0x${der.subarray(4, 4 + rLength).toString("hex")}`)
  const sLength = der[5 + rLength]!
  let s = BigInt(`0x${der.subarray(6 + rLength, 6 + rLength + sLength).toString("hex")}`)
  if (s > N / BigInt(2)) s = N - s
  const body = Buffer.concat([derInteger(r), derInteger(s)])
  return Buffer.concat([Buffer.from([0x30, body.length]), body])
}

/** A passkey, and how it signs. */
export interface TestPasskey {
  readonly credentialId: string
  readonly publicKey: Hex
  readonly coseKey: string
  /** An assertion over `challenge` (base64url, as the ceremony's options give it). */
  readonly assert: (challenge: string) => typeof AuthenticationCredential.Type
  /** The passkey's creation over `challenge` (base64url, as the ceremony's options give it). */
  readonly register: (challenge: string) => typeof RegistrationCredential.Type
}

/** A new passkey for `origin` and `rpId`. */
export const testPasskey = (origin: string, rpId: string): TestPasskey => {
  const { privateKey, publicKey } = generateKeyPairSync("ec", { namedCurve: "prime256v1" })
  const jwk = publicKey.export({ format: "jwk" })
  const x = Buffer.from(jwk.x!, "base64url")
  const y = Buffer.from(jwk.y!, "base64url")
  const credentialId = b64url(randomBytes(16))
  // COSE_Key: {1: 2 (EC2), 3: -7 (ES256), -1: 1 (P-256), -2: x, -3: y}, in CBOR.
  const coseKey = b64url(Buffer.concat([
    Buffer.from([0xa5, 0x01, 0x02, 0x03, 0x26, 0x20, 0x01, 0x21, 0x58, 0x20]),
    x,
    Buffer.from([0x22, 0x58, 0x20]),
    y
  ]))
  let counter = 0

  return {
    credentialId,
    publicKey: `0x04${x.toString("hex")}${y.toString("hex")}`,
    coseKey,
    assert: (challenge) => {
      counter += 1
      const clientDataJSON = Buffer.from(
        JSON.stringify({ type: "webauthn.get", challenge, origin, crossOrigin: false })
      )
      const authenticatorData = Buffer.concat([
        createHash("sha256").update(rpId).digest(),
        Buffer.from([0x05]),
        Buffer.from(counter.toString(16).padStart(8, "0"), "hex")
      ])
      const signed = Buffer.concat([authenticatorData, createHash("sha256").update(clientDataJSON).digest()])
      return {
        id: credentialId,
        rawId: credentialId,
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64url(clientDataJSON),
          authenticatorData: b64url(authenticatorData),
          signature: b64url(lowS(sign("sha256", signed, privateKey)))
        }
      } as typeof AuthenticationCredential.Type
    },
    register: (challenge) => {
      const clientDataJSON = Buffer.from(
        JSON.stringify({ type: "webauthn.create", challenge, origin, crossOrigin: false })
      )
      const id = Buffer.from(credentialId, "base64url")
      // rpIdHash, flags (user present, verified, attested credential data), counter 0, an all-zero AAGUID, the
      // credential id's length and id, then its COSE key.
      const authenticatorData = Buffer.concat([
        createHash("sha256").update(rpId).digest(),
        Buffer.from([0x45, 0, 0, 0, 0]),
        Buffer.alloc(16),
        Buffer.from([0, id.length]),
        id,
        Buffer.from(coseKey, "base64url")
      ])
      // CBOR: {"fmt": "none", "attStmt": {}, "authData": <bytes>}.
      const attestationObject = Buffer.concat([
        Buffer.from([0xa3, 0x63]),
        Buffer.from("fmt"),
        Buffer.from([0x64]),
        Buffer.from("none"),
        Buffer.from([0x67]),
        Buffer.from("attStmt"),
        Buffer.from([0xa0, 0x68]),
        Buffer.from("authData"),
        Buffer.from([0x58, authenticatorData.length]),
        authenticatorData
      ])
      return {
        id: credentialId,
        rawId: credentialId,
        type: "public-key",
        clientExtensionResults: {},
        response: {
          clientDataJSON: b64url(clientDataJSON),
          attestationObject: b64url(attestationObject),
          transports: ["internal"]
        }
      } as typeof RegistrationCredential.Type
    }
  }
}
