import { generateKeyPairSync } from "node:crypto"

import { visaSrcJweDecrypt, visaSrcJweEncrypt } from "./visa-src-jwe"

describe("visaSrcJwe", () => {
	it("round-trips RSA-OAEP-256 / A256GCM compact JWE", () => {
		const { publicKey, privateKey } = generateKeyPairSync("rsa", {
			modulusLength: 2048,
			publicKeyEncoding: { type: "spki", format: "pem" },
			privateKeyEncoding: { type: "pkcs8", format: "pem" },
		})

		const payload = JSON.stringify({ token: "sandbox-test", amount: 150 })
		const jwe = visaSrcJweEncrypt(payload, publicKey)
		const decrypted = visaSrcJweDecrypt(jwe, privateKey)

		expect(decrypted).toBe(payload)
	})
})
