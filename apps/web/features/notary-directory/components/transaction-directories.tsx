"use client"

import { ConsultationDirectoryContent } from "@/features/consultation/components/consultation-directory-content"

import { BookNotarizationPageActions } from "./book-notarization-page-actions"

/** Consultation directory with each lawyer's open schedule. */
export function FindLawyerDirectory() {
	return <ConsultationDirectoryContent embedded isLoggedIn purpose="consultation" />
}

/**
 * Notarization booking: send a document to the shared pool, or pick an ENP and a time.
 * The ENP list is the same schedule directory as Find a Notary on the public site.
 */
export function FindNotaryDirectory() {
	return (
		<div className="space-y-6">
			<section className="border-border bg-card flex flex-col gap-4 rounded-2xl border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
				<div className="min-w-0 space-y-1">
					<h2 className="text-foreground text-lg font-semibold tracking-tight">Shared pool</h2>
					<p className="text-muted-foreground text-sm leading-relaxed">
						Upload a document without choosing a notary. An available Electronic Notary Public
						(ENP) can accept it from the shared pool.
					</p>
				</div>
				<BookNotarizationPageActions
					label="Upload to the shared pool"
					listenForInvite={false}
					tourAnchor={false}
					className="h-11 shrink-0 rounded-xl px-5"
				/>
			</section>
			<div id="find-enp">
				<FindEnpDirectory />
			</div>
		</div>
	)
}

/** ENP schedule directory used after Schedule Now and on the Find a Notary tab. */
export function FindEnpDirectory() {
	return <ConsultationDirectoryContent embedded isLoggedIn purpose="notarization" />
}
