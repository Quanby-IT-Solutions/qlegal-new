"use client"

import {
	Briefcase01Icon,
	Idea01Icon,
	InformationCircleIcon,
	Invoice01Icon,
	LegalDocument01Icon,
	Package01Icon,
	Shield01Icon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"

import { brand } from "@/core/brand/brand"
import { cn } from "@/core/lib/utils"
import { useSupportPeersQuery, type DmPeer } from "@/features/messages/api/messages.hooks"
import { useMessagesContext } from "@/features/messages/context/messages-context"
import {
	isAccountingSupportTag,
	isLegalSupportTag,
	isSalesSupportTag,
	isTechSupportTag,
	isWarehouseSupportTag,
} from "@/features/messages/lib/support-peer-display"

interface Desk {
	title: string
	description: string
	icon: typeof Shield01Icon
	tone: string
	match: (tag: string | null | undefined) => boolean
	emptyLabel: string
}

const DESKS: Desk[] = [
	{
		title: "Super Admin",
		description: "Platform, account, and technical help.",
		icon: Shield01Icon,
		tone: "bg-violet-100 text-violet-700 dark:bg-violet-950 dark:text-violet-200",
		match: isTechSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: "Accounting",
		description: "Billing, payments, and refunds.",
		icon: Invoice01Icon,
		tone: "bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-200",
		match: isAccountingSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: "Sales",
		description: "Enterprise plans and onboarding.",
		icon: Briefcase01Icon,
		tone: "bg-sky-100 text-sky-700 dark:bg-sky-950 dark:text-sky-200",
		match: isSalesSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
	{
		title: "Notary Admin",
		description: "Notarial administration and legal process.",
		icon: LegalDocument01Icon,
		tone: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200",
		match: isLegalSupportTag,
		emptyLabel:
			"Clients reach this desk through their ENP. ENPs and staff can message it directly.",
	},
	{
		title: "Token Warehouse",
		description: "Token supply and stock.",
		icon: Package01Icon,
		tone: "bg-orange-100 text-orange-800 dark:bg-orange-950 dark:text-orange-200",
		match: isWarehouseSupportTag,
		emptyLabel: "No one is available in this desk right now.",
	},
]

const TIPS = [
	"Select the correct person to message.",
	"Provide clear details and attach your files if needed.",
	"You will receive a notification when there is a new message.",
	`For urgent concerns, you can also contact ${brand.supportEmail}.`,
]

export function MessagesWhoPanel() {
	const { startConversationWithPeer } = useMessagesContext()
	const supportPeersQuery = useSupportPeersQuery(true)
	const peers = (supportPeersQuery.data ?? []) as DmPeer[]

	function openPeer(peer: DmPeer) {
		void startConversationWithPeer(peer.id, peer.existingConversationId)
	}

	return (
		<div className="flex flex-col gap-4 p-4">
			<section className="bg-card rounded-xl border p-4">
				<div className="mb-3 flex items-center gap-2">
					<span className="bg-primary/10 text-primary flex size-7 items-center justify-center rounded-full">
						<HugeiconsIcon icon={InformationCircleIcon} className="size-4" />
					</span>
					<h2 className="text-sm font-semibold">Who can you message?</h2>
				</div>
				<div className="flex flex-col gap-2">
					{DESKS.map(desk => (
						<DeskCard
							key={desk.title}
							desk={desk}
							peers={peers.filter(peer => desk.match(peer.supportTag))}
							onOpen={openPeer}
						/>
					))}
				</div>
			</section>

			<section className="bg-card rounded-xl border p-4">
				<div className="mb-3 flex items-center gap-2">
					<span className="flex size-7 items-center justify-center rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
						<HugeiconsIcon icon={Idea01Icon} className="size-4" />
					</span>
					<h2 className="text-sm font-semibold">Tips for a better experience</h2>
				</div>
				<ol className="flex flex-col gap-3">
					{TIPS.map((tip, index) => (
						<li key={tip} className="flex items-start gap-3 text-xs leading-relaxed">
							<span className="bg-primary text-primary-foreground flex size-5 shrink-0 items-center justify-center rounded-full text-[0.65rem] font-semibold">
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
	onOpen,
}: {
	desk: Desk
	peers: DmPeer[]
	onOpen: (peer: DmPeer) => void
}) {
	const single = peers.length === 1 ? peers[0] : null
	const body = (
		<>
			<span
				className={cn("flex size-10 shrink-0 items-center justify-center rounded-full", desk.tone)}
			>
				<HugeiconsIcon icon={desk.icon} className="size-5" />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-sm font-semibold">{desk.title}</span>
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
