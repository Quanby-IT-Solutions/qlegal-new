/**
 * @repo/notarial-pdf
 *
 * Host-agnostic notarial PDF rendering: certificate pages, the per-page seal
 * card, the jurat, and the verification stamp.
 *
 * Bytes in, bytes out. The only dependencies are pdf-lib, qrcode, and the
 * contract types. Nothing here imports NestJS, Drizzle, Supabase, or an app.
 * A host supplies its own notary, register, and storage. Qsign's backend
 * adapts its rows into NotarialRenderInput and keeps the database services.
 */

export {
	loadNotarialAssets,
	notarialAssetDirs,
	readNotarialAsset,
	type NotarialAssets,
} from "./assets.js"
export {
	certificateClauseOf,
	certificateIsPrefilled,
	certificatePageHasHeader,
	certificateLayout,
	certificateLayoutFor,
	certificateLayoutVersionForClause,
	certificateLayoutVersionForLayout,
	certificateLayoutVersionOf,
	certificateRects,
	certificateStyle,
	certificateUsesSignerCount,
	clauseHeight,
	clauseSectionHeight,
	CERTIFICATE_CLAUSE_LAYOUT_VERSION,
	CERTIFICATE_CLAUSE_LINES,
	CERTIFICATE_CLAUSE_SECTION_LINES,
	CERTIFICATE_DETAIL_LABELS,
	CERTIFICATE_LAYOUT_VERSION,
	CERTIFICATE_LAYOUT_VERSIONS,
	CERTIFICATE_PAGE_HEADER_VERSION,
	CERTIFICATE_REFERENCE_LAYOUT_VERSION,
	CERTIFICATE_RULE_I_LAYOUT_VERSION,
	CERTIFICATE_SECTIONED_LAYOUT_VERSION,
	CERTIFICATE_SIGNER_CAPACITY,
	CERTIFICATE_SIGNER_COLUMNS,
	CERTIFICATE_SIGNER_COLUMNS_V2,
	CERTIFICATE_SIGNER_ROW_HEIGHT,
	CERTIFICATE_V2,
	CERTIFICATE_V4,
	CERTIFICATE_V5,
	CERTIFICATE_V6,
	CERTIFICATE_V7,
	CERTIFICATE_V8,
	type BlockStyle,
	type CertificateLayout,
	type CertificateStyle,
	type Rect,
	type StoredCertificateGeometry,
} from "./certificate-layout.js"
export {
	CERTIFICATE_V11,
	// QLegal host patch: the land acknowledgment's wide, empty left margin.
	CERTIFICATE_V11_MARGIN,
	mapRectToPage,
	wideLeftMarginWidth,
	type CertificateBodyTransform,
} from "./certificate-layout-v11.js"
// QLegal host patch: the land certificate's auto-placed field boxes.
export {
	LAND_BLANK_FIELD,
	LAND_BLANK_KEYS,
	LAND_MARGIN_SIGNATURE,
	landBlankFieldBoxes,
	landMarginSignatureFieldBoxes,
	type CertificateFieldBox,
	type LandBlankKey,
} from "./certificate-land-fields.js"
// QLegal host patch (T-015b): the host pre-checks a corrected ENP name/roll.
export { assertNotaryTextFitsV11 } from "./certificate-v11-render.js"
export { certificateNotaryPrefill, type CertificateNotaryPrefill } from "./certificate-prefill.js"
export {
	CERTIFICATE_NOT_APPLICABLE,
	CERTIFICATE_NOT_APPLICABLE_AFFIANT,
	certificateDetailValues,
	certificateNotarialRegistryId,
	edstDetailLines,
	formatCertificateEnb,
	notaryDetailValues,
	resolvedCertificateValues,
	signerIdentityText,
} from "./certificate-values.js"
export { composeResolvedNotarizedPdf } from "./compose-resolved-notarized-pdf.js"
export { CertificateLayoutOverflowError, NotarialRenderError } from "./errors.js"
export {
	clauseKeyForAct,
	clauseKeyForRenderInput,
	clauseOverrideFor,
	enbEntryFor,
	juratSnapshotFromNotarialRenderInput,
	notarialLayoutForRenderInput,
	parseNotarialRenderInput,
	renderNotarialCertificate,
} from "./render-notarial-certificate.js"
export {
	CLAUSE_TOKEN_DATE,
	CLAUSE_TOKEN_PAGES,
	clausePageCountText,
	substituteClauseTokens,
} from "./clause-tokens.js"
export {
	measureClauseFit,
	measureClauseFitV11,
	measureNotaryDetailsV11,
	NOTARY_DETAILS_SPARE_LINES_V11,
	type ClauseFit,
	type NotaryDetailsFit,
} from "./clause-fit.js"
export {
	EDST_STATUS_LABELS,
	NOTARIZATION_MODE_LABELS,
	type EdstStatus,
	type NotarizationMode,
	type RenderedAffiant,
	type RenderedNotary,
	type RenderedNotaryProfile,
} from "./render-model.js"
export {
	formatCalendarDate,
	formatEdstPaidAt,
	formatManilaDate,
	formatManilaSignedStamp,
	formatManilaSwornDate,
	formatOrdinalDay,
	manilaParts,
	type ManilaParts,
} from "./format-dates.js"
export {
	A4_PAGE_HEIGHT,
	A4_PAGE_WIDTH,
	CARD_LINE_SIZE,
	CARD_PAD,
	FRAME_MARGIN,
	LOGO_HEIGHT,
	LOGO_LEFT_X,
	LOGO_TOP,
	MIN_FRAME_SCALE,
	NAME_SIZE,
	notarialFrameScale,
	PAGE_LABEL_BASELINE,
	PAGE_LABEL_SIZE,
	SEAL_CARD_BORDER,
	SEAL_CARD_BOTTOM,
	SEAL_CARD_HEIGHT,
	SEAL_CARD_WIDTH,
	SEAL_SLOT,
} from "./frame-geometry.js"
export { idIssuedOnIsFuture, manilaDate, manilaYearMonth } from "./manila-calendar.js"
export {
	decodeSignatureImage,
	imageKindFromMagic,
	mergeSignatures,
	rotatedPlacement,
	type FieldRotation,
	type MergeResult,
	type MergeSkip,
	type SignatureToMerge,
} from "./merge-signatures.js"
export {
	assertRuleISealText,
	drawRuleIElectronicSeal,
	layoutRuleISealName,
	planRuleISeal,
	rollNumberFromSealLines,
	ruleIPageSealBox,
	ruleISealFont,
	ruleISealQrText,
	RULE_I_SEAL_FONT_PT,
	RULE_I_SEAL_HEIGHT_PT,
	RULE_I_SEAL_MIN_FONT_PT,
	RULE_I_SEAL_WIDTH_PT,
	type RuleISealContent,
	type RuleISealPlan,
} from "./rule-i-seal.js"
export {
	drawPendingField,
	PENDING_CAPTION_INK,
	PENDING_FILL,
	PENDING_INK,
	roundedRectPath,
	type PendingFieldFonts,
	type PendingFieldText,
	type PendingFieldVariant,
} from "./pending-field.js"
export {
	CERTIFICATE_PENDING_TEXT,
	composeCertificateTemplate,
	type CertificatePrefill,
	type CertificateTemplateFonts,
} from "./render-certificate-template.js"
export {
	drawReferenceScPortals,
	enpCommissionVerifyUrl,
	REFERENCE_FRAME,
	REFERENCE_SC_PORTALS,
	CARD_CORNER_MARGIN,
	CARD_LABEL_GAP,
	CTC_COPY_STAMP_FRAME,
	ctcCopyStampBox,
	MIN_CARD_SCALE,
	referenceCardBorderPath,
	referenceDocumentCard,
	referenceHeaderLayout,
	notarialPageLayouts,
	placedSealCard,
	stampNotarialDocumentPages,
	JUANNOTARIO_FOOTER_NOTE,
	PRC_FOOTER_NOTE,
	DFA_FOOTER_NOTE,
	FOOTER_NOTE_FRAME,
	footerNoteLayout,
	type DocumentPageStamp,
	type NotarialPageLayout,
	describeFrameSkips,
	type FrameMarginSkip,
	type FrameSkipCode,
	type FrameSkipReport,
	type ReferenceHeaderBand,
} from "./document-page-frame.js"
export {
	assertRenderableSeal,
	compositedSealRgb,
	embedKnown,
	embedNotarialLogos,
	layoutNotarialFrame,
	MAX_PNG_SIDE,
	redrawNotarialSealCards,
	renderNotarialFrame,
	renderNotarialFrameChrome,
	trimSignaturePngToInk,
	type NotarialFrameInput,
	type NotarialFrameLayout,
} from "./render-frame.js"
export {
	checkNotarySignature,
	embedSeal,
	embedSignature,
	INK,
	renderJuratPage,
	sanitizeWinAnsi,
	signerColumnInnerWidth,
	signerRowHeight,
	wrapText,
	type JuratEnb,
	type JuratPreviewText,
	type JuratSnapshot,
	type NotarySignatureCheck,
	type PreEmbeddedNotarialImages,
} from "./render-jurat.js"
export {
	drawCertificateActValues,
	drawClauseBody,
	drawClauseParagraphs,
	drawClauseSections,
	drawNotaryBlockValues,
	fitInkInSlot,
	resolveCertificatePage,
	type CertificateActValues,
	type CertificateFaces,
	type CertificateFonts,
	type NotaryBlockValues,
	type ResolvedCertificateImages,
	type ResolvedCertificateValues,
} from "./resolve-certificate.js"
export {
	addLinkAnnotation,
	drawLinkedQrCode,
	drawQrCode,
	MUTED,
	stampVerification,
	type StampOptions,
	type StampResult,
} from "./stamp-verification.js"
export {
	formatVerificationCode,
	generateVerificationCode,
	normalizeVerificationCode,
} from "./verification-code.js"
export {
	DRAFT_WATERMARK_TEXT,
	drawRevisionNotice,
	drawTextOverlays,
	layoutTextOverlay,
	standaloneHelvetica,
	TEXT_OVERLAY_LINE_HEIGHT,
	unsupportedWinAnsiCharacters,
	watermarkDraft,
	type TextOverlayBox,
} from "./revision-overlays.js"
