"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"

import type { SavedSignature, SavedSignatureKind, SavedSignatureType } from "@repo/contracts"
import { SignaturePad, type SignaturePadRef } from "@repo/signing-ui"

import { Button } from "@/core/components/ui/button"
import {
	Card,
	CardContent,
	CardDescription,
	CardHeader,
	CardTitle,
} from "@/core/components/ui/card"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	savedPadImage,
	savedTypedText,
	useDeleteSavedSignatureMutation,
	useSavedSignaturesQuery,
	useSaveSavedSignatureMutation,
} from "@/features/qsign-signing/api/saved-signature.hooks"

const KIND_LABELS: Record<SavedSignatureKind, { title: string; word: string }> = {
	signature: { title: "Signature", word: "signature" },
	initials: { title: "Initials", word: "initials" },
}

const SOURCE_LABELS: Record<SavedSignatureType, string> = {
	uploaded: "Uploaded",
	drawn: "Drawn",
	typed: "Typed",
}

function formatSavedAt(iso: string): string {
	const date = new Date(iso)
	return Number.isNaN(date.getTime()) ? "" : date.toLocaleString()
}

/**
 * Profile and Settings: view, replace, or remove the mark used when signing a
 * notarization. Shared by the ENP and the client/principal.
 */
export function SavedSignatureCard() {
	const savedQuery = useSavedSignaturesQuery()
	const clearAll = useDeleteSavedSignatureMutation()
	const data = savedQuery.data
	const hasAny = Boolean(data?.signature || data?.initials)

	return (
		<Card>
			<CardHeader>
				<CardTitle>Signature</CardTitle>
				<CardDescription>
					Save a signature in advance so you can apply it during notarization. Upload a PNG or
					JPG, draw one, or type your name. It is stored encrypted and only shown to you. An
					ENP&apos;s notarial register (ENB) signature is managed separately and is not affected.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-6">
				{savedQuery.isLoading ? (
					<p className="text-muted-foreground text-sm">Loading saved signature…</p>
				) : null}
				{savedQuery.isError ? (
					<p className="text-destructive text-sm">Could not load your saved signature.</p>
				) : null}
				{data ? (
					<>
						<SavedMarkRow kind="signature" saved={data.signature} />
						<SavedMarkRow kind="initials" saved={data.initials} />
						{hasAny ? (
							<Button
								type="button"
								variant="outline"
								disabled={clearAll.isPending}
								onClick={() =>
									clearAll.mutate(
										{},
										{
											onSuccess: () => toast.success("Saved signature and initials cleared."),
											onError: error =>
												toast.error(
													getOrpcMutationErrorMessage(error, "Could not clear your saved marks.")
												),
										}
									)
								}
							>
								{clearAll.isPending ? "Clearing…" : "Clear both"}
							</Button>
						) : null}
					</>
				) : null}
			</CardContent>
		</Card>
	)
}

function SavedMarkRow({ kind, saved }: { kind: SavedSignatureKind; saved: SavedSignature | null }) {
	const { title, word } = KIND_LABELS[kind]
	const padRef = useRef<SignaturePadRef>(null)
	const [editing, setEditing] = useState(false)
	const [ready, setReady] = useState(false)
	const save = useSaveSavedSignatureMutation()
	const clear = useDeleteSavedSignatureMutation()
	const image = savedPadImage(saved)
	const typed = savedTypedText(saved)

	function handleSave() {
		const pad = padRef.current
		const type = pad?.getSignatureType() ?? null
		if (type === "drawn" || type === "uploaded") {
			const value = pad?.getSignatureData() ?? ""
			if (!value) return
			persist(type, value)
			return
		}
		if (type === "typed") {
			const value = pad?.getSignatureText().trim() ?? ""
			if (!value) {
				toast.info(`Type your name to save this ${word}.`)
				return
			}
			persist("typed", value)
			return
		}
		if (type === "default") {
			setEditing(false)
			return
		}
		toast.info(`Upload, draw, or type your ${word} to save it.`)
	}

	function persist(signatureType: SavedSignatureType, value: string) {
		save.mutate(
			{ kind, signatureType, value },
			{
				onSuccess: () => {
					toast.success(`Saved ${word} updated.`)
					setEditing(false)
					setReady(false)
				},
				onError: error =>
					toast.error(getOrpcMutationErrorMessage(error, `Could not save your ${word}.`)),
			}
		)
	}

	return (
		<section className="space-y-3" aria-label={`Saved ${word}`}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h3 className="text-sm font-medium">{title}</h3>
					<p className="text-muted-foreground text-xs">
						{saved
							? `${SOURCE_LABELS[saved.signatureType]} · saved ${formatSavedAt(saved.updatedAt)}`
							: `No saved ${word} yet. Upload a PNG or JPG, draw one, or type your name.`}
					</p>
				</div>
				<div className="flex flex-wrap gap-2">
					<Button
						type="button"
						variant="outline"
						size="sm"
						onClick={() => {
							setEditing(current => !current)
							setReady(false)
						}}
					>
						{editing ? "Cancel" : saved ? "Replace" : "Add"}
					</Button>
					{saved ? (
						<Button
							type="button"
							variant="ghost"
							size="sm"
							disabled={clear.isPending}
							onClick={() =>
								clear.mutate(
									{ kind },
									{
										onSuccess: () => toast.success(`Saved ${word} cleared.`),
										onError: error =>
											toast.error(
												getOrpcMutationErrorMessage(error, `Could not clear your saved ${word}.`)
											),
									}
								)
							}
						>
							{clear.isPending ? "Removing…" : "Remove"}
						</Button>
					) : null}
				</div>
			</div>
			{!editing ? (
				<div className="bg-muted/40 flex h-24 max-w-sm items-center justify-center rounded-md border p-2">
					{image ? (
						// eslint-disable-next-line @next/next/no-img-element -- data URL preview
						<img
							src={image}
							alt={`Your saved ${word}`}
							className="max-h-full max-w-full object-contain"
						/>
					) : typed ? (
						<p className="text-foreground font-serif text-2xl font-semibold">{typed}</p>
					) : (
						<p className="text-muted-foreground text-xs">No signature saved yet</p>
					)}
				</div>
			) : null}
			{editing ? (
				<div className="max-w-xl space-y-3">
					<SignaturePad
						ref={padRef}
						className="w-full"
						defaultSignature={image}
						defaultTypedText={typed}
						onSignatureChange={hasSignature => {
							const type = padRef.current?.getSignatureType()
							setReady(hasSignature && type !== null && type !== "default")
						}}
					/>
					<Button type="button" disabled={!ready || save.isPending} onClick={handleSave}>
						{save.isPending ? "Saving…" : `Save ${word}`}
					</Button>
				</div>
			) : null}
		</section>
	)
}
