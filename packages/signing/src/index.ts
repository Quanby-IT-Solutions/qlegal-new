/**
 * @repo/signing
 *
 * The PKI signing core: PKCS#12 parsing, X.509 validation and (as the
 * signing-core epic lands) PAdES/CAdES signature construction.
 *
 * Framework-agnostic by rule — bytes in, data out, dependencies injected
 * through interfaces — so the NestJS backend, a future worker and any other
 * product can drive the same implementation.
 */

export { assertLooksLikeCades, signCades, verifyCades, type CadesVerdict } from "./cades.js"
export {
	MAX_KEYSTORE_BYTES,
	parseP12,
	privateKeyMatchesLeaf,
	summarizeCertificate,
} from "./parse-p12.js"
export {
	EnvCertificateSource,
	releaseKeystore,
	SessionKeystoreSource,
	withKeystore,
} from "./keystore-custody.js"
export { keystoreSigningKey, rsaSignSha256Digest } from "./signing-key.js"
export {
	assertEncryptedKeyMatchesCertificate,
	assertEncryptedPrivateKeyOpens,
	EncryptedKeyError,
	EncryptedSealSource,
	encryptedSigningKey,
	sealKekFromBase64,
	wrapPkcs8,
	type EncryptedKeySubject,
	type EncryptedSigningKeyMaterial,
} from "./encrypted-signing-key.js"
export { kmsSigningKey, KMS_SIGN_ALGORITHM, type KmsClient } from "./kms-signing-key.js"
export { SigningKeySigner } from "./signing-key-signer.js"
export { assertUsableForSigning, TrustAnchorStore } from "./trust-anchors.js"
export {
	anchorBundleDirectory,
	certificateDerSha256,
	loadBundle,
	loadConfiguredAnchors,
	signingPackageRoot,
	type AnchorCertificateEntry,
	type AnchorManifest,
} from "./anchor-bundle.js"
export { buildCrl, type BuiltCrl, type BuildCrlInput, type RevokedCertificate } from "./crl.js"
export {
	assertOutsideRepository,
	certificateSerial,
	formatIssueLog,
	initQuanbyCa,
	issueEnpCertificate,
	issueEnpSigningKeyMaterial,
	issueSealCertificate,
	QUANBY_CA_ORGANIZATION,
	SEAL_COMMON_NAME,
	SEAL_ORGANIZATION,
	type InitQuanbyCaInput,
	type InitQuanbyCaResult,
	type IssueEnpCustodyInput,
	type IssueEnpCustodyResult,
	type IssueEnpInput,
	type IssueEnpResult,
} from "./quanby-ca.js"
export {
	describePdfSanitizeFailure,
	hasPdfSignature,
	PDF_ENCRYPTED_MESSAGE,
	PDF_TOO_SLOW_MESSAGE,
	PDF_UNREADABLE_MESSAGE,
	PDF_UNUSUAL_STRUCTURE_MESSAGE,
	pdfTooLargeMessage,
	pdfTooManyPagesMessage,
	PdfSanitizeError,
	sanitizePdfForSigning,
	type PdfLimits,
	type PdfSanitizeCode,
	type PriorSignatureHandling,
	type SanitizedPdf,
	type SanitizeOptions,
} from "./pdf-sanitize.js"
export {
	danglingReferences,
	flattenPriorSignatures,
	type FlattenedPriorSignatures,
} from "./prior-signatures.js"
export {
	signPdfPades,
	type PadesSignatureOptions,
	type PadesSignatureResult,
} from "./sign-pades.js"
export { addDocumentTimestamp } from "./document-timestamp.js"
export { addSignatureTimestamp } from "./embed-timestamp.js"
export {
	addDocumentSecurityStore,
	certificatePemToDer,
	isDssOnlyUpdate,
	type ValidationMaterial,
} from "./dss.js"
export {
	buildOcspRequest,
	HttpRevocationFetcher,
	parseCrl,
	parseOcspResponse,
	RevocationError,
	type RevocationEvidence,
	type RevocationFailureCode,
	type RevocationFetcher,
	type RevocationStatus,
} from "./revocation.js"
export {
	buildTimestampRequest,
	digestForTimestamp,
	genTimeOfTimestampToken,
	HttpTimestampAuthority,
	imprintOfTimestampToken,
	parseTimestampResponse,
	TimestampError,
	TIMESTAMP_TOKEN_OID,
	type TimestampAuthority,
	type TimestampFailureCode,
	type TimestampToken,
} from "./timestamp.js"
export {
	PadesArchiver,
	validationMaterialFrom,
	type PadesArchiverOptions,
	type PadesLevel,
	type TsaOutagePolicy,
} from "./ltv.js"
export { diagnosticMessageAllowed, diagnosticText, redactDiagnostic } from "./redact-diagnostic.js"
export {
	verifyPadesSignatures,
	type PadesSignatureVerdict,
	type PadesVerificationResult,
} from "./verify-pades.js"
export {
	CertificateError,
	type CertificateRejectionCode,
	type CertificateSource,
	type CertificateSummary,
	type ParsedKeystore,
	type SigningKey,
} from "./types.js"
