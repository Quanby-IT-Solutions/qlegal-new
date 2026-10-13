/**
 * Two colour operations, for the places a CSS variable cannot reach.
 *
 * Charts take colour strings in JavaScript, so a brand's kit has to be mixed in JS rather
 * than with `color-mix()`. Deliberately small: everything else belongs in the stylesheet,
 * where the theme tokens already live.
 */

function channels(hex: string): [number, number, number] {
	const value = hex.replace("#", "")
	const full =
		value.length === 3
			? value
					.split("")
					.map(c => c + c)
					.join("")
			: value
	return [
		Number.parseInt(full.slice(0, 2), 16),
		Number.parseInt(full.slice(2, 4), 16),
		Number.parseInt(full.slice(4, 6), 16),
	]
}

/** The same colour at a given opacity. */
export function alpha(hex: string, opacity: number): string {
	const [r, g, b] = channels(hex)
	return `rgba(${r}, ${g}, ${b}, ${opacity})`
}

/** `amount` of `toward` blended into `hex` — 0 keeps it, 1 replaces it. */
export function mix(hex: string, toward: string, amount: number): string {
	const from = channels(hex)
	const to = channels(toward)
	const blend = from.map((channel, index) =>
		Math.round(channel + (to[index]! - channel) * amount)
	)
	return `#${blend.map(channel => channel.toString(16).padStart(2, "0")).join("")}`
}
