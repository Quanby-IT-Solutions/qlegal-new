"use client"

import * as React from "react"
import { Add01Icon, Search01Icon } from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { toast } from "sonner"

import { Avatar, AvatarFallback } from "@/core/components/ui/avatar"
import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import {
	Dialog,
	DialogContent,
	DialogDescription,
	DialogHeader,
	DialogTitle,
	DialogTrigger,
} from "@/core/components/ui/dialog"
import { Input } from "@/core/components/ui/input"
import { getInitials } from "@/core/lib/utils"
import {
	useSearchDmPeersQuery,
	useSupportPeersQuery,
	type DmPeer,
} from "@/features/messages/api/messages.hooks"
import { SupportPeerTag } from "@/features/messages/components/support-peer-tag"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import {
	ACCOUNTING_SUPPORT_DISPLAY_NAME,
	ACCOUNTING_SUPPORT_TAG,
	ENA_SUPPORT_TAG,
	isAccountingSupportTag,
	isLegalSupportTag,
	isSalesSupportTag,
	isTechSupportTag,
	isWarehouseSupportTag,
	QUANBY_TECH_SUPPORT_DISPLAY_NAME,
	QUANBY_TECH_SUPPORT_TAG,
	SALES_SUPPORT_DISPLAY_NAME,
	SALES_SUPPORT_TAG,
	WAREHOUSE_SUPPORT_DISPLAY_NAME,
	WAREHOUSE_SUPPORT_TAG,
} from "@/features/messages/lib/support-peer-display"

const QCHAT_ASSISTANT_ID = "quanby-legal-system"

function PeerRow({
	peer,
	disabled,
	onPick,
}: {
	peer: DmPeer
	disabled: boolean
	onPick: (peer: DmPeer) => void
}) {
	return (
		<button
			type="button"
			onClick={() => onPick(peer)}
			disabled={disabled}
			className="hover:bg-muted flex w-full items-center gap-3 rounded-md px-2 py-2 text-left disabled:opacity-60"
		>
			<Avatar size="sm">
				<AvatarFallback>{getInitials(peer.name)}</AvatarFallback>
			</Avatar>
			<div className="min-w-0 flex-1">
				<div className="flex flex-wrap items-center gap-1">
					<p className="truncate text-sm font-medium">{peer.name}</p>
					<SupportPeerTag tag={peer.supportTag} />
					{peer.isVerified ? (
						<Badge variant="secondary" className="px-1.5 py-0 text-[10px]">
							Verified
						</Badge>
					) : null}
				</div>
				{isTechSupportTag(peer.supportTag) ? (
					<p className="text-muted-foreground text-xs">Platform bugs, login, and app access help</p>
				) : isLegalSupportTag(peer.supportTag) ? (
					<p className="text-muted-foreground text-xs">
						Notarial process, compliance, and legal admin help
					</p>
				) : isSalesSupportTag(peer.supportTag) ? (
					<p className="text-muted-foreground text-xs">
						Enterprise plans, demos, and sales questions
					</p>
				) : isAccountingSupportTag(peer.supportTag) ? (
					<p className="text-muted-foreground text-xs">
						Billing, payments, refunds, and token purchases
					</p>
				) : isWarehouseSupportTag(peer.supportTag) ? (
					<p className="text-muted-foreground text-xs">
						Token supply, stock, and token request questions
					</p>
				) : (
					<p className="text-muted-foreground truncate text-xs">{peer.email}</p>
				)}
			</div>
			{peer.existingConversationId ? (
				<span className="text-muted-foreground text-[10px]">Open</span>
			) : (
				<span className="text-muted-foreground text-[10px]">Start</span>
			)}
		</button>
	)
}

function SupportPeerSection({
	title,
	description,
	peers,
	disabled,
	onPick,
}: {
	title: string
	description: string
	peers: DmPeer[]
	disabled: boolean
	onPick: (peer: DmPeer) => void
}) {
	if (peers.length === 0) return null
	return (
		<div className="space-y-1.5">
			<div className="px-1">
				<p className="text-muted-foreground text-[11px] font-medium uppercase tracking-wide">
					{title}
				</p>
				<p className="text-muted-foreground text-xs">{description}</p>
			</div>
			<ul className="space-y-1">
				{peers.map(peer => (
					<li key={peer.id}>
						<PeerRow peer={peer} disabled={disabled} onPick={onPick} />
					</li>
				))}
			</ul>
		</div>
	)
}

export function MessagesNewChatDialog() {
	const { startConversationWithPeer, isOpeningConversation } = useMessagesContext()
	const [open, setOpen] = React.useState(false)
	const [query, setQuery] = React.useState("")
	const trimmed = query.trim()
	const peerSearch = useSearchDmPeersQuery(trimmed)
	const supportPeers = useSupportPeersQuery(open)
	const peers = (peerSearch.data as DmPeer[] | undefined) ?? []
	const supportList = (supportPeers.data as DmPeer[] | undefined) ?? []
	const techPeers = supportList.filter(peer => peer.supportTag === QUANBY_TECH_SUPPORT_TAG)
	const legalPeers = supportList.filter(peer => peer.supportTag === ENA_SUPPORT_TAG)
	const salesPeers = supportList.filter(peer => peer.supportTag === SALES_SUPPORT_TAG)
	const accountingPeers = supportList.filter(peer => peer.supportTag === ACCOUNTING_SUPPORT_TAG)
	const warehousePeers = supportList.filter(peer => peer.supportTag === WAREHOUSE_SUPPORT_TAG)
	const assistantPeer = supportList.find(peer => peer.id === QCHAT_ASSISTANT_ID)

	React.useEffect(() => {
		if (!open) setQuery("")
	}, [open])

	async function handlePick(peer: DmPeer) {
		const result = await startConversationWithPeer(peer.id, peer.existingConversationId)
		if (!result.ok) {
			toast.error(result.message ?? "Could not start conversation.")
			return
		}
		setOpen(false)
		toast.success("Conversation opened")
	}

	return (
		<Dialog open={open} onOpenChange={setOpen}>
			<DialogTrigger
				render={
					<Button
						type="button"
						variant="ghost"
						size="icon"
						className="size-7"
						aria-label="New conversation"
					>
						<HugeiconsIcon icon={Add01Icon} className="size-4" />
					</Button>
				}
			/>
			<DialogContent className="sm:max-w-md">
				<DialogHeader>
					<DialogTitle>Start a new conversation</DialogTitle>
					<DialogDescription>
						Pick a support contact by issue type, or search for someone by name or email.
					</DialogDescription>
				</DialogHeader>
				<div className="relative">
					<HugeiconsIcon
						icon={Search01Icon}
						className="text-muted-foreground absolute left-2.5 top-1/2 size-4 -translate-y-1/2"
					/>
					<Input
						autoFocus
						placeholder="Type a name or email…"
						className="pl-8"
						value={query}
						onChange={event => setQuery(event.target.value)}
					/>
				</div>
				<div className="max-h-72 overflow-y-auto">
					{trimmed.length < 2 ? (
						supportList.length === 0 ? (
							supportPeers.isLoading ? (
								<p className="text-muted-foreground px-1 py-2 text-xs">Loading contacts…</p>
							) : (
								<p className="text-muted-foreground px-1 py-2 text-xs">
									No support contacts available. Search by name or email (at least 2 characters).
								</p>
							)
						) : (
							<div className="space-y-4">
								<SupportPeerSection
									title="QChat Assistant"
									description="Instant answers to common notarization questions"
									peers={assistantPeer ? [assistantPeer] : []}
									disabled={isOpeningConversation}
									onPick={peer => void handlePick(peer)}
								/>
								<SupportPeerSection
									title="Tech issues"
									description={`${QUANBY_TECH_SUPPORT_DISPLAY_NAME} — platform and account help`}
									peers={techPeers}
									disabled={isOpeningConversation}
									onPick={peer => void handlePick(peer)}
								/>
								<SupportPeerSection
									title="Legal / notarial issues"
									description="Electronic Notarial Admin — notarial and legal admin help"
									peers={legalPeers}
									disabled={isOpeningConversation}
									onPick={peer => void handlePick(peer)}
								/>
								<SupportPeerSection
									title="Sales & enterprise"
									description={`${SALES_SUPPORT_DISPLAY_NAME} — plans, demos, and enterprise questions`}
									peers={salesPeers}
									disabled={isOpeningConversation}
									onPick={peer => void handlePick(peer)}
								/>
								<SupportPeerSection
									title="Billing & payments"
									description={`${ACCOUNTING_SUPPORT_DISPLAY_NAME} — payments, refunds, and token purchases`}
									peers={accountingPeers}
									disabled={isOpeningConversation}
									onPick={peer => void handlePick(peer)}
								/>
								<SupportPeerSection
									title="Token supply"
									description={`${WAREHOUSE_SUPPORT_DISPLAY_NAME} — token stock and supply requests`}
									peers={warehousePeers}
									disabled={isOpeningConversation}
									onPick={peer => void handlePick(peer)}
								/>
								<p className="text-muted-foreground px-1 pt-1 text-xs">
									Or search by name or email above.
								</p>
							</div>
						)
					) : peerSearch.isLoading ? (
						<p className="text-muted-foreground px-1 py-2 text-xs">Searching…</p>
					) : peerSearch.isError ? (
						<p className="text-destructive px-1 py-2 text-xs">Search failed. Please try again.</p>
					) : peers.length === 0 ? (
						<p className="text-muted-foreground px-1 py-2 text-xs">No people found.</p>
					) : (
						<ul className="space-y-1">
							{peers.map(peer => (
								<li key={peer.id}>
									<PeerRow
										peer={peer}
										disabled={isOpeningConversation}
										onPick={peer => void handlePick(peer)}
									/>
								</li>
							))}
						</ul>
					)}
				</div>
			</DialogContent>
		</Dialog>
	)
}
