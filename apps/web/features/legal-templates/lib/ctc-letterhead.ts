/**
 * RON-140: the CTC letterhead is fixed on every door, the same as every CTC PDF the backend
 * renders (NotarioPH left, Quanby Legal right). It is not brand copy, so it lives here and this
 * file is exempt from the brand test (core/brand/brand.test.ts).
 */
export const CTC_LETTERHEAD_LOGOS = {
	notario: "/ctc/notarioph-header-logo.png",
	quanby: "/ctc/quanby-legal-header-logo.png",
} as const

export const CTC_LETTERHEAD_ALT = {
	notario: "NotarioPH",
	quanby: "Quanby Legal",
} as const