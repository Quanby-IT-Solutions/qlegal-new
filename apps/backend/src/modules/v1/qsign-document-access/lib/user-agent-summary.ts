export type UserAgentSummary = {
	deviceType: "desktop" | "mobile" | "tablet" | "bot" | "unknown"
	/** e.g. `Chrome 131`, `Safari 18`, `Facebook in-app`. */
	browser: string | null
	/** e.g. `Android 14`, `iOS 18.1`, `Windows`, `macOS`. */
	os: string | null
}

function major(version: string | undefined): string {
	return version ? ` ${version.split(".")[0]}` : ""
}

function detectOs(ua: string): string | null {
	let m: RegExpExecArray | null
	if ((m = /Android\s+([\d.]+)/i.exec(ua))) return `Android ${m[1]}`
	if (/Android/i.test(ua)) return "Android"
	if ((m = /(?:iPhone|CPU) OS (\d+)[_.](\d+)/i.exec(ua))) return `iOS ${m[1]}.${m[2]}`
	if (/iPhone|iPad|iPod/i.test(ua)) return "iOS"
	if (/Windows NT/i.test(ua)) return "Windows"
	if (/CrOS/i.test(ua)) return "ChromeOS"
	if (/Mac OS X|Macintosh/i.test(ua)) return "macOS"
	if (/Linux/i.test(ua)) return "Linux"
	return null
}

function detectBrowser(ua: string): string | null {
	let m: RegExpExecArray | null
	if (/FBAN|FBAV|FB_IAB/i.test(ua)) return "Facebook in-app"
	if (/Instagram/i.test(ua)) return "Instagram in-app"
	if (/\bLine\//i.test(ua)) return "LINE in-app"
	if ((m = /Viber\/([\d.]+)/i.exec(ua))) return `Viber${major(m[1])}`
	if ((m = /Edg(?:e|A|iOS)?\/([\d.]+)/i.exec(ua))) return `Edge${major(m[1])}`
	if ((m = /(?:OPR|Opera)\/([\d.]+)/i.exec(ua))) return `Opera${major(m[1])}`
	if ((m = /SamsungBrowser\/([\d.]+)/i.exec(ua))) return `Samsung Internet${major(m[1])}`
	if ((m = /(?:Firefox|FxiOS)\/([\d.]+)/i.exec(ua))) return `Firefox${major(m[1])}`
	if ((m = /CriOS\/([\d.]+)/i.exec(ua))) return `Chrome${major(m[1])}`
	if ((m = /Chrome\/([\d.]+)/i.exec(ua))) return `Chrome${major(m[1])}`
	if ((m = /Version\/([\d.]+).*Safari/i.exec(ua))) return `Safari${major(m[1])}`
	if (/Safari/i.test(ua)) return "Safari"
	return null
}

/**
 * Coarse device / browser / OS for the verification trail, from the User-Agent alone.
 * Deliberately small (no dependency): it labels a row for a human reader, it is not
 * used for any decision. Client hints are ignored; unknown agents stay `unknown`.
 */
export function summarizeUserAgent(userAgent: string | null | undefined): UserAgentSummary {
	const ua = userAgent?.trim() ?? ""
	if (!ua) return { deviceType: "unknown", browser: null, os: null }
	if (/bot|crawler|spider|slurp|curl|wget|python-requests|httpclient|headless/i.test(ua)) {
		return { deviceType: "bot", browser: null, os: detectOs(ua) }
	}
	const deviceType: UserAgentSummary["deviceType"] = /iPad|Tablet|Android(?!.*Mobile)/i.test(ua)
		? "tablet"
		: /Mobi|iPhone|iPod|Android/i.test(ua)
			? "mobile"
			: /Windows|Macintosh|X11|CrOS|Linux/i.test(ua)
				? "desktop"
				: "unknown"
	return { deviceType, browser: detectBrowser(ua), os: detectOs(ua) }
}
