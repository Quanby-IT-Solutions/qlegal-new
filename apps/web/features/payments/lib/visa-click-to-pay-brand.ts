export const VISA_CLICK_TO_PAY_CODE = "visa_click_to_pay"

export function isVisaClickToPayBrand(brand: {
	checkoutProcess?: string
	code?: string
	label?: string
}): boolean {
	if (brand.checkoutProcess === "visa_click_to_pay") return true
	if (brand.code === VISA_CLICK_TO_PAY_CODE) return true
	// Intentionally do NOT match by label alone.
	// When Visa SRC is disabled, TLPE may still surface a "Visa Click to Pay" label,
	// but that is not the Visa SRC (Click to Pay) checkout process handled by our app.
	return false
}
