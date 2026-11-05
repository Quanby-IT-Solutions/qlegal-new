export type PdfPageSizeSummary = {
	label: string
	dimensions: string
	pageCount: number
}

type PdfPageDimension = {
	widthInches: number
	heightInches: number
}

const INCHES_PER_POINT = 1 / 72
const STANDARD_PAGE_SIZES = [
	{ label: "Letter", widthInches: 8.5, heightInches: 11 },
	{ label: "Legal", widthInches: 8.5, heightInches: 14 },
	{ label: "A4", widthInches: 210 / 25.4, heightInches: 297 / 25.4 },
] as const

function sameDimension(left: PdfPageDimension, right: PdfPageDimension): boolean {
	const direct =
		Math.abs(left.widthInches - right.widthInches) < 0.05 &&
		Math.abs(left.heightInches - right.heightInches) < 0.05
	const rotated =
		Math.abs(left.widthInches - right.heightInches) < 0.05 &&
		Math.abs(left.heightInches - right.widthInches) < 0.05
	return direct || rotated
}

function standardLabel(size: PdfPageDimension): string | null {
	return (
		STANDARD_PAGE_SIZES.find(standard =>
			sameDimension(size, {
				widthInches: standard.widthInches,
				heightInches: standard.heightInches,
			})
		)?.label ?? null
	)
}

function formatDimensions(size: PdfPageDimension): string {
	return `${size.widthInches.toFixed(2)} × ${size.heightInches.toFixed(2)} in`
}

/** Reads the PDF page boxes and summarizes the document's paper size. */
export async function inspectPdfPageSize(blob: Blob): Promise<PdfPageSizeSummary | null> {
	try {
		const { PDFDocument } = await import("pdf-lib")
		const document = await PDFDocument.load(await blob.arrayBuffer())
		const sizes = document.getPages().map(page => {
			const size = page.getSize()
			return {
				widthInches: size.width * INCHES_PER_POINT,
				heightInches: size.height * INCHES_PER_POINT,
			}
		})
		if (sizes.length === 0) return null

		const first = sizes[0]
		if (!first) return null
		if (!sizes.every(size => sameDimension(size, first))) {
			return {
				label: "Mixed page sizes",
				dimensions: "See individual pages",
				pageCount: sizes.length,
			}
		}

		return {
			label: standardLabel(first) ?? "Custom",
			dimensions: formatDimensions(first),
			pageCount: sizes.length,
		}
	} catch {
		// A malformed, encrypted, or non-PDF upload should not block document review.
		return null
	}
}
