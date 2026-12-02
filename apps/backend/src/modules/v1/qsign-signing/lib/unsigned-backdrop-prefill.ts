/**
 * The placement/ceremony backdrop is a preview of the certificate page. It must not
 * look signed: the "Digitally signed on …" line stays blank until the seal prints
 * the act's own stamp. The date and IP lines are unaffected.
 */
export function unsignedBackdropPrefill<T extends { signedStamp: string }>(prefill: T): T {
	return { ...prefill, signedStamp: "" }
}
