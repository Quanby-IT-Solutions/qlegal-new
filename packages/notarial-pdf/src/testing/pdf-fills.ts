/**
 * Fill geometry read back out of a decoded content stream.
 *
 * The QR drawer paints every dark module as a subpath of ONE filled path, so a
 * reader that takes the bounding box of a whole fill sees a single square
 * instead of the modules. These helpers report one box per subpath.
 */

export type FillBox = { x: number; y: number; width: number; height: number }

const PATH_POINT = /^([-\d.]+) ([-\d.]+) (m|l)$/gm

/**
 * One bounding box per subpath of a `q ... Q` block body, in the block's own
 * coordinates. A subpath starts at each `m`. Subpaths with fewer than two
 * points are dropped.
 */
export function subpathBoxes(body: string): FillBox[] {
	const boxes: FillBox[] = []
	let points: Array<[number, number]> = []
	const flush = () => {
		if (points.length >= 2) {
			const xs = points.map(point => point[0])
			const ys = points.map(point => point[1])
			boxes.push({
				x: Math.min(...xs),
				y: Math.min(...ys),
				width: Math.max(...xs) - Math.min(...xs),
				height: Math.max(...ys) - Math.min(...ys),
			})
		}
		points = []
	}
	for (const match of body.matchAll(PATH_POINT)) {
		if (match[3] === "m") flush()
		points.push([Number(match[1]), Number(match[2])])
	}
	flush()
	return boxes
}

export type FilledSubpath = FillBox & {
	/** True when the fill colour is dark (a QR module, not a white backing). */
	dark: boolean
}

type Matrix = [number, number, number, number, number, number]

const IDENTITY: Matrix = [1, 0, 0, 1, 0, 0]

function multiply(current: Matrix, operand: Matrix): Matrix {
	const [a, b, c, d, e, f] = current
	const [A, B, C, D, E, F] = operand
	return [
		a * A + c * B,
		b * A + d * B,
		a * C + c * D,
		b * C + d * D,
		a * E + c * F + e,
		b * E + d * F + f,
	]
}

/**
 * Every filled subpath of a decoded content stream, in user space, with the
 * colour it was filled in. Follows `q`, `Q`, `cm`, `m`, `l`, `h`, `re`, `rg`
 * and `g`; curves are not drawn by anything this reads.
 */
export function filledSubpaths(content: string): FilledSubpath[] {
	const tokens = content.match(/[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)|[A-Za-z*]+/g) ?? []
	const out: FilledSubpath[] = []
	const stack: Array<{ ctm: Matrix; fill: number[] }> = []
	let ctm: Matrix = IDENTITY
	let fill = [0, 0, 0]
	const nums: number[] = []
	let subpaths: Array<Array<[number, number]>> = []
	let current: Array<[number, number]> = []

	const place = (x: number, y: number): [number, number] => [
		ctm[0] * x + ctm[2] * y + ctm[4],
		ctm[1] * x + ctm[3] * y + ctm[5],
	]
	const close = () => {
		if (current.length > 0) subpaths.push(current)
		current = []
	}
	const paint = () => {
		close()
		for (const points of subpaths) {
			if (points.length < 2) continue
			const xs = points.map(point => point[0])
			const ys = points.map(point => point[1])
			out.push({
				x: Math.min(...xs),
				y: Math.min(...ys),
				width: Math.max(...xs) - Math.min(...xs),
				height: Math.max(...ys) - Math.min(...ys),
				dark: fill.every(channel => channel < 0.5),
			})
		}
		subpaths = []
	}

	for (const token of tokens) {
		if (/^[-+]?(?:\d+\.\d+|\d+\.|\.\d+|\d+)$/.test(token)) {
			nums.push(Number(token))
			continue
		}
		const last = (count: number) => nums.slice(nums.length - count)
		if (token === "q") stack.push({ ctm, fill })
		else if (token === "Q") {
			const saved = stack.pop()
			ctm = saved?.ctm ?? IDENTITY
			fill = saved?.fill ?? [0, 0, 0]
		} else if (token === "cm" && nums.length >= 6) {
			ctm = multiply(ctm, last(6) as Matrix)
		} else if (token === "rg" && nums.length >= 3) {
			fill = last(3)
		} else if (token === "g" && nums.length >= 1) {
			const [gray] = last(1)
			fill = [gray!, gray!, gray!]
		} else if (token === "m" && nums.length >= 2) {
			close()
			const [x, y] = last(2)
			current = [place(x!, y!)]
		} else if (token === "l" && nums.length >= 2) {
			const [x, y] = last(2)
			current.push(place(x!, y!))
		} else if (token === "re" && nums.length >= 4) {
			close()
			const [x, y, width, height] = last(4)
			subpaths.push([
				place(x!, y!),
				place(x! + width!, y!),
				place(x! + width!, y! + height!),
				place(x!, y! + height!),
			])
		} else if (token === "f" || token === "F" || token === "f*" || token === "B" || token === "b") {
			paint()
		} else if (token === "S" || token === "s" || token === "n") {
			// Stroked or discarded: not a fill.
			subpaths = []
			current = []
		}
		nums.length = 0
	}
	return out
}