"use client"

import * as React from "react"
import type { Route } from "next"
import { useRouter } from "next/navigation"
import { format } from "date-fns"
import { toast } from "sonner"

import {
	buildNotarialCtcRequestLetter,
	NOTARIAL_CTC_REQUEST_PROCESSING_NOTE,
	type UserProfile,
} from "@repo/contracts"

import { Alert, AlertDescription } from "@/core/components/ui/alert"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { NativeSelect, NativeSelectOption } from "@/core/components/ui/native-select"
import { Spinner } from "@/core/components/ui/spinner"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { isProfileKycVerified } from "@/features/kyc/lib/profile-kyc-gate"
import { NotarialLetterPreview } from "@/features/notarial-record-requests/components/notarial-letter-preview"
import { SupportingUpload, TextField } from "@/features/signed/components/request-ctc-dialog"

import {
	useNotarialRequestEnpsQuery,
	useSubmitCtcNotarialRequestMutation,
} from "../api/notarial-requests.hooks"
import {
	ctcLetterPreviewFields,
	ctcNotarialRequestFormError,
	initialCtcNotarialRequestForm,
	toSubmitCtcNotarialRequest,
	withEnp,
	type CtcNotarialRequestFormState,
} from "../lib/ctc-notarial-request-form"
import { EntryMatchIndicator, useEntryMatch } from "./entry-match-indicator"
import { NotarialSignatureField } from "./notarial-signature-field"

const LETTER_DATE_FORMAT = "MMMM d, yyyy"

/**
 * Certified True Copy request letter, filled on the page: requester details, the ENP and ENB
 * entry number (checked live; matched or not only), uploads, optional record details, then the
 * e-signature last. The live preview is the letter that gets signed and emailed.
 */
export function CtcNotarialRequestForm() {
	const router = useRouter()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isPrincipal = profile?.role === "client" || profile?.role === "enp"
	const kycVerified = isProfileKycVerified(profile?.identityStatus)
	const enpsQ = useNotarialRequestEnpsQuery(Boolean(profile && isPrincipal))
	const submit = useSubmitCtcNotarialRequestMutation()

	const [form, setForm] = React.useState<CtcNotarialRequestFormState>(() =>
		initialCtcNotarialRequestForm({ dateOfRequest: format(new Date(), LETTER_DATE_FORMAT) })
	)
	const prefilled = React.useRef(false)
	React.useEffect(() => {
		if (!profile || prefilled.current) return
		prefilled.current = true
		const p = profile as UserProfile & { name?: string; email?: string; phone?: string | null }
		setForm(f => ({
			...f,
			requestingPartyName: f.requestingPartyName || p.name || "",
			email: f.email || p.email || "",
			contactNumber: f.contactNumber || p.phone || "",
		}))
	}, [profile])

	const match = useEntryMatch(form.enpUserId, form.entryNumber)
	const enps = React.useMemo(
		() => (enpsQ.data ?? []).filter(e => e.userId !== profile?.id),
		[enpsQ.data, profile?.id]
	)
	const enp = enps.find(e => e.userId === form.enpUserId) ?? null
	const letter = React.useMemo(
		() => buildNotarialCtcRequestLetter(ctcLetterPreviewFields(form, enp)),
		[form, enp]
	)
	const error = ctcNotarialRequestFormError(form, match.state)
	const busy = submit.isPending

	const set = <K extends keyof CtcNotarialRequestFormState>(
		key: K,
		value: CtcNotarialRequestFormState[K]
	) => setForm(f => ({ ...f, [key]: value }))
	const setRecord = (key: keyof CtcNotarialRequestFormState["record"], value: string) =>
		setForm(f => ({ ...f, record: { ...f.record, [key]: value } }))

	async function onSubmit() {
		if (error) {
			toast.error(error)
			return
		}
		try {
			const result = await submit.mutateAsync(toSubmitCtcNotarialRequest(form))
			toast.success(`Request ${result.referenceNo} sent to the ENP.`)
			router.push(`/notarial-request/${result.id}` as Route)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not send the request."))
		}
	}

	if (profileQ.isPending) return <p className="text-muted-foreground text-sm">Loading…</p>
	if (!isPrincipal || !kycVerified) {
		return (
			<Alert>
				<AlertDescription>
					{isPrincipal
						? "Complete identity verification on your Profile before requesting a Certified True Copy."
						: "Notarial requests are filed from a client account."}
				</AlertDescription>
			</Alert>
		)
	}

	return (
		<div className="grid grid-cols-1 gap-6 lg:grid-cols-[minmax(0,26rem)_minmax(0,1fr)]">
			<div className="min-w-0 space-y-5">
				<section className="space-y-3">
					<p className="text-primary text-sm font-semibold">Requesting party</p>
					<TextField id="nr-date" label="Date of request" value={form.dateOfRequest} readOnly />
					<TextField
						id="nr-name"
						label="Name of requesting party"
						value={form.requestingPartyName}
						onChange={v => set("requestingPartyName", v)}
					/>
					<TextField
						id="nr-address"
						label="Address"
						value={form.address}
						onChange={v => set("address", v)}
					/>
					<TextField
						id="nr-email"
						label="Email address"
						value={form.email}
						onChange={v => set("email", v)}
					/>
					<TextField
						id="nr-contact"
						label="Contact number"
						value={form.contactNumber}
						onChange={v => set("contactNumber", v)}
					/>
					<TextField
						id="nr-purpose"
						label="Purpose of the request"
						value={form.purpose}
						onChange={v => set("purpose", v)}
						multiline
					/>
				</section>

				<section className="space-y-3">
					<p className="text-primary text-sm font-semibold">Electronic notarial record</p>
					<div className="space-y-1.5">
						<Label htmlFor="nr-enp" className="text-xs font-medium">
							Electronic Notary Public (ENP)
						</Label>
						<NativeSelect
							id="nr-enp"
							className="w-full"
							value={form.enpUserId}
							disabled={busy || enpsQ.isPending}
							onChange={e => setForm(f => withEnp(f, e.target.value))}
						>
							<NativeSelectOption value="">
								{enpsQ.isPending ? "Loading ENPs…" : "Choose the ENP"}
							</NativeSelectOption>
							{enps.map(option => (
								<NativeSelectOption key={option.userId} value={option.userId}>
									{option.name}
									{option.commissionNo ? ` (${option.commissionNo})` : ""}
								</NativeSelectOption>
							))}
						</NativeSelect>
					</div>
					<TextField
						id="nr-entry"
						label="ENB entry number"
						value={form.entryNumber}
						onChange={v => set("entryNumber", v)}
						placeholder="As printed on the notarized document"
					/>
					<EntryMatchIndicator state={match.state} error={match.error} />
					<details className="rounded-md border p-2.5">
						<summary className="cursor-pointer text-xs font-medium">
							Record details (optional, helps the ENP verify)
						</summary>
						<div className="mt-3 space-y-3">
							<TextField
								id="nr-commission"
								label="Electronic Notarial Commission No."
								value={form.record.commissionNo}
								onChange={v => setRecord("commissionNo", v)}
							/>
							<TextField
								id="nr-date-notarization"
								label="Date of electronic notarization"
								value={form.record.dateOfNotarization}
								onChange={v => setRecord("dateOfNotarization", v)}
							/>
							<TextField
								id="nr-doc-type"
								label="Type of document notarized"
								value={form.record.documentType}
								onChange={v => setRecord("documentType", v)}
							/>
							<TextField
								id="nr-principals"
								label="Name(s) of principal(s)"
								value={form.record.principals}
								onChange={v => setRecord("principals", v)}
							/>
						</div>
					</details>
				</section>

				<section className="space-y-3">
					<p className="text-primary text-sm font-semibold">Attachments</p>
					{form.enpUserId ? (
						<>
							<SupportingUpload
								id="nr-valid-id"
								label="Valid government-issued ID (required)"
								hint="A clear copy of one valid government-issued ID."
								notaryId={form.enpUserId}
								fileObjectId={form.validIdFileObjectId}
								onUploaded={id => set("validIdFileObjectId", id)}
								disabled={busy}
							/>
							<label className="flex items-start gap-2 text-xs">
								<Checkbox
									checked={form.actingOnBehalf}
									onCheckedChange={checked =>
										setForm(f => ({
											...f,
											actingOnBehalf: checked === true,
											authorityFileObjectId: checked === true ? f.authorityFileObjectId : null,
										}))
									}
									disabled={busy}
								/>
								<span>I am acting on behalf of another person or an organization.</span>
							</label>
							{form.actingOnBehalf ? (
								<SupportingUpload
									id="nr-authority"
									label="Proof of authority (required)"
									hint="Special Power of Attorney, Secretary's Certificate or Board Resolution."
									notaryId={form.enpUserId}
									fileObjectId={form.authorityFileObjectId}
									onUploaded={id => set("authorityFileObjectId", id)}
									disabled={busy}
								/>
							) : null}
							<SupportingUpload
								id="nr-own-copy"
								label="Copy of the notarized document (optional)"
								hint="If you have it, attach your copy so the ENP can compare."
								notaryId={form.enpUserId}
								fileObjectId={form.notarizedDocumentFileObjectId}
								onUploaded={id => set("notarizedDocumentFileObjectId", id)}
								disabled={busy}
							/>
						</>
					) : (
						<p className="text-muted-foreground text-xs">
							Choose the ENP first; your files go to that ENP.
						</p>
					)}
				</section>

				<NotarialSignatureField
					value={form.signature}
					onChange={value => set("signature", value)}
					disabled={busy}
					hint="Sign last. Your signature goes on the request letter."
				/>

				<p className="text-muted-foreground text-xs leading-relaxed">
					{NOTARIAL_CTC_REQUEST_PROCESSING_NOTE}
				</p>
				{error ? <p className="text-destructive text-xs">{error}</p> : null}
				<Button
					type="button"
					className="w-full sm:w-auto"
					disabled={busy || Boolean(error)}
					onClick={onSubmit}
				>
					{busy ? <Spinner className="mr-2 size-4" /> : null}
					Sign and send request
				</Button>
			</div>

			<div className="min-w-0 overflow-hidden">
				<p className="text-muted-foreground mb-2 text-xs">Letter preview</p>
				<div className="bg-muted/40 flex justify-center rounded-lg p-2 sm:p-4">
					<NotarialLetterPreview
						document={letter}
						signatureImageDataUrl={form.signature?.imageDataUrl}
					/>
				</div>
			</div>
		</div>
	)
}
