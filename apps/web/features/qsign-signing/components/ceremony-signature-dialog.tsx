"use client"

import { useEffect, useRef, useState } from "react"
import { toast } from "sonner"

import { SignaturePad, type SignaturePadRef, type SigningUiField } from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"

export type CeremonySignaturePayload = {
	type: "drawn" | "typed" | "uploaded" | "default"
	dataUrl: string
	clientTimezone?: string
}

type CeremonySignatureDialogProps = {
	open: boolean
	field: SigningUiField | null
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
 * Keeps the meeting ceremony Dialog free of an always-on pad that silent-fails.
 */
export function CeremonySignatureDialog({
	open,
	field,
	signing = false,
	onOpenChange,
	onApply,
}: CeremonySignatureDialogProps) {
	const padRef = useRef<SignaturePadRef>(null)
	const [ready, setReady] = useState(false)
	const [padKey, setPadKey] = useState(0)

	useEffect(() => {
		if (!open) return
		setReady(false)
		setPadKey(current => current + 1)
	}, [open, field?.id])

	async function handleApply() {
		const payload = readPad(padRef.current)
		if (!payload) {
			toast.error("Please provide a signature using draw, type, upload, or default.")
			return
		}
		try {
			await onApply(payload)
			onOpenChange(false)
		} catch {
			// Caller toasts; keep dialog open so the mark is not lost.
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>{field ? `Sign ${field.label}` : "Sign field"}</DialogTitle>
					<DialogDescription>
						Create your mark, then apply it to this field. Complete stays off until every field is
						signed.
					</DialogDescription>
				</DialogHeader>
				{open ? (
					<div className="space-y-3">
						<SignaturePad
							key={padKey}
							ref={padRef}
							onSignatureChange={hasSignature => {
								const type = padRef.current?.getSignatureType()
								setReady(hasSignature && type !== null)
							}}
						/>
					</div>
				) : null}
				<DialogFooter>
					<Button type="button" variant="outline" disabled={signing} onClick={() => onOpenChange(false)}>
						Cancel
					</Button>
					<Button type="button" disabled={signing || !ready} onClick={() => void handleApply()}>
						{signing ? "Applying…" : ready ? "Apply signature" : "Provide signature"}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
