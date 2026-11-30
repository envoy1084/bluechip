// The kit stands in for Face ID: it passes after a moment, as a real prompt would once you look at it.

/** A Face ID that passes after a moment. */
export const faceId = () => new Promise<void>((resolve) => setTimeout(resolve, 1200))
