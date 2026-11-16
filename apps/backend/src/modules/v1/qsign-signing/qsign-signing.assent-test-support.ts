import type { SigningScope } from "@repo/contracts"

/**
 * Existing ceremony specs sign and complete directly. QUA-666 requires a recorded
 * consent row first. This records it through the same service method when the
 * ceremony would allow it, and leaves a refused call's error to the real method
 * so an out-of-turn or closed ceremony still writes nothing.
 */
export function withPriorAssent<T extends object>(api: T): T {
	const service = api as T & {
		acceptSigningAssent?: (
			userId: string,
			input: { scope: SigningScope; assentVersionId: string; clientTimezone?: string }
		) => Promise<unknown>
	}
	return new Proxy(api, {
		get(target, prop, receiver) {
			const value = Reflect.get(target, prop, receiver)
			if (typeof value !== "function") return value
			if (
				prop !== "signSigningField" &&
				prop !== "autoFillSigningFields" &&
				prop !== "signAllSigningFields" &&
				prop !== "completeSigning"
			) {
				return value
			}
			return async (userId: string, ...args: unknown[]) => {
				const input = args.find(isScopeInput)
				if (input && service.acceptSigningAssent) {
					await service
						.acceptSigningAssent(userId, {
							scope: input.scope,
							assentVersionId: input.assentVersionId?.trim() || "policy-v3",
							clientTimezone: input.clientTimezone,
						})
						.catch(() => undefined)
				}
				return (value as (...call: unknown[]) => Promise<unknown>).call(target, userId, ...args)
			}
		},
	})
}

function isScopeInput(
	value: unknown
): value is { scope: SigningScope; assentVersionId?: string; clientTimezone?: string } {
	if (!value || typeof value !== "object") return false
	const scope = (value as { scope?: { kind?: string } }).scope
	return scope?.kind === "quicksign" || scope?.kind === "meeting"
}
