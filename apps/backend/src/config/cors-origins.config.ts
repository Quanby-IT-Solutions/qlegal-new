export function parseCorsOrigins(corsOrigins: string, nodeEnv: string): string[] {
	const rawOrigins = corsOrigins.split(",")
	const origins = rawOrigins.map(origin => origin.trim())

	if (origins.some(origin => origin.length === 0)) {
		throw new Error("CORS_ORIGINS contains an empty origin")
	}

	if (origins.includes("*")) {
		throw new Error("CORS_ORIGINS must not contain wildcard origin '*'")
	}

	if (nodeEnv === "production") {
		const nonHttpsOrigin = origins.find(origin => !origin.startsWith("https://"))
		if (nonHttpsOrigin) {
			throw new Error(`CORS_ORIGINS production origin must use https: ${nonHttpsOrigin}`)
		}
	}

	return origins
}
