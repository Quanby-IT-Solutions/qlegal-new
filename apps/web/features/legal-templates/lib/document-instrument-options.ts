import { SHARED_DOCUMENT_TYPES } from "@repo/contracts"

export const DOCUMENT_INSTRUMENT_OTHER_VALUE = "__other__"

/**
 * Notarial instrument names for ENP review / Send quote title selection.
 * Same shared catalog (and names) as the client Upload Document details step,
 * plus Others for free-text titles.
 */
export const DOCUMENT_INSTRUMENT_OPTIONS = [
	...SHARED_DOCUMENT_TYPES.map(t => ({ value: t.name, label: t.name })),
	{ value: DOCUMENT_INSTRUMENT_OTHER_VALUE, label: "Others" },
] as const

export function resolveDocumentInstrumentTitle(selected: string, customTitle: string): string {
	if (selected === DOCUMENT_INSTRUMENT_OTHER_VALUE) return customTitle.trim()
	return selected.trim()
}

export function isDocumentInstrumentSelectionValid(selected: string, customTitle: string): boolean {
	return resolveDocumentInstrumentTitle(selected, customTitle).length > 0
}
