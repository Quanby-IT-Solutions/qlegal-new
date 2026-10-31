import * as React from "react"
import { useSyncExternalStore } from "react"

import {
	CLIENT_SIDEBAR_COLLAPSE_MEDIA_QUERY,
	shouldCollapseClientSidebar,
} from "@/features/navigation/lib/client-sidebar-collapse"

function subscribeToClientSidebarCollapse(onChange: () => void): () => void {
	const media = window.matchMedia(CLIENT_SIDEBAR_COLLAPSE_MEDIA_QUERY)
	media.addEventListener("change", onChange)
	return () => media.removeEventListener("change", onChange)
}

function getClientSidebarCollapsedSnapshot(): boolean {
	return shouldCollapseClientSidebar(window.innerWidth)
}

/**
 * Expanded by default, icon-collapsed through the 1024px breakpoint.
 * A manual toggle sticks until the viewport leaves or re-enters that band.
 */
export function useClientSidebarOpen(): {
	open: boolean
	setOpen: (open: boolean) => void
} {
	const collapsed = useSyncExternalStore(
		subscribeToClientSidebarCollapse,
		getClientSidebarCollapsedSnapshot,
		() => false
	)
	const [manualOpen, setManualOpen] = React.useState<boolean | null>(null)
	const [trackedCollapsed, setTrackedCollapsed] = React.useState(collapsed)

	if (collapsed !== trackedCollapsed) {
		setTrackedCollapsed(collapsed)
		setManualOpen(null)
	}

	const setOpen = React.useCallback((next: boolean) => {
		setManualOpen(next)
	}, [])

	return {
		open: manualOpen ?? !collapsed,
		setOpen,
	}
}
