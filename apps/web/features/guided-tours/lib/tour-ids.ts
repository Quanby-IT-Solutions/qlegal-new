export const CLIENT_DASHBOARD_TOUR = "client-dashboard" as const
export const ENP_DASHBOARD_TOUR = "enp-dashboard" as const
export const ENP_APPLY_TOUR = "enp-apply" as const
export const ENP_PROFILE_TOUR = "enp-profile" as const
export const BOOK_NOTARIZATION_TOUR = "book-notarization" as const
export const IEN_LIVE_ENP_TOUR = "ien-live-enp" as const
export const IEN_LIVE_PRINCIPAL_QUOTE_TOUR = "ien-live-principal-quote" as const
export const IEN_LIVE_ENP_SESSION_TOUR = "ien-live-enp-session" as const
export const REN_LIVE_ENP_SESSION_TOUR = "ren-live-enp-session" as const
export const REN_LIVE_PRINCIPAL_SESSION_TOUR = "ren-live-principal-session" as const
export const NOTARIAL_BOOK_TOUR = "notarial-book" as const

/** DOM ids used as NextStep selectors (`#id`). */
export const tourAnchors = {
	sidebarDashboard: "tour-sidebar-dashboard",
	sidebarLegalTemplates: "tour-sidebar-legal-templates",
	sidebarAppointments: "tour-sidebar-appointments",
	sidebarRecordings: "tour-sidebar-recordings",
	sidebarSigned: "tour-sidebar-signed",
	sidebarEnbAccess: "tour-sidebar-enb-access",
	sidebarMessages: "tour-sidebar-messages",
	sidebarContractCopilot: "tour-sidebar-contract-copilot",
	enpApplyBtn: "tour-enp-apply-btn",
	enpApplyPracticeProfile: "tour-enp-apply-practice-profile",
	enpApplyCourseCard: "tour-enp-apply-course-card",
	enpApplyOpenCourseBtn: "tour-enp-apply-open-course-btn",
	enpApplySyncBtn: "tour-enp-apply-sync-btn",
	bookNotarizationNav: "tour-book-notarization-nav",
	uploadDocument: "tour-upload-document",
	notarizationMode: "tour-notarization-mode",
	documentType: "tour-document-type",
	notesOptional: "tour-notes-optional",
	preSignedCheckbox: "tour-pre-signed-checkbox",
	documentUpload: "tour-document-upload",
	documentDetails: "tour-document-details",
	submitUpload: "tour-submit-upload",
	enpAppointmentsNav: "tour-enp-appointments-nav",
	enpSidebarDashboard: "tour-enp-sidebar-dashboard",
	enpSidebarRecordings: "tour-enp-sidebar-recordings",
	enpSidebarNotarialBook: "tour-enp-sidebar-notarial-book",
	enpSidebarEnbAccess: "tour-enp-sidebar-enb-access",
	enpSidebarLegalTemplates: "tour-enp-sidebar-legal-templates",
	enpSidebarMessages: "tour-enp-sidebar-messages",
	enpSidebarContractCopilot: "tour-enp-sidebar-contract-copilot",
	enpReviewsTab: "tour-enp-reviews-tab",
	enpTourMockCard: "tour-enp-mock-review-card",
	enpTourApproveBtn: "tour-enp-mock-approve-btn",
	enpTourSendQuoteBtn: "tour-enp-mock-send-quote-btn",
	enpSendQuoteVisitTimes: "tour-enp-send-quote-visit-times",
	enpSendQuoteDocumentsFees: "tour-enp-send-quote-documents-fees",
	enpSendQuoteNotes: "tour-enp-send-quote-notes",
	enpSendQuoteSubmit: "tour-enp-send-quote-submit",
	principalQuotedTab: "tour-principal-quoted-tab",
	principalDemoCard: "tour-principal-demo-card",
	principalReviewQuoteBtn: "tour-principal-review-quote-btn",
	principalQuoteSlots: "tour-principal-quote-slots",
	principalPayNowBtn: "tour-principal-pay-now-btn",
	principalPaymentMethod: "tour-principal-payment-method",
	principalConfirmPaymentBtn: "tour-principal-confirm-payment-btn",
	ienSessionApprovedTab: "tour-ien-session-approved-tab",
	ienOpenSessionBtn: "tour-ien-open-session-btn",
	ienInitiateSigning: "tour-ien-initiate-signing",
	ienWizardProgress: "tour-ien-wizard-progress",
	ienPlotPanel: "tour-ien-plot-panel",
	ienAddWitnesses: "tour-ien-add-witnesses",
	ienPlotSignature: "tour-ien-plot-signature",
	ienPlotConfirmYes: "tour-ien-plot-confirm-yes",
	ienSendSignLinks: "tour-ien-send-sign-links",
	ienPrincipalSigningQr: "tour-ien-principal-signing-qr",
	ienEnpSign: "tour-ien-enp-sign",
	ienPresenceGate: "tour-ien-presence-gate",
	ienLivenessCheck: "tour-ien-liveness-check",
	ienLocationCheck: "tour-ien-location-check",
	ienNotarizedActions: "tour-ien-notarized-actions",
	ienEnbSection: "tour-ien-enb-section",
	renApptCard: "tour-ren-appt-card",
	renStartMeetingBtn: "tour-ren-start-meeting-btn",
	renLobbyChecks: "tour-ren-lobby-checks",
	renStartEncryptedBtn: "tour-ren-start-encrypted-btn",
	renInitiateSigning: "tour-ren-initiate-signing",
	renAddSigners: "tour-ren-add-signers",
	renSelectSigners: "tour-ren-select-signers",
	renAssignRoles: "tour-ren-assign-roles",
	renSigningOrder: "tour-ren-signing-order",
	renPlotFields: "tour-ren-plot-fields",
	renPlotConfirmYes: "tour-ren-plot-confirm-yes",
	renEnpSignBtn: "tour-ren-enp-sign-btn",
	renDownloadDoc: "tour-ren-download-doc",
	renEndSession: "tour-ren-end-session",
	renPrincipalGoToAppts: "tour-ren-principal-go-to-appts",
	renPrincipalApptCard: "tour-ren-principal-appt-card",
	renPrincipalJoinBtn: "tour-ren-principal-join-btn",
	renPrincipalLobbyChecks: "tour-ren-principal-lobby-checks",
	renPrincipalEnterBtn: "tour-ren-principal-enter-btn",
	renPrincipalSignBtn: "tour-ren-principal-sign-btn",
	renPrincipalSignConfirmYes: "tour-ren-principal-sign-confirm-yes",
	renPrincipalSignBookBtn: "tour-ren-principal-sign-book-btn",
	renPrincipalSignBookEntry: "tour-ren-principal-sign-book-entry",
	renPrincipalSignEntryBtn: "tour-ren-principal-sign-entry-btn",
	profileAccountType: "tour-profile-account-type",
	profileTokens: "profile-tokens",
	profileIdentity: "profile-kyc-verification",
	profilePersonal: "tour-profile-personal",
	profileNotarial: "profile-notarial-credentials",
	profileNcRoll: "tour-profile-nc-roll",
	profileNcRollDate: "tour-profile-nc-roll-date",
	profileNcNpn: "tour-profile-nc-npn",
	profileNcExpiry: "tour-profile-nc-expiry",
	profileNcPtr: "tour-profile-nc-ptr",
	profileNcPtrPlace: "tour-profile-nc-ptr-place",
	profileNcPtrDate: "tour-profile-nc-ptr-date",
	profileNcIbp: "tour-profile-nc-ibp",
	profileNcIbpDate: "tour-profile-nc-ibp-date",
	profileNcMclePeriod: "tour-profile-nc-mcle-period",
	profileNcMcle: "tour-profile-nc-mcle",
	profileNcMcleDate: "tour-profile-nc-mcle-date",
	profileNcOffice: "tour-profile-nc-office",
	profileNcCommission: "tour-profile-nc-commission",
	profileScheduleAvailability: "tour-profile-schedule-availability",
	profileClientReviews: "tour-profile-client-reviews",
	profileAttestationText: "profile-attestation-text",
	profileDocumentTypes: "tour-profile-document-types",
	notarialBookKpiTotal: "tour-nb-kpi-total",
	notarialBookKpiBook: "tour-nb-kpi-book",
	notarialBookKpiPending: "tour-nb-kpi-pending",
	notarialBookMonthlyNav: "tour-nb-monthly-nav",
	notarialBookSubmit: "tour-nb-submit",
	notarialBookSearch: "tour-nb-search",
	notarialBookFilter: "tour-nb-book-filter",
	notarialBookSort: "tour-nb-sort",
	notarialBookActType: "tour-nb-act-type",
	notarialBookRecordIncomplete: "tour-nb-record-incomplete",
	notarialBookExportCsv: "tour-nb-export-csv",
	notarialBookExportPdf: "tour-nb-export-pdf",
	notarialBookRowExpand: "tour-nb-row-expand",
	notarialBookRowDocNo: "tour-nb-row-doc-no",
	notarialBookRowPage: "tour-nb-row-page",
	notarialBookRowBook: "tour-nb-row-book",
	notarialBookRowEntry: "tour-nb-row-entry",
	notarialBookRowDate: "tour-nb-row-date",
	notarialBookRowDocument: "tour-nb-row-document",
	notarialBookRowAct: "tour-nb-row-act",
	notarialBookRowFee: "tour-nb-row-fee",
	notarialBookRowScSync: "tour-nb-row-sc-sync",
	notarialBookRowNrid: "tour-nb-row-nrid",
	notarialBookRowProjectUuid: "tour-nb-row-project-uuid",
	notarialBookRowPassword: "tour-nb-row-password",
	notarialBookRowNotarizedPdf: "tour-nb-row-notarized-pdf",
	notarialBookRowSync: "tour-nb-row-sync",
	notarialBookPagination: "tour-nb-pagination",
} as const

/** ENP application onboarding tour. Step 0 targets the real header button; 1+ use the demo overlay. */
export const ENP_APPLY_START_STEP = 0
export const ENP_APPLY_PRACTICE_PROFILE_STEP = 1
export const ENP_APPLY_COURSE_STEP = 2
export const ENP_APPLY_OPEN_COURSE_STEP = 3
export const ENP_APPLY_SYNC_STEP = 4
export const ENP_APPLY_LAST_STEP = 4

/** Book Notarization tour: first step inside the upload dialog (Step 1, the dropzone). */
export const UPLOAD_FORM_TOUR_STEP_INDEX = 2
/** First Book Notarization tour step on the upload form's Step 2 (document details). */
export const UPLOAD_DETAILS_TOUR_STEP_INDEX = UPLOAD_FORM_TOUR_STEP_INDEX + 1
/** ENP tour step index for the Send quote button on the review card (before the dialog). */
export const ENP_SEND_QUOTE_BTN_STEP = 4
export const ENP_SEND_QUOTE_DIALOG_STEP = 5
export const ENP_SEND_QUOTE_DIALOG_LAST_STEP = 9
export const PRINCIPAL_REVIEW_QUOTE_DIALOG_STEP = 4
export const PRINCIPAL_PAYMENT_DIALOG_STEP = 6

/** IEN live-signing session tour — QuickSign flow after quote acceptance. */
export const IEN_SESSION_OPEN_STEP = 0
export const IEN_SESSION_QUICKSIGN_FIRST_STEP = 1
export const IEN_SESSION_PLOT_CONFIRM_STEP = 5
export const IEN_SESSION_PRESENCE_STEP = 9
export const IEN_SESSION_LAST_STEP = 11

/** REN remote meeting-session tour (ENP side). Steps map to demo screens. */
export const REN_SESSION_APPOINTMENTS_STEP = 0
export const REN_SESSION_START_MEETING_STEP = 1
export const REN_SESSION_LOBBY_FIRST_STEP = 2
export const REN_SESSION_MEETING_FIRST_STEP = 4
/** Add-signer wizard spans three dialog steps: select → assign roles → order. */
export const REN_SESSION_SELECT_SIGNERS_STEP = 6
export const REN_SESSION_ASSIGN_ROLES_STEP = 7
export const REN_SESSION_SIGNING_ORDER_STEP = 8
export const REN_SESSION_SIGNERS_DIALOG_FIRST_STEP = 6
export const REN_SESSION_SIGNERS_DIALOG_LAST_STEP = 8
export const REN_SESSION_PLOT_FIELDS_STEP = 9
export const REN_SESSION_PLOT_CONFIRM_STEP = 10
/** ENP signs after all principals/witnesses, then downloads, then ends session. */
export const REN_SESSION_ENP_SIGN_STEP = 11
export const REN_SESSION_DOWNLOAD_STEP = 12
export const REN_SESSION_END_SESSION_STEP = 13
export const REN_SESSION_LAST_STEP = 13

/** REN remote meeting-session tour (Principal side). Join → verify → sign → ENB. */
export const REN_PRINCIPAL_APPOINTMENTS_STEP = 0
export const REN_PRINCIPAL_JOIN_STEP = 1
export const REN_PRINCIPAL_LOBBY_FIRST_STEP = 2
export const REN_PRINCIPAL_MEETING_FIRST_STEP = 4
export const REN_PRINCIPAL_SIGN_CONFIRM_STEP = 5
/** After signing the document, the principal signs the electronic notarial book entry. */
export const REN_PRINCIPAL_SIGN_BOOK_STEP = 6
export const REN_PRINCIPAL_SIGN_BOOK_DIALOG_STEP = 7
export const REN_PRINCIPAL_SIGN_ENTRY_STEP = 8
export const REN_PRINCIPAL_LAST_STEP = 8
