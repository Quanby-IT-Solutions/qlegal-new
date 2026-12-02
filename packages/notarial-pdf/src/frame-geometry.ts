/**
 * Per-page frame geometry from the domain model, sized for A4.
 *
 * Other page sizes multiply every element and every inset — margin, logo
 * inset, and footer baseline — by {@link notarialFrameScale}. A4 stays at 1.
 */

/** A4 width in PDF points. */
export const A4_PAGE_WIDTH = 595

/** A4 height in PDF points. */
export const A4_PAGE_HEIGHT = 842

/** Side margin, and the card's inset from the right and bottom edges. */
export const FRAME_MARGIN = 28

/** Logo height on A4. */
export const LOGO_HEIGHT = 36

/** Distance from the top edge to the top of each logo. */
export const LOGO_TOP = 24

/** Left logo origin. Matches the side margin. */
export const LOGO_LEFT_X = 28

/** "Page X of N" size on A4. */
export const PAGE_LABEL_SIZE = 7

/** "Page X of N" baseline, measured from the bottom edge. */
export const PAGE_LABEL_BASELINE = 16

/** Seal card width on A4. */
export const SEAL_CARD_WIDTH = 230

/** Seal card height on A4. */
export const SEAL_CARD_HEIGHT = 58

/** Seal card bottom edge. */
export const SEAL_CARD_BOTTOM = 28

/** Card border width on A4. */
export const SEAL_CARD_BORDER = 1

/** Seal and QR squares inside the card, on A4. */
export const SEAL_SLOT = 46

/** Gap between the seal square, the text, and the QR. */
export const CARD_PAD = 6

/** Notary name size on A4. Times-Bold, drawn uppercase. */
export const NAME_SIZE = 8

/** The three lines under the name, on A4. */
export const CARD_LINE_SIZE = 6.5

/** Smallest scale applied to a page smaller than A4. */
export const MIN_FRAME_SCALE = 0.7

/**
 * Scale element sizes from A4. Larger pages grow; smaller pages shrink, but
 * never below {@link MIN_FRAME_SCALE}.
 */
export function notarialFrameScale(pageWidth: number, pageHeight: number): number {
	const fit = Math.min(pageWidth / A4_PAGE_WIDTH, pageHeight / A4_PAGE_HEIGHT)
	return Math.max(MIN_FRAME_SCALE, fit)
}
