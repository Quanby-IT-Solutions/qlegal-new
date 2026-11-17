/**
 * T-008 design §4A.3: a readable device name and a masked IP for the "Where you're signed in"
 * list. Deliberately small: browser + OS families only, never the raw user agent.
 */

const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
	[/Edg(?:e|A|iOS)?\//, "Edge"],
	[/OPR\/|Opera/, "Opera"],
	[/SamsungBrowser\//, "Samsung Internet"],
	[/Firefox\/|FxiOS\//, "Firefox"],
	[/Chrome\/|CriOS\//, "Chrome"],
	[/Safari\//, "Safari"],
]

const SYSTEMS: ReadonlyArray<readonly [RegExp, string, "desktop" | "mobile"]> = [
	[/iPhone|iPod/, "iPhone", "mobile"],
	[/iPad/, "iPad", "mobile"],
	[/Android/, "Android", "mobile"],
	[/Windows/, "Windows", "desktop"],
	[/Mac OS X|Macintosh/, "macOS", "desktop"],
	[/CrOS/, "ChromeOS", "desktop"],
	[/Linux/, "Linux", "desktop"],
]

export function describeUserAgent(userAgent: string | null | undefined): {
	device: string
	kind: "desktop" | "mobile" | "unknown"
} {
	const ua = userAgent?.trim() ?? ""
	if (!ua) return { device: "Unknown device", kind: "unknown" }
	const browser = BROWSERS.find(([re]) => re.test(ua))?.[1] ?? null
	const system = SYSTEMS.find(([re]) => re.test(ua)) ?? null
	if (!browser && !system) return { device: "Unknown device", kind: "unknown" }
	if (!browser) return { device: system![1], kind: system![2] }
	if (!system) return { device: browser, kind: "unknown" }
	return { device: `${browser} on ${system[1]}`, kind: system[2] }
}

/** IPv4 → "203.177.x.x"; IPv6 → first two groups + "::x"; otherwise "". */
export function maskIp(ip: string | null | undefined): string {
	const raw = ip?.trim() ?? ""
	if (!raw) return ""
	const v4 = raw.replace(/^::ffff:/i, "")
	const parts = v4.split(".")
	if (parts.length === 4 && parts.every(p => /^\d{1,3}$/.test(p))) {
		return `${parts[0]}.${parts[1]}.x.x`
	}
	if (raw.includes(":")) {
		const groups = raw.split(":").filter(Boolean)
		return groups.length >= 2 ? `${groups[0]}:${groups[1]}::x` : ""
	}
	return ""
}
