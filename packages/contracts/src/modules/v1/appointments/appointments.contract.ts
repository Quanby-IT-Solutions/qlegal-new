import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	ListAppointmentIenAttestationsSchema,
	ListIenAttestationsResponseSchema,
	PreviewAppointmentIenAttestationResponseSchema,
	PreviewAppointmentIenAttestationSchema,
	RecordAppointmentIenAttestationSchema,
	ResolveIenSignUrlResponseSchema,
	ResolveIenSignUrlSchema,
} from "../ien-attestation/ien-attestation.schema.js"
import { ClientCancelPreviewSchema } from "../wallet/wallet.schema.js"
import {
	AcceptBookingQuoteSchema,
	AcknowledgeSigningScreenShareSchema,
	AppointmentAttachmentSchema,
	AppointmentBookedDocumentTypeSchema,
	AppointmentIdSchema,
	AppointmentListResponseSchema,
	AppointmentSchema,
	BookingQuotePaymentStatusSchema,
	CancelAppointmentSchema,
	CompleteVisaSrcPaymentInputSchema,
	CompleteVisaSrcPaymentResultSchema,
	ConfirmExternalQuotePaymentSchema,
	CreateAppointmentSchema,
	CreateBookingQuotePaymentInputSchema,
	CreateBookingQuotePaymentResultSchema,
	CreateMeetingDocumentProjectInputSchema,
	CreateMeetingPaymentInputSchema,
	CreateMeetingPaymentResultSchema,
	DecideAppointmentReassignmentInputSchema,
	DeclineBookingQuoteSchema,
	DeleteMeetingDocumentResultSchema,
	DeleteMeetingRecordingInputSchema,
	DirectorySearchSchema,
	EnpDocumentTypeOverviewSchema,
	ExternalQuotePaymentProofUrlSchema,
	GetBookingQuotePaymentStatusInputSchema,
	GetClientCancelPreviewInputSchema,
	GetExternalQuotePaymentProofUrlSchema,
	GetMeetingPaymentStatusInputSchema,
	GetMyEnpAvailabilityInputSchema,
	GetMyEnpAvailabilityResultSchema,
	GetSigningScreenShareStatusSchema,
	LinkMeetingDocumentInputSchema,
	LinkMeetingRecordingInputSchema,
	ListAppointmentsInputSchema,
	ListEnpOpenSlotsInputSchema,
	ListEnpOpenSlotsResultSchema,
	ListEnpBusyHoldsInputSchema,
	ListEnpBusyHoldsResultSchema,
	ListMyEnpBusyHoldsInputSchema,
	ListMyEnpBusyHoldsResultSchema,
	ListPendingPrincipalIenQuicksignResponseSchema,
	MeetingDocumentFileInputSchema,
	MeetingPaymentBrandsSchema,
	MeetingPaymentStatusSchema,
	MeetingRecordingSchema,
	AdminListRecordingAccessExtensionsInputSchema,
	AdminListRecordingAccessExtensionsResultSchema,
	AdminRecordingAccessExtensionSchema,
	CreateRecordingAccessExtensionInputSchema,
	CreateRecordingAccessExtensionResultSchema,
	ListMyRecordingAccessExtensionsResultSchema,
	RecordingAccessExtensionProofUrlSchema,
	RecordingAccessExtensionSchema,
	RejectRecordingAccessExtensionInputSchema,
	SubmitRecordingAccessExtensionProofInputSchema,
	RecordingAccessExtensionIntentIdSchema,
	NotaryDirectoryEntrySchema,
	RejectExternalQuotePaymentSchema,
	ClientRescheduleResultSchema,
	ClientRescheduleSchema,
	RescheduleConsultationSchema,
	RescheduleIenSignerSlotsSchema,
	RescheduleRenSignerSlotsSchema,
	ResolveBookingInviteInputSchema,
	ResolvedBookingInviteSchema,
	RotateBookingInviteResponseSchema,
	SelectBookingQuotePaymentChannelSchema,
	SendBookingQuoteSchema,
	SetQuotePaymentDeadlineResultSchema,
	SetQuotePaymentDeadlineSchema,
	SigningScreenShareStatusSchema,
	SubmitExternalQuotePaymentSchema,
	UpdateAppointmentStatusSchema,
	UpdateMeetingDocumentFeeInputSchema,
	UpdateMyEnpAvailabilityResultSchema,
	UpdateMyEnpAvailabilitySchema,
	VisaSrcCheckoutInputSchema,
	VisaSrcCheckoutResultSchema,
	VisaSrcCompleteValidationInputSchema,
	VisaSrcCompleteValidationResultSchema,
	VisaSrcEnrollCardInputSchema,
	VisaSrcEnrollCardResultSchema,
	VisaSrcIdentityLookupInputSchema,
	VisaSrcIdentityLookupResultSchema,
	VisaSrcInitiateValidationInputSchema,
	VisaSrcInitiateValidationResultSchema,
	VisaSrcPrepareProfileInputSchema,
	VisaSrcPrepareProfileResultSchema,
} from "./appointments.schema.js"
import {
	AppointmentEdstDocumentSchema,
	AppointmentEdstDocumentsResponseSchema,
	ListAppointmentEdstDocumentsSchema,
	UpdateAppointmentDocumentEdstSchema,
} from "./edst.schema.js"

export const appointmentsContract = {
	searchDirectory: oc
		.route({
			method: "GET",
			path: "/appointments/directory",
			summary: "Search certified ENPs for booking",
			tags: ["Appointments"],
		})
		.input(DirectorySearchSchema)
		.output(z.array(NotaryDirectoryEntrySchema)),

	listEnpOpenSlots: oc
		.route({
			method: "GET",
			path: "/appointments/enp-open-slots",
			summary: "List open booking slots for a same-firm ENP (firm clients)",
			tags: ["Appointments"],
		})
		.input(ListEnpOpenSlotsInputSchema)
		.output(ListEnpOpenSlotsResultSchema),

	listMyEnpBusyHolds: oc
		.route({
			method: "GET",
			path: "/appointments/my-enp-busy-holds",
			summary: "List the signed-in ENP busy/hold windows for one calendar day",
			tags: ["Appointments"],
		})
		.input(ListMyEnpBusyHoldsInputSchema)
		.output(ListMyEnpBusyHoldsResultSchema),

	listEnpBusyHolds: oc
		.route({
			method: "GET",
			path: "/appointments/enp-busy-holds",
			summary:
				"List an ENP busy/hold windows for one day (QR invite token or signed-in bookable ENP)",
			tags: ["Appointments"],
		})
		.input(ListEnpBusyHoldsInputSchema)
		.output(ListEnpBusyHoldsResultSchema),

	getMyEnpAvailability: oc
		.route({
			method: "GET",
			path: "/appointments/my-enp-availability",
			summary: "Get the signed-in ENP open availability for a date range",
			tags: ["Appointments"],
		})
		.input(GetMyEnpAvailabilityInputSchema)
		.output(GetMyEnpAvailabilityResultSchema),

	updateMyEnpAvailability: oc
		.route({
			method: "PUT",
			path: "/appointments/my-enp-availability",
			summary: "Save open availability days for the signed-in ENP",
			tags: ["Appointments"],
		})
		.input(UpdateMyEnpAvailabilitySchema)
		.output(UpdateMyEnpAvailabilityResultSchema),

	resolveBookingInvite: oc
		.route({
			method: "GET",
			path: "/appointments/booking-invite/resolve",
			summary: "Resolve ENP booking invite token",
			tags: ["Appointments"],
		})
		.input(ResolveBookingInviteInputSchema)
		.output(ResolvedBookingInviteSchema),

	rotateBookingInvite: oc
		.route({
			method: "POST",
			path: "/appointments/booking-invite",
			summary: "Rotate ENP booking invite link token",
			tags: ["Appointments"],
		})
		.output(RotateBookingInviteResponseSchema),

	list: oc
		.route({
			method: "GET",
			path: "/appointments",
			summary: "List appointments (paginated)",
			tags: ["Appointments"],
		})
		.input(ListAppointmentsInputSchema.optional())
		.output(AppointmentListResponseSchema),

	listPendingPrincipalIenQuicksign: oc
		.route({
			method: "GET",
			path: "/appointments/pending-ien-quicksign",
			summary: "List in-progress IEN QuickSign sessions where the current user must sign",
			tags: ["Appointments"],
		})
		.output(ListPendingPrincipalIenQuicksignResponseSchema),

	listAllMeetingRecordings: oc
		.route({
			method: "GET",
			path: "/appointments/meeting-recordings",
			summary: "List all stored meeting recordings accessible to the current user",
			tags: ["Appointments"],
		})
		.input(z.object({}).optional())
		.output(z.array(MeetingRecordingSchema)),

	getDocumentTypeOverview: oc
		.route({
			method: "GET",
			path: "/appointments/document-type-overview",
			summary: "ENP dashboard document type breakdown from notarized session instruments",
			tags: ["Appointments"],
		})
		.input(z.object({}).optional())
		.output(EnpDocumentTypeOverviewSchema),

	get: oc
		.route({
			method: "GET",
			path: "/appointments/{id}",
			summary: "Get appointment by ID",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(AppointmentSchema),

	listAttachments: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/attachments",
			summary: "List file attachments linked to this appointment (for session review)",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(z.array(AppointmentAttachmentSchema)),

	listBookedDocumentTypes: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/booked-document-types",
			summary: "List ENP document types selected when this appointment was booked",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(z.array(AppointmentBookedDocumentTypeSchema)),

	listMeetingRecordings: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/meeting-recordings",
			summary: "List stored meeting recordings for this appointment",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(z.array(MeetingRecordingSchema)),

	linkMeetingDocument: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting-documents",
			summary: "Link an uploaded file to the appointment during a live session (ENP only)",
			tags: ["Appointments"],
		})
		.input(LinkMeetingDocumentInputSchema)
		.output(AppointmentAttachmentSchema),

	createMeetingDocumentProject: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting-documents/{fileObjectId}/create-project",
			summary: "Provision DocOnChain project for a previously-linked meeting document (ENP only)",
			tags: ["Appointments"],
		})
		.input(CreateMeetingDocumentProjectInputSchema)
		.output(AppointmentAttachmentSchema),

	updateMeetingDocumentFee: oc
		.route({
			method: "PUT",
			path: "/appointments/{id}/meeting-documents/{fileObjectId}/fee",
			summary: "Update notarization fee for a meeting document (ENP only)",
			tags: ["Appointments"],
		})
		.input(UpdateMeetingDocumentFeeInputSchema)
		.output(AppointmentAttachmentSchema),

	deleteMeetingDocument: oc
		.route({
			method: "DELETE",
			path: "/appointments/{id}/meeting-documents/{fileObjectId}",
			summary: "Remove a meeting document before signers are assigned (ENP only)",
			tags: ["Appointments"],
		})
		.input(MeetingDocumentFileInputSchema)
		.output(DeleteMeetingDocumentResultSchema),

	linkMeetingRecording: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting-recordings",
			summary: "Link an uploaded session recording to this appointment (ENP only)",
			tags: ["Appointments"],
		})
		.input(LinkMeetingRecordingInputSchema)
		.output(MeetingRecordingSchema),

	deleteMeetingRecording: oc
		.route({
			method: "DELETE",
			path: "/appointments/{id}/meeting-recordings/{fileObjectId}",
			summary: "Delete a stored meeting recording (ENP only)",
			tags: ["Appointments"],
		})
		.input(DeleteMeetingRecordingInputSchema)
		.output(z.object({ ok: z.boolean() })),

	getSigningScreenShareStatus: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/signing-screen-share",
			summary: "Get mandatory screen-share status for a signing turn",
			tags: ["Appointments"],
		})
		.input(GetSigningScreenShareStatusSchema)
		.output(SigningScreenShareStatusSchema),

	acknowledgeSigningScreenShare: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/signing-screen-share",
			summary: "Acknowledge mandatory screen sharing before signing",
			tags: ["Appointments"],
		})
		.input(AcknowledgeSigningScreenShareSchema)
		.output(SigningScreenShareStatusSchema),

	getMeetingPaymentStatus: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/meeting-payment",
			summary: "Meeting session payment status (QRPH total for uploaded documents)",
			tags: ["Appointments"],
		})
		.input(GetMeetingPaymentStatusInputSchema)
		.output(MeetingPaymentStatusSchema),

	listMeetingPaymentBrands: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/meeting-payment/brands",
			summary: "AltPayNet TLPE payment brands from GET /options with checkout process per brand",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(MeetingPaymentBrandsSchema),

	createMeetingPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting-payment",
			summary: "Create or refresh TLPE payment for meeting session fees (client only)",
			tags: ["Appointments"],
		})
		.input(CreateMeetingPaymentInputSchema)
		.output(CreateMeetingPaymentResultSchema),

	simulateMeetingPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting-payment/simulate",
			summary:
				"Dev only: mark REN session fees as paid without a real charge (booking quote or in-meeting)",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(CreateMeetingPaymentResultSchema),

	create: oc
		.route({
			method: "POST",
			path: "/appointments",
			summary: "Create appointment",
			tags: ["Appointments"],
		})
		.input(CreateAppointmentSchema)
		.output(AppointmentSchema),

	updateStatus: oc
		.route({
			method: "PUT",
			path: "/appointments/{id}/status",
			summary: "Update appointment status",
			tags: ["Appointments"],
		})
		.input(UpdateAppointmentStatusSchema)
		.output(AppointmentSchema),

	rescheduleIenSignerSlots: oc
		.route({
			method: "PUT",
			path: "/appointments/{id}/ien-signer-slots",
			summary: "ENP reschedules per-signer IEN signing windows (QuickSign in-person)",
			tags: ["Appointments"],
		})
		.input(RescheduleIenSignerSlotsSchema)
		.output(AppointmentSchema),

	rescheduleRenSignerSlots: oc
		.route({
			method: "PUT",
			path: "/appointments/{id}/ren-signer-slots",
			summary: "ENP reschedules Client/Witness meeting times on a REN appointment",
			tags: ["Appointments"],
		})
		.input(RescheduleRenSignerSlotsSchema)
		.output(AppointmentSchema),

	rescheduleConsultation: oc
		.route({
			method: "PUT",
			path: "/appointments/{id}/consultation-schedule",
			summary: "ENP reschedules a consultation meeting start time",
			tags: ["Appointments"],
		})
		.input(RescheduleConsultationSchema)
		.output(AppointmentSchema),

	clientReschedule: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/client-reschedule",
			summary: "Client reschedules. After payment, PHP 50 checkout confirms the new time.",
			tags: ["Appointments"],
		})
		.input(ClientRescheduleSchema)
		.output(ClientRescheduleResultSchema),

	listEdstDocuments: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/edst-documents",
			summary:
				"ENP or assigned secretary lists instruments with eDST stamps and their BIR receipt details",
			tags: ["Appointments"],
		})
		.input(ListAppointmentEdstDocumentsSchema)
		.output(AppointmentEdstDocumentsResponseSchema),

	updateDocumentEdst: oc
		.route({
			method: "PUT",
			path: "/appointments/{id}/edst-documents/{fileObjectId}",
			summary:
				"ENP or assigned secretary records BIR eDST receipt details printed on the notarial certificate",
			tags: ["Appointments"],
		})
		.input(UpdateAppointmentDocumentEdstSchema)
		.output(AppointmentEdstDocumentSchema),

	sendBookingQuote: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote",
			summary: "ENP sends per-document notarial act and fee quote to the client",
			tags: ["Appointments"],
		})
		.input(SendBookingQuoteSchema)
		.output(AppointmentSchema),

	selectBookingQuotePaymentChannel: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment-channel",
			summary: "Client chooses how to pay a quote the ENP left open",
			tags: ["Appointments"],
		})
		.input(SelectBookingQuotePaymentChannelSchema)
		.output(AppointmentSchema),

	acceptBookingQuote: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/accept",
			summary: "Client accepts the ENP booking quote",
			tags: ["Appointments"],
		})
		.input(AcceptBookingQuoteSchema)
		.output(AppointmentSchema),

	getBookingQuotePaymentStatus: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/booking-quote/payment",
			summary: "Booking quote fee breakdown and payment status",
			tags: ["Appointments"],
		})
		.input(GetBookingQuotePaymentStatusInputSchema)
		.output(BookingQuotePaymentStatusSchema),

	getBookingQuotePaymentBrands: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/booking-quote/payment/brands",
			summary: "TLPE payment brands for booking quote checkout",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(MeetingPaymentBrandsSchema),

	createBookingQuotePayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment",
			summary: "Create TLPE checkout for booking quote session fees",
			tags: ["Appointments"],
		})
		.input(CreateBookingQuotePaymentInputSchema)
		.output(CreateBookingQuotePaymentResultSchema),

	submitExternalQuotePayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/external-payment/proof",
			summary: "Client submits proof of a direct (GCash, Maya, bank) quote payment",
			tags: ["Appointments"],
		})
		.input(SubmitExternalQuotePaymentSchema)
		.output(BookingQuotePaymentStatusSchema),

	confirmExternalQuotePayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/external-payment/confirm",
			summary: "ENP confirms the client's direct quote payment",
			tags: ["Appointments"],
		})
		.input(ConfirmExternalQuotePaymentSchema)
		.output(BookingQuotePaymentStatusSchema),

	createRenExtensionCashPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting/extension-cash-payment",
			summary: "Client chooses to pay the extra ₱50 in cash",
			tags: ["Appointments"],
		})
		.input(ConfirmExternalQuotePaymentSchema)
		.output(MeetingPaymentStatusSchema),

	confirmRenExtensionCashPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting/extension-cash-payment/confirm",
			summary: "ENP confirms the client paid the extra ₱50 in cash",
			tags: ["Appointments"],
		})
		.input(ConfirmExternalQuotePaymentSchema)
		.output(MeetingPaymentStatusSchema),

	rejectRenExtensionCashPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting/extension-cash-payment/reject",
			summary: "ENP rejects the client's cash choice for extra meeting time",
			tags: ["Appointments"],
		})
		.input(ConfirmExternalQuotePaymentSchema)
		.output(MeetingPaymentStatusSchema),

	createRenExtensionExternalPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting/extension-external-payment",
			summary: "Client starts a direct ₱50 payment for another 30 minutes",
			tags: ["Appointments"],
		})
		.input(ConfirmExternalQuotePaymentSchema)
		.output(MeetingPaymentStatusSchema),

	submitRenExtensionExternalProof: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting/extension-external-payment/proof",
			summary: "Client submits proof of the ₱50 direct payment",
			tags: ["Appointments"],
		})
		.input(SubmitExternalQuotePaymentSchema)
		.output(MeetingPaymentStatusSchema),

	confirmRenExtensionExternalPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting/extension-external-payment/confirm",
			summary: "ENP confirms the ₱50 direct payment and the next 30 minutes start",
			tags: ["Appointments"],
		})
		.input(ConfirmExternalQuotePaymentSchema)
		.output(MeetingPaymentStatusSchema),

	rejectRenExtensionExternalPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/meeting/extension-external-payment/reject",
			summary: "ENP rejects proof of the ₱50 direct payment",
			tags: ["Appointments"],
		})
		.input(RejectExternalQuotePaymentSchema)
		.output(MeetingPaymentStatusSchema),

	rejectExternalQuotePayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/external-payment/reject",
			summary: "ENP rejects the client's proof of a direct quote payment",
			tags: ["Appointments"],
		})
		.input(RejectExternalQuotePaymentSchema)
		.output(BookingQuotePaymentStatusSchema),

	setQuotePaymentDeadline: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment-deadline",
			summary: "ENP starts or replaces the client's payment window",
			tags: ["Appointments"],
		})
		.input(SetQuotePaymentDeadlineSchema)
		.output(SetQuotePaymentDeadlineResultSchema),

	getExternalQuotePaymentProofUrl: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/booking-quote/external-payment/proof",
			summary: "Short-lived URL to view the client's proof of payment",
			tags: ["Appointments"],
		})
		.input(GetExternalQuotePaymentProofUrlSchema)
		.output(ExternalQuotePaymentProofUrlSchema),

	visaSrcIdentityLookup: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment/visa-src/identity-lookup",
			summary: "Visa Click to Pay identity lookup for booking quote checkout",
			tags: ["Appointments"],
		})
		.input(VisaSrcIdentityLookupInputSchema)
		.output(VisaSrcIdentityLookupResultSchema),

	visaSrcInitiateValidation: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment/visa-src/validation/initiate",
			summary: "Visa Click to Pay: send OTP for identity validation",
			tags: ["Appointments"],
		})
		.input(VisaSrcInitiateValidationInputSchema)
		.output(VisaSrcInitiateValidationResultSchema),

	visaSrcCompleteValidation: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment/visa-src/validation/complete",
			summary: "Visa Click to Pay: verify OTP and obtain idToken",
			tags: ["Appointments"],
		})
		.input(VisaSrcCompleteValidationInputSchema)
		.output(VisaSrcCompleteValidationResultSchema),

	visaSrcPrepareProfile: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment/visa-src/prepare-profile",
			summary: "Visa Click to Pay profile prepare for booking quote checkout",
			tags: ["Appointments"],
		})
		.input(VisaSrcPrepareProfileInputSchema)
		.output(VisaSrcPrepareProfileResultSchema),

	visaSrcEnrollCard: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment/visa-src/enroll-card",
			summary: "Visa Click to Pay: enroll a new card (POST /cards)",
			tags: ["Appointments"],
		})
		.input(VisaSrcEnrollCardInputSchema)
		.output(VisaSrcEnrollCardResultSchema),

	visaSrcCheckout: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment/visa-src/checkout",
			summary: "Visa Click to Pay: POST /transaction/credentials checkout",
			tags: ["Appointments"],
		})
		.input(VisaSrcCheckoutInputSchema)
		.output(VisaSrcCheckoutResultSchema),

	completeVisaSrcPayment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/payment/visa-src/complete",
			summary: "Complete Visa Click to Pay checkout after SDK authorization payload",
			tags: ["Appointments"],
		})
		.input(CompleteVisaSrcPaymentInputSchema)
		.output(CompleteVisaSrcPaymentResultSchema),

	declineBookingQuote: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/booking-quote/decline",
			summary: "Deprecated — clients cannot decline quotes; use ENP cancel",
			tags: ["Appointments"],
		})
		.input(DeclineBookingQuoteSchema)
		.output(AppointmentSchema),

	cancelAppointment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/cancel",
			summary: "ENP or client cancels an appointment (client: first free, then ₱50 wallet fee)",
			tags: ["Appointments"],
		})
		.input(CancelAppointmentSchema)
		.output(AppointmentSchema),

	publishIenToNotarialBook: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/publish-ien-notarial-book",
			summary:
				"ENP ends a finished IEN signing appointment so its acts appear in the notarial book (live: after ENP seal; pre-signed: after principal/witness ENB signatures)",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(z.object({ ended: z.boolean(), reason: z.string().nullable() })),

	applyClientNoShow: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/client-no-show",
			summary: "ENP cancels an in-session meeting as client no-show after grace (₱50 deferred fee)",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(AppointmentSchema),

	applyEnpNoShow: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/enp-no-show",
			summary:
				"Client cancels an in-session meeting as ENP no-show after grace (full refund to client wallet)",
			tags: ["Appointments"],
		})
		.input(AppointmentIdSchema)
		.output(AppointmentSchema),

	getClientCancelPreview: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/cancel-preview",
			summary: "Preview client cancellation fee and QLegal Wallet impact",
			tags: ["Appointments"],
		})
		.input(GetClientCancelPreviewInputSchema)
		.output(ClientCancelPreviewSchema),

	acceptEnpReassignment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/enp-reassignment/accept",
			summary: "Accept a proposed replacement ENP for a cancelled appointment",
			tags: ["Appointments"],
		})
		.input(DecideAppointmentReassignmentInputSchema)
		.output(AppointmentSchema),

	denyEnpReassignment: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/enp-reassignment/deny",
			summary: "Deny a proposed replacement ENP and keep cancellation credit in wallet",
			tags: ["Appointments"],
		})
		.input(DecideAppointmentReassignmentInputSchema)
		.output(AppointmentSchema),

	recordIenAttestation: oc
		.route({
			method: "POST",
			path: "/appointments/{id}/ien-attestation",
			summary: "IEN: signer acknowledges the notarial statement before DocOnChain signing",
			tags: ["Appointments"],
		})
		.input(RecordAppointmentIenAttestationSchema)
		.output(ListIenAttestationsResponseSchema),

	previewIenAttestation: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/ien-attestation-preview",
			summary: "IEN: preview the resolved notarial statement before acknowledgment",
			tags: ["Appointments"],
		})
		.input(PreviewAppointmentIenAttestationSchema)
		.output(PreviewAppointmentIenAttestationResponseSchema),

	listIenAttestations: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/ien-attestations",
			summary: "IEN: list recorded checkbox acknowledgments for an appointment document",
			tags: ["Appointments"],
		})
		.input(ListAppointmentIenAttestationsSchema)
		.output(ListIenAttestationsResponseSchema),

	resolveIenSignUrl: oc
		.route({
			method: "GET",
			path: "/appointments/{id}/ien-sign-url",
			summary: "IEN: resolve DocOnChain sign URL after the signer has acknowledged",
			tags: ["Appointments"],
		})
		.input(ResolveIenSignUrlSchema)
		.output(ResolveIenSignUrlResponseSchema),

	createRecordingAccessExtension: oc
		.route({
			method: "POST",
			path: "/appointments/meeting-recordings/access-extension",
			summary: "Start a ₱50 bank-transfer request to extend recording access by 1 year",
			tags: ["Appointments"],
		})
		.input(CreateRecordingAccessExtensionInputSchema)
		.output(CreateRecordingAccessExtensionResultSchema),

	submitRecordingAccessExtensionProof: oc
		.route({
			method: "POST",
			path: "/appointments/meeting-recordings/access-extension/{paymentIntentId}/proof",
			summary: "Submit proof of bank transfer for a recording access extension",
			tags: ["Appointments"],
		})
		.input(SubmitRecordingAccessExtensionProofInputSchema)
		.output(RecordingAccessExtensionSchema),

	cancelRecordingAccessExtension: oc
		.route({
			method: "POST",
			path: "/appointments/meeting-recordings/access-extension/{paymentIntentId}/cancel",
			summary: "Cancel a recording access extension that has no proof under review",
			tags: ["Appointments"],
		})
		.input(RecordingAccessExtensionIntentIdSchema)
		.output(RecordingAccessExtensionSchema),

	listMyRecordingAccessExtensions: oc
		.route({
			method: "GET",
			path: "/appointments/meeting-recordings/access-extensions",
			summary: "List the current user's recording access extension requests",
			tags: ["Appointments"],
		})
		.input(z.object({}).optional())
		.output(ListMyRecordingAccessExtensionsResultSchema),

	getRecordingAccessExtensionProofUrl: oc
		.route({
			method: "GET",
			path: "/appointments/meeting-recordings/access-extension/{paymentIntentId}/proof",
			summary: "Short-lived URL to view recording-extension payment proof",
			tags: ["Appointments"],
		})
		.input(RecordingAccessExtensionIntentIdSchema)
		.output(RecordingAccessExtensionProofUrlSchema),

	adminListRecordingAccessExtensions: oc
		.route({
			method: "GET",
			path: "/appointments/admin/recording-access-extensions",
			summary: "Admin: list recording access extensions paid by bank transfer to Quanby",
			tags: ["Appointments"],
		})
		.input(AdminListRecordingAccessExtensionsInputSchema)
		.output(AdminListRecordingAccessExtensionsResultSchema),

	adminConfirmRecordingAccessExtension: oc
		.route({
			method: "POST",
			path: "/appointments/admin/recording-access-extensions/{paymentIntentId}/confirm",
			summary: "Admin: confirm bank transfer and extend recording access by 365 days",
			tags: ["Appointments"],
		})
		.input(RecordingAccessExtensionIntentIdSchema)
		.output(AdminRecordingAccessExtensionSchema),

	adminRejectRecordingAccessExtension: oc
		.route({
			method: "POST",
			path: "/appointments/admin/recording-access-extensions/{paymentIntentId}/reject",
			summary: "Admin: reject proof of a recording access extension bank transfer",
			tags: ["Appointments"],
		})
		.input(RejectRecordingAccessExtensionInputSchema)
		.output(AdminRecordingAccessExtensionSchema),

	adminMarkRecordingAccessExtensionRefunded: oc
		.route({
			method: "POST",
			path: "/appointments/admin/recording-access-extensions/{paymentIntentId}/mark-refunded",
			summary: "Admin: mark a recording access extension flagged for a manual refund as refunded",
			tags: ["Appointments"],
		})
		.input(RecordingAccessExtensionIntentIdSchema)
		.output(AdminRecordingAccessExtensionSchema),
}
