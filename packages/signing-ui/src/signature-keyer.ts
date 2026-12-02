/**
 * Pure signature keyer: no DOM, no canvas, bytes in and bytes out, so it can be
 * unit-tested on generated pixel arrays and run outside a browser.
 *
 * A phone photo of a signature is not "ink on a flat colour". Light falls off
 * across the page, the paper has grain, and a desk or shadow often fills a
 * corner. A single background colour sampled from the edges (what the ENB
 * normalizer does) is wrong almost everywhere on such a photo. Instead:
 *
 * 1. Estimate the paper brightness locally: a grey closing (max then min) on a
 *    small copy erases thin ink, then a blur smooths it; it is sampled back up
 *    bilinearly.
 * 2. Divide by it, so darkness D = how much darker a pixel is than the paper
 *    right around it (0 = paper, 1 = black). Shadows and vignetting cancel out.
 * 3. Threshold D with hysteresis relative to the measured paper grain (MAD), on
 *    a copy of at most ~1000px.
 * 4. Drop connected components that are specks, faint ruled lines, bands along
 *    the border, or solid blobs.
 * 5. Alpha comes from D relative to the ink's own darkness, inside the kept
 *    mask, so thin and faint strokes stay soft rather than binarized; the RGB of
 *    every pixel is one flat ink colour, so scaling never leaves a halo.
 */

export type PixelImage = {
	data: Uint8ClampedArray
	width: number
	height: number
}

export type Rgb = readonly [number, number, number]

/** Ink colour choice: Auto picks near-black or dark blue from the pen. */
export type InkMode = "auto" | "black" | "blue"

export const DEFAULT_REMOVAL_STRENGTH = 50
export const MIN_REMOVAL_STRENGTH = 0
export const MAX_REMOVAL_STRENGTH = 100

/** Longest edge of the grid the mask and components are computed on. */
export const MASK_MAX_EDGE = 1000
/** Longest edge of the grid the paper brightness is estimated on. */
export const BACKGROUND_MAX_EDGE = 160

export const BLACK_INK: Rgb = [17, 17, 17]
export const BLUE_INK: Rgb = [24, 48, 140]

/** Paper darker than this is treated as this bright, so desk/shadow noise is not amplified. */
const BACKGROUND_FLOOR = 64
const MIN_STRONG_INK_PIXELS = 16
const MIN_CROP_PADDING = 8

type Grid = { data: Float32Array; width: number; height: number }

export type SignatureAnalysis =
	| { kind: "transparent"; source: PixelImage }
	| {
			kind: "opaque"
			source: PixelImage
			/** Paper brightness on a small grid, sampled bilinearly. */
			background: Grid
			/** Darkness averaged onto the mask grid. */
			mask: Grid
			/** Source pixels per mask cell along each axis. */
			maskScale: number
			/** Median and robust spread of mask darkness: the paper grain. */
			median: number
			sigma: number
	  }

export type KeyedSignature = {
	/** Cropped RGBA: RGB is the ink colour everywhere, alpha carries the strokes. */
	image: PixelImage
	inkColor: Rgb
	/** Crop rectangle in source pixels. */
	bounds: { x: number; y: number; width: number; height: number }
}

function lerp(a: number, b: number, t: number): number {
	return a + (b - a) * t
}

function clamp01(value: number): number {
	return value < 0 ? 0 : value > 1 ? 1 : value
}

export function luminance(r: number, g: number, b: number): number {
	return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

/** Grey value of a pixel composited over white. */
function grayAt(data: Uint8ClampedArray, index: number): number {
	const a = data[index + 3]! / 255
	const lum = luminance(data[index]!, data[index + 1]!, data[index + 2]!)
	return lum * a + 255 * (1 - a)
}

/**
 * True when the PNG already carries a real transparent background (a drawn or
 * pre-cut signature), so keying would only damage it. A photo with a few
 * transparent corners does not count.
 */
export function isTransparentSignatureSource(image: PixelImage): boolean {
	const total = image.width * image.height
	if (total === 0) return false
	let clear = 0
	let solid = 0
	for (let i = 3; i < image.data.length; i += 4) {
		const a = image.data[i]!
		if (a < 16) clear++
		else if (a >= 200) solid++
	}
	return clear >= total * 0.2 && solid >= Math.max(1, total * 0.0005)
}

function gridSize(
	width: number,
	height: number,
	maxEdge: number
): { width: number; height: number } {
	const longest = Math.max(width, height)
	if (longest <= maxEdge) return { width, height }
	const scale = maxEdge / longest
	return {
		width: Math.max(1, Math.round(width * scale)),
		height: Math.max(1, Math.round(height * scale)),
	}
}

/** Area-average a full-resolution value field onto a smaller grid. */
function areaDownsample(
	values: Float32Array,
	width: number,
	height: number,
	outWidth: number,
	outHeight: number
): Float32Array {
	const sum = new Float32Array(outWidth * outHeight)
	const count = new Float32Array(outWidth * outHeight)
	for (let y = 0; y < height; y++) {
		const gy = Math.min(outHeight - 1, Math.floor((y * outHeight) / height))
		for (let x = 0; x < width; x++) {
			const gx = Math.min(outWidth - 1, Math.floor((x * outWidth) / width))
			const cell = gy * outWidth + gx
			sum[cell]! += values[y * width + x]!
			count[cell]! += 1
		}
	}
	for (let i = 0; i < sum.length; i++) sum[i] = count[i]! > 0 ? sum[i]! / count[i]! : 0
	return sum
}

type Reducer = (a: number, b: number) => number

/** Separable square filter (max, min) with the given radius. */
function rankFilter(grid: Grid, radius: number, reduce: Reducer, seed: number): Grid {
	const { width, height } = grid
	const tmp = new Float32Array(width * height)
	const out = new Float32Array(width * height)
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			let acc = seed
			const x0 = Math.max(0, x - radius)
			const x1 = Math.min(width - 1, x + radius)
			for (let k = x0; k <= x1; k++) acc = reduce(acc, grid.data[y * width + k]!)
			tmp[y * width + x] = acc
		}
	}
	for (let y = 0; y < height; y++) {
		const y0 = Math.max(0, y - radius)
		const y1 = Math.min(height - 1, y + radius)
		for (let x = 0; x < width; x++) {
			let acc = seed
			for (let k = y0; k <= y1; k++) acc = reduce(acc, tmp[k * width + x]!)
			out[y * width + x] = acc
		}
	}
	return { data: out, width, height }
}

function boxBlur(grid: Grid, radius: number): Grid {
	const { width, height } = grid
	const tmp = new Float32Array(width * height)
	const out = new Float32Array(width * height)
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			let sum = 0
			let n = 0
			for (let k = Math.max(0, x - radius); k <= Math.min(width - 1, x + radius); k++) {
				sum += grid.data[y * width + k]!
				n++
			}
			tmp[y * width + x] = sum / n
		}
	}
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			let sum = 0
			let n = 0
			for (let k = Math.max(0, y - radius); k <= Math.min(height - 1, y + radius); k++) {
				sum += tmp[k * width + x]!
				n++
			}
			out[y * width + x] = sum / n
		}
	}
	return { data: out, width, height }
}

/**
 * Local paper brightness on a small grid: closing removes ink narrower than
 * the kernel, blurring smooths lighting steps.
 */
export function estimateBackground(gray: Float32Array, width: number, height: number): Grid {
	const size = gridSize(width, height, BACKGROUND_MAX_EDGE)
	const small: Grid = {
		data: areaDownsample(gray, width, height, size.width, size.height),
		width: size.width,
		height: size.height,
	}
	const radius = Math.max(2, Math.round(Math.max(size.width, size.height) * 0.03))
	const dilated = rankFilter(small, radius, Math.max, -Infinity)
	const closed = rankFilter(dilated, radius, Math.min, Infinity)
	return boxBlur(boxBlur(closed, radius), radius)
}

/** Bilinear sample of a background grid at a full-resolution pixel. */
function sampleGrid(grid: Grid, x: number, y: number, width: number, height: number): number {
	const gx = Math.min(grid.width - 1, Math.max(0, ((x + 0.5) * grid.width) / width - 0.5))
	const gy = Math.min(grid.height - 1, Math.max(0, ((y + 0.5) * grid.height) / height - 0.5))
	const x0 = Math.floor(gx)
	const y0 = Math.floor(gy)
	const x1 = Math.min(grid.width - 1, x0 + 1)
	const y1 = Math.min(grid.height - 1, y0 + 1)
	const fx = gx - x0
	const fy = gy - y0
	const a = grid.data[y0 * grid.width + x0]!
	const b = grid.data[y0 * grid.width + x1]!
	const c = grid.data[y1 * grid.width + x0]!
	const d = grid.data[y1 * grid.width + x1]!
	return (a * (1 - fx) + b * fx) * (1 - fy) + (c * (1 - fx) + d * fx) * fy
}

/** Darkness relative to the local paper: 0 is paper, 1 is black. */
function darknessAt(gray: number, background: number): number {
	return clamp01((background - gray) / Math.max(background, BACKGROUND_FLOOR))
}

const HISTOGRAM_BINS = 1024

function histogramQuantile(
	values: Float32Array,
	quantile: number,
	filter?: (index: number) => boolean
): number {
	const bins = new Uint32Array(HISTOGRAM_BINS)
	let total = 0
	for (let i = 0; i < values.length; i++) {
		if (filter && !filter(i)) continue
		bins[Math.min(HISTOGRAM_BINS - 1, Math.floor(clamp01(values[i]!) * HISTOGRAM_BINS))]!++
		total++
	}
	if (total === 0) return 0
	const target = total * quantile
	let seen = 0
	for (let b = 0; b < HISTOGRAM_BINS; b++) {
		seen += bins[b]!
		if (seen >= target) return (b + 0.5) / HISTOGRAM_BINS
	}
	return 1
}

/** Median and MAD-based sigma of the paper darkness (ink is a small minority). */
export function noiseFloor(values: Float32Array): { median: number; sigma: number } {
	const median = histogramQuantile(values, 0.5)
	const deviations = new Float32Array(values.length)
	for (let i = 0; i < values.length; i++) deviations[i] = Math.abs(values[i]! - median)
	const mad = histogramQuantile(deviations, 0.5)
	return { median, sigma: Math.max(0.004, 1.4826 * mad) }
}

/**
 * Everything that does not depend on the slider or the ink colour, computed
 * once per upload so moving the slider only redoes the mask.
 */
export function analyzeSignaturePixels(source: PixelImage): SignatureAnalysis {
	if (isTransparentSignatureSource(source)) return { kind: "transparent", source }

	const { width, height, data } = source
	const gray = new Float32Array(width * height)
	for (let p = 0, i = 0; p < gray.length; p++, i += 4) gray[p] = grayAt(data, i)
	const background = estimateBackground(gray, width, height)

	const darkness = new Float32Array(width * height)
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const p = y * width + x
			darkness[p] = darknessAt(gray[p]!, sampleGrid(background, x, y, width, height))
		}
	}

	const maskScale = Math.max(1, Math.ceil(Math.max(width, height) / MASK_MAX_EDGE))
	const maskWidth = Math.ceil(width / maskScale)
	const maskHeight = Math.ceil(height / maskScale)
	const maskData = new Float32Array(maskWidth * maskHeight)
	const counts = new Float32Array(maskWidth * maskHeight)
	for (let y = 0; y < height; y++) {
		const my = Math.floor(y / maskScale)
		for (let x = 0; x < width; x++) {
			const cell = my * maskWidth + Math.floor(x / maskScale)
			maskData[cell]! += darkness[y * width + x]!
			counts[cell]! += 1
		}
	}
	for (let i = 0; i < maskData.length; i++) maskData[i] = maskData[i]! / Math.max(1, counts[i]!)

	const { median, sigma } = noiseFloor(maskData)
	return {
		kind: "opaque",
		source,
		background,
		mask: { data: maskData, width: maskWidth, height: maskHeight },
		maskScale,
		median,
		sigma,
	}
}

type Component = {
	area: number
	minX: number
	minY: number
	maxX: number
	maxY: number
	maxD: number
	seeds: number
	/** Cells lying on the image border. */
	border: number
	keep: boolean
}

function find(parent: Int32Array, i: number): number {
	let root = i
	while (parent[root]! !== root) root = parent[root]!
	while (parent[i]! !== root) {
		const next = parent[i]!
		parent[i] = root
		i = next
	}
	return root
}

function union(parent: Int32Array, a: number, b: number): void {
	const ra = find(parent, a)
	const rb = find(parent, b)
	if (ra !== rb) parent[Math.max(ra, rb)] = Math.min(ra, rb)
}

export type MaskThresholds = { lo: number; hi: number; strength: number }

/** Hysteresis thresholds from the paper grain; higher strength removes more. */
export function maskThresholds(median: number, sigma: number, strength: number): MaskThresholds {
	const t = clamp01(
		(strength - MIN_REMOVAL_STRENGTH) / (MAX_REMOVAL_STRENGTH - MIN_REMOVAL_STRENGTH)
	)
	const hi = Math.min(0.6, median + Math.max(lerp(3.5, 9, t) * sigma, lerp(0.05, 0.12, t)))
	const lo = Math.min(hi * 0.8, median + Math.max(lerp(1.8, 4.5, t) * sigma, lerp(0.025, 0.06, t)))
	return { lo, hi, strength: t }
}

type KeptMask = {
	/** Cells of kept components above the per-pixel floor; the crop comes from these. */
	strong: Uint8Array
	/** Kept component cells grown by one cell, the region alpha may be non-zero in. */
	region: Uint8Array
	alphaFloor: number
	reference: number
	strongCount: number
}

/** Hysteresis + connected-component filtering on the mask grid. */
export function buildInkMask(mask: Grid, thresholds: MaskThresholds): KeptMask | null {
	const { width, height, data } = mask
	const n = width * height
	const { lo, hi, strength: t } = thresholds
	const parent = new Int32Array(n).fill(-1)

	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const p = y * width + x
			if (data[p]! <= lo) continue
			parent[p] = p
			if (x > 0 && parent[p - 1]! >= 0) union(parent, p, p - 1)
			if (y > 0) {
				const up = p - width
				if (parent[up]! >= 0) union(parent, p, up)
				if (x > 0 && parent[up - 1]! >= 0) union(parent, p, up - 1)
				if (x < width - 1 && parent[up + 1]! >= 0) union(parent, p, up + 1)
			}
		}
	}

	const components = new Map<number, Component>()
	for (let p = 0; p < n; p++) {
		if (parent[p]! < 0) continue
		const root = find(parent, p)
		const x = p % width
		const y = (p - x) / width
		const d = data[p]!
		let c = components.get(root)
		if (!c) {
			c = { area: 0, minX: x, minY: y, maxX: x, maxY: y, maxD: 0, seeds: 0, border: 0, keep: true }
			components.set(root, c)
		}
		c.area++
		if (x < c.minX) c.minX = x
		if (y < c.minY) c.minY = y
		if (x > c.maxX) c.maxX = x
		if (y > c.maxY) c.maxY = y
		if (d > c.maxD) c.maxD = d
		if (d > hi) c.seeds++
		if (x === 0 || y === 0 || x === width - 1 || y === height - 1) c.border++
	}

	const minArea = Math.max(3, Math.round(n * lerp(0.000006, 0.00004, t)))
	for (const c of components.values()) {
		if (c.seeds === 0 || c.area < minArea) c.keep = false
	}

	const survivor = (p: number) => {
		if (parent[p]! < 0 || data[p]! <= hi) return false
		return components.get(find(parent, p))?.keep === true
	}
	const reference = Math.max(hi + 0.05, histogramQuantile(data, 0.9, survivor))

	// A solid blob (shadow patch, desk, thumb) is thick both ways. A straight pen stroke
	// also fills its bounding box, so fill alone cannot tell them apart: without a
	// thickness test any axis-aligned stroke longer than 0.5% of the image area / its
	// width was dropped as a "blob".
	const blobMinSide = Math.max(4, Math.round(Math.max(width, height) * 0.025))
	const faintRatio = lerp(0.35, 0.55, t)
	for (const c of components.values()) {
		if (!c.keep) continue
		const boxW = c.maxX - c.minX + 1
		const boxH = c.maxY - c.minY + 1
		const fill = c.area / (boxW * boxH)
		if (c.maxD < faintRatio * reference) c.keep = false
		else if (c.area >= n * 0.005 && fill >= 0.5 && Math.min(boxW, boxH) >= blobMinSide)
			c.keep = false
	}

	const touches = (c: Component) =>
		c.minX === 0 || c.minY === 0 || c.maxX === width - 1 || c.maxY === height - 1
	const core = [...components.values()].filter(c => c.keep && !touches(c))
	const coreArea = core.reduce((sum, c) => sum + c.area, 0)
	if (core.length > 0 && coreArea >= minArea * 2) {
		const margin = Math.round(Math.max(width, height) * 0.05)
		// A pen stroke leaving the frame touches the border for about its width;
		// a shadow or desk edge runs along it.
		const contactLimit = Math.max(8, Math.round(Math.max(width, height) * 0.015))
		const box = {
			minX: Math.min(...core.map(c => c.minX)) - margin,
			minY: Math.min(...core.map(c => c.minY)) - margin,
			maxX: Math.max(...core.map(c => c.maxX)) + margin,
			maxY: Math.max(...core.map(c => c.maxY)) + margin,
		}
		for (const c of components.values()) {
			if (!c.keep || !touches(c)) continue
			const boxW = c.maxX - c.minX + 1
			const boxH = c.maxY - c.minY + 1
			const fill = c.area / (boxW * boxH)
			const spans =
				(c.minX === 0 && c.maxX === width - 1) || (c.minY === 0 && c.maxY === height - 1)
			const band = spans || c.border >= contactLimit || fill >= 0.45 || c.area >= n * 0.03
			const nearCore =
				c.maxX >= box.minX && c.minX <= box.maxX && c.maxY >= box.minY && c.minY <= box.maxY
			if (band || !nearCore) c.keep = false
		}
	}

	const alphaFloor = Math.max(lo, 0.8 * faintRatio * reference)
	const strong = new Uint8Array(n)
	const kept = new Uint8Array(n)
	let strongCount = 0
	for (let p = 0; p < n; p++) {
		if (parent[p]! < 0) continue
		if (!components.get(find(parent, p))?.keep) continue
		kept[p] = 1
		if (data[p]! > alphaFloor) {
			strong[p] = 1
			strongCount++
		}
	}
	if (strongCount === 0) return null

	const region = new Uint8Array(n)
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			if (!kept[y * width + x]) continue
			for (let dy = -1; dy <= 1; dy++) {
				const yy = y + dy
				if (yy < 0 || yy >= height) continue
				for (let dx = -1; dx <= 1; dx++) {
					const xx = x + dx
					if (xx >= 0 && xx < width) region[yy * width + xx] = 1
				}
			}
		}
	}
	return { strong, region, alphaFloor, reference, strongCount }
}

/** Flat ink colour from the measured (white-balanced) pen colour. */
export function resolveInkColor(mode: InkMode, measured: Rgb | null): Rgb {
	if (mode === "black") return BLACK_INK
	if (mode === "blue") return BLUE_INK
	if (!measured) return BLACK_INK
	const [r, g, b] = measured
	const chroma = Math.max(r, g, b) - Math.min(r, g, b)
	if (chroma < 28) return BLACK_INK
	if (b >= r + 16 && b >= g + 6) return BLUE_INK
	const lum = luminance(r, g, b)
	const factor = lum > 60 ? 60 / lum : 1
	return [Math.round(r * factor), Math.round(g * factor), Math.round(b * factor)]
}

function cropRect(
	minX: number,
	minY: number,
	maxX: number,
	maxY: number,
	width: number,
	height: number
): { x: number; y: number; width: number; height: number } {
	const pad = Math.max(
		MIN_CROP_PADDING,
		Math.round(0.04 * Math.max(maxX - minX + 1, maxY - minY + 1))
	)
	const x = Math.max(0, minX - pad)
	const y = Math.max(0, minY - pad)
	const right = Math.min(width - 1, maxX + pad)
	const bottom = Math.min(height - 1, maxY + pad)
	return { x, y, width: right - x + 1, height: bottom - y + 1 }
}

function fillInk(alpha: Uint8ClampedArray, ink: Rgb, width: number, height: number): PixelImage {
	const out = new Uint8ClampedArray(width * height * 4)
	for (let p = 0, i = 0; p < alpha.length; p++, i += 4) {
		out[i] = ink[0]
		out[i + 1] = ink[1]
		out[i + 2] = ink[2]
		out[i + 3] = alpha[p]!
	}
	return { data: out, width, height }
}

function renderTransparent(source: PixelImage, mode: InkMode): KeyedSignature | null {
	const { width, height, data } = source
	let minX = width
	let minY = height
	let maxX = -1
	let maxY = -1
	let r = 0
	let g = 0
	let b = 0
	let weight = 0
	for (let y = 0; y < height; y++) {
		for (let x = 0; x < width; x++) {
			const i = (y * width + x) * 4
			const a = data[i + 3]!
			if (a < 16) continue
			if (x < minX) minX = x
			if (y < minY) minY = y
			if (x > maxX) maxX = x
			if (y > maxY) maxY = y
			if (a >= 200) {
				r += data[i]!
				g += data[i + 1]!
				b += data[i + 2]!
				weight++
			}
		}
	}
	if (maxX < 0 || weight < MIN_STRONG_INK_PIXELS) return null
	const ink = resolveInkColor(mode, [r / weight, g / weight, b / weight])
	const bounds = cropRect(minX, minY, maxX, maxY, width, height)
	const alpha = new Uint8ClampedArray(bounds.width * bounds.height)
	for (let y = 0; y < bounds.height; y++) {
		for (let x = 0; x < bounds.width; x++) {
			alpha[y * bounds.width + x] = data[((bounds.y + y) * width + bounds.x + x) * 4 + 3]!
		}
	}
	return { image: fillInk(alpha, ink, bounds.width, bounds.height), inkColor: ink, bounds }
}

/**
 * Key a signature at a removal strength (0-100, higher removes more) with an
 * ink colour. Null when no ink survives.
 */
export function renderSignatureInk(
	analysis: SignatureAnalysis,
	strength: number = DEFAULT_REMOVAL_STRENGTH,
	mode: InkMode = "auto"
): KeyedSignature | null {
	if (analysis.kind === "transparent") return renderTransparent(analysis.source, mode)

	const { source, background, mask, maskScale } = analysis
	const kept = buildInkMask(mask, maskThresholds(analysis.median, analysis.sigma, strength))
	if (!kept) return null

	let minX = mask.width
	let minY = mask.height
	let maxX = -1
	let maxY = -1
	for (let y = 0; y < mask.height; y++) {
		for (let x = 0; x < mask.width; x++) {
			if (!kept.strong[y * mask.width + x]) continue
			if (x < minX) minX = x
			if (y < minY) minY = y
			if (x > maxX) maxX = x
			if (y > maxY) maxY = y
		}
	}
	const { width, height, data } = source
	const bounds = cropRect(
		minX * maskScale,
		minY * maskScale,
		Math.min(width - 1, (maxX + 1) * maskScale - 1),
		Math.min(height - 1, (maxY + 1) * maskScale - 1),
		width,
		height
	)

	const alpha = new Uint8ClampedArray(bounds.width * bounds.height)
	const span = Math.max(0.05, kept.reference - kept.alphaFloor)
	let r = 0
	let g = 0
	let b = 0
	let weight = 0
	let solid = 0
	for (let y = 0; y < bounds.height; y++) {
		const sy = bounds.y + y
		const my = Math.floor(sy / maskScale)
		for (let x = 0; x < bounds.width; x++) {
			const sx = bounds.x + x
			if (!kept.region[my * mask.width + Math.floor(sx / maskScale)]) continue
			const i = (sy * width + sx) * 4
			const paper = sampleGrid(background, sx, sy, width, height)
			const d = darknessAt(grayAt(data, i), paper)
			if (d <= kept.alphaFloor) continue
			const a = Math.pow(clamp01((d - kept.alphaFloor) / span), 0.8)
			alpha[y * bounds.width + x] = Math.round(a * 255)
			if (a >= 0.75) {
				// White-balance against the local paper so a warm photo does not tint the pen.
				const gain = 255 / Math.max(paper, BACKGROUND_FLOOR)
				r += Math.min(255, data[i]! * gain)
				g += Math.min(255, data[i + 1]! * gain)
				b += Math.min(255, data[i + 2]! * gain)
				weight++
			}
			if (a >= 0.5) solid++
		}
	}
	if (solid < MIN_STRONG_INK_PIXELS) return null

	const ink = resolveInkColor(mode, weight > 0 ? [r / weight, g / weight, b / weight] : null)
	return { image: fillInk(alpha, ink, bounds.width, bounds.height), inkColor: ink, bounds }
}
