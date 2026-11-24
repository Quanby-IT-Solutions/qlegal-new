"use client"

import * as React from "react"
import { Pdf01Icon, ViewIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import type { EmailMonthlyNotarialBookResult, UserProfile } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetFooter,
	SheetHeader,
	SheetTitle,
} from "@/core/components/ui/sheet"
import { Spinner } from "@/core/components/ui/spinner"
import { Textarea } from "@/core/components/ui/textarea"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import { useEmailMonthlyNotarialBookMutation } from "../api/registry.hooks"
import type { RegistryAct } from "../lib/fixtures"
import { labelForBookYearKey, type BookYearKey } from "../lib/notarial-book-filters"
import {
	buildNotarialRegisterHtml,
	openNotarialRegisterPrintWindow,
} from "../lib/notarial-register-export"

export const ENF_ACCREDITATION_EMAIL = "ens.enfaccreditation@judiciary.gov.ph"

interface SubmitMonthlyBookEmailSheetProps {
	open: boolean
	onOpenChange: (open: boolean) => void
	bookYearKey: BookYearKey
	acts: RegistryAct[]
	profile: UserProfile | undefined
	enpSignatureImageData: string | null
	enfAccreditationNo: string | null
}

export function SubmitMonthlyBookEmailSheet({
	open,
	onOpenChange,
	bookYearKey,
	acts,
	profile,
	enpSignatureImageData,
	enfAccreditationNo,
}: SubmitMonthlyBookEmailSheetProps) {
	const bookLabel = labelForBookYearKey(bookYearKey)
	const attachmentName = `notarial-book-${bookYearKey}.pdf`
	const emailMonthlyBook = useEmailMonthlyNotarialBookMutation()
	const [subject, setSubject] = React.useState("")
	const [body, setBody] = React.useState("")
	const [submitting, setSubmitting] = React.useState(false)

	React.useEffect(() => {
		if (!open) return
		const enpName = profile?.name?.trim() || "the electronic notary public"
		const enpEmail = profile?.email?.trim()
		const submittedBy = enpEmail ? `${enpName} (${enpEmail})` : enpName
		const entryLabel = acts.length === 1 ? "1 entry" : `${acts.length} entries`
		setSubject(`Electronic Notarial Book — ${bookLabel}`)
		setBody(
			[
				"Good day,",
				"",
				`Attached is the Electronic Notarial Book for ${bookLabel} (${entryLabel}), submitted by ${submittedBy}.`,
				"",
				"Thank you.",
			].join("\n")
		)
	}, [open, bookLabel, acts.length, profile?.name, profile?.email])

	function viewLedger() {
		if (!profile) {
			toast.error("Your ENP profile is still loading. Try View again in a moment.")
			return
		}
		try {
			const html = buildNotarialRegisterHtml(acts, {
				profile,
				assetOrigin: window.location.origin,
				enpSignatureImageData,
				enfAccreditationNo: enfAccreditationNo ?? undefined,
				autoPrint: false,
				bookYearKey,
			})
			openNotarialRegisterPrintWindow(html)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not open the notarial book")
		}
	}

	async function sendBookEmail() {
		const subjectText = subject.trim()
		const bodyText = body.trim()
		if (!subjectText || !bodyText) {
			toast.error("Add a subject and a message before sending.")
			return
		}
		setSubmitting(true)
		try {
			const result = (await emailMonthlyBook.mutateAsync({
				bookYearKey,
				subject: subjectText,
				body: bodyText,
			})) as EmailMonthlyNotarialBookResult
			const notify = result.supremeCourtStatus === "submitted" ? toast.success : toast.warning
			notify(result.message, { duration: 12000 })
			onOpenChange(false)
		} catch (error) {
			toast.error(
				getOrpcMutationErrorMessage(error, "Could not email the monthly notarial book."),
				{
					duration: 10000,
				}
			)
		} finally {
			setSubmitting(false)
		}
	}

	return (
		<Sheet open={open} onOpenChange={onOpenChange}>
			<SheetContent
				side="right"
				className="w-full gap-0 overflow-y-auto data-[side=right]:w-full sm:max-w-lg data-[side=right]:sm:max-w-lg"
			>
				<SheetHeader className="border-b pr-12">
					<SheetTitle>Submit notarial book</SheetTitle>
					<SheetDescription>
						{bookLabel}. View the ledger, then submit. This emails the monthly book to ENF
						accreditation and uploads it to the Supreme Court.
					</SheetDescription>
				</SheetHeader>

				<div className="flex flex-col gap-4 p-4">
					<div className="space-y-1.5">
						<Label htmlFor="enb-send-to">Send to</Label>
						<Input id="enb-send-to" value={ENF_ACCREDITATION_EMAIL} readOnly className="bg-muted" />
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="enb-subject">Subject</Label>
						<Input
							id="enb-subject"
							value={subject}
							onChange={event => setSubject(event.target.value)}
						/>
					</div>

					<div className="space-y-1.5">
						<Label htmlFor="enb-body">Body</Label>
						<Textarea
							id="enb-body"
							value={body}
							onChange={event => setBody(event.target.value)}
							rows={8}
							className="min-h-40"
						/>
					</div>

					<div className="space-y-1.5">
						<Label>Attachment</Label>
						<div className="flex items-center gap-2 rounded-lg border px-3 py-2">
							<HugeiconsIcon icon={Pdf01Icon} className="text-muted-foreground size-5 shrink-0" />
							<div className="min-w-0 flex-1">
								<p className="truncate text-sm font-medium">{attachmentName}</p>
								<p className="text-muted-foreground text-xs">
									{acts.length === 1 ? "1 entry" : `${acts.length} entries`} in this monthly book
								</p>
							</div>
							<Button
								type="button"
								size="sm"
								variant="outline"
								className="gap-1.5"
								onClick={viewLedger}
							>
								<HugeiconsIcon icon={ViewIcon} className="size-3.5" />
								View
							</Button>
						</div>
					</div>
				</div>

				<SheetFooter className="border-t sm:flex-row sm:justify-end">
					<Button
						type="button"
						variant="outline"
						onClick={() => onOpenChange(false)}
						disabled={submitting}
					>
						Cancel
					</Button>
					<Button type="button" onClick={() => void sendBookEmail()} disabled={submitting}>
						{submitting ? (
							<>
								<Spinner className="size-4" />
								Submitting…
							</>
						) : (
							"Send"
						)}
					</Button>
				</SheetFooter>
			</SheetContent>
		</Sheet>
	)
}
