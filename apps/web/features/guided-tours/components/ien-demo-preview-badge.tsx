"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import {
	getEnpDemoPhase,
	getIenLiveDemoSnapshot,
	isEnpDemoActive,
	subscribeIenLiveDemo,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { ienLiveDemo } from "@/features/guided-tours/lib/ien-live-demo-data"

export function IenDemoPreviewBadge() {
	const snapshot = React.useSyncExternalStore(
		subscribeIenLiveDemo,
		getIenLiveDemoSnapshot,
		() => "false:false:open:quoted:false:false:false"
	)

	const enpActive = snapshot.startsWith("true:")
	const principalActive = snapshot.split(":")[1] === "true"

	if (!enpActive && !principalActive) return null

	return (
		<div className="mb-3 flex flex-wrap items-center gap-2">
			<Badge
				variant="outline"
				className="border-primary/40 text-[0.625rem] tracking-wide uppercase"
			>
				Guide preview
			</Badge>
			<p className="text-muted-foreground text-xs">
				Sample IEN demo data — nothing here is sent to the server or changes real uploads.
			</p>
		</div>
	)
}

export function useIenLiveDemo() {
	return React.useSyncExternalStore(
		subscribeIenLiveDemo,
		getIenLiveDemoSnapshot,
		() => "false:false:open:quoted:false:false:false"
	)
}

export { isEnpDemoActive, getEnpDemoPhase, ienLiveDemo }
