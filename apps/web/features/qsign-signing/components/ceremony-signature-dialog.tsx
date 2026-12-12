"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { SignaturePad, type SignaturePadRef, type SigningUiField } from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { Label } from "@/core/components/ui/label"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import { cn } from "@/core/lib/utils"

import {
	savedPadImage,
	savedSignatureKindForField,
	savedTypedText,
	useDeleteSavedSignatureMutation,
	useSavedSignaturesQuery,
	useSaveSavedSignatureMutation,
} from "../api/saved-signature.hooks"
import {
	defaultCeremonyNameValue,
	formatCeremonyDateValue,
	normalizeCeremonyInitials,
	todayDateInputValue,
} from "../lib/ceremony-field-value"

export type CeremonySignaturePayload = {
	type: "drawn" | "typed" | "uploaded" | "default"
	dataUrl: string
	clientTimezone?: string
}

type CeremonySignatureDialogProps = {
	open: boolean
	field: SigningUiField | null
	/** Account / roster display name — prefills Name fields only. */
	signerName?: string | null
	/**
	 * How many of the signer's other unsigned fields this first mark also fills.
	 * Signatures and initials are counted apart.
	 */
	autoFillCount?: number
	/** Per-field redo: the field already has a mark that this one replaces. */
	redo?: boolean
	signing?: boolean
	onOpenChange: (open: boolean) => void
	onApply: (payload: CeremonySignaturePayload) => Promise<void>
}

function clientTimezone(): string | undefined {
	try {
		return Intl.DateTimeFormat().resolvedOptions().timeZone
	} catch {
		return undefined
	}
}

function readPad(pad: SignaturePadRef | null): CeremonySignaturePayload | null {
	if (!pad) return null
	const type = pad.getSignatureType()
	if (!type) return null
	const dataUrl = type === "typed" ? pad.getSignatureText() : (pad.getSignatureData() ?? "")
	if (!dataUrl?.trim()) return null
	return { type, dataUrl, clientTimezone: clientTimezone() }
}

function fieldVerb(type: SigningUiField["type"] | undefined): string {
	if (type === "INITIAL") return "initials"
	if (type === "DATE") return "date"
	if (type === "NAME") return "name"
	if (type === "TEXT" || type === "EMAIL") return "text"
	return "signature"
}

function applyLabel(args: {
	type: SigningUiField["type"] | undefined
	ready: boolean
	signing: boolean
	autoFillCount: number
}): string {
	if (args.signing) return "Applying…"
	const noun = fieldVerb(args.type)
	if (!args.ready) {
		if (args.type === "DATE") return "Choose a date"
		if (args.type === "NAME") return "Enter name"
		if (args.type === "TEXT" || args.type === "EMAIL") return "Enter text"
		if (args.type === "INITIAL") return "Enter initials"
		return "Provide signature"
	}
	if (args.autoFillCount > 0) return `Apply to ${args.autoFillCount + 1} fields`
	if (args.type === "SIGNATURE") return "Apply signature"
	return `Apply ${noun}`
}

/**
 * Platform-like apply step: open the right control for the field type → Apply.
 *
 * Signature keeps draw / type / upload. Initials, text, and date are typed values
 * only (initials uppercase+bold, date defaults to today).
 *
 * Mobile ceremony shell is `z-[100]` / dock `z-[110]`. Default dialog layers
 * are `z-50` and would open behind the shell — pad looks “missing”.
 * Phone uses an edge-to-edge sheet; desktop stays a compact centered card.
 */
export function CeremonySignatureDialog({
	open,
	field,
	signerName = null,
	autoFillCount = 0,
	redo = false,
	signing = false,
	onOpenChange,
	onApply,
}: CeremonySignatureDialogProps) {
	const fieldType = field?.type
	const isSignature = fieldType === "SIGNATURE" || fieldType === undefined
	const isInitials = fieldType === "INITIAL"
	const isName = fieldType === "NAME"
	const isText = fieldType === "TEXT" || fieldType === "EMAIL"
	const isTypedPlainField = isName || isText
	const isDate = fieldType === "DATE"

	const padRef = useRef<SignaturePadRef>(null)
	const [ready, setReady] = useState(false)
	const [padKey, setPadKey] = useState(0)
	const [saveForNext, setSaveForNext] = useState(false)
	const [textValue, setTextValue] = useState("")
	const [initialsValue, setInitialsValue] = useState("")
	const [dateValue, setDateValue] = useState(todayDateInputValue)

	// "Save for next time": signature fields use the saved signature, initials fields
	// the saved initials. Date and text fields have no saved mark.
	const savedKind = savedSignatureKindForField(field)
	const savedQuery = useSavedSignaturesQuery({ enabled: open && savedKind !== null })
	const saved = savedKind ? (savedQuery.data?.[savedKind] ?? null) : null
	const hasSavedMark = Boolean(saved)
	const savedImage = savedPadImage(saved)
	const savedTyped = savedTypedText(saved)
	const saveSaved = useSaveSavedSignatureMutation()
	const clearSaved = useDeleteSavedSignatureMutation()
	const kindWord = savedKind === "initials" ? "initials" : "signature"

	// Reset the control each time the dialog opens or moves to another field.
	const resetKey = open ? (field?.id ?? "") : null
	const [lastResetKey, setLastResetKey] = useState<string | null>(null)
	if (resetKey !== lastResetKey) {
		setLastResetKey(resetKey)
		if (resetKey !== null) {
			setReady(false)
			// Already opted in: keep the checkbox on when a profile mark exists.
			setSaveForNext(hasSavedMark)
			setPadKey(current => current + 1)
			const nextText = isName ? defaultCeremonyNameValue(signerName) : ""
			setTextValue(nextText)
			setInitialsValue("")
			setDateValue(todayDateInputValue())
			if (isDate) setReady(true)
			if (isTypedPlainField) setReady(nextText.length > 0)
			if (isInitials) setReady(false)
		}
	}

	// Prefill typed initials once the saved mark loads (query usually finishes after open).
	useEffect(() => {
		if (!open || !isInitials) return
		const typed = normalizeCeremonyInitials(savedTyped ?? "")
		if (!typed) return
		setInitialsValue(current => (current.trim() ? current : typed))
		setReady(current => current || typed.length > 0)
	}, [open, isInitials, savedTyped])

	// Profile already has this mark (or it arrived after open): leave the save checkbox on.
	useEffect(() => {
		if (!open || savedKind === null || !hasSavedMark) return
		setSaveForNext(true)
	}, [open, resetKey, savedKind, hasSavedMark])

	// Runs after the mark is applied, so a failed save never blocks signing.
	async function rememberMark(payload: CeremonySignaturePayload) {
		if (!saveForNext || !savedKind) return
		if (payload.type !== "drawn" && payload.type !== "typed" && payload.type !== "uploaded") return
		try {
			await saveSaved.mutateAsync({
				kind: savedKind,
				signatureType: payload.type,
				value: payload.dataUrl,
			})
			toast.success(`Your ${kindWord} is saved to your profile.`)
		} catch (error) {
			toast.error(getOrpcMutationErrorMessage(error, `Could not save your ${kindWord}.`))
		}
	}

	async function handleApply() {
		let payload: CeremonySignaturePayload | null = null
		if (isSignature) {
			payload = readPad(padRef.current)
			if (!payload) {
				toast.error("Please provide a signature using draw, type, upload, or default.")
				return
			}
		} else if (isInitials) {
			const value = normalizeCeremonyInitials(initialsValue).trim()
			if (!value) {
				toast.error("Enter your initials.")
				return
			}
			payload = { type: "typed", dataUrl: value, clientTimezone: clientTimezone() }
		} else if (isTypedPlainField) {
			const value = textValue.trim()
			if (!value) {
				toast.error(isName ? "Enter a name for this field." : "Enter text for this field.")
				return
			}
			payload = { type: "typed", dataUrl: value, clientTimezone: clientTimezone() }
		} else if (isDate) {
			if (!dateValue) {
				toast.error("Choose a date.")
				return
			}
			payload = {
				type: "typed",
				dataUrl: formatCeremonyDateValue(dateValue),
				clientTimezone: clientTimezone(),
			}
		}
		if (!payload) return
		try {
			await onApply(payload)
		} catch {
			// Caller toasts; keep dialog open so the mark is not lost.
			return
		}
		onOpenChange(false)
		void rememberMark(payload)
	}

	function handleClearSaved() {
		if (!savedKind) return
		clearSaved.mutate(
			{ kind: savedKind },
			{
				onSuccess: () => {
					toast.success(`Saved ${kindWord} cleared.`)
					setPadKey(current => current + 1)
					setReady(false)
					if (isInitials) {
						setInitialsValue("")
					}
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, `Could not clear your saved ${kindWord}.`))
				},
			}
		)
	}

	const titleNoun = fieldVerb(fieldType)
	const description = redo
		? `Create a new ${titleNoun} for this field only. Your other fields keep their marks.`
		: autoFillCount > 0
			? `Enter your ${titleNoun} once. It also fills your ${autoFillCount} other ${
					fieldType === "INITIAL" ? "initials" : "signature"
				} ${autoFillCount === 1 ? "field" : "fields"} on this document. You can redo any one of them afterwards.`
			: isSignature
				? "Create your mark, then apply it to this field. Complete stays off until every field is signed."
				: isDate
					? "Confirm or change the date, then apply it to this field."
					: isInitials
						? "Type your initials. They are saved in bold capitals."
						: isName
							? "Confirm or edit your printed name, then apply it to this field."
							: "Type the text for this field, then apply it."

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			{/* `dvh`, not `vh`: mobile Safari `vh` is the large viewport (URL bar
			    hidden), so a tall dialog clips under the chrome. */}
			<DialogContent
				overlayClassName="z-[120]"
				className={cn(
					// Override DialogContent's default `sm:max-w-sm`.
					"z-[120] flex w-[min(100vw-1.5rem,36rem)] max-w-xl flex-col gap-0 overflow-hidden p-0 sm:max-w-xl",
					// Phone: edge-to-edge sheet. Desktop: compact centered card.
					"max-sm:inset-0 max-sm:h-dvh max-sm:max-h-none max-sm:w-screen max-sm:max-w-none max-sm:translate-x-0 max-sm:translate-y-0 max-sm:rounded-none max-sm:border-0",
					"sm:max-h-[min(88dvh,40rem)]"
				)}
			>
				<DialogHeader className="shrink-0 gap-1 border-b px-4 py-3 pr-12 sm:px-5 sm:py-4">
					<DialogTitle className="truncate text-base font-semibold sm:text-lg">
						{field
							? `${redo ? "Redo" : isSignature ? "Sign" : "Fill"} ${field.label}`
							: "Fill field"}
					</DialogTitle>
					<DialogDescription className="text-muted-foreground text-xs sm:text-sm">
						{description}
					</DialogDescription>
				</DialogHeader>

				{/* Single scroll region so the control is reachable on short phones. */}
				<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 sm:py-5">
					{open && isSignature ? (
						<SignaturePad
							key={padKey}
							ref={padRef}
							className="w-full"
							defaultSignature={savedImage}
							defaultTypedText={savedTyped}
							isLoadingDefaultSignature={savedKind !== null && savedQuery.isLoading}
							onSignatureChange={hasSignature => {
								const type = padRef.current?.getSignatureType()
								setReady(hasSignature && type !== null)
							}}
						/>
					) : null}

					{open && isInitials ? (
						<div className="space-y-2">
							<Label htmlFor="ceremony-initials" className="text-sm">
								Initials
							</Label>
							<Input
								id="ceremony-initials"
								autoFocus
								autoComplete="off"
								spellCheck={false}
								maxLength={12}
								value={initialsValue}
								disabled={signing}
								placeholder="JD"
								className="h-14 text-center font-sans text-3xl font-bold tracking-[0.2em] uppercase"
								onChange={event => {
									const next = normalizeCeremonyInitials(event.target.value)
									setInitialsValue(next)
									setReady(next.trim().length > 0)
								}}
							/>
							<p className="text-muted-foreground text-xs">
								Letters only. Lowercase keys become capitals automatically.
							</p>
						</div>
					) : null}

					{open && isTypedPlainField ? (
						<div className="space-y-2">
							<Label htmlFor="ceremony-text" className="text-sm">
								{field?.label?.trim() || (isName ? "Name" : "Text")}
							</Label>
							<Input
								id="ceremony-text"
								autoFocus
								autoComplete={isName ? "name" : "off"}
								value={textValue}
								disabled={signing}
								placeholder={isName ? "Printed name" : "Enter text"}
								className="h-11"
								onChange={event => {
									const next = event.target.value
									setTextValue(next)
									setReady(next.trim().length > 0)
								}}
							/>
							{isName && defaultCeremonyNameValue(signerName) ? (
								<p className="text-muted-foreground text-xs">
									Prefills from your account name — edit if needed.
								</p>
							) : null}
						</div>
					) : null}

					{open && isDate ? (
						<div className="space-y-2">
							<Label htmlFor="ceremony-date" className="text-sm">
								Date
							</Label>
							<Input
								id="ceremony-date"
								type="date"
								autoFocus
								value={dateValue}
								disabled={signing}
								className="h-11"
								onChange={event => {
									const next = event.target.value
									setDateValue(next)
									setReady(Boolean(next))
								}}
							/>
							<p className="text-muted-foreground text-xs">
								Defaults to today
								{dateValue ? ` · applies as ${formatCeremonyDateValue(dateValue)}` : ""}.
							</p>
						</div>
					) : null}

					{open && savedKind && (isSignature || isInitials) ? (
						<div className="mt-4 flex flex-wrap items-center justify-between gap-3">
							{isSignature || (isInitials && initialsValue.trim()) ? (
								<div className="flex items-center gap-2">
									<Checkbox
										id="ceremony-save-signature"
										checked={saveForNext}
										disabled={signing}
										onCheckedChange={value => setSaveForNext(value === true)}
									/>
									<Label htmlFor="ceremony-save-signature" className="text-sm font-normal">
										Save this {kindWord} to my profile
									</Label>
								</div>
							) : (
								<div />
							)}
							{saved ? (
								<Button
									type="button"
									variant="ghost"
									size="sm"
									disabled={signing || clearSaved.isPending}
									onClick={handleClearSaved}
								>
									{clearSaved.isPending ? "Clearing…" : `Clear saved ${kindWord}`}
								</Button>
							) : null}
						</div>
					) : null}
				</div>

				{/* Sticky actions — never buried under pad scroll. */}
				<div className="bg-background flex shrink-0 items-center gap-2 border-t px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] sm:gap-3 sm:px-5 sm:pt-4 sm:pb-4">
					<Button
						type="button"
						variant="outline"
						className="h-11 shrink-0 sm:h-10"
						disabled={signing}
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button
						type="button"
						className="h-11 min-w-0 flex-1 sm:h-10 sm:flex-none sm:px-6"
						disabled={signing || !ready}
						onClick={() => void handleApply()}
					>
						{applyLabel({ type: fieldType, ready, signing, autoFillCount })}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	)
}
