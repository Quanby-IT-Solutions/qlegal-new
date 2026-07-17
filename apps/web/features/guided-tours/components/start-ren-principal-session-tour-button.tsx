"use client"

import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { setRenPrincipalSessionDemoActive } from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { resetTourCompletion } from "@/features/guided-tours/lib/tour-completion"
import { REN_LIVE_PRINCIPAL_SESSION_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function StartRenPrincipalSessionTourButton({ onStart }: { onStart?: () => void }) {
	const { startNextStep } = useNextStep()

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			onClick={() => {
				onStart?.()
				resetTourCompletion(REN_LIVE_PRINCIPAL_SESSION_TOUR)
				setRenPrincipalSessionDemoActive(true)
				startNextStep(REN_LIVE_PRINCIPAL_SESSION_TOUR)
			}}
		>
			<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
			Remote signing guide
		</Button>
	)
}
