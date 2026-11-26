-- Client may leave quote payment channel unset until they pick a method.
ALTER TABLE "appointments"
	ALTER COLUMN "quote_payment_channel" DROP NOT NULL;
--> statement-breakpoint
ALTER TABLE "document_review_requests"
	ALTER COLUMN "quote_payment_channel" DROP NOT NULL;
