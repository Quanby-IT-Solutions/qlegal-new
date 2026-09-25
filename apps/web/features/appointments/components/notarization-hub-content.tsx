"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type { QuicksignProject, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Skeleton } from "@/core/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"
import { EnpAppointmentsGuidesMenu } from "@/features/guided-tours/components/enp-appointments-guides-menu"
import { EnpRenSessionDemo } from "@/features/guided-tours/components/enp-ren-session-demo"
import {
	registerEnpIenDemoHandlers,
	registerSessionDemoHandlers,
} from "@/features/guided-tours/lib/ien-live-demo-bridge"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import { useInPersonQuicksignSessionsQuery } from "@/features/quicksign/api/quicksign.hooks"

import { AppointmentsContent } from "./appointments-content"
import { EnpQuicksignSessionsContent } from "./enp-quicksign-sessions-content"

type EnpAppointmentsTab = "sessions" | "reviews" | "quicksign"

function enpTabFromParam(value: string | null): EnpAppointmentsTab {
	if (value === "sessions") return "sessions"
	if (value === "quicksign") return "quicksign"
	return "reviews"
}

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

	const resumableQuicksignCount =
		(inPersonSessionsQ.data as QuicksignProject[] | undefined)?.length ?? 0

	function setEnpActiveTab(tab: EnpAppointmentsTab) {
		const params = new URLSearchParams(searchParams.toString())
		if (tab === "reviews") {
			params.delete("tab")
		} else {
			params.set("tab", tab)
		}
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	React.useEffect(() => {
		if (!isEnp) return
		return registerEnpIenDemoHandlers({
			switchToReviewsTab: () => setEnpActiveTab("reviews"),
		})
	}, [isEnp, pathname, router, searchParams])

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
	}, [isEnp, pathname, router, searchParams])

	if (!hasMounted || profileQ.isLoading) {
		return <AppointmentsHubLoading />
	}

	if (!isEnp) {
		return null
	}

	return (
		<Tabs
			value={enpActiveTab}
			onValueChange={value => setEnpActiveTab(value as EnpAppointmentsTab)}
			className="w-full space-y-4"
		>
			<div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
				<div className="max-w-full min-w-0 overflow-x-auto pb-0.5">
					<TabsList className="h-auto! min-h-8 w-max max-w-none group-data-horizontal/tabs:h-auto!">
						<TabsTrigger value="sessions" className="h-auto min-h-7 flex-none px-2.5 py-1.5">
							Sessions
						</TabsTrigger>
						<TabsTrigger
							id={tourAnchors.enpReviewsTab}
							value="reviews"
							className="h-auto min-h-7 flex-none px-2.5 py-1.5"
						>
							Document reviews
						</TabsTrigger>
						<TabsTrigger
							value="quicksign"
							className="h-auto min-h-7 flex-none gap-1.5 px-2.5 py-1.5"
						>
							In-Person Session
							{resumableQuicksignCount > 0 ? (
								<Badge variant="secondary" className="px-1.5 text-[10px]">
									{resumableQuicksignCount}
								</Badge>
							) : null}
						</TabsTrigger>
					</TabsList>
				</div>
				<div className="shrink-0 self-end sm:self-start">
					<EnpAppointmentsGuidesMenu
						onIenSessionStart={() => setEnpActiveTab("reviews")}
						onRenSessionStart={() => setEnpActiveTab("sessions")}
					/>
				</div>
			</div>

			<EnpRenSessionDemo />

			<TabsContent value="sessions" className="mt-0">
				<AppointmentsContent />
			</TabsContent>

			<TabsContent value="reviews" className="mt-0">
				<DocumentReviewsContent showEnpIenDemo />
			</TabsContent>

			<TabsContent value="quicksign" className="mt-0">
				<EnpQuicksignSessionsContent />
			</TabsContent>
		</Tabs>
	)
}
