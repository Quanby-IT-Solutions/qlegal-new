"use client"

import * as React from "react"

import type { EnbAccessRequest } from "@repo/contracts"

import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import { useViewGrantedEnbQuery } from "@/features/enb-access/api/enb-access.hooks"
import {
	EnbBookSummary,
	EnbEntriesReadonlyPanel,
} from "@/features/enb-compliance/components/enb-entries-readonly-panel"

const PAGE_SIZE = 10

interface EnbGrantedViewDialogProps {
	request: EnbAccessRequest | null
	open: boolean
	onOpenChange: (open: boolean) => void
}

export function EnbGrantedViewDialog({ request, open, onOpenChange }: EnbGrantedViewDialogProps) {
	const [page, setPage] = React.useState(1)
	const requestId =
		open && request?.outcome === "granted" && !request.certifiedTrueCopy ? request.id : null

	React.useEffect(() => {
		if (open) setPage(1)
	}, [open, request?.id])

	const { data, isPending, isFetching, isError, error } = useViewGrantedEnbQuery(
		requestId,
		page,
		PAGE_SIZE
	)

	const scopeLabel =
		data?.scope === "entry"
			? `entry ${data.entryNumber ?? request?.entryNumber ?? "—"}`
			: `book ${data?.bookNo ?? request?.bookNo ?? "—"}`

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex h-[min(88vh,42rem)] w-[min(98vw,88rem)] max-w-[min(98vw,88rem)] flex-col gap-4 overflow-hidden p-5 sm:max-w-[min(98vw,88rem)]">
				<DialogHeader className="shrink-0 text-left">
					<DialogTitle className="text-base">Electronic Notarial Book — read-only view</DialogTitle>
					<DialogDescription className="text-xs">
						{request
							? `${request.requestType === "copy" ? "Copy" : "Inspect"} request granted on ${
									request.decidedAt ? new Date(request.decidedAt).toLocaleDateString() : "—"
								}. Registry metadata only — document files are not included here.`
							: "Granted virtual ENB access through the ENF."}
					</DialogDescription>
				</DialogHeader>

				<div className="min-h-0 flex-1 space-y-3 overflow-hidden">
					{isPending && !data ? (
						<p className="text-muted-foreground text-sm">Loading ENB entries…</p>
					) : null}

					{isError ? (
						<div className="bg-destructive/10 text-destructive rounded-lg p-3 text-sm">
							{getOrpcMutationErrorMessage(error, "Could not load ENB entries for this request.")}
						</div>
					) : null}

					{data ? (
						<div className="flex min-h-0 flex-1 flex-col gap-3 overflow-hidden">
							<div className="bg-muted/30 shrink-0 rounded-lg border px-4 py-3">
								<EnbBookSummary data={data} />
								<p className="text-muted-foreground mt-2 text-xs">
									Showing {scopeLabel}. Read-only — limited to the scope approved by your notary.
								</p>
							</div>
							<div className="min-h-0 flex-1 overflow-auto rounded-lg border">
								<EnbEntriesReadonlyPanel
									entries={data.entries}
									page={page}
									pageSize={PAGE_SIZE}
									totalEntries={data.actCount}
									isFetching={isFetching}
									onPageChange={setPage}
								/>
							</div>
						</div>
					) : null}
				</div>
			</DialogContent>
		</Dialog>
	)
}
