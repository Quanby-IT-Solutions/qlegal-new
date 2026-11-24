"use client"

import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useNextStep } from "nextstepjs"

import { Button } from "@/core/components/ui/button"
import { GUIDED_TOURS_ENABLED } from "@/features/guided-tours/lib/guided-tours-enabled"
import { resetTourCompletion } from "@/features/guided-tours/lib/tour-completion"
import { NOTARIAL_BOOK_TOUR } from "@/features/guided-tours/lib/tour-ids"

export function StartNotarialBookTourButton() {
	const { startNextStep } = useNextStep()

	if (!GUIDED_TOURS_ENABLED) return null

	return (
		<Button
			type="button"
			variant="outline"
			size="sm"
			onClick={() => {
				resetTourCompletion(NOTARIAL_BOOK_TOUR)
				startNextStep(NOTARIAL_BOOK_TOUR)
			}}
		>
			<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
			Notarial Book guide
		</Button>
	)
}
