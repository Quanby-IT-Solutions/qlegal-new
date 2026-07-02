"use client"

import { DOCUMENT_INSTRUMENT_OPTIONS } from "@/features/legal-templates/lib/document-instrument-options"

export const CONTRACT_TYPE_OTHER_VALUE = "__other__"

/**
 * Contract type options for Contract Copilot's Create mode, sourced from the
 * shared legal template catalog so the list stays in sync with /legal-templates.
 * The trailing "Other" entry lets users type a custom contract type.
 */
export const CONTRACT_TYPE_OPTIONS = DOCUMENT_INSTRUMENT_OPTIONS.map(option =>
	option.value === "__other__"
		? { value: CONTRACT_TYPE_OTHER_VALUE, label: "Other (type your own)" }
		: option
)

export function isOtherContractType(value: string) {
	return value === CONTRACT_TYPE_OTHER_VALUE
}
