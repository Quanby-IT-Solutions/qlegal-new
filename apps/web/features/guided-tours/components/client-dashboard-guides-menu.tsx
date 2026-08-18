"use client"

import { useState } from "react"
import { HelpCircleFreeIcons } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Button } from "@/core/components/ui/button"
import { HoverCard, HoverCardContent, HoverCardTrigger } from "@/core/components/ui/hover-card"
import { StartClientDashboardTourButton } from "@/features/guided-tours/components/start-client-dashboard-tour-button"
import { StartEnpApplyTourButton } from "@/features/guided-tours/components/start-enp-apply-tour-button"

export function ClientDashboardGuidesMenu() {
	const [open, setOpen] = useState(false)

	return (
		<HoverCard open={open} onOpenChange={setOpen}>
			<HoverCardTrigger
				delay={80}
				closeDelay={150}
				render={
					<Button variant="outline" size="sm" nativeButton={false}>
						<HugeiconsIcon icon={HelpCircleFreeIcons} className="size-4" strokeWidth={2} />
						Take a Tour
					</Button>
				}
			/>
			<HoverCardContent
				align="end"
				className="flex w-60 flex-col gap-1.5 [&_button]:w-full [&_button]:justify-start"
				onClick={() => setOpen(false)}
			>
				<StartClientDashboardTourButton />
				<StartEnpApplyTourButton />
			</HoverCardContent>
		</HoverCard>
	)
}
