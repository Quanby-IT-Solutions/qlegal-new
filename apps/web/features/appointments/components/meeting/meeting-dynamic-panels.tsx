"use client"

import dynamic from "next/dynamic"

export const DynamicSessionDocumentsPanel = dynamic(
	() => import("./session-documents-panel").then(mod => mod.SessionDocumentsPanel),
	{ ssr: false }
)

export const DynamicSessionRecordingsPanel = dynamic(
	() => import("./session-recordings-panel").then(mod => mod.SessionRecordingsPanel),
	{ ssr: false }
)

export const DynamicMeetingPaymentPanel = dynamic(
	() => import("./meeting-payment-panel").then(mod => mod.MeetingPaymentPanel),
	{ ssr: false }
)

export const DynamicInviteGuestDialog = dynamic(
	() => import("./invite-guest-dialog").then(mod => mod.InviteGuestDialog),
	{ ssr: false }
)

export const DynamicEnbSigningModal = dynamic(
	() => import("./dialogs/enb-signing-modal").then(mod => mod.EnbSigningModal),
	{ ssr: false }
)

export const DynamicNotarialAttestationDialog = dynamic(
	() => import("./dialogs/notarial-attestation-dialog").then(mod => mod.NotarialAttestationDialog),
	{ ssr: false }
)

export const DynamicPlotConfirmDialog = dynamic(
	() => import("./dialogs/plot-confirm-dialog").then(mod => mod.PlotConfirmDialog),
	{ ssr: false }
)

export const DynamicSignConfirmDialog = dynamic(
	() => import("./dialogs/sign-confirm-dialog").then(mod => mod.SignConfirmDialog),
	{ ssr: false }
)

export const DynamicAdobeSignLinkDialog = dynamic(
	() => import("./dialogs/adobe-sign-link-dialog").then(mod => mod.AdobeSignLinkDialog),
	{ ssr: false }
)
