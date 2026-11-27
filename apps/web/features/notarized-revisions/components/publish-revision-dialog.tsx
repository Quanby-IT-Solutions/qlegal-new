"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	REVISION_REASON_MAX,
	REVISION_REASON_MIN,
	type PublishRevisionResult,
	type RevisionDiff,
} from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Label } from "@/core/components/ui/label"
import { Textarea } from "@/core/components/ui/textarea"

import { usePublishRevision } from "../api/notarized-revisions.hooks"
import { revisionDiffHash } from "../lib/diff-hash"
import { isStaleRevisionError, revisionErrorMessage } from "../lib/revision-errors"
import { RevisionDiffTable } from "./revision-diff"

/** T-015 "Publish corrected copy…" confirm dialog (design §6.4). */
export function PublishRevisionDialog({
	open,
	onOpenChange,
	revisionId,
	draftVersion,
	baseAccessId,
	baseCode,
	diff,
	platformSealConfigured,
	scReuploadExpected,
	onPublished,
	onStale,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	revisionId: string
	draftVersion: number
	baseAccessId: string
	baseCode: string
	diff: RevisionDiff
	platformSealConfigured: boolean
	scReuploadExpected: boolean
	onPublished: (result: PublishRevisionResult) => void
	onStale: () => void
}) {
	const publish = usePublishRevision()
	const [reason, setReason] = React.useState("")
	const [confirmed, setConfirmed] = React.useState(false)
	const [diffHash, setDiffHash] = React.useState<string | null>(null)
	const [error, setError] = React.useState<{ message: string; stale: boolean } | null>(null)

	React.useEffect(() => {
		if (!open) return
		setError(null)
		setConfirmed(false)
		let active = true
		setDiffHash(null)
		void revisionDiffHash(diff).then(hash => {
			if (active) setDiffHash(hash)
		})
		return () => {
			active = false
		}
	}, [open, diff])

	const trimmed = reason.trim()
	const reasonValid = trimmed.length >= REVISION_REASON_MIN && trimmed.length <= REVISION_REASON_MAX
	const canSubmit = reasonValid && confirmed && !!diffHash && !publish.isPending

	const submit = (event: React.FormEvent) => {
		event.preventDefault()
		if (!canSubmit || !diffHash) return
		setError(null)
		publish.mutate(
			{
				revisionId,
				draftVersion,
				reason: trimmed,
				expectedBaseAccessId: baseAccessId,
				confirmDiffHash: diffHash,
			},
			{
				onSuccess: (result: PublishRevisionResult) => {
					toast.success(`Corrected copy issued. New code ${result.verificationCode}.`)
					if (result.passwordRotated) {
						toast.message(
							"A new verification password was issued and sent to the signers with the notice."
						)
					}
					onPublished(result)
				},
				onError: (cause: unknown) =>
					setError({ message: revisionErrorMessage(cause), stale: isStaleRevisionError(cause) }),
			}
		)
	}

	return (
		<Dialog open={open} onOpenChange={next => !publish.isPending && onOpenChange(next)}>
			<DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<form onSubmit={submit} className="space-y-4">
					<DialogHeader>
						<DialogTitle>Publish corrected copy</DialogTitle>
						<DialogDescription>
							This issues a new copy with a new QS code. {baseCode} stays on record and will show
							&ldquo;Superseded&rdquo; on its verify page. Signers and the notary are emailed.
						</DialogDescription>
					</DialogHeader>

					<RevisionDiffTable diff={diff} />

					<div className="space-y-1.5">
						<Label htmlFor="revision-reason">Reason for the correction</Label>
						<Textarea
							id="revision-reason"
							value={reason}
							maxLength={REVISION_REASON_MAX}
							rows={4}
							aria-describedby="revision-reason-help"
							aria-invalid={reason.length > 0 && !reasonValid ? true : undefined}
							onChange={event => setReason(event.target.value)}
						/>
						<div
							id="revision-reason-help"
							className="text-muted-foreground flex justify-between gap-2 text-xs"
						>
							<span>
								Shown to the signers and the notary in the email and in History. Not shown on the
								public verify page.
							</span>
							<span className="tabular-nums">
								{trimmed.length}/{REVISION_REASON_MAX}
							</span>
						</div>
						{reason.length > 0 && trimmed.length < REVISION_REASON_MIN ? (
							<p className="text-xs text-red-700 dark:text-red-300">
								Enter at least {REVISION_REASON_MIN} characters.
							</p>
						) : null}
					</div>

					<div className="bg-muted/50 space-y-1 rounded-md p-3 text-xs">
						<p>
							{platformSealConfigured
								? "The corrected copy is sealed with the platform's digital seal. The notary's original signature is not re-applied."
								: "The corrected copy is stored unsigned: no platform seal is configured and the notary's original signature is not re-applied."}
						</p>
						{scReuploadExpected ? (
							<p>The Supreme Court copy will be re-uploaded automatically after publishing.</p>
						) : null}
					</div>

					<div className="flex items-start gap-2">
						<Checkbox
							id="revision-confirm"
							checked={confirmed}
							onCheckedChange={value => setConfirmed(value === true)}
						/>
						<Label htmlFor="revision-confirm" className="leading-snug font-normal">
							I reviewed these changes. They are corrections only and do not change what was
							notarized.
						</Label>
					</div>

					{error ? (
						<div
							role="alert"
							className="bg-destructive/10 dark:bg-destructive/20 space-y-2 rounded-md p-3 text-sm text-red-700 dark:text-red-300"
						>
							<p>{error.message}</p>
							{error.stale ? (
								<Button type="button" size="sm" variant="outline" onClick={onStale}>
									Reload
								</Button>
							) : null}
						</div>
					) : null}

					<DialogFooter>
						<Button
							type="button"
							variant="outline"
							disabled={publish.isPending}
							onClick={() => onOpenChange(false)}
						>
							Cancel
						</Button>
						<Button type="submit" disabled={!canSubmit}>
							{publish.isPending ? "Publishing…" : "Publish corrected copy"}
						</Button>
					</DialogFooter>
				</form>
			</DialogContent>
		</Dialog>
	)
}
