"use client"

import * as React from "react"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Spinner } from "@/core/components/ui/spinner"

import type { RegistryAct } from "../lib/fixtures"

type SyncResult = "synced" | "failed" | "pending_pdf"

interface BulkSyncDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	pendingIds: string[]
	acts: RegistryAct[]
	onComplete: (results: Record<string, SyncResult>) => void
}

export function BulkSyncDialog({
	open,
	onOpenChange,
	pendingIds,
	acts,
	onComplete,
}: BulkSyncDialogProps) {
	const [running, setRunning] = React.useState(false)
	const [progress, setProgress] = React.useState<Record<string, SyncResult | "in_progress">>({})
	const [done, setDone] = React.useState(false)

	function handleStart() {
		setRunning(true)
		setDone(false)

		const results: Record<string, SyncResult> = {}
		const pending = [...pendingIds]

		let idx = 0
		const interval = setInterval(() => {
			if (idx >= pending.length) {
				clearInterval(interval)
				setRunning(false)
				setDone(true)
				onComplete(results)
				return
			}

			const id = pending[idx]!
			const act = acts.find((a) => a.id === id)

			setProgress((prev) => ({ ...prev, [id]: "in_progress" }))

			setTimeout(() => {
				let result: SyncResult
				if (act?.pdfUploadPending) {
					result = "pending_pdf"
				} else if (act?.commissionInactive) {
					result = "failed"
				} else {
					result = Math.random() > 0.2 ? "synced" : "failed"
				}
				results[id] = result
				setProgress((prev) => ({ ...prev, [id]: result }))
			}, 400)

			idx++
		}, 600)
	}

	function handleClose() {
		setProgress({})
		setDone(false)
		setRunning(false)
		onOpenChange(false)
	}

	const counts = React.useMemo(() => {
		const c = { synced: 0, failed: 0, pending_pdf: 0 }
		for (const v of Object.values(progress)) {
			if (v === "synced") c.synced++
			else if (v === "failed") c.failed++
			else if (v === "pending_pdf") c.pending_pdf++
		}
		return c
	}, [progress])

	return (
		<Dialog open={open} onOpenChange={running ? undefined : handleClose}>
			<DialogContent className="max-w-md">
				<DialogHeader>
					<DialogTitle>Bulk SC Sync</DialogTitle>
					<DialogDescription>
						{done
							? "Sync complete. See results below."
							: `Syncing ${pendingIds.length} pending act(s) to Supreme Court registry.`}
					</DialogDescription>
				</DialogHeader>

				{Object.keys(progress).length > 0 && (
					<div className="max-h-48 space-y-1 overflow-y-auto">
						{pendingIds.map((id) => {
							const act = acts.find((a) => a.id === id)
							const status = progress[id]
							return (
								<div key={id} className="flex items-center justify-between text-sm">
									<span className="truncate">{act?.registryNo ?? id}</span>
									{status === "in_progress" && <Spinner className="size-3" />}
									{status === "synced" && (
										<Badge variant="default" className="text-[10px]">
											Synced
										</Badge>
									)}
									{status === "failed" && (
										<Badge variant="destructive" className="text-[10px]">
											Failed
										</Badge>
									)}
									{status === "pending_pdf" && (
										<Badge variant="outline" className="text-[10px]">
											PDF Pending
										</Badge>
									)}
									{!status && (
										<span className="text-muted-foreground text-xs">Waiting</span>
									)}
								</div>
							)
						})}
					</div>
				)}

				{done && (
					<div className="flex gap-3 text-sm">
						<span className="text-green-600 dark:text-green-400">
							{counts.synced} succeeded
						</span>
						<span className="text-destructive">{counts.failed} failed</span>
						<span className="text-muted-foreground">{counts.pending_pdf} pending PDF</span>
					</div>
				)}

				<DialogFooter>
					{!running && !done && (
						<>
							<Button variant="outline" onClick={handleClose}>
								Cancel
							</Button>
							<Button onClick={handleStart}>Start Sync</Button>
						</>
					)}
					{running && (
						<Button disabled>
							<Spinner className="mr-2" />
							Syncing…
						</Button>
					)}
					{done && <Button onClick={handleClose}>Close</Button>}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
