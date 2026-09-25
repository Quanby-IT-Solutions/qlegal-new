"use client"

import * as React from "react"

import {
	getIenLiveDemoSnapshot,
	isSessionDemoActive,
	isSessionDemoOnQuicksign,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { QuickSignPageBody } from "@/features/quicksign/components/quicksign-page-body"
import type { QuickSignPageMode } from "@/features/quicksign/lib/quicksign-page-mode"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

export function QuicksignPageShell({ mode = "standalone" }: { mode?: QuickSignPageMode }) {
	useIenLiveDemo()
	const hideMarketingHeader = isSessionDemoActive() && isSessionDemoOnQuicksign()

	return (
		<div className={hideMarketingHeader ? "w-full" : "space-y-6"}>
			<QuickSignPageBody mode={mode} />
		</div>
	)
}
