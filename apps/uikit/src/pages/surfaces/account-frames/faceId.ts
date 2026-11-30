// The kit's Face ID: a pause that passes, or one that's cancelled. Nothing is signed.

const wait = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms))

/** A Face ID that passes after a moment. */
export const faceId = () => wait(900)

/** A Face ID that's cancelled. */
export const faceIdCancelled = () => wait(700).then(() => Promise.reject(new Error("cancelled")))
