"use client"

import * as React from "react"

import { IenSessionQuicksignDemo } from "@/features/guided-tours/components/ien-session-quicksign-demo"
import {
	getIenLiveDemoSnapshot,
	isSessionDemoActive,
	isSessionDemoOnQuicksign,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { QuickSignContent } from "@/features/quicksign/components/quicksign-content"
import type { QuickSignPageMode } from "@/features/quicksign/lib/quicksign-page-mode"

function useIenLiveDemo() {
	React.useSyncExternalStore(subscribeIenLiveDemo, getIenLiveDemoSnapshot, () => "")
}

export function QuickSignPageBody({ mode = "standalone" }: { mode?: QuickSignPageMode }) {
	useIenLiveDemo()

	if (isSessionDemoActive() && isSessionDemoOnQuicksign()) {
		return <IenSessionQuicksignDemo />
	}

	return <QuickSignContent mode={mode} />
}
