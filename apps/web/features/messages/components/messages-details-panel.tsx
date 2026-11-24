"use client"

import * as React from "react"
import { usePathname } from "next/navigation"
import { Link04Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { format } from "date-fns"

import { Avatar, AvatarFallback, AvatarImage } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Separator } from "@/core/components/ui/separator"
import {
	Sheet,
	SheetContent,
	SheetDescription,
	SheetHeader,
	SheetTitle,
	SheetTrigger,
} from "@/core/components/ui/sheet"
import { cn, getInitials } from "@/core/lib/utils"
import { SalesPrefilledEnterpriseForm } from "@/features/enterprise-prefilled-forms/components/sales-prefilled-enterprise-form"
import { useDmPeerProfileQuery, type DmPeerProfile } from "@/features/messages/api/messages.hooks"
import { SupportPeerTag } from "@/features/messages/components/support-peer-tag"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import {
	isQuanbyLegalConversation,
	QUANBY_LEGAL_SENDER_INITIALS,
	QUANBY_LEGAL_SENDER_NAME,
	systemSenderDisplayName,
} from "@/features/messages/lib/quanby-legal-messages"

export function MessagesDetailsPanel() {
	const { selectedConversation, userId } = useMessagesContext()
	const pathname = usePathname()
	const [enterpriseFormOpen, setEnterpriseFormOpen] = React.useState(false)
	const peerId = React.useMemo(() => {
		if (!selectedConversation || !userId) return null
		return selectedConversation.participantIds.find(id => id !== userId) ?? null
	}, [selectedConversation, userId])

	const profileQuery = useDmPeerProfileQuery(peerId)
	const profile = profileQuery.data as DmPeerProfile | null | undefined
	const isQuanbyLegal =
		Boolean(userId) &&
		Boolean(selectedConversation) &&
		isQuanbyLegalConversation(selectedConversation!, userId)
	const canPrepareEnterpriseForm =
		Boolean(selectedConversation) &&
		!isQuanbyLegal &&
		(pathname?.startsWith("/sales/messages") || pathname?.startsWith("/admin/messages"))

	if (!selectedConversation || !peerId) {
		return (
			<div className="text-muted-foreground flex h-full items-center justify-center px-6 text-center text-xs">
				Select a conversation to see participant details.
			</div>
		)
	}

	return (
		<div className="flex min-h-0 flex-1 flex-col overflow-y-auto p-4">
			<div>
				<p className="text-sm font-semibold">Chat Details</p>
				<p className="text-muted-foreground text-xs">Participant information</p>
			</div>

			<div className="bg-muted/30 mt-4 flex flex-col items-center rounded-xl border p-5">
				<Avatar className="size-20">
					<AvatarImage src={profile?.image ?? undefined} />
					<AvatarFallback
						className={cn(
							"text-base",
							isQuanbyLegal && "bg-primary font-semibold text-primary-foreground"
						)}
					>
						{isQuanbyLegal ? QUANBY_LEGAL_SENDER_INITIALS : getInitials(profile?.name ?? "")}
					</AvatarFallback>
				</Avatar>
				<p className="mt-3 text-sm font-semibold">
					{systemSenderDisplayName(profile?.name ?? "…")}
				</p>
				<div className="mt-1 flex flex-wrap items-center justify-center gap-1">
					{isQuanbyLegal ? (
						<Badge variant="secondary" className="px-1.5 py-0 text-[0.625rem]">
							System
						</Badge>
					) : (
						<SupportPeerTag tag={profile?.supportTag} />
					)}
					{!isQuanbyLegal && !profile?.supportTag ? (
						<Badge variant="secondary" className="px-1.5 py-0 text-[0.625rem]">
							{profile?.role ?? "User"}
						</Badge>
					) : null}
					{!isQuanbyLegal && profile?.isVerified ? (
						<Badge variant="outline" className="px-1.5 py-0 text-[0.625rem]">
							Verified
						</Badge>
					) : null}
				</div>
			</div>

			<Separator className="my-4" />

			{canPrepareEnterpriseForm ? (
				<>
					<Sheet open={enterpriseFormOpen} onOpenChange={setEnterpriseFormOpen}>
						<SheetTrigger
							render={<Button type="button" className="w-full justify-start" variant="outline" />}
						>
							<HugeiconsIcon icon={Link04Icon} className="size-4" strokeWidth={2} />
							Prepare enterprise application form
						</SheetTrigger>
						<SheetContent className="w-full overflow-y-auto sm:max-w-3xl" side="right">
							<SheetHeader>
								<SheetTitle>Prepare enterprise application form</SheetTitle>
								<SheetDescription>
									Prefill the form from documents shared in this QChat, then generate the customer
									link for this conversation.
								</SheetDescription>
							</SheetHeader>
							<div className="px-4 pb-6">
								<SalesPrefilledEnterpriseForm conversationId={selectedConversation.id} />
							</div>
						</SheetContent>
					</Sheet>

					<Separator className="my-4" />
				</>
			) : null}

			{isQuanbyLegal ? (
				<>
					<p className="text-sm font-semibold">About this thread</p>
					<p className="text-muted-foreground mt-2 text-xs leading-relaxed">
						{QUANBY_LEGAL_SENDER_NAME} sends automated notices here — including document passwords
						after notarization and commission hearing lobby links. This thread is read-only; you
						cannot reply.
					</p>
				</>
			) : (
				<>
					<p className="text-sm font-semibold">Contact Information</p>
					<div className="mt-3 space-y-3">
						<DetailField label="Email" value={profile?.email ?? "—"} />
						<DetailField label="Role" value={profile?.supportTag ?? profile?.role ?? "—"} />
						<DetailField
							label="Joined Date"
							value={profile?.joinedAt ? format(new Date(profile.joinedAt), "MMMM d, yyyy") : "—"}
						/>
						<DetailField label="Bio" value={profile?.bio ?? "No bio provided"} />
					</div>
				</>
			)}
		</div>
	)
}

function DetailField({ label, value }: { label: string; value: string }) {
	return (
		<div className="bg-muted/30 rounded-md border p-3">
			<p className="text-muted-foreground text-[0.625rem] tracking-wide uppercase">{label}</p>
			<p className="text-foreground mt-0.5 text-xs wrap-break-word">{value}</p>
		</div>
	)
}
