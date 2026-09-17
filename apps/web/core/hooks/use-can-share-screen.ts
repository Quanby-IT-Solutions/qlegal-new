import { useSyncExternalStore } from "react"

import { canShareScreen } from "@/core/lib/browser-capabilities"

function subscribeNoop(): () => void {
	return () => undefined
}

export function useCanShareScreen(): boolean {
	return useSyncExternalStore(subscribeNoop, canShareScreen, () => false)
}
