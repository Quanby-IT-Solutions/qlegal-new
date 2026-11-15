"use client"

import { useRef, useState } from "react"
import { toast } from "sonner"

import type { SavedSignature, SavedSignatureKind } from "@repo/contracts"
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
	useDeleteSavedSignatureMutation,
	useSavedSignaturesQuery,
	useSaveSavedSignatureMutation,
} from "@/features/qsign-signing/api/saved-signature.hooks"

const KIND_LABELS: Record<SavedSignatureKind, { title: string; word: string }> = {
	signature: { title: "Signature", word: "signature" },
	initials: { title: "Initials", word: "initials" },
}

function formatSavedAt(iso: string): string {
	const date = new Date(iso)
	return Number.isNaN(date.getTime()) ? "" : date.toLocaleString()
}

/**
 * Settings → Account: view, replace or clear the mark used by "Save for next time"
 * in the signing ceremony. Shared by every role that signs.
 */
export function SavedSignatureCard() {
	const savedQuery = useSavedSignaturesQuery()
	const clearAll = useDeleteSavedSignatureMutation()
	const data = savedQuery.data
	const hasAny = Boolean(data?.signature || data?.initials)

	return (
		<Card>
			<CardHeader>
				<CardTitle>Saved signature</CardTitle>
				<CardDescription>
					Used when you tick &quot;Save for next time&quot; while signing a document. It is stored
					encrypted and only shown to you. An ENP&apos;s notarial register (ENB) signature is
					managed separately and is not affected.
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

	function handleSave() {
		const pad = padRef.current
		const type = pad?.getSignatureType() ?? null
		if (type === "drawn" || type === "uploaded") {
			const value = pad?.getSignatureData() ?? ""
			if (!value) return
			save.mutate(
				{ kind, signatureType: type, value },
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
			return
		}
		if (type === "default") {
			setEditing(false)
			return
		}
		toast.info(`Draw or upload your ${word} to save it. Typed ${word} is not saved.`)
	}

	return (
		<section className="space-y-3" aria-label={`Saved ${word}`}>
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div>
					<h3 className="text-sm font-medium">{title}</h3>
					<p className="text-muted-foreground text-xs">
						{saved
							? `Saved ${formatSavedAt(saved.updatedAt)}`
							: `No saved ${word}. Tick "Save for next time" when you sign, or add one here.`}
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
							{clear.isPending ? "Clearing…" : "Clear"}
						</Button>
					) : null}
				</div>
			</div>
			{image && !editing ? (
				<div className="bg-muted/40 flex h-24 max-w-sm items-center justify-center rounded-md border p-2">
					{/* eslint-disable-next-line @next/next/no-img-element -- data URL preview */}
					<img
						src={image}
						alt={`Your saved ${word}`}
						className="max-h-full max-w-full object-contain"
					/>
				</div>
			) : null}
			{editing ? (
				<div className="max-w-xl space-y-3">
					<SignaturePad
						ref={padRef}
						className="w-full"
						defaultSignature={image}
						onSignatureChange={hasSignature => {
							setReady(hasSignature && padRef.current?.getSignatureType() !== null)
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
