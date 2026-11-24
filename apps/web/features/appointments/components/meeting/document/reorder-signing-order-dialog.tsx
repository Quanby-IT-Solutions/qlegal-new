"use client"

import * as React from "react"
import { ArrowDown01Icon, ArrowUp01Icon, Loading03Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import type { ListMeetingDocumentSignersResult } from "@repo/contracts"

import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogFooter,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { getOrpcMutationErrorMessage } from "@/core/lib/orpc-error-message"

import {
	moveSigningOrder,
	pendingSignerUserIdsFromOrder,
	pinnedFirstSignerId,
	type SigningOrderOptions,
} from "./signing-order"

type RosterSigner = ListMeetingDocumentSignersResult["signers"][number]

export function ReorderSigningOrderDialog({
	open,
	onOpenChange,
	signers,
	enpUserId,
	sessionMode,
	clientUserId,
	isSaving,
	onSave,
}: {
	open: boolean
	onOpenChange: (open: boolean) => void
	signers: RosterSigner[]
	enpUserId?: string
	sessionMode?: SigningOrderOptions["sessionMode"]
	clientUserId?: string
	isSaving: boolean
	onSave: (pendingSignerUserIds: string[]) => Promise<void>
}) {
	const sorted = React.useMemo(
		() => [...signers].sort((a, b) => a.sequence - b.sequence),
		[signers]
	)

	const signedUserIds = React.useMemo(
		() => new Set(sorted.filter(s => s.status === "signed").map(s => s.userId)),
		[sorted]
	)

	const [order, setOrder] = React.useState<string[]>(() => sorted.map(s => s.userId))
	const [error, setError] = React.useState<string | null>(null)

	React.useEffect(() => {
		if (!open) return
		setOrder(sorted.map(s => s.userId))
		setError(null)
	}, [open, sorted])

	const byId = React.useMemo(() => new Map(sorted.map(s => [s.userId, s] as const)), [sorted])

	const orderOptions = React.useMemo<SigningOrderOptions>(
		() => ({
			enpUserId,
			uploaderUserId: clientUserId,
			sessionMode,
			signerAdmissionMode: "shared_room",
		}),
		[clientUserId, enpUserId, sessionMode]
	)

	const pinnedFirstId = pinnedFirstSignerId(order, orderOptions)
	const reorderableCount = enpUserId ? Math.max(order.length - 1, 0) : order.length

	const move = (index: number, direction: -1 | 1) => {
		setOrder(prev =>
			moveSigningOrder(prev, index, direction, {
				...orderOptions,
				lockedUserIds: signedUserIds,
			})
		)
	}

	const handleSave = async () => {
		setError(null)
		const pendingSignerUserIds = pendingSignerUserIdsFromOrder(order, {
			signedUserIds,
			enpUserId,
		})
		try {
			await onSave(pendingSignerUserIds)
			onOpenChange(false)
		} catch (e) {
			setError(getOrpcMutationErrorMessage(e, "Could not update signing order."))
		}
	}

	return (
		<Dialog open={open} onOpenChange={onOpenChange} disablePointerDismissal>
			<DialogContent className="max-w-lg gap-5 p-6 sm:max-w-xl">
				<DialogHeader>
					<DialogTitle className="text-base">Change signing order</DialogTitle>
					<DialogDescription className="text-sm">
						Move unsigned signers who are available now. People who already signed stay fixed, and
						the notary always signs last.
					</DialogDescription>
				</DialogHeader>

				<div className="border-border max-h-[28rem] space-y-2 overflow-y-auto rounded-lg border p-3">
					{order.map((userId, index) => {
						const signer = byId.get(userId)
						if (!signer) return null
						const isNotary = Boolean(enpUserId && userId === enpUserId)
						const isSigned = signedUserIds.has(userId)
						const isPinnedFirst = userId === pinnedFirstId && !isSigned
						const canReorder = !isNotary && !isSigned && !isPinnedFirst
						return (
							<div
								key={userId}
								className="bg-muted/30 flex items-center gap-3 rounded-md border px-3 py-3"
							>
								<span className="bg-primary text-primary-foreground flex size-7 shrink-0 items-center justify-center rounded-full text-xs font-semibold">
									{index + 1}
								</span>
								<div className="min-w-0 flex-1">
									<p className="truncate text-sm font-medium">{signer.displayName}</p>
									<p className="text-muted-foreground truncate text-xs">
										{signer.email} · {signer.role}
										{isSigned ? " · already signed" : ""}
										{isNotary ? " · always last" : ""}
										{isPinnedFirst ? " · uploader · always first" : ""}
									</p>
								</div>
								{canReorder ? (
									<div className="flex shrink-0 flex-col">
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="size-8"
											disabled={
												index === 0 ||
												(Boolean(pinnedFirstId) && index === 1) ||
												signedUserIds.has(order[index - 1] ?? "")
											}
											onClick={() => move(index, -1)}
											aria-label="Move up"
										>
											<HugeiconsIcon icon={ArrowUp01Icon} className="size-4" strokeWidth={2} />
										</Button>
										<Button
											type="button"
											variant="ghost"
											size="icon"
											className="size-8"
											disabled={index >= reorderableCount - 1}
											onClick={() => move(index, 1)}
											aria-label="Move down"
										>
											<HugeiconsIcon icon={ArrowDown01Icon} className="size-4" strokeWidth={2} />
										</Button>
									</div>
								) : (
									<span className="text-muted-foreground shrink-0 text-[0.625rem] font-medium tracking-wide uppercase">
										{isSigned ? "Signed — order locked" : "Fixed"}
									</span>
								)}
							</div>
						)
					})}
				</div>

				{error ? <p className="text-destructive text-xs font-medium">{error}</p> : null}

				<DialogFooter className="gap-2 sm:gap-2">
					<Button
						type="button"
						variant="outline"
						disabled={isSaving}
						onClick={() => onOpenChange(false)}
					>
						Cancel
					</Button>
					<Button type="button" disabled={isSaving} onClick={() => void handleSave()}>
						{isSaving ? (
							<>
								<HugeiconsIcon
									icon={Loading03Icon}
									className="mr-1.5 size-3.5 animate-spin"
									strokeWidth={2}
								/>
								Saving…
							</>
						) : (
							"Save order"
						)}
					</Button>
				</DialogFooter>
			</DialogContent>
		</Dialog>
	)
}
