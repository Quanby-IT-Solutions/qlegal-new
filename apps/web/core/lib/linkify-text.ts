export type LinkifySegment =
	| { type: "text"; value: string }
	| { type: "link"; href: string; value: string }

const URL_PATTERN = /\bhttps?:\/\/[^\s<>"']+/gi
const TRAILING_PUNCTUATION = /[.,;:!?)\]}>]+$/

function trimUrlTrailingPunctuation(raw: string): { href: string; suffix: string } {
	const href = raw.replace(TRAILING_PUNCTUATION, "")
	return { href, suffix: raw.slice(href.length) }
}

export function splitLinkifiedText(text: string): LinkifySegment[] {
	if (!text) return [{ type: "text", value: text }]

	const segments: LinkifySegment[] = []
	let lastIndex = 0

	for (const match of text.matchAll(URL_PATTERN)) {
		const start = match.index ?? 0
		if (start > lastIndex) {
			segments.push({ type: "text", value: text.slice(lastIndex, start) })
		}

		const { href, suffix } = trimUrlTrailingPunctuation(match[0])
		if (href) {
			segments.push({ type: "link", href, value: href })
		}
		if (suffix) {
			segments.push({ type: "text", value: suffix })
		}

		lastIndex = start + match[0].length
	}

	if (lastIndex < text.length) {
		segments.push({ type: "text", value: text.slice(lastIndex) })
	}

	return segments.length > 0 ? segments : [{ type: "text", value: text }]
}
