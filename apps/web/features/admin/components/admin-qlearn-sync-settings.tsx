"use client"

import * as React from "react"
import { toast } from "sonner"

import type { AdminSyncQlearnEnpProfilesResult } from "@repo/contracts"

import {
	AlertDialog,
	AlertDialogAction,
	AlertDialogCancel,
	AlertDialogContent,
	AlertDialogDescription,
	AlertDialogFooter,
	AlertDialogHeader,
	AlertDialogTitle,
} from "@/core/components/ui/alert-dialog"
import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { useSyncQlearnEnpProfilesMutation } from "@/features/admin/api/admin.hooks"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"

export function AdminQlearnSyncSettings() {
	const profileQ = useAuthProfileMeQuery()
	const sync = useSyncQlearnEnpProfilesMutation()
	const [confirmOpen, setConfirmOpen] = React.useState(false)
	const [lastResult, setLastResult] = React.useState<AdminSyncQlearnEnpProfilesResult | null>(null)

	if (profileQ.isPending) return null
	if (profileQ.data?.role !== "super_admin") return null

	const runSync = () => {
		void sync
			.mutateAsync()
			.then(result => {
				setLastResult(result)
				setConfirmOpen(false)
				if (result.failed.length === 0) {
					toast.success(
						`QLearn sync finished — ${result.updated} updated, ${result.upserted} upserted (${result.sent} sent)`
					)
				} else {
					toast.warning(
						`QLearn sync finished with ${result.failed.length} failure(s) — ${result.updated} updated, ${result.upserted} upserted`
					)
				}
			})
			.catch((err: unknown) => {
				const text = err instanceof Error ? err.message : "QLearn bulk sync failed"
				toast.error(text)
			})
	}

	return (
		<>
			<Card>
				<CardHeader>
					<CardTitle>QLearn profile sync</CardTitle>
					<CardDescription>
						Push all ENP profiles to QLearn via{" "}
						<code className="text-xs">POST /integration/users/bulk-update</code> (chunks of up to
						500). Use after KYC name backfills or when certificates need the latest legal names.
						Learners missing on QLearn are upserted automatically.
					</CardDescription>
				</CardHeader>
				<CardContent className="space-y-4">
					<Button
						type="button"
						disabled={sync.isPending}
						onClick={() => setConfirmOpen(true)}
					>
						{sync.isPending ? "Syncing to QLearn…" : "Sync ENP profiles to QLearn"}
					</Button>

					{lastResult ? (
						<div className="text-muted-foreground space-y-2 text-sm">
							<p>
								Last run: sent {lastResult.sent}, updated {lastResult.updated}, upserted{" "}
								{lastResult.upserted}, failed {lastResult.failed.length}
							</p>
							{lastResult.failed.length > 0 ? (
								<ul className="max-h-40 list-disc space-y-1 overflow-y-auto pl-5 text-xs">
									{lastResult.failed.slice(0, 20).map(row => (
										<li key={row.id}>
											<span className="font-mono">{row.id}</span> — {row.message}
										</li>
									))}
									{lastResult.failed.length > 20 ? (
										<li>…and {lastResult.failed.length - 20} more</li>
									) : null}
								</ul>
							) : null}
						</div>
					) : null}
				</CardContent>
			</Card>

			<AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
				<AlertDialogContent>
					<AlertDialogHeader>
						<AlertDialogTitle>Sync all ENP profiles to QLearn?</AlertDialogTitle>
						<AlertDialogDescription>
							This calls QLearn&apos;s bulk-update API for every active ENP account. It may take a
							while and will update names used on certificates / reissues. Continue?
						</AlertDialogDescription>
					</AlertDialogHeader>
					<AlertDialogFooter>
						<AlertDialogCancel disabled={sync.isPending}>Cancel</AlertDialogCancel>
						<AlertDialogAction
							disabled={sync.isPending}
							onClick={e => {
								e.preventDefault()
								runSync()
							}}
						>
							{sync.isPending ? "Syncing…" : "Sync now"}
						</AlertDialogAction>
					</AlertDialogFooter>
				</AlertDialogContent>
			</AlertDialog>
		</>
	)
}
