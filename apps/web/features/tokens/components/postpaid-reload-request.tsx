"use client"

import * as React from "react"
import { toast } from "sonner"

import { POSTPAID_CREDIT_LIMIT_MAX_TOKENS, type PostpaidReloadRequest } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import {
	useCancelPostpaidReloadRequestMutation,
	useCreatePostpaidReloadRequestMutation,
} from "../api/tokens.hooks"
import { formatQreditsLabel } from "../lib/token-display"

const RELOAD_PRESETS = [500, 1000, 2000] as const

/** Request-reload button, or the pending request with a Cancel action. */
export function PostpaidReloadAction({
	creditLimitTokens,
	pendingRequest,
	className,
}: {
	creditLimitTokens: number
	pendingRequest: PostpaidReloadRequest | null
	className?: string
}) {
	const [open, setOpen] = React.useState(false)
	const cancelM = useCancelPostpaidReloadRequestMutation()

	if (pendingRequest) {
		return (
			<div className={cn("flex flex-wrap items-center gap-2", className)}>
				<span className="text-sm">
					Reload of {formatQreditsLabel(pendingRequest.requestedTokens)} requested. Waiting for
					Quanby to approve.
				</span>
				<Button
					type="button"
					size="sm"
					variant="outline"
					disabled={cancelM.isPending}
					onClick={() =>
						cancelM.mutate(pendingRequest.id, {
							onSuccess: () => toast.success("Reload request cancelled"),
							onError: err => toast.error(getOrpcMutationErrorMessage(err)),
						})
					}
				>
					{cancelM.isPending ? "Cancelling…" : "Cancel request"}
				</Button>
			</div>
		)
	}

	return (
		<>
			<Button type="button" size="sm" className={className} onClick={() => setOpen(true)}>
				Request reload
			</Button>
			<PostpaidReloadDialog
				open={open}
				onOpenChange={setOpen}
				creditLimitTokens={creditLimitTokens}
			/>
		</>
	)
}

function PostpaidReloadDialog({
	open,
	onOpenChange,
	creditLimitTokens,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	creditLimitTokens: number
}) {
	const [draft, setDraft] = React.useState(String(RELOAD_PRESETS[1]))
	const createM = useCreatePostpaidReloadRequestMutation()

	const parsed = Number(draft)
	const valid =
		draft.trim() !== "" &&
		Number.isInteger(parsed) &&
		parsed >= 1 &&
		parsed <= POSTPAID_CREDIT_LIMIT_MAX_TOKENS

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-md">
				<form
					className="space-y-4"
					onSubmit={e => {
						e.preventDefault()
						if (!valid) return
						createM.mutate(parsed, {
							onSuccess: () => {
								toast.success("Reload requested", {
									description: "We'll let you know once Quanby approves it.",
								})
								onOpenChange(false)
							},
							onError: err => toast.error(getOrpcMutationErrorMessage(err)),
						})
					}}
				>
					<DialogHeader>
						<DialogTitle>Request a postpaid reload</DialogTitle>
						<DialogDescription>
							Ask Quanby to add Qredits to your postpaid limit (currently{" "}
							{formatQreditsLabel(creditLimitTokens)}). Usage is still billed on your monthly
							statement.
						</DialogDescription>
					</DialogHeader>
					<div className="flex flex-wrap gap-2">
						{RELOAD_PRESETS.map(preset => (
							<Button
								key={preset}
								type="button"
								size="sm"
								variant={parsed === preset ? "default" : "outline"}
								onClick={() => setDraft(String(preset))}
							>
								{formatQreditsLabel(preset)}
							</Button>
						))}
					</div>
					<div className="space-y-1.5">
						<Label htmlFor="postpaid-reload-tokens">Qredits to add</Label>
						<Input
							id="postpaid-reload-tokens"
							type="number"
							inputMode="numeric"
							min={1}
							max={POSTPAID_CREDIT_LIMIT_MAX_TOKENS}
							step={1}
							className="tabular-nums"
							value={draft}
							onChange={e => setDraft(e.target.value)}
							aria-invalid={draft.trim() !== "" && !valid}
						/>
					</div>
					<DialogFooter className="gap-2">
						<Button
							type="button"
							variant="outline"
							disabled={createM.isPending}
							onClick={() => onOpenChange(false)}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={!valid || createM.isPending}>
							{createM.isPending ? "Requesting…" : "Request reload"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
