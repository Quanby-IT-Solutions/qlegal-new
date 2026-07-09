export type ClientAppointmentsLayout = "list" | "grid"

const STORAGE_KEY = "qlegal-client-appointments-layout"

export function readClientAppointmentsLayout(): ClientAppointmentsLayout {
	if (typeof window === "undefined") return "list"
	const stored = window.localStorage.getItem(STORAGE_KEY)
	return stored === "grid" ? "grid" : "list"
}

export function writeClientAppointmentsLayout(layout: ClientAppointmentsLayout): void {
	if (typeof window === "undefined") return
	window.localStorage.setItem(STORAGE_KEY, layout)
}

export function getClientAppointmentsListClassName(layout: ClientAppointmentsLayout): string {
	return layout === "grid"
		? "grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3"
		: "flex flex-col gap-4"
}
