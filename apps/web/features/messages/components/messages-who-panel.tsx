"use client"

import {
	Briefcase01Icon,
	Idea01Icon,
	InformationCircleIcon,
	Invoice01Icon,
	LegalDocument01Icon,
	Shield01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import {
	surfaceMark,
	surfaceRail,
	surfaceSolid,
	surfaceText,
	type SurfaceTone,
} from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { useSupportPeersQuery, type DmPeer } from "@/features/messages/api/messages.hooks"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import {
	isAccountingSupportTag,
	isLegalSupportTag,
	isSalesSupportTag,
	isTechSupportTag,
} from "@/features/messages/lib/support-peer-display"

interface Desk {
	title: string
	description: string
	icon: typeof Shield01Icon
	match: (tag: string | null | undefined) => boolean
	emptyLabel: string
}

/*
 * Token Warehouse is deliberately not a desk here (QUA-153): it handles token stock and
 * supply, not client/ENP support, so it was an extra fifth card. Warehouse staff remain
 * reachable from "New Message" ("Token supply") and the backend still allows those DMs.
 */
const DESKS: Desk[] = [
	{
		title: "Super Admin",
		description: "Platform, account, and technical help.",
		icon: Shield01Icon,
		match: isTechSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: "Accounting",
		description: "Billing, payments, and refunds.",
		icon: Invoice01Icon,
		match: isAccountingSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: "Sales",
		description: "Enterprise plans and onboarding.",
		icon: Briefcase01Icon,
		match: isSalesSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: "Notary Admin",
		description: "Notarial administration and legal process.",
		icon: LegalDocument01Icon,
		match: isLegalSupportTag,
		emptyLabel:
			"Clients reach this desk through their ENP. ENPs and staff can message it directly.",
	},
]

const TIPS = [
	"Select the correct person to message.",
	"Provide clear details and attach your files if needed.",
	"You will receive a notification when there is a new message.",
	`For urgent concerns, you can also contact ${brand.supportEmail}.`,
]

export function MessagesWhoPanel({ onPeerOpened }: { onPeerOpened?: () => void } = {}) {
	const { startConversationWithPeer } = useMessagesContext()
	const supportPeersQuery = useSupportPeersQuery(true)
	const peers = (supportPeersQuery.data ?? []) as DmPeer[]

	function openPeer(peer: DmPeer) {
		void startConversationWithPeer(peer.id, peer.existingConversationId)
		onPeerOpened?.()
	}

	return (
		<div className="flex flex-col gap-4 p-4">
			<section className={cn("bg-card rounded-xl border border-l-4 p-4", surfaceRail.navy)}>
				<div className="mb-3 flex items-center gap-2">
					<span
						className={cn("flex size-7 items-center justify-center rounded-md", surfaceMark.navy)}
					>
						<HugeiconsIcon icon={InformationCircleIcon} className="size-4" />
					</span>
					<h2 className={cn("text-sm font-medium", surfaceText.navy)}>Who can you message?</h2>
				</div>
				<div className="flex flex-col gap-2">
					{DESKS.map((desk, index) => (
						<DeskCard
							key={desk.title}
							desk={desk}
							tone={index % 2 === 0 ? "navy" : "teal"}
							peers={peers.filter(peer => desk.match(peer.supportTag))}
							onOpen={openPeer}
						/>
					))}
				</div>
			</section>

			<section className={cn("bg-card rounded-xl border border-l-4 p-4", surfaceRail.teal)}>
				<div className="mb-3 flex items-center gap-2">
					<span
						className={cn("flex size-7 items-center justify-center rounded-md", surfaceMark.teal)}
					>
						<HugeiconsIcon icon={Idea01Icon} className="size-4" />
					</span>
					<h2 className={cn("text-sm font-medium", surfaceText.navy)}>
						Tips for a better experience
					</h2>
				</div>
				<ol className="flex flex-col gap-3">
					{TIPS.map((tip, index) => (
						<li key={tip} className="flex items-start gap-3 text-xs leading-relaxed">
							<span
								className={cn(
									"flex size-5 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-medium",
									surfaceSolid.navy
								)}
							>
								{index + 1}
							</span>
							<span className="text-muted-foreground">{tip}</span>
						</li>
					))}
				</ol>
			</section>
		</div>
	)
}

function DeskCard({
	desk,
	peers,
	tone,
	onOpen,
}: {
	desk: Desk
	peers: DmPeer[]
	tone: SurfaceTone
	onOpen: (peer: DmPeer) => void
}) {
	const single = peers.length === 1 ? peers[0] : null
	const body = (
		<>
			<span
				className={cn(
					"flex size-8 shrink-0 items-center justify-center rounded-md",
					surfaceMark[tone]
				)}
			>
				<HugeiconsIcon icon={desk.icon} className="size-4" />
			</span>
			<span className="min-w-0 flex-1">
				<span className={cn("block text-sm font-medium", surfaceText.navy)}>{desk.title}</span>
				<span className="text-muted-foreground block text-xs leading-relaxed">
					{desk.description}
				</span>
				{peers.length > 1 ? (
					<span className="mt-2 flex flex-col gap-1">
						{peers.map(peer => (
							<button
								key={peer.id}
								type="button"
								onClick={() => onOpen(peer)}
								className="text-primary text-left text-xs font-medium hover:underline"
							>
								Message {peer.name}
							</button>
						))}
					</span>
				) : null}
				{peers.length === 0 ? (
					<span className="text-muted-foreground mt-1 block text-xs">{desk.emptyLabel}</span>
				) : null}
			</span>
		</>
	)

	if (!single) {
		return <div className="bg-background flex items-start gap-3 rounded-xl border p-3">{body}</div>
	}

	return (
		<button
			type="button"
			onClick={() => onOpen(single)}
			className="hover:bg-muted/60 bg-background flex w-full items-start gap-3 rounded-xl border p-3 text-left transition-colors"
		>
			{body}
		</button>
	)
}
