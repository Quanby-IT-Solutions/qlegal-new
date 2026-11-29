import { Logger } from "@nestjs/common"

/**
 * RON-151: in-process "a QuickSign project was sealed" hook. The QSign signing module notifies
 * after the notary's completion commits; other modules (Certified True Copy release) subscribe
 * without a module import cycle. Listeners are best effort: one failing never blocks another,
 * and a cron sweep covers anything missed (process restart, listener error).
 */
export type QuicksignSealedListener = (projectIds: readonly string[]) => Promise<unknown> | unknown

const listeners = new Set<QuicksignSealedListener>()
const log = new Logger("QuicksignSealedListeners")

export function onQuicksignSealed(listener: QuicksignSealedListener): () => void {
	listeners.add(listener)
	return () => {
		listeners.delete(listener)
	}
}

export async function notifyQuicksignSealed(projectIds: readonly string[]): Promise<void> {
	const ids = [...new Set(projectIds.filter(id => typeof id === "string" && id.length > 0))]
	if (ids.length === 0) return
	for (const listener of [...listeners]) {
		try {
			await listener(ids)
		} catch (error) {
			log.warn(
				`quicksign sealed listener failed: ${
					error instanceof Error ? error.message : String(error)
				}`.slice(0, 280)
			)
		}
	}
}
