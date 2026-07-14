export type EnpAppointmentsLayout = "list" | "calendar"

const STORAGE_KEY = "qlegal-enp-appointments-layout-v1"

export function readEnpAppointmentsLayout(): EnpAppointmentsLayout {
	if (typeof window === "undefined") return "calendar"
	const stored = window.localStorage.getItem(STORAGE_KEY)
	if (stored === "list" || stored === "calendar") return stored
	return "calendar"
}

export function writeEnpAppointmentsLayout(layout: EnpAppointmentsLayout): void {
	if (typeof window === "undefined") return
	window.localStorage.setItem(STORAGE_KEY, layout)
}
