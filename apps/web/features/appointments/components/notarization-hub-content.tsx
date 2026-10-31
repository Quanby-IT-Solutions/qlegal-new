"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import {
	ArrowRight01Icon,
	Calendar03Icon,
	CheckmarkCircle02Icon,
	Clock01Icon,
	UserGroupIcon,
} from "@hugeicons/core-free-icons"
import { HugeiconsIcon, type IconSvgElement } from "@hugeicons/react"

import type { QuicksignProject, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { cn } from "@/core/lib/utils"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { useScopedDocumentReviewRequests } from "@/features/document-review/api/scoped-document-review-requests"
import { DocumentReviewLayoutToggle } from "@/features/document-review/components/document-review-layout-toggle"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"
import { EnpUploadForClientDialog } from "@/features/document-review/components/enp-upload-for-client-dialog"
import {
	readDocumentReviewLayout,
	writeDocumentReviewLayout,
	type DocumentReviewLayout,
} from "@/features/document-review/lib/document-review-layout"
import {
	countReviewStatusTabs,
	type ReviewStatusTab,
} from "@/features/document-review/lib/review-status-tabs"
import { EnpAppointmentsGuidesMenu } from "@/features/guided-tours/components/enp-appointments-guides-menu"
import { EnpRenSessionDemo } from "@/features/guided-tours/components/enp-ren-session-demo"
import {
	registerEnpIenDemoHandlers,
	registerSessionDemoHandlers,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { useInPersonQuicksignSessionsQuery } from "@/features/quicksign/api/quicksign.hooks"

import { appointmentReviewIdFrom } from "../lib/appointment-review-link"
import { AppointmentsContent } from "./appointments-content"
import { EnpQuicksignSessionsContent } from "./enp-quicksign-sessions-content"

type EnpAppointmentsTab = "sessions" | "reviews" | "quicksign"

function enpTabFromParam(value: string | null): EnpAppointmentsTab {
	if (value === "sessions") return "sessions"
	if (value === "quicksign") return "quicksign"
	return "reviews"
}

const STAT_TONES = {
	blue: "bg-blue-500/10 text-blue-600 dark:text-blue-400",
	amber: "bg-amber-500/10 text-amber-600 dark:text-amber-400",
	green: "bg-green-500/10 text-green-600 dark:text-green-400",
	indigo: "bg-indigo-500/10 text-indigo-600 dark:text-indigo-400",
} as const

function AppointmentStatCard({
	icon,
	tone,
	value,
	label,
	active,
	onClick,
}: {
	icon: IconSvgElement
	tone: keyof typeof STAT_TONES
	value: number
	label: string
	active?: boolean
	onClick: () => void
}) {
	return (
		<button
			type="button"
			onClick={onClick}
			aria-pressed={active}
			className={cn(
				"group bg-card text-card-foreground focus-visible:ring-ring/50 hover:border-primary/40 flex min-w-0 items-center gap-3 rounded-xl border p-3 text-left shadow-xs transition-colors outline-none focus-visible:ring-[3px] sm:gap-4 sm:p-4",
				active ? "border-primary/60" : "border-border"
			)}
		>
			<span
				className={cn(
					"flex size-10 shrink-0 items-center justify-center rounded-lg sm:size-12",
					STAT_TONES[tone]
				)}
				aria-hidden
			>
				<HugeiconsIcon icon={icon} className="size-5 sm:size-6" strokeWidth={1.8} />
			</span>
			<span className="min-w-0 flex-1">
				<span className="block text-xl leading-tight font-semibold tabular-nums sm:text-2xl">
					{value}
				</span>
				<span className="text-muted-foreground block truncate text-xs sm:text-sm">{label}</span>
			</span>
			<HugeiconsIcon
				icon={ArrowRight01Icon}
				className="text-muted-foreground group-hover:text-foreground hidden size-4 shrink-0 transition-colors sm:block"
				strokeWidth={2}
				aria-hidden
			/>
		</button>
	)
}

const HUB_TAB_TRIGGER_CLASS =
	"data-active:bg-primary! data-active:text-primary-foreground! h-auto min-h-8 flex-none rounded-lg px-4 py-1.5 data-active:border-transparent! data-active:shadow-sm"

function AppointmentsHubLoading() {
	return (
		<div className="w-full space-y-6" aria-busy="true" aria-live="polite">
			<span className="sr-only">Loading appointments…</span>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
				<div className="flex w-full max-w-md gap-1 rounded-lg border p-1 sm:w-auto">
					<Skeleton className="h-8 w-28 rounded-md" />
					<Skeleton className="h-8 w-36 rounded-md" />
				</div>
				<Skeleton className="h-9 w-32 rounded-md" />
			</div>
		</div>
	)
}

export function NotarizationHubContent() {
	const [hasMounted, setHasMounted] = React.useState(false)
	React.useEffect(() => {
		setHasMounted(true)
	}, [])

	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()
	const profileQ = useAuthProfileMeQuery()
	const profile = profileQ.data as UserProfile | undefined
	const isEnp = profile?.role === "enp"

	const inPersonSessionsQ = useInPersonQuicksignSessionsQuery({
		enabled: !profileQ.isLoading && isEnp && hasMounted,
	})

	const enpActiveTab = enpTabFromParam(searchParams.get("tab"))
	const focusReviewId = appointmentReviewIdFrom(searchParams)
	const reviewTabPinned = React.useRef<string | null>(null)

	const resumableQuicksignCount =
		(inPersonSessionsQ.data as QuicksignProject[] | undefined)?.length ?? 0

	const { requests: reviewRequests, consultationsOnly } = useScopedDocumentReviewRequests()
	const reviewCounts = React.useMemo(() => countReviewStatusTabs(reviewRequests), [reviewRequests])
	const [reviewStatusTab, setReviewStatusTab] = React.useState<ReviewStatusTab>("all")
	const [reviewLayout, setReviewLayout] = React.useState<DocumentReviewLayout>("list")

	React.useEffect(() => {
		setReviewLayout(readDocumentReviewLayout())
	}, [])

	function changeReviewLayout(next: DocumentReviewLayout) {
		setReviewLayout(next)
		writeDocumentReviewLayout(next)
	}

	const setEnpActiveTab = React.useCallback(
		(tab: EnpAppointmentsTab) => {
			const params = new URLSearchParams(searchParams.toString())
			if (tab === "reviews") {
				params.delete("tab")
			} else {
				params.set("tab", tab)
			}
			const qs = params.toString()
			router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
		},
		[pathname, router, searchParams]
	)

	function showReviews(status: ReviewStatusTab) {
		setReviewStatusTab(status)
		setEnpActiveTab("reviews")
	}

	React.useEffect(() => {
		if (!isEnp || !focusReviewId) return
		if (reviewTabPinned.current === focusReviewId) return
		reviewTabPinned.current = focusReviewId
		if (enpActiveTab !== "reviews") setEnpActiveTab("reviews")
	}, [enpActiveTab, focusReviewId, isEnp, setEnpActiveTab])

	React.useEffect(() => {
		if (!isEnp) return
		return registerEnpIenDemoHandlers({
			switchToReviewsTab: () => setEnpActiveTab("reviews"),
		})
	}, [isEnp, setEnpActiveTab])

	React.useEffect(() => {
		if (!isEnp) return
		return registerSessionDemoHandlers({
			switchToReviewsTab: () => setEnpActiveTab("reviews"),
			navigateToQuicksign: () => router.push("/ien-session"),
			navigateToAppointments: () => {
				setEnpActiveTab("reviews")
				router.push("/appointments")
			},
		})
	}, [isEnp, router, setEnpActiveTab])

	if (!hasMounted || profileQ.isLoading) {
		return <AppointmentsHubLoading />
	}

	if (!isEnp) {
		return null
	}

	return (
		<div className="w-full space-y-4">
			<div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
				<AppointmentStatCard
					icon={Calendar03Icon}
					tone="blue"
					value={reviewCounts.all}
					label="Total Appointments"
					active={enpActiveTab === "reviews" && reviewStatusTab === "all"}
					onClick={() => showReviews("all")}
				/>
				<AppointmentStatCard
					icon={Clock01Icon}
					tone="amber"
					value={reviewCounts.for_approval}
					label="Awaiting Action"
					active={enpActiveTab === "reviews" && reviewStatusTab === "for_approval"}
					onClick={() => showReviews("for_approval")}
				/>
				<AppointmentStatCard
					icon={CheckmarkCircle02Icon}
					tone="green"
					value={reviewCounts.approved}
					label="Approved"
					active={enpActiveTab === "reviews" && reviewStatusTab === "approved"}
					onClick={() => showReviews("approved")}
				/>
				<AppointmentStatCard
					icon={UserGroupIcon}
					tone="indigo"
					value={resumableQuicksignCount}
					label="In-Person Sessions"
					active={enpActiveTab === "quicksign"}
					onClick={() => setEnpActiveTab("quicksign")}
				/>
			</div>

			<Tabs
				value={enpActiveTab}
				onValueChange={value => setEnpActiveTab(value as EnpAppointmentsTab)}
				className="w-full space-y-4"
			>
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<div className="max-w-full min-w-0 overflow-x-auto pb-0.5">
						<TabsList className="border-border bg-muted/60 h-auto! min-h-8 w-max max-w-none gap-1 rounded-xl border p-1 group-data-horizontal/tabs:h-auto!">
							<TabsTrigger value="sessions" className={HUB_TAB_TRIGGER_CLASS}>
								Sessions
							</TabsTrigger>
							<TabsTrigger
								id={tourAnchors.enpReviewsTab}
								value="reviews"
								className={HUB_TAB_TRIGGER_CLASS}
							>
								Document reviews
							</TabsTrigger>
							<TabsTrigger value="quicksign" className={cn(HUB_TAB_TRIGGER_CLASS, "gap-1.5")}>
								In-Person Session
								{resumableQuicksignCount > 0 ? (
									<Badge variant="secondary" className="px-1.5 text-[0.625rem]">
										{resumableQuicksignCount}
									</Badge>
								) : null}
							</TabsTrigger>
						</TabsList>
					</div>
					<div className="flex shrink-0 flex-wrap items-center justify-end gap-2 self-end sm:self-auto">
						<EnpAppointmentsGuidesMenu
							onIenSessionStart={() => setEnpActiveTab("reviews")}
							onRenSessionStart={() => setEnpActiveTab("sessions")}
						/>
						{enpActiveTab === "reviews" ? (
							<>
								{consultationsOnly ? null : <EnpUploadForClientDialog />}
								<div className="hidden sm:block">
									<DocumentReviewLayoutToggle layout={reviewLayout} onChange={changeReviewLayout} />
								</div>
							</>
						) : null}
					</div>
				</div>

				<EnpRenSessionDemo />

				<TabsContent value="sessions" className="mt-0">
					<AppointmentsContent />
				</TabsContent>

				<TabsContent value="reviews" className="mt-0">
					<DocumentReviewsContent
						showEnpIenDemo
						statusTab={reviewStatusTab}
						onStatusTabChange={setReviewStatusTab}
						layout={reviewLayout}
						focusReviewId={focusReviewId}
					/>
				</TabsContent>

				<TabsContent value="quicksign" className="mt-0">
					<EnpQuicksignSessionsContent />
				</TabsContent>
			</Tabs>
		</div>
	)
}
