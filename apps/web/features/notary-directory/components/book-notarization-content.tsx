"use client"

import * as React from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"

import type { ListPendingPrincipalIenQuicksignResponse, UserProfile } from "@repo/contracts"

import { Badge } from "@/core/components/ui/badge"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/core/components/ui/tabs"
import { usePendingPrincipalIenQuicksignQuery } from "@/features/appointments/api/appointments.hooks"
import { AppointmentsContent } from "@/features/appointments/components/appointments-content"
import { PrincipalIenSigningContent } from "@/features/appointments/components/principal-ien-signing-content"
import { useAuthProfileMeQuery } from "@/features/dashboard/api/dashboard.hooks"
import { DocumentReviewsContent } from "@/features/document-review/components/document-reviews-content"
import { LandingUploadResumeHandler } from "@/features/document-review/components/landing-upload-resume-handler"
import { PrincipalBookNotarizationGuidesMenu } from "@/features/guided-tours/components/principal-book-notarization-guides-menu"
import { RenPrincipalSessionDemo } from "@/features/guided-tours/components/ren-principal-session-demo"
import { tourAnchors } from "@/features/guided-tours/lib/tour-ids"
import {
	bookAppointmentTabFromParam,
	type BookAppointmentTab,
} from "@/features/notary-directory/lib/book-appointment-tabs"

import { BookNotarizationBookingQuotes } from "./book-notarization-booking-quotes"
import { FindNotaryContent } from "./find-notary-content"

export function BookNotarizationContent() {
	const router = useRouter()
	const pathname = usePathname()
	const searchParams = useSearchParams()

	const activeTab = bookAppointmentTabFromParam(searchParams.get("tab"))

	const profileQ = useAuthProfileMeQuery()
	const isEnp = (profileQ.data as UserProfile | undefined)?.role === "enp"
	const showGuides = !isEnp

	const pendingPrincipalQ = usePendingPrincipalIenQuicksignQuery({
		enabled: !profileQ.isLoading,
	})
	const pendingPrincipalCount =
		(pendingPrincipalQ.data as ListPendingPrincipalIenQuicksignResponse | undefined)?.items
			.length ?? 0

	function setActiveTab(tab: BookAppointmentTab) {
		const params = new URLSearchParams(searchParams.toString())
		if (tab === "uploads") {
			params.delete("tab")
		} else {
			params.set("tab", tab)
		}
		const qs = params.toString()
		router.replace(qs ? `${pathname}?${qs}` : pathname, { scroll: false })
	}

	return (
		<div className="space-y-6">
			<LandingUploadResumeHandler />
			{activeTab === "uploads" ? <BookNotarizationBookingQuotes /> : null}
			{showGuides ? <PrincipalBookNotarizationGuidesMenu /> : null}
			<Tabs
				value={activeTab}
				onValueChange={value => setActiveTab(value as BookAppointmentTab)}
				className="w-full space-y-4"
			>
				<div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
					<TabsList className="h-auto w-full max-w-2xl flex-wrap justify-start sm:w-auto">
						<TabsTrigger value="uploads">Notarizations</TabsTrigger>
						<TabsTrigger value="consultations">Consultations</TabsTrigger>
						<TabsTrigger value="find-notary">Find a Lawyer</TabsTrigger>
						<TabsTrigger id={tourAnchors.sidebarAppointments} value="appointments">
							Appointments
						</TabsTrigger>
						<TabsTrigger value="ien-signing" className="gap-1.5">
							Principal signing
							{pendingPrincipalCount > 0 ? (
								<Badge variant="secondary" className="px-1.5 text-[10px]">
									{pendingPrincipalCount}
								</Badge>
							) : null}
						</TabsTrigger>
					</TabsList>
				</div>

				{/*
				 * Two tabs, one list component.
				 *
				 * A consultation is the same request as a notarization — same card, same
				 * statuses, same detail page — so the tab chooses the service and everything
				 * below it stays as it was. The upload action follows the tab, which is what
				 * keeps the choice from being asked twice.
				 */}
				<TabsContent value="uploads" className="mt-0">
					<DocumentReviewsContent showBookNotarizationActions asPrincipal purpose="notarization" />
				</TabsContent>

				<TabsContent value="consultations" className="mt-0">
					<DocumentReviewsContent showBookNotarizationActions asPrincipal purpose="consultation" />
				</TabsContent>

				<TabsContent value="find-notary" className="mt-0">
					<FindNotaryContent />
				</TabsContent>

				<TabsContent value="appointments" className="mt-0">
					<AppointmentsContent asPrincipal />
				</TabsContent>

				<TabsContent value="ien-signing" className="mt-0">
					<PrincipalIenSigningContent />
				</TabsContent>
			</Tabs>

			{!isEnp ? <RenPrincipalSessionDemo /> : null}
		</div>
	)
}
