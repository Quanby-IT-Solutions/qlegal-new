export const VISA_CLICK_TO_PAY_CODE = "visa_click_to_pay"

export function isVisaClickToPayBrand(brand: {
	checkoutProcess?: string
	code?: string
	label?: string
}): boolean {
	if (brand.checkoutProcess === "visa_click_to_pay") return true
	if (brand.code === VISA_CLICK_TO_PAY_CODE) return true
	return brand.label?.trim().toLowerCase() === "visa click to pay"
}
