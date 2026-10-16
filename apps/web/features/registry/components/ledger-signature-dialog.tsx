"use client"

import * as React from "react"
import { toast } from "sonner"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import {
	EnbSignaturePad,
	type EnbSignaturePadHandle,
} from "@/features/appointments/components/meeting/enb-signature-pad"

import { useLedgerSignatureQuery, useSaveLedgerSignatureMutation } from "../api/registry.hooks"

interface LedgerSignatureDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

/** ENP draws their signature once; it is printed on every notarial register export. */
export function LedgerSignatureDialog({ open, onOpenChange }: LedgerSignatureDialogProps) {
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const signatureQ = useLedgerSignatureQuery(open)
	const save = useSaveLedgerSignatureMutation()
	const saved = signatureQ.data?.imageData ?? null
	const [drawing, setDrawing] = React.useState(false)

	React.useEffect(() => {
		if (open) setDrawing(!saved)
	}, [open, saved])

	const handleSave = async () => {
		const dataUrl = padRef.current?.getSignatureDataUrl() ?? null
		if (!dataUrl) {
			toast.error("Draw your signature first.")
			return
		}
		try {
			await save.mutateAsync(dataUrl)
			toast.success("Signature saved. It will appear on every notarial register export.")
			onOpenChange(false)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not save the signature.")
		}
	}

	const handleRemove = async () => {
		try {
			await save.mutateAsync(null)
			toast.success("Signature removed.")
			setDrawing(true)
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not remove the signature.")
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="sm:max-w-lg">
				<DialogHeader>
					<DialogTitle>ENP signature for the notarial register</DialogTitle>
					<DialogDescription>
						Printed in the &ldquo;ENP Digital Signature&rdquo; box of every exported notarial
						register and the monthly book submitted to the Supreme Court.
					</DialogDescription>
				</DialogHeader>

				{signatureQ.isLoading ? (
					<p className="text-muted-foreground text-sm">Loading…</p>
				) : drawing ? (
					<EnbSignaturePad ref={padRef} disabled={save.isPending} layoutKey={open} />
				) : saved ? (
					<div className="space-y-2">
						<div className="flex h-36 items-center justify-center rounded-md border bg-white p-3">
							{/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
							<img
								src={saved}
								alt="Saved ENP signature"
								className="max-h-full max-w-full object-contain"
							/>
						</div>
						{signatureQ.data?.updatedAt ? (
							<p className="text-muted-foreground text-xs">
								Last updated {new Date(signatureQ.data.updatedAt).toLocaleString("en-PH")}
							</p>
						) : null}
					</div>
				) : null}

				<DialogFooter className="gap-2 sm:gap-2">
					{saved && !drawing ? (
						<>
							<Button variant="ghost" onClick={handleRemove} disabled={save.isPending}>
								Remove
							</Button>
							<Button onClick={() => setDrawing(true)} disabled={save.isPending}>
								Replace signature
							</Button>
						</>
					) : (
						<>
							{saved ? (
								<Button variant="ghost" onClick={() => setDrawing(false)} disabled={save.isPending}>
									Cancel
								</Button>
							) : null}
							<Button onClick={handleSave} disabled={save.isPending || signatureQ.isLoading}>
								{save.isPending ? "Saving…" : "Save signature"}
							</Button>
						</>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
