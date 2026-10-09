/**
 * Shown when a party returns from the provider's signing view without the
 * provider having recorded a signature.
 *
 * Returning proves only that the tab closed. DocuSign sends the same return URL
 * for `ttl_expired`, `cancel`, `decline` and `session_timeout` as it does for
 * `signing_complete`, so the return itself is not evidence of anything.
 */
export const ESIGN_SIGNATURE_NOT_FINISHED_MESSAGE =
	"Your e-signature has not been recorded by the signing provider yet. If the signing window expired or you closed it without finishing, open the document and sign again."
