import { toDoconchainThrottleUserMessage } from "./doconchain-throttle-user-message.js"

/** Generic copy shown when the DocOnChain plotter (signature-field editor) cannot be opened. */
export const DOCONCHAIN_PLOTTER_OPEN_FAILED_MESSAGE =
	"We couldn't open the signature field editor right now. Please try again in a moment. If the problem continues, contact support."

/**
 * Maps a raw "open plotter" failure (e.g. `DC plot link 500: {"message":"Failed to generate
 * project link.","error":"Cannot read properties of null (reading 'token')"}`) to a user-facing
 * sentence. Temporary throttle/cooldown errors keep their "try again in ~Ns" copy; everything
 * else gets the generic message. Raw vendor text, HTTP statuses and JSON bodies are never
 * returned — callers should log the raw error server-side for QA/devs.
 */
export function toDoconchainPlotterUserMessage(rawError: string): string {
	return toDoconchainThrottleUserMessage(rawError) ?? DOCONCHAIN_PLOTTER_OPEN_FAILED_MESSAGE
}
