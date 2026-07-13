import { env } from "@/config/env.config"

import {
	billableMinutesFromDateRange,
	billableMinutesFromSeconds,
} from "./livekit-billable-minutes"

export { billableMinutesFromDateRange, billableMinutesFromSeconds }

export type LiveKitCostRates = {
	webrtcPhpPerMin: number
	egressTranscodePhpPerMin: number
	bandwidthPhpPerGb: number
	defaultBandwidthGbPerSession: number
}

export function liveKitCostRatesFromEnv(): LiveKitCostRates {
	return {
		webrtcPhpPerMin: env.LIVEKIT_WEBRTC_PHP_PER_MIN,
		egressTranscodePhpPerMin: env.LIVEKIT_EGRESS_TRANSCODE_PHP_PER_MIN,
		bandwidthPhpPerGb: env.LIVEKIT_BANDWIDTH_PHP_PER_GB,
		defaultBandwidthGbPerSession: env.LIVEKIT_DEFAULT_BANDWIDTH_GB_PER_SESSION,
	}
}

export type LiveKitRoomCostInput = {
	webrtcBillableMinutes: number
	egressBillableMinutes: number
	estimatedBandwidthGb?: number | null
	rates?: LiveKitCostRates
}

export type LiveKitRoomCostSnapshot = {
	estimatedCostPhp: number
	estimatedBandwidthGb: number
	rates: LiveKitCostRates
}

/** All amounts computed directly in PHP (Ship overage defaults in env). */
export function computeLiveKitRoomCost(input: LiveKitRoomCostInput): LiveKitRoomCostSnapshot {
	const rates = input.rates ?? liveKitCostRatesFromEnv()
	const bandwidthGb =
		input.estimatedBandwidthGb ?? rates.defaultBandwidthGbPerSession

	const webrtcPhp = input.webrtcBillableMinutes * rates.webrtcPhpPerMin
	const egressPhp = input.egressBillableMinutes * rates.egressTranscodePhpPerMin
	const bandwidthPhp = bandwidthGb * rates.bandwidthPhpPerGb
	const estimatedCostPhp = webrtcPhp + egressPhp + bandwidthPhp

	return {
		estimatedCostPhp: roundPhp(estimatedCostPhp),
		estimatedBandwidthGb: bandwidthGb,
		rates,
	}
}

function roundPhp(value: number): number {
	return Math.round(value * 100) / 100
}

/**
 * Phase 2 outline (separate PR after calibration):
 * - Add `sessionInfraFeePhp` to MeetingFeeBreakdownSchema
 * - In computeMeetingPaymentBreakdown, estimate minutes from quoteDurationMinutes × participantCount
 * - Use observed averages from livekit_room_usage to tune LIVEKIT_* PHP rates / default bandwidth
 */
