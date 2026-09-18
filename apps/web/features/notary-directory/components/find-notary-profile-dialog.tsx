"use client"

import { StarIcon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Separator } from "@/core/components/ui/separator"

import { formatPhpRate, type FindNotarySample } from "../lib/find-notary-sample"
import { FindNotaryAvailabilityPanel } from "./find-notary-availability-panel"

interface FindNotaryProfileDialogProps {
	notary: FindNotarySample | null
	open: boolean
	onOpenChange: (open: boolean) => void
	onBook: (notary: FindNotarySample) => void
}

export function FindNotaryProfileDialog({
	notary,
	open,
	onOpenChange,
	onBook,
}: FindNotaryProfileDialogProps) {
	return (
		<Dialog open={open} onOpenChange={onOpenChange}>
			<DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-3xl">
				{notary ? (
					<>
						<div className="shrink-0 space-y-4 border-b px-6 pt-6 pb-4">
							<div className="flex items-start gap-4">
								<Avatar className="size-20 shrink-0 after:hidden sm:size-24">
									<AvatarImage src={notary.avatarUrl} alt="" />
									<AvatarFallback className="bg-primary/10 text-primary text-xl font-semibold">
										{notary.initials}
									</AvatarFallback>
								</Avatar>
								<div className="min-w-0 flex-1 space-y-1.5 pr-6">
									<DialogHeader className="gap-1 text-left">
										<DialogTitle className="text-xl">{notary.displayName}</DialogTitle>
										<DialogDescription>
											{notary.title} · Commission area: {notary.commissionArea}
										</DialogDescription>
									</DialogHeader>
									<p className="text-foreground flex items-center gap-1.5 text-sm font-medium">
										<HugeiconsIcon
											icon={StarIcon}
											strokeWidth={1.75}
											className="size-3.5 fill-amber-400 text-amber-400"
											aria-hidden
										/>
										{notary.rating.toFixed(1)}{" "}
										<span className="text-muted-foreground font-normal">
											({notary.reviewCount} reviews)
										</span>
									</p>
									<p className="text-muted-foreground text-sm leading-relaxed">{notary.bio}</p>
								</div>
							</div>

							<div className="text-muted-foreground grid gap-1 text-sm sm:grid-cols-2">
								<p className="flex justify-between gap-3 sm:block">
									<span>Notarization </span>
									<span className="text-foreground font-medium tabular-nums">
										{formatPhpRate(notary.notarizationRate)} / document
									</span>
								</p>
								<p className="flex justify-between gap-3 sm:block">
									<span>Consultation </span>
									<span className="text-foreground font-medium tabular-nums">
										{formatPhpRate(notary.consultationRate)} / hour
									</span>
								</p>
							</div>
						</div>

						<div className="min-h-0 flex-1 overflow-y-auto px-6 py-4">
							<FindNotaryAvailabilityPanel notaryId={notary.id} />
						</div>

						<Separator />
						<div className="flex shrink-0 gap-2 px-6 py-4">
							<Button
								type="button"
								className="flex-1"
								onClick={() => {
									onBook(notary)
									onOpenChange(false)
								}}
							>
								Book Now
							</Button>
							<Button type="button" variant="outline" className="flex-1" onClick={() => onOpenChange(false)}>
								Close
							</Button>
						</div>
					</>
				) : null}
			</DialogContent>
		</Dialog>
	)
}
