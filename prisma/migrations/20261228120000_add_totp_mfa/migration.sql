ALTER TABLE "user"
    ADD COLUMN "mfa_enabled" BOOLEAN NOT NULL DEFAULT false,
    ADD COLUMN "mfa_secret_encrypted" TEXT,
    ADD COLUMN "mfa_pending_secret_encrypted" TEXT;

CREATE TABLE "mfa_recovery_code" (
    "id" SERIAL NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "code_hash" TEXT NOT NULL,
    "create_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "mfa_recovery_code_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "mfa_recovery_code_code_hash_key" ON "mfa_recovery_code"("code_hash");
CREATE INDEX "mfa_recovery_code_user_uuid_idx" ON "mfa_recovery_code"("user_uuid");

ALTER TABLE "mfa_recovery_code"
    ADD CONSTRAINT "mfa_recovery_code_user_uuid_fkey"
    FOREIGN KEY ("user_uuid") REFERENCES "user"("uuid")
    ON DELETE CASCADE ON UPDATE CASCADE;
