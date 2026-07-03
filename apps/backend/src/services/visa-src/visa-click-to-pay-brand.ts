export const VISA_CLICK_TO_PAY_CODE = "visa_click_to_pay"
export const VISA_CLICK_TO_PAY_LABEL = "Visa Click to Pay"

export function isVisaClickToPaySelection(value: string | undefined | null): boolean {
	if (!value?.trim()) return false
	const normalized = value.trim().toLowerCase()
	return (
		normalized === VISA_CLICK_TO_PAY_CODE ||
		normalized === VISA_CLICK_TO_PAY_LABEL.toLowerCase()
	)
}

export function isTlpeVisaBrandLabel(label: string): boolean {
	return label.trim().toLowerCase().includes("visa")
}
