import { generateKeyPairSync } from "node:crypto"

import { visaSrcJweDecrypt, visaSrcJweEncrypt } from "./visa-src-jwe"

const testKeys = generateKeyPairSync("rsa", {
	modulusLength: 2048,
	publicKeyEncoding: { type: "spki", format: "pem" },
	privateKeyEncoding: { type: "pkcs8", format: "pem" },
})

jest.mock("./visa-src-sandbox-keys", () => ({
	loadVisaSrcSandboxKeys: () => ({
		panEncryptionPublicKey: testKeys.publicKey,
		payloadEncryptionPrivateKey: testKeys.privateKey,
		payloadSigningPublicKey: testKeys.publicKey,
	}),
}))

jest.mock("./visa-src.client", () => ({
	visaSrcClientId: () => "test-client-id",
}))

jest.mock("@/config/env.config", () => ({
	env: { VISA_SRC_API_KEY: "test-api-key" },
}))

import {
	visaSrcEncryptCardDetails,
	visaSrcEncryptConsumerDetails,
} from "./visa-src-card-crypto"

describe("visaSrcCardCrypto", () => {
	it("encrypts card and consumer payloads as decryptable JWE", () => {
		const cardJwe = visaSrcEncryptCardDetails({
			primaryAccountNumber: "4111111111111111",
			panExpirationMonth: "12",
			panExpirationYear: "2028",
			cardSecurityCode: "123",
			cardholderFullName: "Jane Doe",
		})
		const consumerJwe = visaSrcEncryptConsumerDetails({
			email: "jane@example.com",
			fullName: "Jane Doe",
		})

		const cardPlain = visaSrcJweDecrypt(cardJwe, testKeys.privateKey)
		const consumerPlain = visaSrcJweDecrypt(consumerJwe, testKeys.privateKey)

		expect(JSON.parse(cardPlain)).toEqual({
			card: {
				primaryAccountNumber: "4111111111111111",
				panExpirationMonth: "12",
				panExpirationYear: "2028",
				cardSecurityCode: "123",
				cardholderFullName: "Jane Doe",
			},
		})
		expect(JSON.parse(consumerPlain).consumer.emailAddress).toBe("jane@example.com")
	})
})

describe("visaSrcJwe typ header", () => {
	it("includes typ and kid when provided", () => {
		const jwe = visaSrcJweEncrypt('{"card":{}}', testKeys.publicKey, { typ: "JOSE", kid: "kid-1" })
		const header = JSON.parse(Buffer.from(jwe.split(".")[0]!, "base64url").toString("utf8"))
		expect(header.typ).toBe("JOSE")
		expect(header.kid).toBe("kid-1")
		expect(visaSrcJweDecrypt(jwe, testKeys.privateKey)).toBe('{"card":{}}')
	})
})
