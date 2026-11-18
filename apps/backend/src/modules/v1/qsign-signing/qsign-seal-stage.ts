/** Where a seal attempt stopped. Server logs only; the client stays on SEAL_FAILED. */
export type SealStage =
	| "enp-signature"
	| "signature-timestamp"
	| "seal-material"
	| "platform-signature"
	| "validation-material"
	| "document-timestamp"
	| "unspecified"

const SEAL_STAGE = Symbol("sealStage")

export function tagSealStage(error: unknown, stage: SealStage): void {
	if (!error || typeof error !== "object") return
	try {
		Object.defineProperty(error, SEAL_STAGE, {
			value: stage,
			enumerable: false,
			configurable: true,
		})
	} catch {
		// A frozen error still fails the seal. The log then says the stage is unspecified.
	}
}

export function sealStageOf(error: unknown): SealStage {
	const seen = new Set<unknown>()
	let current: unknown = error
	while (current && typeof current === "object" && !seen.has(current)) {
		seen.add(current)
		const stage = (current as { [SEAL_STAGE]?: unknown })[SEAL_STAGE]
		if (isSealStage(stage)) return stage
		current = (current as { cause?: unknown }).cause
	}
	return "unspecified"
}

export async function runSealStage<T>(stage: SealStage, run: () => Promise<T>): Promise<T> {
	try {
		return await run()
	} catch (error) {
		tagSealStage(error, stage)
		throw error
	}
}

function isSealStage(value: unknown): value is SealStage {
	return (
		value === "enp-signature" ||
		value === "signature-timestamp" ||
		value === "seal-material" ||
		value === "platform-signature" ||
		value === "validation-material" ||
		value === "document-timestamp" ||
		value === "unspecified"
	)
}
