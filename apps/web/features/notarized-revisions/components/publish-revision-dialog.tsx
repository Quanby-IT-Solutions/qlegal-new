"use client"

import * as React from "react"
import { toast } from "sonner"

import {
	certificateCorrectedLine,
	REVISION_REASON_MAX,
	REVISION_REASON_MIN,
	type CertificateEditorState,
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
import { actLabel } from "../lib/certificate"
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
	certificate,
	revisionNumber,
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
	/** T-015b: certificate state, for the Records box (null on drafts without it). */
	certificate?: CertificateEditorState | null
	revisionNumber?: number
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

	const certificateEntries = diff.certificate ?? []
	const records = recordsThatWillDiffer(diff, certificate)
	const partyLine = certificateCorrectedLine(certificateEntries.map(entry => entry.key))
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
							"The corrected copy has a new verification-page password. It is not emailed: the notice tells signers to ask the ENP for it."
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
			<DialogContent className="bg-card max-h-[90vh] overflow-y-auto sm:max-w-2xl">
				<form onSubmit={submit} className="space-y-4">
					<DialogHeader>
						<DialogTitle>Publish corrected copy</DialogTitle>
						<DialogDescription>
							{revisionNumber
								? `This creates a new QS code (revision ${revisionNumber}) and marks ${baseCode} as superseded. All parties will be notified. `
								: `Review the changes, give a reason, and confirm. ${baseCode} will show as superseded. All parties and the ENP will be notified. `}
							The original stays downloadable.
						</DialogDescription>
					</DialogHeader>

					<RevisionDiffTable diff={diff} />

					{records.length ? (
						<div className="space-y-1.5 rounded-md bg-amber-500/12 p-3 text-sm">
							<p className="text-foreground font-medium">Records that will now differ</p>
							<ul className="text-muted-foreground list-disc space-y-1 pl-5">
								{records.map(line => (
									<li key={line}>{line}</li>
								))}
							</ul>
							<p className="text-muted-foreground text-xs">
								These records are not changed by publishing.
							</p>
						</div>
					) : null}

					{partyLine ? (
						<div className="bg-muted/50 space-y-1 rounded-md p-3 text-sm">
							<p className="font-medium">What parties will see</p>
							<p className="text-muted-foreground">
								From: Platform administrator. &ldquo;{partyLine}&rdquo; Plus the reason below. Field
								values are never shown to parties.
							</p>
						</div>
					) : null}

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
								Shown to parties and the ENP in the email and in document History (T-015 Q5). Hidden
								on the public verify page. Super Admins also see values in the admin History and the
								audit log.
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
								? "The new PDF will be sealed with the platform seal (PAdES). It will not be re-signed by the ENP. The original keeps its ENP signature and stays downloadable."
								: "This copy will be stored unsigned. No platform seal is configured on this environment, so the corrected PDF has no PAdES signature. Integrity on the verify page still uses the SHA-256 hash. The original, which carries the ENP signature, stays downloadable."}
						</p>
						{scReuploadExpected ? (
							<p>
								This act is already synced. After publish, the corrected PDF is sent to the Supreme
								Court on the same NRN. A refusal is marked &ldquo;SC re-upload failed&rdquo; and
								does not block the monthly book.
							</p>
						) : null}
					</div>

					<div className="flex items-start gap-2">
						<Checkbox
							id="revision-confirm"
							checked={confirmed}
							onCheckedChange={value => setConfirmed(value === true)}
						/>
						<Label htmlFor="revision-confirm" className="leading-snug font-normal">
							{records.length
								? `I understand ${baseCode} will show as superseded, the records above will differ from this copy, and all parties will be notified.`
								: `I understand ${baseCode} will show as superseded and all parties will be notified.`}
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

/**
 * T-015b design §7.3: which official records the corrected copy will no longer match. ENB
 * numbers never appear (they can't change); the Supreme Court line is only for act type or
 * wording on a synced act.
 */
export function recordsThatWillDiffer(
	diff: RevisionDiff,
	certificate: CertificateEditorState | null | undefined
): string[] {
	const entries = diff.certificate ?? []
	if (!entries.length) return []
	const lines: string[] = []
	const act = entries.find(entry => entry.key === "actType")
	const wording = entries.find(entry => entry.key === "clause.text" && entry.after !== "")
	if (act)
		lines.push(`Notarial Book: act type (${actLabel(certificate?.registryActType ?? act.before)}).`)
	if ((act || wording) && certificate?.scSynced) {
		const what = [act ? "act type" : null, wording ? "notarial wording" : null]
			.filter(Boolean)
			.join(", ")
		lines.push(
			`Supreme Court record: ${what}. The corrected PDF will still be re-uploaded automatically${
				certificate.notarialRegistryId ? ` on NRN ${certificate.notarialRegistryId}` : ""
			} (same NRN as the original). The Supreme Court's own record keeps the original act type and wording. After publish, the admin list and document page will show an SC record differs indicator.`
		)
	}
	const recordNames = (record: string) =>
		entries
			.filter(entry => entry.records?.some(item => item.record === record))
			.map(entry => entry.label)
	const profile = recordNames("enp_profile")
	if (profile.length)
		lines.push(`ENP profile: ${profile.join(", ")}. The profile itself is not changed.`)
	const session = [...new Set([...recordNames("session"), ...recordNames("session_audit")])]
	if (session.length) lines.push(`Session record: ${session.join(", ")}.`)
	const edst = recordNames("edst_receipt")
	if (edst.length) lines.push(`BIR eDST receipt: ${edst.join(", ")}.`)
	return lines
}
