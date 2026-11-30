"use client"

import { useRef, useState } from "react"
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

export type CeremonySignaturePayload = {
	type: "drawn" | "typed" | "uploaded" | "default"
	dataUrl: string
	clientTimezone?: string
}

type CeremonySignatureDialogProps = {
	open: boolean
	field: SigningUiField | null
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

/**
 * Platform-like apply step: open pad → Apply signature.
 *
 * Mobile ceremony shell is `z-[100]` / dock `z-[110]`. Default dialog layers
 * are `z-50` and would open behind the shell — pad looks “missing”.
 * Phone uses an edge-to-edge sheet; desktop stays a compact centered card.
 */
export function CeremonySignatureDialog({
	open,
	field,
	autoFillCount = 0,
	redo = false,
	signing = false,
	onOpenChange,
	onApply,
}: CeremonySignatureDialogProps) {
	const padRef = useRef<SignaturePadRef>(null)
	const [ready, setReady] = useState(false)
	const [padKey, setPadKey] = useState(0)
	const [saveForNext, setSaveForNext] = useState(false)

	// "Save for next time": signature fields use the saved signature, initials fields
	// the saved initials. Date and text fields have no saved mark.
	const savedKind = savedSignatureKindForField(field)
	const savedQuery = useSavedSignaturesQuery({ enabled: open && savedKind !== null })
	const saved = savedKind ? (savedQuery.data?.[savedKind] ?? null) : null
	const savedImage = savedPadImage(saved)
	const saveSaved = useSaveSavedSignatureMutation()
	const clearSaved = useDeleteSavedSignatureMutation()
	const kindWord = savedKind === "initials" ? "initials" : "signature"

	// Reset the pad each time the dialog opens or moves to another field. Adjusting state during
	// render (keyed on what changed) replaces the old reset effect without an extra commit.
	const resetKey = open ? (field?.id ?? "") : null
	const [lastResetKey, setLastResetKey] = useState<string | null>(null)
	if (resetKey !== lastResetKey) {
		setLastResetKey(resetKey)
		if (resetKey !== null) {
			setReady(false)
			setSaveForNext(false)
			setPadKey(current => current + 1)
		}
	}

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
		const payload = readPad(padRef.current)
		if (!payload) {
			toast.error("Please provide a signature using draw, type, upload, or default.")
			return
		}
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
				},
				onError: error => {
					toast.error(getOrpcMutationErrorMessage(error, `Could not clear your saved ${kindWord}.`))
				},
			}
		)
	}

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
						{field ? `${redo ? "Redo" : "Sign"} ${field.label}` : "Sign field"}
					</DialogTitle>
					<DialogDescription className="text-muted-foreground text-xs sm:text-sm">
						{redo
							? "Create a new mark for this field only. Your other fields keep their marks."
							: autoFillCount > 0
								? `Create your mark once. It also fills your ${autoFillCount} other ${field?.type === "INITIAL" ? "initials" : "signature"} ${autoFillCount === 1 ? "field" : "fields"} on this document. You can redo any one of them afterwards.`
								: "Create your mark, then apply it to this field. Complete stays off until every field is signed."}
					</DialogDescription>
				</DialogHeader>

				{/* Single scroll region so the pad is reachable on short phones. */}
				<div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4 sm:px-5 sm:py-5">
					{open ? (
						<SignaturePad
							key={padKey}
							ref={padRef}
							className="w-full"
							defaultSignature={savedImage}
							defaultTypedText={savedTypedText(saved)}
							isLoadingDefaultSignature={savedKind !== null && savedQuery.isLoading}
							onSignatureChange={hasSignature => {
								const type = padRef.current?.getSignatureType()
								setReady(hasSignature && type !== null)
							}}
						/>
					) : null}
					{open && savedKind ? (
						<div className="mt-4 flex flex-wrap items-center justify-between gap-3">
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
						{signing
							? "Applying…"
							: ready
								? autoFillCount > 0
									? `Apply to ${autoFillCount + 1} fields`
									: "Apply signature"
								: "Provide signature"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	)
}
