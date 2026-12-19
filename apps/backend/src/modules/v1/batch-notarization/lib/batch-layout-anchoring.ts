export type PageAnchorMode = "last_page" | "from_end" | "fixed_page"

export interface TemplateFieldSpec {
	role: "principal" | "witness" | "notary"
	type: "signature" | "initials" | "date" | "text"
	x: number
	y: number
	width: number
	height: number
	rotation?: 0 | 90 | 180 | 270
	label?: string | null
}

export interface PageGeometry {
	widthPt: number
	heightPt: number
}

export interface TargetDocumentPageInfo {
	fileObjectId: string
	displayName: string
	pageCount: number
	targetPage: number
	widthPt: number
	heightPt: number
}

export interface LayoutOutlierFlag {
	fileObjectId: string
	displayName: string
	pageCount: number
	targetPage: number
	widthPt: number
	heightPt: number
	reasons: string[]
}

/** 18 PDF points = 0.25 inches tolerance before flagging a page-size mismatch. */
export const LAYOUT_DIMENSION_TOLERANCE_PT = 18

/**
 * Resolves a batch anchor rule ("last_page", "from_end", or "fixed_page") against a document's
 * actual page count so variable-length PDFs in the same category land on their signature page.
 */
export function resolveTargetPage(
	pageCount: number,
	anchor: PageAnchorMode,
	pageOffset = 0
): number {
	const safeCount = Math.max(1, Math.floor(pageCount))
	const offset = Math.max(0, Math.floor(pageOffset))
	if (anchor === "last_page") {
		return safeCount
	}
	if (anchor === "from_end") {
		// offset=0 -> last page, offset=1 -> second-to-last page, etc.
		return Math.max(1, safeCount - offset)
	}
	// fixed_page: 1-based page number (offset=0 defaults to 1)
	const fixed = offset <= 0 ? 1 : offset
	return Math.min(safeCount, fixed)
}

export function describePaperSize(widthPt: number, heightPt: number): string {
	const shortSide = Math.min(widthPt, heightPt)
	const longSide = Math.max(widthPt, heightPt)
	const orient = widthPt > heightPt ? "Landscape" : "Portrait"
	const near = (a: number, b: number) => Math.abs(a - b) <= 14
	let name = `${Math.round(widthPt)}×${Math.round(heightPt)} pt`
	if (near(shortSide, 612) && near(longSide, 792)) name = "Letter"
	else if (near(shortSide, 612) && near(longSide, 1008)) name = "Legal"
	else if (near(shortSide, 612) && near(longSide, 936)) name = "Folio (8.5×13)"
	else if (near(shortSide, 595) && near(longSide, 842)) name = "A4"
	return `${name} ${orient}`
}

/**
 * Checks each target document's resolved signature page against the reference sample page
 * and flags any orientation or dimension outlier so the ENP only spot-checks flagged docs.
 */
export function detectLayoutOutliers(
	reference: PageGeometry,
	targets: TargetDocumentPageInfo[],
	tolerancePt = LAYOUT_DIMENSION_TOLERANCE_PT
): LayoutOutlierFlag[] {
	const refLandscape = reference.widthPt > reference.heightPt
	const refLabel = describePaperSize(reference.widthPt, reference.heightPt)
	const outliers: LayoutOutlierFlag[] = []

	for (const doc of targets) {
		const reasons: string[] = []
		const docLandscape = doc.widthPt > doc.heightPt
		if (docLandscape !== refLandscape) {
			reasons.push(
				`Orientation differs (${docLandscape ? "Landscape" : "Portrait"} vs ${refLandscape ? "Landscape" : "Portrait"})`
			)
		}
		const dw = Math.abs(doc.widthPt - reference.widthPt)
		const dh = Math.abs(doc.heightPt - reference.heightPt)
		if (dw > tolerancePt || dh > tolerancePt) {
			reasons.push(
				`Page size differs (${describePaperSize(doc.widthPt, doc.heightPt)} vs ${refLabel})`
			)
		}
		if (reasons.length > 0) {
			outliers.push({
				fileObjectId: doc.fileObjectId,
				displayName: doc.displayName,
				pageCount: doc.pageCount,
				targetPage: doc.targetPage,
				widthPt: doc.widthPt,
				heightPt: doc.heightPt,
				reasons,
			})
		}
	}
	return outliers
}

/**
 * Projects template fields onto a target page, clamping coordinates safely within page bounds
 * so even an outlier page never fails placement validation.
 */
export function projectFieldsForPage(
	fields: TemplateFieldSpec[],
	targetPage: number,
	page: PageGeometry
): (TemplateFieldSpec & { page: number })[] {
	const margin = 8
	return fields.map(f => {
		const width = Math.max(12, Math.min(f.width, Math.max(12, page.widthPt - margin * 2)))
		const height = Math.max(12, Math.min(f.height, Math.max(12, page.heightPt - margin * 2)))
		const maxX = Math.max(0, page.widthPt - width)
		const maxY = Math.max(0, page.heightPt - height)
		const x = Math.max(0, Math.min(f.x, maxX))
		const y = Math.max(0, Math.min(f.y, maxY))
		return {
			...f,
			page: targetPage,
			x: Math.round(x * 100) / 100,
			y: Math.round(y * 100) / 100,
			width: Math.round(width * 100) / 100,
			height: Math.round(height * 100) / 100,
		}
	})
}
