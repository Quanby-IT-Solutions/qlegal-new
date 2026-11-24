/** Prefer Billeroo's `message` / `messages` fields over the raw response body. */
export function summarizeBillerooErrorBody(errorText: string): string {
	const trimmed = errorText.trim()
	if (!trimmed) return "empty response body"
	try {
		const json = JSON.parse(trimmed) as {
			message?: unknown
			messages?: unknown
			error?: unknown
		}
		if (typeof json.message === "string" && json.message.trim()) {
			return json.message.trim()
		}
		if (json.messages && typeof json.messages === "object") {
			const parts: string[] = []
			for (const [key, value] of Object.entries(json.messages as Record<string, unknown>)) {
				if (Array.isArray(value)) {
					parts.push(`${key}: ${value.map(String).join("; ")}`)
				} else if (value !== null && value !== undefined) {
					parts.push(`${key}: ${String(value)}`)
				}
			}
			if (parts.length > 0) return parts.join(" · ")
		}
		if (typeof json.error === "string" && json.error.trim()) {
			return json.error.trim()
		}
	} catch {
		/** not JSON */
	}
	return trimmed.length > 240 ? `${trimmed.slice(0, 240)}…` : trimmed
}
