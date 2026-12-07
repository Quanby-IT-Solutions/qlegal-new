import type { EdstPaidAtParts } from "@/features/edst/lib/edst-receipt-draft"

export const EDST_TXN_REQUIRED_ERROR = "Enter the eDST transaction no."
export const EDST_PAID_AT_REQUIRED_ERROR = "Select the payment date and time."

/** Combine the existing date + time parts into a `datetime-local` value. */
export function paidAtPartsToDateTimeLocal(parts: EdstPaidAtParts): string {
	if (!/^\d{4}-\d{2}-\d{2}$/.test(parts.date) || !/^\d{2}:\d{2}$/.test(parts.time)) return ""
	return `${parts.date}T${parts.time}`
}

/** Parse a `datetime-local` value back into the eDST date + time parts (Manila wall clock). */
export function dateTimeLocalToPaidAtParts(value: string): EdstPaidAtParts | null {
	const v = value.trim().slice(0, 16)
	if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return null
	const [date, time] = v.split("T")
	return { date: date!, time: time! }
}
