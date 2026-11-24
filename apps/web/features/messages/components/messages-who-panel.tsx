"use client"

import {
	Briefcase01Icon,
	Idea01Icon,
	InformationCircleIcon,
	Invoice01Icon,
	LegalDocument01Icon,
	Shield01Icon,
} from "@hugeicons/core-free-icons"

import { brand } from "@/core/brand/brand"
import {
	flatCardBodyClass,
	flatCardClass,
	FlatCardIcon,
	FlatCardNumber,
	flatCardOptionClass,
	flatCardTitleClass,
} from "@/core/components/flat-accent-card"
import type { SurfaceTone } from "@/core/lib/surface-palette"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useSupportPeersQuery, type DmPeer } from "@/features/messages/api/messages.hooks"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import {
	ACCOUNTING_SUPPORT_DISPLAY_NAME,
	ENA_SUPPORT_DISPLAY_NAME,
	getPeerSupportTag,
	isAccountingSupportTag,
	isLegalSupportTag,
	isSalesSupportTag,
	isTechSupportTag,
	QUANBY_TECH_SUPPORT_DISPLAY_NAME,
	SALES_SUPPORT_DISPLAY_NAME,
} from "@/features/messages/lib/support-peer-display"

interface Desk {
	title: string
	description: string
	icon: typeof Shield01Icon
	match: (tag: string | null | undefined) => boolean
	emptyLabel: string
	/** Copy for a client viewer when the desk has no one they can message. */
	clientEmptyLabel?: string
}

/*
 * Desk titles are the same names the chat list shows (`support-peer-display.ts`), so a desk
 * here and its thread in the list read the same (T-009).
 *
 * Token Warehouse is deliberately not a desk here (QUA-153): it handles token stock and
 * supply, not client/ENP support, so it was an extra fifth card. Warehouse staff remain
 * reachable from "New message" ("Token supply") and the backend still allows those DMs.
 */
const DESKS: Desk[] = [
	{
		title: QUANBY_TECH_SUPPORT_DISPLAY_NAME,
		description: "Platform, account, and technical help.",
		icon: Shield01Icon,
		match: isTechSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: ACCOUNTING_SUPPORT_DISPLAY_NAME,
		description: "Billing, payments, and refunds.",
		icon: Invoice01Icon,
		match: isAccountingSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: SALES_SUPPORT_DISPLAY_NAME,
		description: "Enterprise plans and onboarding.",
		icon: Briefcase01Icon,
		match: isSalesSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: ENA_SUPPORT_DISPLAY_NAME,
		description: "Notarial administration and legal process.",
		icon: LegalDocument01Icon,
		match: isLegalSupportTag,
		emptyLabel:
			"Clients reach this desk through their ENP. ENPs and staff can message it directly.",
		clientEmptyLabel: "This desk is reached through your notary.",
	},
]

const TIPS = [
	"Select the correct person to message.",
	"Provide clear details and attach your files if needed.",
	"You will receive a notification when there is a new message.",
]

export function MessagesWhoPanel({ onPeerOpened }: { onPeerOpened?: () => void } = {}) {
	const { startConversationWithPeer, selectedConversation, userId } = useMessagesContext()
	const supportPeersQuery = useSupportPeersQuery(true)
	// Undefined while the profile loads: no empty-state sentence until the role is known.
	const viewerRole = useAuthProfileMeQuery().data?.role
	const viewerRoleKnown = viewerRole !== undefined
	const viewerIsClient = viewerRole === "client"
	const peers = (supportPeersQuery.data ?? []) as DmPeer[]
	const activeTag =
		selectedConversation && userId ? getPeerSupportTag(selectedConversation, userId) : null

	function openPeer(peer: DmPeer) {
		void startConversationWithPeer(peer.id, peer.existingConversationId)
		onPeerOpened?.()
	}

	return (
		<MessagesWhoDirectory
			peers={peers}
			activeTag={activeTag}
			onOpenPeer={openPeer}
			viewerIsClient={viewerIsClient}
			viewerRoleKnown={viewerRoleKnown}
		/>
	)
}

export function MessagesWhoDirectory({
	peers,
	activeTag = null,
	onOpenPeer,
	viewerIsClient = false,
	viewerRoleKnown = true,
}: {
	peers: DmPeer[]
	activeTag?: string | null
	onOpenPeer: (peer: DmPeer) => void
	viewerIsClient?: boolean
	/** False while the viewer's role is loading: desks with a client-only note show no note yet. */
	viewerRoleKnown?: boolean
}) {
	return (
		<div className="flex flex-col gap-4 p-4">
			<section className={cn(flatCardClass, "p-4 sm:px-[22px] sm:py-5")}>
				<div className="mb-1 flex items-center gap-3">
					<FlatCardIcon icon={InformationCircleIcon} tone="navy" size="sm" />
					<h2 className={cn(flatCardTitleClass, "text-base")}>Who can you message?</h2>
				</div>
				<div className="mt-2.5 flex flex-col gap-2.5">
					{DESKS.map(desk => (
						<DeskCard
							key={desk.title}
							desk={desk}
							tone={activeTag && desk.match(activeTag) ? "teal" : "navy"}
							selected={Boolean(activeTag && desk.match(activeTag))}
							peers={peers.filter(peer => desk.match(peer.supportTag))}
							onOpen={onOpenPeer}
							viewerIsClient={viewerIsClient}
							viewerRoleKnown={viewerRoleKnown}
						/>
					))}
				</div>
			</section>

			<section className={cn(flatCardClass, "p-4 sm:px-[22px] sm:py-5")}>
				<div className="mb-1 flex items-center gap-3">
					<FlatCardIcon icon={Idea01Icon} tone="teal" size="sm" />
					<h2 className={cn(flatCardTitleClass, "text-base")}>Tips for a better experience</h2>
				</div>
				<ol className="flex flex-col gap-3.5 pt-1">
					{TIPS.map((tip, index) => (
						<li key={tip} className="flex items-start gap-3 text-[13.5px] leading-relaxed">
							<FlatCardNumber value={index + 1} />
							<span className="text-[var(--flat-text)]">{tip}</span>
						</li>
					))}
					<li className="flex items-start gap-3 text-[13.5px] leading-relaxed">
						<FlatCardNumber value={4} />
						<span className="text-[var(--flat-text)]">
							For urgent concerns, you can also contact{" "}
							<a
								href={`mailto:${brand.supportEmail}`}
								className="font-medium text-[var(--flat-blue)] hover:underline"
							>
								{brand.supportEmail}
							</a>
							.
						</span>
					</li>
				</ol>
			</section>
		</div>
	)
}

function DeskCard({
	desk,
	peers,
	tone,
	selected,
	onOpen,
	viewerIsClient,
	viewerRoleKnown,
}: {
	desk: Desk
	peers: DmPeer[]
	tone: SurfaceTone
	selected: boolean
	onOpen: (peer: DmPeer) => void
	viewerIsClient: boolean
	viewerRoleKnown: boolean
}) {
	const single = peers.length === 1 ? peers[0] : null
	// The staff/ENP sentence is wrong for a client, so it waits until the role is known.
	const emptyLabel = !viewerRoleKnown
		? desk.clientEmptyLabel
			? null
			: desk.emptyLabel
		: (viewerIsClient && desk.clientEmptyLabel) || desk.emptyLabel
	const notaryNote = desk.match === isLegalSupportTag
	const body = (
		<>
			<FlatCardIcon icon={desk.icon} tone={tone} size="sm" />
			<span className="min-w-0 flex-1">
				<span className={cn(flatCardTitleClass, "block text-sm")}>{desk.title}</span>
				<span className={cn(flatCardBodyClass, "mt-0.5 block text-[12.5px]")}>
					{desk.description}
				</span>
				{peers.length > 1 ? (
					<span className="mt-2 flex flex-col gap-1">
						{peers.map(peer => (
							<button
								key={peer.id}
								type="button"
								onClick={() => onOpen(peer)}
								className="text-left text-xs font-medium text-[var(--flat-blue)] hover:underline"
							>
								Message {peer.name}
							</button>
						))}
					</span>
				) : null}
				{peers.length === 0 && emptyLabel ? (
					<span
						className={cn(
							"mt-2 block text-xs leading-relaxed text-[var(--flat-muted)]",
							notaryNote && "border-t border-dashed border-[var(--flat-border)] pt-2"
						)}
					>
						{emptyLabel}
					</span>
				) : null}
			</span>
		</>
	)

	if (!single) {
		return <div className={flatCardOptionClass(selected)}>{body}</div>
	}

	return (
		<button
			type="button"
			onClick={() => onOpen(single)}
			aria-current={selected ? "true" : undefined}
			className={flatCardOptionClass(selected)}
		>
			{body}
		</button>
	)
}
