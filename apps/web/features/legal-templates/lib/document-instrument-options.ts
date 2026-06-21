import { LEGAL_TEMPLATES } from "../types"

export const DOCUMENT_INSTRUMENT_OTHER_VALUE = "__other__"

/** Common notarial instrument names for upload / review title selection. */
export const DOCUMENT_INSTRUMENT_OPTIONS = [
	...LEGAL_TEMPLATES.map(t => ({ value: t.title, label: t.title })),
	{ value: "General Power of Attorney", label: "General Power of Attorney" },
	{ value: DOCUMENT_INSTRUMENT_OTHER_VALUE, label: "Other" },
] as const

export function resolveDocumentInstrumentTitle(
	selected: string,
	customTitle: string
): string {
	if (selected === DOCUMENT_INSTRUMENT_OTHER_VALUE) return customTitle.trim()
	return selected.trim()
}

export function isDocumentInstrumentSelectionValid(
	selected: string,
	customTitle: string
): boolean {
	return resolveDocumentInstrumentTitle(selected, customTitle).length > 0
}
