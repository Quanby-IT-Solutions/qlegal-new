"use client"

import { Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/core/components/ui/dialog"

export function IenSessionLaunchDialog({ open }: { open: boolean }) {
	return (
		<Dialog open={open}>
			<DialogContent showCloseButton={false} className="items-center gap-3 text-center sm:max-w-xs">
				<HugeiconsIcon
					icon={Loading03Icon}
					className="text-primary size-6 animate-spin"
					aria-hidden="true"
				/>
				<DialogTitle>Let’s plot the signatures</DialogTitle>
				<DialogDescription>Getting your IEN session ready…</DialogDescription>
			</DialogContent>
		</Dialog>
	)
}
