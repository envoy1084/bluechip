// Face ID in preview mode: the browser's WebAuthn calls answer with a made-up credential after a short pause, or fail
// as the browser would (cancelled, passkeys unsupported, a passkey that can't be used here, anything else), as the
// panel says. The mock API accepts any credential.
import type { FaceIdMode } from "./store.ts"

const bytes = (text: string): ArrayBuffer => new TextEncoder().encode(text).buffer as ArrayBuffer

const credential = (kind: "create" | "get") => {
  const response = kind === "create" ?
    {
      clientDataJSON: bytes("{\"type\":\"webauthn.create\"}"),
      attestationObject: bytes("preview"),
      getTransports: () => ["internal"],
      getPublicKey: () => bytes("preview-key"),
      getPublicKeyAlgorithm: () => -7,
      getAuthenticatorData: () => bytes("preview-data")
    } :
    {
      clientDataJSON: bytes("{\"type\":\"webauthn.get\"}"),
      authenticatorData: bytes("preview-data"),
      signature: bytes("preview-signature"),
      userHandle: bytes("preview-user")
    }
  return {
    id: "cHJldmlldy1wYXNza2V5",
    rawId: bytes("preview-passkey"),
    type: "public-key",
    authenticatorAttachment: "platform",
    response,
    getClientExtensionResults: () => ({})
  }
}

// The DOMException each failing mode throws, by the name the app reads it by (`passkeyProblem`).
const FAILURES: Readonly<Record<Exclude<FaceIdMode, "approve">, readonly [string, string]>> = {
  cancel: ["NotAllowedError", "The operation was cancelled (preview)."],
  unsupported: ["NotSupportedError", "Passkeys aren't supported here (preview)."],
  wrongDevice: ["InvalidStateError", "This passkey can't be used here (preview)."],
  fails: ["UnknownError", "The prompt failed (preview)."]
}

/** Answers WebAuthn with made-up credentials, as `mode()` says at each prompt. */
export const fakePasskeys = (mode: () => FaceIdMode) => {
  const answer = (kind: "create" | "get") => async () => {
    await new Promise((resolve) => setTimeout(resolve, 700))
    const current = mode()
    if (current !== "approve") {
      const [name, message] = FAILURES[current]
      throw new DOMException(message, name)
    }
    return credential(kind) as unknown as Credential
  }
  Object.defineProperty(navigator, "credentials", {
    configurable: true,
    value: {
      create: answer("create"),
      get: answer("get"),
      store: async () => undefined,
      preventSilentAccess: async () => undefined
    }
  })
  if (typeof window.PublicKeyCredential !== "function") {
    Object.defineProperty(window, "PublicKeyCredential", {
      configurable: true,
      value: function PublicKeyCredential() {}
    })
  }
}
