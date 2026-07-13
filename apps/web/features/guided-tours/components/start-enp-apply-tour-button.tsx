"use client"

import { Mortarboard01FreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { setEnpApplyDemoActive } from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { resetTourCompletion } from "@/features/guided-tours/lib/tour-completion"
import { ENP_APPLY_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function StartEnpApplyTourButton() {
	const { startNextStep } = useNextStep()

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			onClick={() => {
				resetTourCompletion(ENP_APPLY_TOUR)
				setEnpApplyDemoActive(true)
				startNextStep(ENP_APPLY_TOUR)
			}}
		>
			<HugeiconsIcon icon={Mortarboard01FreeIcons} className="size-4" strokeWidth={2} />
			Become an ENP guide
		</Button>
	)
}
