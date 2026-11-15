function errorRecords(error: unknown): Record<string, unknown>[] {
	const records: Record<string, unknown>[] = []
	const stack = [error]
	const seen = new Set<unknown>()
	while (stack.length > 0) {
		const current = stack.pop()
		if (!current || typeof current !== "object" || seen.has(current)) continue
		seen.add(current)
		const record = current as Record<string, unknown>
		records.push(record)
		for (const key of ["data", "error", "body", "cause", "response"] as const) {
			if (key in record) stack.push(record[key])
		}
	}
	return records
}

/** Client-side match for the backend NOTARY_NOT_PRESENT signing error. */
export function isQsignNotaryNotPresent(error: unknown): boolean {
	return errorRecords(error).some(record => record.code === "NOTARY_NOT_PRESENT")
}

/** Client-side match for the backend step-up error. Does not import Nest. */
export function isQsignStepUp(error: unknown): boolean {
	return errorRecords(error).some(record => {
		if (record.stepUp === true || record.code === "STEP_UP_REQUIRED") return true
		if (typeof record.message === "string" && /step-up/i.test(record.message)) return true
		return false
	})
}
