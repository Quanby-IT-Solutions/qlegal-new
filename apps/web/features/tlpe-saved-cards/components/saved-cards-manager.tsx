"use client"

import * as React from "react"
import { toast } from "sonner"

import type { TlpeSavedCard } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/core/components/ui/card"
import { Label } from "@/core/components/ui/label"
import { RadioGroup, RadioGroupItem } from "@/core/components/ui/radio-group"
import { Skeleton } from "@/core/components/ui/skeleton"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"
import {
	useDeleteTlpeSavedCardMutation,
	useSetDefaultTlpeSavedCardMutation,
	useStartTlpeCardRegistrationMutation,
	useTlpeSavedCardsQuery,
} from "@/features/tlpe-saved-cards/api/tlpe-saved-cards.hooks"

export function formatSavedCardLabel(card: Pick<TlpeSavedCard, "maskedPan" | "brandLabel">): string {
	const pan = card.maskedPan?.trim() || "••••"
	const brand = card.brandLabel?.trim()
	return brand ? `${brand} · ${pan}` : pan
}

export function SavedCardsManager({ id }: { id?: string }) {
	const cardsQ = useTlpeSavedCardsQuery()
	const startReg = useStartTlpeCardRegistrationMutation()
	const deleteCard = useDeleteTlpeSavedCardMutation()
	const setDefault = useSetDefaultTlpeSavedCardMutation()

	const cards = (cardsQ.data?.cards ?? []).filter(
		(c: { status: string }) => c.status === "active" || c.status === "pending"
	)

	async function handleAddCard() {
		try {
			const result = await startReg.mutateAsync()
			window.location.assign(result.redirectUrl)
		} catch (e) {
			toast.error(getOrpcMutationErrorMessage(e, "Could not start card registration."))
		}
	}

	return (
		<Card id={id} className="scroll-mt-24 shadow-sm">
			<CardHeader className="px-4 pb-2">
				<CardTitle className="text-base">Saved cards</CardTitle>
				<CardDescription className="text-xs">
					Register a card once with AltPayNet, then use it for later payments. Card numbers are
					never stored on QLegal.
				</CardDescription>
			</CardHeader>
			<CardContent className="space-y-3 px-4 pb-4">
				{cardsQ.isLoading ? <Skeleton className="h-16 w-full" /> : null}
				{cardsQ.isError ? (
					<p className="text-destructive text-xs" role="alert">
						Could not load saved cards.
					</p>
				) : null}
				{!cardsQ.isLoading && cards.length === 0 ? (
					<p className="text-muted-foreground text-sm">No saved cards yet.</p>
				) : null}
				<ul className="space-y-2">
					{cards.map(card => (
						<li
							key={card.id}
							className="border-foreground/10 flex flex-wrap items-center justify-between gap-2 rounded-md border px-3 py-2"
						>
							<div className="min-w-0">
								<p className="text-sm font-medium">{formatSavedCardLabel(card)}</p>
								<p className="text-muted-foreground text-xs">
									{card.status === "pending"
										? "Registration pending — finish on AltPayNet, then return here"
										: card.isDefault
											? "Default"
											: "Active"}
								</p>
							</div>
							<div className="flex shrink-0 gap-1.5">
								{card.status === "active" && !card.isDefault ? (
									<Button
										type="button"
										variant="outline"
										size="xs"
										disabled={setDefault.isPending}
										onClick={() => {
											void setDefault.mutateAsync(card.id).catch(e => {
												toast.error(
													getOrpcMutationErrorMessage(e, "Could not set default card.")
												)
											})
										}}
									>
										Make default
									</Button>
								) : null}
								<Button
									type="button"
									variant="ghost"
									size="xs"
									disabled={deleteCard.isPending}
									onClick={() => {
										void deleteCard.mutateAsync(card.id).catch(e => {
											toast.error(getOrpcMutationErrorMessage(e, "Could not delete card."))
										})
									}}
								>
									Remove
								</Button>
							</div>
						</li>
					))}
				</ul>
				<Button
					type="button"
					size="sm"
					disabled={startReg.isPending}
					onClick={() => void handleAddCard()}
				>
					{startReg.isPending ? "Opening…" : "Add card"}
				</Button>
			</CardContent>
		</Card>
	)
}

export function SavedCardPaymentPicker({
	cards,
	selectedId,
	onSelect,
	disabled,
}: {
	cards: TlpeSavedCard[]
	selectedId: string
	onSelect: (id: string) => void
	disabled?: boolean
}) {
	const active = cards.filter(c => c.status === "active")
	if (active.length === 0) return null

	return (
		<div className="border-foreground/15 space-y-2 rounded-md border px-3 py-2.5">
			<p className="text-muted-foreground text-xs font-medium">Saved cards</p>
			<p className="text-muted-foreground text-[11px]">
				Charges are scheduled shortly after you select a card; keep this page open until payment
				confirms.
			</p>
			<RadioGroup
				value={selectedId}
				onValueChange={(value: unknown) => onSelect(String(value ?? ""))}
				className="gap-2"
			>
				{active.map(card => {
					const domId = `saved-card-${card.id}`
					return (
						<div key={card.id} className="flex items-center gap-3">
							<RadioGroupItem value={card.id} id={domId} disabled={disabled} />
							<Label htmlFor={domId} className="flex-1 cursor-pointer font-normal">
								<span className="text-sm font-medium">{formatSavedCardLabel(card)}</span>
								{card.isDefault ? (
									<span className="text-muted-foreground ml-2 text-xs">Default</span>
								) : null}
							</Label>
						</div>
					)
				})}
			</RadioGroup>
		</div>
	)
}
