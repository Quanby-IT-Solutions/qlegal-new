/**
 * Meet-like equal gallery: pick columns/rows so tiles stay near 16:9 and fill the stage.
 * Prefer more columns over pancake 2-col stacks when many people join.
 */

export const REN_GALLERY_TARGET_ASPECT = 16 / 9
export const REN_GALLERY_DEFAULT_GAP = 8
export const REN_GALLERY_MAX_COLUMNS = 5

export type RenGalleryGeometry = {
	columns: number
	rows: number
	/** Pixel size of each tile when fitting the chosen grid in the stage. */
	tileWidth: number
	tileHeight: number
}

function clamp(value: number, min: number, max: number): number {
	return Math.min(max, Math.max(min, value))
}

/** Heuristic column count before measuring (Meet-ish breakpoints). */
export function preferredGalleryColumns(count: number, maxColumns = REN_GALLERY_MAX_COLUMNS): number {
	if (count <= 0) return 1
	if (count === 1) return 1
	if (count === 2) return 2
	if (count <= 4) return 2
	if (count <= 9) return 3
	if (count <= 16) return 4
	return clamp(Math.ceil(Math.sqrt(count)), 1, maxColumns)
}

/**
 * Choose columns/rows that maximize tile area while keeping tiles near the target aspect
 * and fitting inside the measured stage.
 */
export function computeRenGalleryGeometry(args: {
	count: number
	width: number
	height: number
	gap?: number
	targetAspect?: number
	maxColumns?: number
}): RenGalleryGeometry {
	const count = Math.max(0, Math.floor(args.count))
	const gap = args.gap ?? REN_GALLERY_DEFAULT_GAP
	const targetAspect = args.targetAspect ?? REN_GALLERY_TARGET_ASPECT
	const maxColumns = args.maxColumns ?? REN_GALLERY_MAX_COLUMNS
	const width = Math.max(0, args.width)
	const height = Math.max(0, args.height)

	if (count === 0 || width <= 0 || height <= 0) {
		return { columns: 1, rows: 1, tileWidth: width, tileHeight: height }
	}

	const preferred = preferredGalleryColumns(count, maxColumns)
	const minCols = 1
	const maxCols = clamp(Math.min(maxColumns, count), minCols, maxColumns)
	const candidates = new Set<number>()
	for (let cols = minCols; cols <= maxCols; cols++) candidates.add(cols)
	candidates.add(preferred)

	let best: RenGalleryGeometry | null = null
	let bestScore = -1

	for (const columns of candidates) {
		const rows = Math.ceil(count / columns)
		const tileWidth = (width - gap * (columns - 1)) / columns
		if (tileWidth <= 0) continue
		const heightFromAspect = tileWidth / targetAspect
		const heightBudget = (height - gap * (rows - 1)) / rows
		if (heightBudget <= 0) continue

		// Fit tile into the cell without exceeding either budget; keep near 16:9.
		const tileHeight = Math.min(heightFromAspect, heightBudget)
		const fittedWidth = Math.min(tileWidth, tileHeight * targetAspect)
		const fittedHeight = fittedWidth / targetAspect
		if (fittedWidth <= 0 || fittedHeight <= 0) continue

		const area = fittedWidth * fittedHeight
		const aspectError = Math.abs(fittedWidth / fittedHeight - targetAspect)
		// Prefer larger tiles; lightly penalize aspect drift and sparse last rows.
		const fillPenalty = (columns * rows - count) * 0.02
		const score = area - aspectError * 40 - fillPenalty * area

		if (score > bestScore) {
			bestScore = score
			best = {
				columns,
				rows,
				tileWidth: fittedWidth,
				tileHeight: fittedHeight,
			}
		}
	}

	if (best) return best

	const columns = preferredGalleryColumns(count, maxColumns)
	const rows = Math.ceil(count / columns)
	return {
		columns,
		rows,
		tileWidth: width / columns,
		tileHeight: height / rows,
	}
}
