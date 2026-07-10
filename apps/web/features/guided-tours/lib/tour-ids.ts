export const BOOK_NOTARIZATION_TOUR = "book-notarization" as const

/** DOM ids used as NextStep selectors (`#id`). */
export const tourAnchors = {
	bookNotarizationNav: "tour-book-notarization-nav",
	uploadDocument: "tour-upload-document",
	notarizationMode: "tour-notarization-mode",
	documentType: "tour-document-type",
	notesOptional: "tour-notes-optional",
	preSignedCheckbox: "tour-pre-signed-checkbox",
	documentUpload: "tour-document-upload",
	submitUpload: "tour-submit-upload",
} as const

export const UPLOAD_FORM_TOUR_STEP_INDEX = 2
