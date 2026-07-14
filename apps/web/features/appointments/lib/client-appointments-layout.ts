export type ClientAppointmentsLayout = "list" | "grid" | "calendar"

const STORAGE_KEY = "qlegal-client-appointments-layout"

export function readClientAppointmentsLayout(): ClientAppointmentsLayout {
	if (typeof window === "undefined") return "list"
	const stored = window.localStorage.getItem(STORAGE_KEY)
	if (stored === "grid" || stored === "calendar") return stored
	return "list"
}

export function writeClientAppointmentsLayout(layout: ClientAppointmentsLayout): void {
	if (typeof window === "undefined") return
	window.localStorage.setItem(STORAGE_KEY, layout)
}

/** List/card grid classes — calendar uses its own layout. */
export function getClientAppointmentsListClassName(layout: ClientAppointmentsLayout): string {
	return layout === "grid"
		? "grid items-start gap-4 sm:grid-cols-2 xl:grid-cols-3"
		: "flex flex-col gap-4"
}

/** Card chrome for IEN signing / appointment tiles that only support list vs grid. */
export function resolveCardLayout(
	layout: ClientAppointmentsLayout
): Exclude<ClientAppointmentsLayout, "calendar"> {
	return layout === "grid" ? "grid" : "list"
}
