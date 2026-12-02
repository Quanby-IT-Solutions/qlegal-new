export { computeCanvasBackingSize, type CanvasBackingSize } from "./canvas-size.js"
export { cn } from "./cn.js"
export {
	applyZoomScrollAnchor,
	clampDocumentZoom,
	DOCUMENT_ZOOM_MAX,
	DOCUMENT_ZOOM_MIN,
	DOCUMENT_ZOOM_RASTER_MAX,
	nearestZoomVisualBand,
	rasterScaleForVisual,
	scaleFromPinch,
	scaleFromWheelStep,
	shouldCommitZoomRaster,
	touchDistance,
	zoomDevicePixelRatio,
	zoomDriftRatio,
	ZOOM_RASTER_DRIFT_THRESHOLD,
	ZOOM_RASTER_SETTLE_MS,
	ZOOM_VISUAL_BANDS,
} from "./document-zoom.js"
export { PdfZoomPageLayers } from "./pdf-zoom-page-layers.js"
export { useDocumentZoomGestures, type ZoomScaleChange } from "./use-document-zoom-gestures.js"
export {
	usePdfZoomRaster,
	type PdfZoomLayerId,
	type UsePdfZoomRasterOptions,
	type UsePdfZoomRasterResult,
} from "./use-pdf-zoom-raster.js"
export {
	asRotation,
	FIELD_ROTATIONS,
	nextRotation,
	rotatedContentStyle,
	type FieldRotation,
} from "./field-rotation.js"
export {
	AUTO_FIT_MOBILE_BREAKPOINT,
	computeFitScale,
	defaultFitScale,
	type FitMode,
	type Size,
} from "./fit-scale.js"
export { Document, Page, DEFAULT_PDF_WORKER_SRC, type PdfDocumentProps } from "./pdf-document.js"
export {
	PdfViewerWithOverlay,
	PDFViewerWithOverlay,
	type PdfViewerWithOverlayProps,
	type PDFViewerWithOverlayProps,
	type FieldOverlay,
} from "./pdf-viewer-with-overlay.js"
export {
	SignaturePad,
	type SignaturePadProps,
	type SignaturePadRef,
	type SignatureType,
} from "./signature-pad.js"
export {
	type SigningUiAuth,
	type SigningUiDataSource,
	type SigningUiField,
	type SigningUiSavedLayout,
	type SigningUiSubmitInput,
	type SigningUiUser,
} from "./types.js"
export { useIsMobile } from "./use-mobile.js"
export {
	SignerFlow,
	type CertificateCredential,
	type CertificateSlotArgs,
	type CompletedEvent,
	type DeclinedEvent,
	type FieldSignedEvent,
	type SignerFlowApi,
	type SignerFlowProps,
	type SignerIdentity,
	type SignerRole,
} from "./signer-flow.js"
export {
	FieldPlacementEditor,
	type FieldPlacementEditorProps,
} from "./placement/field-placement-editor.js"
export { ApplyLayoutDialog, type SavedLayout } from "./placement/apply-layout-dialog.js"
export { PlacementUiProvider, type PlacementUi } from "./placement/ui.js"
export {
	NotaryRoleChip,
	NOTARY_ROLE_LABEL,
	NOTARY_SIGNED_NOTE,
	NOTARY_SIGNS_LAST_NOTE,
	SIGNERS_FIXED_AT_UPLOAD_NOTE,
	CERTIFICATE_PAGE_NOTE,
	CERTIFICATE_PAGE_REFUSAL,
} from "./placement/notary-chrome.js"
export { useUndoRedo, type UndoRedo } from "./placement/use-undo-redo.js"
export {
	createLocalFieldId,
	FIELD_TYPE_VALUES,
	fieldTypeLabel,
	isPlaceableFieldType,
	isPlaceholderEmail,
	isServerOwnedField,
	NOTARY_CERTIFICATE_FIELD_LABEL,
	numberRepeatedLabels,
	PLACEABLE_FIELD_TYPE_VALUES,
	PLACEHOLDER_EMAIL_DOMAIN,
	RECIPIENT_COLORS,
	recipientColorAt,
	signerFieldLabel,
	UNSAVABLE_FIELD_TYPES_NOTICE,
	unsavableLayoutSkipMessage,
	type DocumentField,
	type FieldPurpose,
	type FieldType,
	type PlaceableFieldType,
	type Recipient,
	type RecipientStatus,
} from "./placement/field-model.js"
export { FieldPlacementCanvas, NOTARY_SELF_LABEL } from "./placement/field-placement-canvas.js"
