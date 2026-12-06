export * as SessionReasoning from "./reasoning.js"

import type { SessionMessage } from "../message.js"

/**
 * A reasoning block cut off before its end event only carries state the provider can replay when that state is the
 * scalar field name. Encryption, signatures and structured details arrive with the end event, so an interrupted block
 * without them cannot be sent back.
 */
export function replayableCut(native: SessionMessage.Native | undefined) {
  if (native === undefined) return true
  return Object.keys(native).every((key) => key === "reasoningField")
}
