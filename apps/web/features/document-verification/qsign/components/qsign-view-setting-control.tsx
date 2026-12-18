"use client"

import * as React from "react"
import { toast } from "sonner"

import type { VerifierViewMode, VerifierViewSetting } from "@repo/contracts"

import { Checkbox } from "@/core/components/ui/checkbox"
import { Label } from "@/core/components/ui/label"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Spinner } from "@/core/components/ui/spinner"
import { cn } from "@/core/lib/utils"

import {
	fetchViewSetting,
	remainingLabel,
	updateViewSetting,
	viewModeLabel,
} from "../lib/document-view-setting-client"
import { formatManilaDateTime } from "../lib/format"

import "./sc-verification.css"

const MODES: Array<{ value: VerifierViewMode; label: string }> = [
	{ value: "always", label: "Always" },
	{ value: "24h", label: "For 24 hours" },
	{ value: "1w", label: "For 1 week" },
	{ value: "off", label: "Off — verifiers see the record only" },
]

interface QsignViewSettingControlProps {
	/** `QS-XXXXX-XXXXX` of the sealed document. */
	code: string
	/** Tags the change in the access log (`enb` from the notarial book, else dashboard). */
	via?: "enb"
	className?: string
}

function statusLine(setting: VerifierViewSetting): string {
	if (setting.mode === "always") return "Anyone who scans the QR can open the full document."
	if (setting.mode === "off")
		return "Verifiers see only the public record. Anyone with the document password, the parties and the notary can still open it."
	const left = remainingLabel(setting.expiresAt)
	return left
		? `Open to verifiers until ${formatManilaDateTime(setting.expiresAt)} (${left}).`
		: "The viewing window has ended, so this now works like Off."
}

/**
 * Screen 7a: Restyled Document Access Authorization / Consent for QR Code Verification
 * (SC p.2) for the principal (Notarized page) and the ENP (notarial book).
 * Keeps the existing post-seal save behavior with the 4 modes as 48px radios, 2 SC
 * disclosure checkboxes, Reset/Confirm actions, and "Last changed".
 */
export function QsignViewSettingControl({ code, via, className }: QsignViewSettingControlProps) {
	const baseId = React.useId()
	const [setting, setSetting] = React.useState<VerifierViewSetting | null>(null)
	const [draftMode, setDraftMode] = React.useState<VerifierViewMode | null>(null)
	const [consentAutoIssue, setConsentAutoIssue] = React.useState(true)
	const [consentTrail, setConsentTrail] = React.useState(true)
	const [error, setError] = React.useState<string | null>(null)
	const [saving, setSaving] = React.useState(false)

	React.useEffect(() => {
		let cancelled = false
		setSetting(null)
		setDraftMode(null)
		setError(null)
		void fetchViewSetting(code).then(
			result => {
				if (cancelled) return
				setSetting(result)
				setDraftMode(result.mode)
				const enabled = result.mode !== "off"
				setConsentAutoIssue(enabled)
				setConsentTrail(enabled)
			},
			e => {
				if (!cancelled) setError(e instanceof Error ? e.message : "Could not load this setting.")
			}
		)
		return () => {
			cancelled = true
		}
	}, [code])

	const selectedMode = draftMode ?? setting?.mode ?? "off"
	const needsConsent = selectedMode !== "off"
	const consentValid = !needsConsent || (consentAutoIssue && consentTrail)
	const isDirty = setting !== null && selectedMode !== setting.mode

	async function handleConfirm() {
		if (!setting || !consentValid) return
		setSaving(true)
		try {
			const result = await updateViewSetting(code, selectedMode, via)
			setSetting(result)
			setDraftMode(result.mode)
			toast.success(`Viewing set to ${viewModeLabel(selectedMode).toLowerCase()}`)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not save this setting")
		} finally {
			setSaving(false)
		}
	}

	function handleReset() {
		if (!setting) return
		setDraftMode(setting.mode)
		const enabled = setting.mode !== "off"
		setConsentAutoIssue(enabled)
		setConsentTrail(enabled)
	}

	return (
		<div
			className={cn(
				"sc-verify-root min-w-0 overflow-hidden rounded-2xl border border-[#D6DCE8] bg-white text-[#3A3F4B] shadow-[0_1px_2px_rgba(11,42,104,0.06)]",
				className
			)}
		>
			{/* SC Header Band */}
			<div className="bg-[#0B2A68] px-4 py-3.5 text-white sm:px-5">
				<div className="text-xs font-semibold text-white/90 sm:text-sm">
					Document Access Authorization
				</div>
				<div className="text-base font-extrabold tracking-[0.01em] sm:text-lg">
					Consent for QR Code Verification
				</div>
			</div>

			<div className="space-y-4 p-4 text-sm sm:p-5">
				<p className="leading-relaxed text-[#3A3F4B]">
					To facilitate verification of your printed electronic notarized document, you may
					authorize this facility to automatically issue access codes to persons who request to view
					the complete document through the QR Code scanning verification process.
				</p>

				<div>
					<h3 className="text-sm font-bold text-[#0B2A68]">What does this authorization mean?</h3>
					<ul className="mt-2 space-y-2 text-xs leading-relaxed text-[#3A3F4B] sm:text-[13px]">
						<li className="flex items-start gap-2.5">
							<span
								aria-hidden
								className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#1B7A3A] text-[11px] font-extrabold text-white"
							>
								1
							</span>
							<span>
								<strong className="text-[#0B2A68]">QR Code Verification.</strong> Anyone who scans
								the verification QR Code may view the verification status and basic metadata:
								Document Type/Title, Date of Notarization, Name of Parties, Name of ENP/Roll Number,
								ENB Entry Number, and Notarial Registry ID Number.
							</span>
						</li>
						<li className="flex items-start gap-2.5">
							<span
								aria-hidden
								className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#1B7A3A] text-[11px] font-extrabold text-white"
							>
								2
							</span>
							<span>
								<strong className="text-[#0B2A68]">Automatic Access Code Issuance.</strong> The
								verifier may request an access code through a declared email address (mobile number:
								coming soon). You will receive an email with the verifier&apos;s name and verified
								email for each access.
							</span>
						</li>
						<li className="flex items-start gap-2.5">
							<span
								aria-hidden
								className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#1B7A3A] text-[11px] font-extrabold text-white"
							>
								3
							</span>
							<span>
								<strong className="text-[#0B2A68]">Access to the Complete Document.</strong> After a
								valid access code, the verifier may view (not download) the eNotarized document.
							</span>
						</li>
						<li className="flex items-start gap-2.5">
							<span
								aria-hidden
								className="mt-0.5 inline-flex size-5 shrink-0 items-center justify-center rounded-full bg-[#1B7A3A] text-[11px] font-extrabold text-white"
							>
								4
							</span>
							<span>
								<strong className="text-[#0B2A68]">Verification Trail.</strong> All verification and
								access activities are recorded: date and time, activity, result, and user/session
								information.
							</span>
						</li>
					</ul>
				</div>

				{error ? (
					<p role="alert" className="text-xs font-semibold text-[#B3141A]">
						{error}
					</p>
				) : !setting ? (
					<Skeleton className="h-32 w-full rounded-xl" />
				) : (
					<>
						{/* 4 Existing Modes as 48px Full-Row Radios */}
						<fieldset className="flex flex-col gap-2 border-0 p-0" disabled={saving}>
							<legend className="mb-2 text-sm font-bold text-[#0B2A68]">
								Who can open the full document? <span className="text-[#B3141A]">*</span>
							</legend>
							<div className="grid gap-2">
								{MODES.map(option => {
									const active = selectedMode === option.value
									return (
										<label
											key={option.value}
											className={cn(
												"flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-3.5 text-sm font-semibold transition-colors has-[:focus-visible]:outline-[3px] has-[:focus-visible]:outline-offset-[3px] has-[:focus-visible]:outline-[#2F6BFF]",
												active
													? "border-[#0B2A68] bg-[#F3F6FB] text-[#0B2A68]"
													: "border-[#D6DCE8] bg-white text-[#3A3F4B] hover:border-[#0B2A68]/50",
												saving && "cursor-not-allowed opacity-60"
											)}
										>
											<input
												type="radio"
												name={`${baseId}-view-mode`}
												value={option.value}
												checked={active}
												disabled={saving}
												onChange={() => setDraftMode(option.value)}
												className="sr-only"
											/>
											<span
												aria-hidden
												className={cn(
													"inline-flex size-[22px] shrink-0 items-center justify-center rounded-full border-2",
													active ? "border-[#0B2A68]" : "border-[#64748B]"
												)}
											>
												{active ? <span className="size-2.5 rounded-full bg-[#0B2A68]" /> : null}
											</span>
											<span>{option.label}</span>
										</label>
									)
								})}
							</div>
						</fieldset>

						{/* 2 SC Disclosure Checkboxes */}
						<div className="space-y-3 pt-1">
							<div className="flex items-start gap-3">
								<Checkbox
									id={`${baseId}-consent-1`}
									checked={consentAutoIssue}
									disabled={saving}
									onCheckedChange={checked => setConsentAutoIssue(checked === true)}
									className="sc-focus-ring mt-0.5 size-6 rounded-md border-2 border-[#64748B] data-[state=checked]:border-[#0B2A68] data-[state=checked]:bg-[#0B2A68]"
								/>
								<Label
									htmlFor={`${baseId}-consent-1`}
									className="cursor-pointer text-xs leading-snug font-normal text-[#3A3F4B] sm:text-sm"
								>
									I authorize this facility to automatically issue access codes to persons requesting
									access to my eNotarized document through the prescribed QR code verification
									process.
								</Label>
							</div>
							<div className="flex items-start gap-3">
								<Checkbox
									id={`${baseId}-consent-2`}
									checked={consentTrail}
									disabled={saving}
									onCheckedChange={checked => setConsentTrail(checked === true)}
									className="sc-focus-ring mt-0.5 size-6 rounded-md border-2 border-[#64748B] data-[state=checked]:border-[#0B2A68] data-[state=checked]:bg-[#0B2A68]"
								/>
								<Label
									htmlFor={`${baseId}-consent-2`}
									className="cursor-pointer text-xs leading-snug font-normal text-[#3A3F4B] sm:text-sm"
								>
									I understand that successful access code validation will allow the verifier to
									view the complete eNotarized document, and that verification and access activities
									will be recorded in the verification trail.
								</Label>
							</div>
							{needsConsent && !consentValid ? (
								<p role="alert" className="text-xs font-semibold text-[#B3141A]">
									Please check both authorization statements above before confirming.
								</p>
							) : null}
						</div>

						{/* Actions */}
						<div className="flex flex-col gap-2.5 pt-1 sm:flex-row sm:flex-wrap">
							{isDirty ? (
								<button
									type="button"
									disabled={saving}
									onClick={handleReset}
									className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center rounded-xl border-2 border-[#0B2A68] bg-white px-5 text-sm font-bold text-[#0B2A68] transition-colors hover:bg-[#EEF1F6] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
								>
									Back
								</button>
							) : null}
							<button
								type="button"
								disabled={saving || !consentValid || (!isDirty && selectedMode === setting.mode)}
								onClick={() => void handleConfirm()}
								className="sc-focus-ring inline-flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border-2 border-[#0B2A68] bg-[#0B2A68] px-6 text-sm font-bold text-white transition-colors hover:bg-[#082052] disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
							>
								{saving ? <Spinner className="size-4" /> : null}
								{saving ? "Saving…" : "Confirm"}
							</button>
						</div>

						<div className="space-y-1 text-xs text-[#5B6170]">
							<p>{statusLine(setting)}</p>
							{setting.changedAt ? (
								<p>
									Last changed {formatManilaDateTime(setting.changedAt)} · You can change this any
									time in Signed documents → Viewing.
								</p>
							) : null}
						</div>
					</>
				)}
			</div>
		</div>
	)
}
