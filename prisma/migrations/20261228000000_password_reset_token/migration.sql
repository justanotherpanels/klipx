CREATE TABLE "password_reset_token" (
    "id" SERIAL NOT NULL,
    "token_hash" TEXT NOT NULL,
    "user_uuid" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "create_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "password_reset_token_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "password_reset_token_token_hash_key" ON "password_reset_token"("token_hash");
CREATE INDEX "password_reset_token_user_uuid_idx" ON "password_reset_token"("user_uuid");
CREATE INDEX "password_reset_token_expires_at_idx" ON "password_reset_token"("expires_at");
ALTER TABLE "password_reset_token" ADD CONSTRAINT "password_reset_token_user_uuid_fkey" FOREIGN KEY ("user_uuid") REFERENCES "user"("uuid") ON DELETE CASCADE ON UPDATE CASCADE;
