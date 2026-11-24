"use client"

import * as React from "react"
import { toast } from "sonner"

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
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import type { RegistryAct } from "../lib/fixtures"

type SyncResult = "synced" | "failed"

interface BulkSyncDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	pendingIds: string[]
	acts: RegistryAct[]
	runBulkSync: (actIds: string[]) => Promise<{
		results: Array<{ actId: string; success: boolean }>
	}>
}

export function BulkSyncDialog({
	open,
	onOpenChange,
	pendingIds,
	acts,
	runBulkSync,
}: BulkSyncDialogProps) {
	const [running, setRunning] = React.useState(false)
	const [progress, setProgress] = React.useState<Record<string, SyncResult | "in_progress">>({})
	const [done, setDone] = React.useState(false)

	React.useEffect(() => {
		if (open) {
			setProgress({})
			setDone(false)
			setRunning(false)
		}
	}, [open])

	async function handleStart() {
		if (pendingIds.length === 0) return
		setRunning(true)
		setDone(false)
		setProgress(Object.fromEntries(pendingIds.map(id => [id, "in_progress" as const])))
		try {
			const result = await runBulkSync(pendingIds)
			const next: Record<string, SyncResult> = {}
			for (const r of result.results) {
				next[r.actId] = r.success ? "synced" : "failed"
			}
			setProgress(next)
			setDone(true)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Bulk SC sync failed."))
			const next: Record<string, SyncResult> = {}
			for (const id of pendingIds) next[id] = "failed"
			setProgress(next)
			setDone(true)
		} finally {
			setRunning(false)
		}
	}

	function handleClose() {
		setProgress({})
		setDone(false)
		setRunning(false)
		onOpenChange(false)
	}

	const counts = React.useMemo(() => {
		const c = { synced: 0, failed: 0 }
		for (const v of Object.values(progress)) {
			if (v === "synced") c.synced++
			else if (v === "failed") c.failed++
		}
		return c
	}, [progress])

	function onDialogOpenChange(next: boolean) {
		if (!next && running) return
		if (!next) handleClose()
	}

	const showProgress = Object.keys(progress).length > 0

	return (
		<Dialog open={open} onOpenChange={onDialogOpenChange}>
			<DialogContent className="gap-0 overflow-hidden p-0 sm:max-w-md" showCloseButton={!running}>
				<DialogHeader className="gap-1 border-b px-5 py-4 pr-12">
					<DialogTitle>Bulk SC Sync</DialogTitle>
					<DialogDescription>
						{done
							? "Sync complete. Review results below."
							: running
								? `Syncing ${pendingIds.length} act${pendingIds.length === 1 ? "" : "s"} to the Supreme Court registry…`
								: `Submit ${pendingIds.length} pending act${pendingIds.length === 1 ? "" : "s"} to the Supreme Court registry.`}
					</DialogDescription>
				</DialogHeader>

				<div className="px-5 py-4">
					<div className="bg-muted/30 overflow-hidden rounded-lg border">
						<div className="text-muted-foreground flex items-center justify-between border-b px-3 py-2 text-[0.6875rem] font-medium tracking-wide uppercase">
							<span>Registry act</span>
							<span>Status</span>
						</div>
						<ul
							className={cn(
								"max-h-56 overflow-x-hidden overflow-y-auto overscroll-contain",
								"[scrollbar-color:color-mix(in_oklab,var(--muted-foreground)_35%,transparent)_transparent] [scrollbar-width:thin]",
								"[&::-webkit-scrollbar]:w-1.5 [&::-webkit-scrollbar-thumb]:rounded-full",
								"[&::-webkit-scrollbar-thumb]:bg-foreground/20 [&::-webkit-scrollbar-track]:bg-transparent",
								"divide-border divide-y"
							)}
							aria-label="Acts to sync"
						>
							{pendingIds.map(id => {
								const act = acts.find(a => a.id === id)
								const status = progress[id]
								const label = act?.registryNo ?? id

								return (
									<li
										key={id}
										className="flex min-w-0 items-center justify-between gap-3 px-3 py-2.5"
									>
										<span className="min-w-0 truncate font-mono text-xs" title={label}>
											{label}
										</span>
										<div className="flex shrink-0 items-center justify-end">
											{!showProgress ? (
												<span className="text-muted-foreground text-[0.6875rem]">Pending</span>
											) : status === "in_progress" ? (
												<Spinner className="size-3.5" />
											) : status === "synced" ? (
												<Badge variant="default" className="h-5 px-1.5 text-[0.625rem] font-normal">
													Synced
												</Badge>
											) : status === "failed" ? (
												<Badge
													variant="destructive"
													className="h-5 px-1.5 text-[0.625rem] font-normal"
												>
													Failed
												</Badge>
											) : (
												<span className="text-muted-foreground text-[0.6875rem]">Waiting</span>
											)}
										</div>
									</li>
								)
							})}
						</ul>
					</div>

					{done ? (
						<p className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs">
							<span className="font-medium text-green-600 dark:text-green-400">
								{counts.synced} succeeded
							</span>
							{counts.failed > 0 ? (
								<span className="text-destructive font-medium">{counts.failed} failed</span>
							) : null}
						</p>
					) : null}
				</div>

				<DialogFooter className="bg-muted/20 gap-2 border-t px-5 py-3 sm:justify-end">
					{!running && !done ? (
						<>
							<Button type="button" variant="outline" onClick={handleClose}>
								Cancel
							</Button>
							<Button
								type="button"
								onClick={() => void handleStart()}
								disabled={pendingIds.length === 0}
							>
								Start sync
							</Button>
						</>
					) : null}
					{running ? (
						<Button type="button" disabled className="min-w-28">
							<Spinner className="mr-2 size-3.5" />
							Syncing…
						</Button>
					) : null}
					{done ? (
						<Button type="button" onClick={handleClose}>
							Close
						</Button>
					) : null}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
