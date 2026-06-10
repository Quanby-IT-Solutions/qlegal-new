"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import {
	BookOpen01Icon,
	CheckmarkCircle02Icon,
	LinkSquare01Icon,
	LegalDocument01Icon,
	ShieldUserIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon } from "@hugeicons/react"
import { useMutation } from "@tanstack/react-query"

import { Badge } from "@/core/components/ui/badge"
import { Button } from "@/core/components/ui/button"
import { Checkbox } from "@/core/components/ui/checkbox"
import {
	Dialog,
	DialogContent,
	DialogHeader,
	DialogTitle,
} from "@/core/components/ui/dialog"
import { Separator } from "@/core/components/ui/separator"
import { cn } from "@/core/lib/utils"
import { orpcClient } from "@/services/orpc/client"

// ─── Document sections ────────────────────────────────────────────────────────

const TABS = [
	{
		id: "dpa",
		label: "Data Privacy Act",
		badge: "RA 10173",
		icon: BookOpen01Icon,
		title: "Republic Act No. 10173",
		subtitle: "Data Privacy Act of 2012",
		href: "https://www.privacy.gov.ph/data-privacy-act/",
		sections: [
			{
				heading: "What data we collect",
				body: "We collect your full name, email, date of birth, government-issued ID, and identity verification biometrics (selfie). During notarial sessions we also record video and collect document contents.",
			},
			{
				heading: "Why we process it",
				body: "Your data is processed to: (a) create and secure your account; (b) verify your identity as required by Supreme Court electronic notarization rules; (c) perform notarial acts; (d) comply with mandatory reporting obligations; and (e) prevent fraud.",
			},
			{
				heading: "Legal basis",
				body: "Processing rests on your explicit consent, contractual necessity (to deliver the services you requested), and legal obligation under the Rules on Electronic Notarization and RA 10173.",
			},
			{
				heading: "Video recording retention",
				body: "Session recordings are stored in a secure AWS S3 bucket (Asia-Pacific region) encrypted with AES-256 and are retained for five (5) years from the date of the notarial act as required by Supreme Court rules. Access is restricted to authorized personnel and the parties to the act.",
			},
			{
				heading: "Your rights as a data subject",
				body: "Under RA 10173 you may: access your data, have inaccuracies corrected, object to processing, request erasure when no longer necessary, and file a complaint with the National Privacy Commission (privacy.gov.ph). Contact our DPO at dpo@quanby.legal — we respond within 15 working days.",
			},
		],
	},
	{
		id: "enb",
		label: "SC Data Sharing",
		badge: "SC Guidelines",
		icon: LegalDocument01Icon,
		title: "Electronic Notarization Data Sharing Guidelines",
		subtitle: "Supreme Court of the Philippines",
		href: "https://sc.judiciary.gov.ph",
		sections: [
			{
				heading: "What this means",
				body: "All notarial acts performed through a Supreme Court-accredited platform must be reported to the National Electronic Notarial Repository (NENR). This is a mandatory legal requirement — it cannot be waived by any party.",
			},
			{
				heading: "Data transmitted to the Supreme Court",
				body: "Per notarial act we transmit: ENP commission details, full names and ID references of all parties, document type and act type, date/time and unique transaction ID, a cryptographic hash of the notarized document, and session recording metadata.",
			},
			{
				heading: "Security of transmission",
				body: "Transmissions to the NENR use TLS 1.3 and are digitally signed with the ENP's Supreme Court-issued certificate. Data at rest in the NENR is encrypted with AES-256.",
			},
			{
				heading: "Who can access the NENR data",
				body: "Access is limited to: the Office of the Court Administrator (regulatory oversight), authorized courts (legal proceedings), and the parties to a notarial act (upon written request with proper identification).",
			},
			{
				heading: "Permanent retention at the NENR",
				body: "Notarial records at the NENR are permanent official judicial records. qLegal retains its own copies for at least five (5) years from the date of each act.",
			},
		],
	},
	{
		id: "platform",
		label: "Platform Terms",
		badge: "qLegal",
			icon: ShieldUserIcon,
		title: "qLegal Platform Terms of Use",
		subtitle: "Quanby Solutions, Inc.",
		href: null,
		sections: [
			{
				heading: "Eligibility",
				body: "You must be at least 18 years old and legally capable of entering contracts under Philippine law to use this platform. Attorneys / Electronic Notarial Publics must hold a valid Supreme Court-issued commission.",
			},
			{
				heading: "Acceptable use",
				body: "You agree not to: submit false or misleading information, impersonate another person, attempt to circumvent identity verification, use the platform for unlawful purposes, or interfere with platform security or integrity.",
			},
			{
				heading: "Electronic signature & notarization validity",
				body: "Electronic notarial acts performed through this platform carry the same legal weight as their traditional counterparts pursuant to the Supreme Court's Rules on Electronic Notarization and the Electronic Commerce Act (RA 8792).",
			},
			{
				heading: "Governing law",
				body: "These terms are governed by the laws of the Republic of the Philippines. Any dispute shall be submitted to the exclusive jurisdiction of the courts of Metro Manila.",
			},
			{
				heading: "Contact",
				body: "For questions about these terms contact legal@quanby.legal. For data privacy concerns contact dpo@quanby.legal.",
			},
		],
	},
] as const

type TabId = (typeof TABS)[number]["id"]

// ─── Section ──────────────────────────────────────────────────────────────────

function Section({ heading, body }: { heading: string; body: string }) {
	return (
		<div className="rounded-lg border border-[var(--border)] bg-[var(--card)] p-3.5">
			<p className="font-montserrat mb-1.5 text-[10px] font-semibold tracking-wider text-[var(--primary)] uppercase">
				{heading}
			</p>
			<p className="font-montserrat text-[11px] leading-relaxed text-[var(--muted-foreground)]">
				{body}
			</p>
		</div>
	)
}

// ─── Modal ────────────────────────────────────────────────────────────────────

export function TermsAcceptanceModal() {
	const router = useRouter()
	const [activeTab, setActiveTab] = React.useState<TabId>("dpa")
	const [readTabs, setReadTabs] = React.useState<Set<TabId>>(new Set())
	const [checked, setChecked] = React.useState(false)
	const scrollRef = React.useRef<HTMLDivElement>(null)

	const tab = TABS.find(t => t.id === activeTab) ?? TABS[0]!

	const handleTabChange = (id: TabId) => {
		setActiveTab(id)
		setReadTabs(prev => new Set([...prev, id]))
		scrollRef.current?.scrollTo({ top: 0, behavior: "smooth" })
	}

	const acceptMutation = useMutation({
		mutationFn: async () => {
			// eslint-disable-next-line @typescript-eslint/no-explicit-any
			await (orpcClient as any).authProfile.acceptTerms()
		},
		onSuccess: () => router.refresh(),
	})

	return (
		<Dialog open>
			<DialogContent
				showCloseButton={false}
				className="flex max-h-[90dvh] w-full flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl"
				onEscapeKeyDown={e => e.preventDefault()}
			>
				{/* ── Header ── */}
				<DialogHeader className="border-b border-[var(--border)] px-5 py-4">
					<div className="flex items-center gap-3">
						<div
							className="flex size-9 shrink-0 items-center justify-center rounded-lg"
							style={{
								background:
									"linear-gradient(135deg, var(--primary) 0%, var(--accent) 100%)",
							}}
						>
							<HugeiconsIcon
								icon={ShieldUserIcon}
								className="size-5 text-white"
								strokeWidth={1.5}
							/>
						</div>
						<div>
							<DialogTitle className="font-poppins text-sm font-semibold leading-snug">
								Before you enter the platform
							</DialogTitle>
							<p className="font-montserrat mt-0.5 text-[11px] text-[var(--muted-foreground)]">
								Please read and accept the following legal documents to continue.
							</p>
						</div>
					</div>
				</DialogHeader>

				{/* ── Tab nav ── */}
				<div className="flex shrink-0 overflow-x-auto border-b border-[var(--border)] bg-[var(--muted)]/30">
					{TABS.map(t => {
						const isActive = t.id === activeTab
						const isRead = readTabs.has(t.id)
						return (
							<button
								key={t.id}
								type="button"
								onClick={() => handleTabChange(t.id)}
								className={cn(
									"font-montserrat relative flex shrink-0 items-center gap-2 border-b-2 px-4 py-2.5 text-xs font-medium transition-colors",
									isActive
										? "border-[var(--primary)] text-[var(--primary)]"
										: "border-transparent text-[var(--muted-foreground)] hover:text-[var(--foreground)]"
								)}
							>
								<HugeiconsIcon icon={t.icon} className="size-3.5" strokeWidth={1.5} />
								{t.label}
								{isRead && !isActive && (
									<HugeiconsIcon
										icon={CheckmarkCircle02Icon}
										className="size-3 text-[var(--chart-5)]"
										strokeWidth={2}
									/>
								)}
							</button>
						)
					})}
				</div>

				{/* ── Document content ── */}
				<div ref={scrollRef} className="flex-1 overflow-y-auto">
					{/* Document heading */}
					<div className="border-b border-[var(--border)] bg-[var(--muted)]/20 px-5 py-3">
						<div className="flex items-center justify-between gap-3">
							<div>
								<Badge
									variant="outline"
									className="mb-1 border-[var(--primary)]/30 bg-[var(--primary)]/5 text-[9px] text-[var(--primary)]"
								>
									{tab.badge}
								</Badge>
								<p className="font-poppins text-xs font-semibold text-[var(--foreground)]">
									{tab.title}
								</p>
								<p className="font-montserrat mt-0.5 text-[10px] text-[var(--muted-foreground)]">
									{tab.subtitle}
								</p>
							</div>
							{tab.href && (
								<a
									href={tab.href}
									target="_blank"
									rel="noreferrer noopener"
								>
									<Button
										variant="ghost"
										size="sm"
										className="font-montserrat h-7 gap-1 text-[10px]"
									>
										<HugeiconsIcon
										icon={LinkSquare01Icon}
											className="size-3"
											strokeWidth={2}
										/>
										Official source
									</Button>
								</a>
							)}
						</div>
					</div>

					{/* Sections */}
					<div className="space-y-2.5 p-4 sm:p-5">
						{tab.sections.map(s => (
							<Section key={s.heading} heading={s.heading} body={s.body} />
						))}
					</div>
				</div>

				<Separator />

				{/* ── Footer ── */}
				<div className="shrink-0 space-y-3 bg-[var(--card)] px-5 py-4">
					{/* Checkbox consent */}
					<label className="flex cursor-pointer items-start gap-3">
						<Checkbox
							checked={checked}
							onCheckedChange={v => setChecked(v === true)}
							className="mt-0.5 shrink-0"
							aria-label="I have read and accept the terms"
						/>
						<span className="font-montserrat select-none text-[11px] leading-relaxed text-[var(--muted-foreground)]">
							I have read and understood all three documents above. I consent to the collection
							and processing of my personal information in accordance with{" "}
							<strong className="text-[var(--foreground)]">Republic Act No. 10173</strong> (Data
							Privacy Act of 2012) and agree to the transmission of notarial records to the
							Supreme Court as required by the{" "}
							<strong className="text-[var(--foreground)]">
								Electronic Notarization Data Sharing Guidelines
							</strong>
							.
						</span>
					</label>

					<Button
						disabled={!checked || acceptMutation.isPending}
						onClick={() => acceptMutation.mutate()}
						className="font-montserrat w-full font-semibold"
						style={{
							background: checked
								? "linear-gradient(135deg, var(--primary) 0%, var(--accent) 40%, var(--secondary) 100%)"
								: undefined,
						}}
					>
						{acceptMutation.isPending ? "Saving…" : "I Accept \u2014 Enter Platform"}
					</Button>
				</div>
			</DialogContent>
		</Dialog>
	)
}

