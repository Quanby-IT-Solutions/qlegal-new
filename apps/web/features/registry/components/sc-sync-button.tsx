"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"
import { toast } from "sonner"

import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import type { RegistryAct } from "../lib/fixtures"

interface ScSyncButtonProps {
	act: RegistryAct
	runSync: (id: string) => Promise<void>
}

export function ScSyncButton({ act, runSync }: ScSyncButtonProps) {
	const [loading, setLoading] = React.useState(false)

	if (act.scSync === "synced") {
		return <span className="text-xs text-green-600 dark:text-green-400">Synced</span>
	}

	if (act.commissionInactive) {
		return (
			<Tooltip>
				<TooltipTrigger
					render={
						<Button size="sm" variant="outline" disabled className="text-xs">
							Sync
						</Button>
					}
				/>
				<TooltipContent>Commission inactive — cannot sync</TooltipContent>
			</Tooltip>
		)
	}

	if (act.pdfUploadPending) {
		return (
			<Tooltip>
				<TooltipTrigger
					render={
						<Button size="sm" variant="outline" disabled className="text-xs">
							Sync
						</Button>
					}
				/>
				<TooltipContent>Notarized PDF not linked yet — complete DocOnChain / vault first</TooltipContent>
			</Tooltip>
		)
	}

	async function handleSync() {
		setLoading(true)
		try {
			await runSync(act.id)
			toast.success("Sync submitted.")
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "SC sync failed."))
		} finally {
			setLoading(false)
		}
	}

	return (
		<Button size="sm" variant="outline" className="text-xs" onClick={() => void handleSync()} disabled={loading}>
			{loading ? <Spinner className="mr-1" /> : null}
			{act.scSync === "failed" ? "Retry" : "Sync"}
		</Button>
	)
}
