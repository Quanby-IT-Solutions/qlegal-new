"use client"

import * as React from "react"

import { Button } from "@/core/components/ui/button"
import { Spinner } from "@/core/components/ui/spinner"
import { Tooltip, TooltipContent, TooltipTrigger } from "@/core/components/ui/tooltip"

import type { RegistryAct } from "../lib/fixtures"

interface ScSyncButtonProps {
	act: RegistryAct
	onSync: (id: string) => void
}

export function ScSyncButton({ act, onSync }: ScSyncButtonProps) {
	const [loading, setLoading] = React.useState(false)
	const [justSynced, setJustSynced] = React.useState(false)

	if (act.scSync === "synced" || justSynced) {
		return (
			<span className="text-xs text-green-600 dark:text-green-400">
				{justSynced ? "Done ✓" : "Synced"}
			</span>
		)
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
				<TooltipContent>PDF upload pending — complete upload first</TooltipContent>
			</Tooltip>
		)
	}

	function handleSync() {
		setLoading(true)
		setTimeout(() => {
			setLoading(false)
			setJustSynced(true)
			onSync(act.id)
			setTimeout(() => setJustSynced(false), 2000)
		}, 900)
	}

	return (
		<Button size="sm" variant="outline" className="text-xs" onClick={handleSync} disabled={loading}>
			{loading ? <Spinner className="mr-1" /> : null}
			{act.scSync === "failed" ? "Retry" : "Sync"}
		</Button>
	)
}
