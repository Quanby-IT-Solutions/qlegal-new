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
import { prepareUploadedLedgerSignature } from "@/features/appointments/lib/normalize-enb-signature-image"

import { useLedgerSignatureQuery, useSaveLedgerSignatureMutation } from "../api/registry.hooks"

interface LedgerSignatureDialogProps {
	open: boolean
	onOpenChange: (open: boolean) => void
}

/** ENP draws or uploads their signature once; it is printed on every notarial register export. */
export function LedgerSignatureDialog({ open, onOpenChange }: LedgerSignatureDialogProps) {
	const padRef = React.useRef<EnbSignaturePadHandle | null>(null)
	const fileRef = React.useRef<HTMLInputElement | null>(null)
	const signatureQ = useLedgerSignatureQuery(open)
	const save = useSaveLedgerSignatureMutation()
	const saved = signatureQ.data?.imageData ?? null
	const [drawing, setDrawing] = React.useState(false)
	const [uploaded, setUploaded] = React.useState<string | null>(null)
	const [readingUpload, setReadingUpload] = React.useState(false)

	React.useEffect(() => {
		if (!open) return
		setDrawing(!saved)
		setUploaded(null)
	}, [open, saved])

	const handleUpload = async (file: File | undefined) => {
		if (!file) return
		setReadingUpload(true)
		try {
			setUploaded(await prepareUploadedLedgerSignature(file))
		} catch (e) {
			toast.error(e instanceof Error ? e.message : "Could not read that signature image.")
		} finally {
			setReadingUpload(false)
			if (fileRef.current) fileRef.current.value = ""
		}
	}

	const handleSave = async () => {
		const dataUrl = uploaded ?? padRef.current?.getSignatureDataUrl() ?? null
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
			setUploaded(null)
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
				) : drawing && uploaded ? (
					<div className="space-y-2">
						<p className="text-muted-foreground text-sm">Uploaded signature</p>
						<div className="flex h-36 items-center justify-center rounded-md border bg-white p-3">
							{/* eslint-disable-next-line @next/next/no-img-element -- data URL */}
							<img
								src={uploaded}
								alt="Uploaded ENP signature"
								className="max-h-full max-w-full object-contain"
							/>
						</div>
						<div className="flex justify-end">
							<Button
								type="button"
								variant="ghost"
								size="sm"
								disabled={save.isPending}
								onClick={() => setUploaded(null)}
							>
								Draw instead
							</Button>
						</div>
					</div>
				) : drawing ? (
					<div className="space-y-3">
						<EnbSignaturePad ref={padRef} disabled={save.isPending} layoutKey={open} />
						<div className="flex flex-wrap items-center justify-between gap-2">
							<p className="text-muted-foreground text-xs">or upload an image of your signature.</p>
							<Button
								type="button"
								variant="outline"
								size="sm"
								disabled={save.isPending || readingUpload}
								onClick={() => fileRef.current?.click()}
							>
								{readingUpload ? "Reading…" : "Upload signature"}
							</Button>
							<input
								ref={fileRef}
								type="file"
								accept="image/png,image/jpeg,image/webp"
								className="hidden"
								onChange={event => void handleUpload(event.target.files?.[0])}
							/>
						</div>
					</div>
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
							<Button
								onClick={() => {
									setUploaded(null)
									setDrawing(true)
								}}
								disabled={save.isPending}
							>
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
							<Button
								onClick={handleSave}
								disabled={save.isPending || readingUpload || signatureQ.isLoading}
							>
								{save.isPending ? "Saving…" : "Save signature"}
							</Button>
						</>
					)}
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
