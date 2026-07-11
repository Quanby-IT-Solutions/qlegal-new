export const BOOK_NOTARIZATION_TOUR = "book-notarization" as const
export const IEN_LIVE_ENP_TOUR = "ien-live-enp" as const
export const IEN_LIVE_PRINCIPAL_QUOTE_TOUR = "ien-live-principal-quote" as const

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
	enpAppointmentsNav: "tour-enp-appointments-nav",
	enpReviewsTab: "tour-enp-reviews-tab",
	enpTourMockCard: "tour-enp-mock-review-card",
	enpTourApproveBtn: "tour-enp-mock-approve-btn",
	enpTourSendQuoteBtn: "tour-enp-mock-send-quote-btn",
	enpSendQuoteVisitTimes: "tour-enp-send-quote-visit-times",
	enpSendQuoteSessionDetails: "tour-enp-send-quote-session-details",
	enpSendQuoteDocumentsFees: "tour-enp-send-quote-documents-fees",
	enpSendQuoteNotes: "tour-enp-send-quote-notes",
	enpSendQuoteSubmit: "tour-enp-send-quote-submit",
	principalQuotedTab: "tour-principal-quoted-tab",
	principalDemoCard: "tour-principal-demo-card",
	principalReviewQuoteBtn: "tour-principal-review-quote-btn",
	principalQuoteSlots: "tour-principal-quote-slots",
	principalPayNowBtn: "tour-principal-pay-now-btn",
	principalPaymentMethod: "tour-principal-payment-method",
	principalConfirmPaymentBtn: "tour-principal-confirm-payment-btn",
} as const

export const UPLOAD_FORM_TOUR_STEP_INDEX = 2
/** ENP tour step index for the Send quote button on the review card (before the dialog). */
export const ENP_SEND_QUOTE_BTN_STEP = 4
export const ENP_SEND_QUOTE_DIALOG_STEP = 5
export const ENP_SEND_QUOTE_DIALOG_LAST_STEP = 9
export const PRINCIPAL_REVIEW_QUOTE_DIALOG_STEP = 4
export const PRINCIPAL_PAYMENT_DIALOG_STEP = 6
