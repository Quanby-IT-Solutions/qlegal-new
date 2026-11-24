/**
 * FIX-120523: after recreateDraftDoconchainProjectForQuicksign on a pre-signed
 * project, drop the cached ENP DocOnChain bearer (memory + persisted) before
 * minting a plot link for the new uuid. Do not clear on a routine plot of an
 * already-valid project — remint revokes the previous api_token and can
 * SESSION-END other open tabs.
 */
export function shouldClearEnpDoconchainTokenAfterPresignedPlotRecreate(args: {
	isPreSigned: boolean
	didRecreateDraft: boolean
}): boolean {
	return args.isPreSigned && args.didRecreateDraft
}
