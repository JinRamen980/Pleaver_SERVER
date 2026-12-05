-- 1·2·3차 기능 스키마 (이슈 #5). `prisma migrate diff --from-schema <develop 스키마> --to-schema prisma/schema.prisma --script`로 생성.
-- 직접 고친 부분: enum 교체(AlterEnum) 블록에서 이 마이그레이션이 뒤에서 새로 만드는 테이블·컬럼
--   (shelter_applications.operation_type, settlement_logs, animal_alerts, animal_status_histories, adoptions.status_before_adoption)을
--   바꾸려던 ALTER 7줄을 지웠다. 해당 컬럼은 아래 CREATE/ADD에서 새 enum 타입으로 만들어진다.
-- 전제: 출시 전이라 기존 테이블이 비어 있다. 데이터가 있으면 enum 값 변경·NOT NULL 컬럼 추가가 실패한다.
-- 검증: 빈 DB에 init + 이 마이그레이션 적용(migrate deploy) 후 schema.prisma와 diff 결과 없음.

-- CreateEnum
CREATE TYPE "MediaPurpose" AS ENUM ('PROFILE', 'MESSAGE', 'POST', 'EMOTICON', 'THUMBNAIL', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "MediaType" AS ENUM ('IMAGE', 'VIDEO', 'AUDIO', 'DOCUMENT');

-- CreateEnum
CREATE TYPE "MediaStatus" AS ENUM ('PENDING', 'ATTACHED', 'DELETED');

-- CreateEnum
CREATE TYPE "AuthProviderType" AS ENUM ('GOOGLE', 'KAKAO', 'NAVER', 'APPLE', 'EMAIL');

-- CreateEnum
CREATE TYPE "UserStatus" AS ENUM ('ACTIVE', 'SUSPENDED', 'BANNED');

-- CreateEnum
CREATE TYPE "AuthTokenPurpose" AS ENUM ('EMAIL_VERIFICATION', 'PASSWORD_RESET');

-- CreateEnum
CREATE TYPE "ShelterDocumentType" AS ENUM ('DESIGNATION_CERTIFICATE', 'BUSINESS_REGISTRATION', 'NONPROFIT_NUMBER_CERTIFICATE', 'BANKBOOK', 'ETC');

-- CreateEnum
CREATE TYPE "ShelterAdminStatus" AS ENUM ('NORMAL', 'WARNED', 'SUSPENDED');

-- CreateEnum
CREATE TYPE "PaymentStatus" AS ENUM ('PENDING', 'PAID', 'FAILED', 'CANCELLED', 'REFUNDED');

-- CreateEnum
CREATE TYPE "WebhookEventStatus" AS ENUM ('RECEIVED', 'PROCESSED', 'FAILED');

-- CreateEnum
CREATE TYPE "SettlementAccountChangeStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateEnum
CREATE TYPE "HousingType" AS ENUM ('APARTMENT', 'HOUSE', 'VILLA', 'ETC');

-- CreateEnum
CREATE TYPE "HousingOwnership" AS ENUM ('OWN', 'RENT_APPROVED', 'UNCONFIRMED');

-- CreateEnum
CREATE TYPE "FamilyConsent" AS ENUM ('ALL', 'PARTIAL', 'SINGLE');

-- CreateEnum
CREATE TYPE "ConsultationType" AS ENUM ('VISIT', 'VIDEO');

-- CreateEnum
CREATE TYPE "MessageStatus" AS ENUM ('SCHEDULED', 'SENT', 'CANCELED');

-- CreateEnum
CREATE TYPE "VodStatus" AS ENUM ('NONE', 'PROCESSING', 'READY', 'FAILED', 'EXPIRED');

-- CreateEnum
CREATE TYPE "LiveClipStatus" AS ENUM ('PROCESSING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "ReportTargetType" AS ENUM ('MESSAGE', 'REPLY', 'POST', 'COMMUNITY_POST', 'COMMENT', 'ANIMAL', 'LIVE', 'LIVE_CHAT', 'USER');

-- CreateEnum
CREATE TYPE "ReportReason" AS ENUM ('ABUSE', 'SPAM', 'SEXUAL', 'PRIVACY', 'FAKE_ADOPTION', 'ANIMAL_ABUSE', 'MONEY_REQUEST', 'MISINFORMATION', 'ETC');

-- CreateEnum
CREATE TYPE "ReportStatus" AS ENUM ('OPEN', 'IN_PROGRESS', 'RESOLVED');

-- CreateEnum
CREATE TYPE "ReportContentAction" AS ENUM ('NONE', 'HIDE', 'RESTORE');

-- CreateEnum
CREATE TYPE "SanctionType" AS ENUM ('WARN', 'SUSPEND', 'BAN');

-- CreateEnum
CREATE TYPE "SanctionRestriction" AS ENUM ('COMMUNITY', 'REPLY', 'ADOPTION_APPLY', 'LIVE_CHAT');

-- CreateEnum
CREATE TYPE "AppealStatus" AS ENUM ('PENDING', 'ACCEPTED', 'REJECTED');

-- CreateEnum
CREATE TYPE "InquiryStatus" AS ENUM ('OPEN', 'ANSWERED', 'CLOSED');

-- CreateEnum
CREATE TYPE "CommunityBoard" AS ENUM ('ADOPTION_REVIEW', 'FOSTER', 'FREE');

-- CreateEnum
CREATE TYPE "ScheduleType" AS ENUM ('ADOPTION_DAY', 'VOLUNTEER', 'LIVE', 'ETC');

-- AlterEnum
BEGIN;
CREATE TYPE "ShelterOperationType_new" AS ENUM ('PUBLIC_CENTER', 'PRIVATE');
ALTER TABLE "shelters" ALTER COLUMN "operation_type" TYPE "ShelterOperationType_new" USING ("operation_type"::text::"ShelterOperationType_new");
ALTER TYPE "ShelterOperationType" RENAME TO "ShelterOperationType_old";
ALTER TYPE "ShelterOperationType_new" RENAME TO "ShelterOperationType";
DROP TYPE "ShelterOperationType_old";
COMMIT;

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ShelterApplicationStatus" ADD VALUE 'REVIEWING';
ALTER TYPE "ShelterApplicationStatus" ADD VALUE 'NEEDS_REVISION';
ALTER TYPE "ShelterApplicationStatus" ADD VALUE 'SITE_CHECK';

-- AlterEnum
ALTER TYPE "DevicePlatform" ADD VALUE 'WEB';

-- AlterEnum
BEGIN;
CREATE TYPE "SettlementStatus_new" AS ENUM ('PENDING', 'HOLD', 'PAID', 'FAILED');
ALTER TABLE "settlements" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "settlements" ALTER COLUMN "status" TYPE "SettlementStatus_new" USING ("status"::text::"SettlementStatus_new");
ALTER TYPE "SettlementStatus" RENAME TO "SettlementStatus_old";
ALTER TYPE "SettlementStatus_new" RENAME TO "SettlementStatus";
DROP TYPE "SettlementStatus_old";
ALTER TABLE "settlements" ALTER COLUMN "status" SET DEFAULT 'PENDING';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "AnimalSpecies_new" AS ENUM ('DOG', 'CAT', 'ETC');
ALTER TABLE "animals" ALTER COLUMN "species" TYPE "AnimalSpecies_new" USING ("species"::text::"AnimalSpecies_new");
ALTER TYPE "AnimalSpecies" RENAME TO "AnimalSpecies_old";
ALTER TYPE "AnimalSpecies_new" RENAME TO "AnimalSpecies";
DROP TYPE "AnimalSpecies_old";
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "AnimalStatus_new" AS ENUM ('SHELTERED', 'ADOPTABLE', 'CONSULTING', 'FOSTER', 'EUTHANASIA_SCHEDULED', 'ADOPTED', 'CLOSED');
ALTER TABLE "animals" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "animals" ALTER COLUMN "status" TYPE "AnimalStatus_new" USING ("status"::text::"AnimalStatus_new");
ALTER TYPE "AnimalStatus" RENAME TO "AnimalStatus_old";
ALTER TYPE "AnimalStatus_new" RENAME TO "AnimalStatus";
DROP TYPE "AnimalStatus_old";
ALTER TABLE "animals" ALTER COLUMN "status" SET DEFAULT 'SHELTERED';
COMMIT;

-- AlterEnum
BEGIN;
CREATE TYPE "AdoptionApplicationStatus_new" AS ENUM ('SUBMITTED', 'REVIEWING', 'CONSULTING', 'APPROVED', 'ADOPTED', 'REJECTED', 'NEEDS_REVISION', 'CLOSED', 'CANCELED');
ALTER TABLE "adoption_applications" ALTER COLUMN "status" DROP DEFAULT;
ALTER TABLE "adoption_applications" ALTER COLUMN "status" TYPE "AdoptionApplicationStatus_new" USING ("status"::text::"AdoptionApplicationStatus_new");
ALTER TYPE "AdoptionApplicationStatus" RENAME TO "AdoptionApplicationStatus_old";
ALTER TYPE "AdoptionApplicationStatus_new" RENAME TO "AdoptionApplicationStatus";
DROP TYPE "AdoptionApplicationStatus_old";
ALTER TABLE "adoption_applications" ALTER COLUMN "status" SET DEFAULT 'SUBMITTED';
COMMIT;

-- AlterEnum
ALTER TYPE "MessageType" ADD VALUE 'EMOTICON';

-- AlterEnum
ALTER TYPE "LiveStatus" ADD VALUE 'CANCELED';

-- DropForeignKey
ALTER TABLE "store_transactions" DROP CONSTRAINT "store_transactions_sponsorship_id_fkey";

-- DropForeignKey
ALTER TABLE "adoptions" DROP CONSTRAINT "adoptions_adopter_user_id_fkey";

-- DropForeignKey
ALTER TABLE "messages" DROP CONSTRAINT "messages_animal_id_fkey";

-- DropIndex
DROP INDEX "auth_providers_user_id_idx";

-- DropIndex
DROP INDEX "shelter_applications_user_id_idx";

-- DropIndex
DROP INDEX "shelter_applications_status_created_at_idx";

-- DropIndex
DROP INDEX "devices_user_id_idx";

-- DropIndex
DROP INDEX "sponsorships_user_id_status_idx";

-- DropIndex
DROP INDEX "sponsorships_shelter_id_status_idx";

-- DropIndex
DROP INDEX "animals_shelter_id_status_idx";

-- DropIndex
DROP INDEX "adoption_applications_animal_id_status_idx";

-- DropIndex
DROP INDEX "adoption_applications_user_id_idx";

-- DropIndex
DROP INDEX "messages_scheduled_at_idx";

-- DropIndex
DROP INDEX "replies_message_id_idx";

-- DropIndex
DROP INDEX "lives_shelter_id_status_idx";

-- DropIndex
DROP INDEX "posts_type_board_created_at_idx";

-- DropIndex
DROP INDEX "posts_shelter_id_created_at_idx";

-- DropIndex
DROP INDEX "posts_author_user_id_idx";

-- DropIndex
DROP INDEX "comments_post_id_created_at_idx";

-- AlterTable
ALTER TABLE "users" DROP COLUMN "profile_image_url",
ADD COLUMN     "identity_verification_id" TEXT,
ADD COLUMN     "identity_verified_at" TIMESTAMPTZ(3),
ADD COLUMN     "language" TEXT NOT NULL DEFAULT 'ko',
ADD COLUMN     "marketing_agreed_at" TIMESTAMPTZ(3),
ADD COLUMN     "nickname_changed_at" TIMESTAMPTZ(3),
ADD COLUMN     "onboarded_at" TIMESTAMPTZ(3),
ADD COLUMN     "privacy_agreed_at" TIMESTAMPTZ(3),
ADD COLUMN     "profile_image_id" TEXT,
ADD COLUMN     "status" "UserStatus" NOT NULL DEFAULT 'ACTIVE',
ADD COLUMN     "suspended_until" TIMESTAMPTZ(3),
ADD COLUMN     "terms_agreed_at" TIMESTAMPTZ(3),
ADD COLUMN     "withdrawal_reason" TEXT,
ADD COLUMN     "withdrawal_requested_at" TIMESTAMPTZ(3),
ADD COLUMN     "withdrawal_scheduled_at" TIMESTAMPTZ(3),
ALTER COLUMN "nickname" DROP NOT NULL;

-- AlterTable
ALTER TABLE "auth_providers" ADD COLUMN     "email" TEXT,
ADD COLUMN     "email_verified_at" TIMESTAMPTZ(3),
ADD COLUMN     "last_used_at" TIMESTAMPTZ(3),
ADD COLUMN     "password_hash" TEXT,
ADD COLUMN     "updated_at" TIMESTAMPTZ(3) NOT NULL,
DROP COLUMN "provider",
ADD COLUMN     "provider" "AuthProviderType" NOT NULL;

-- AlterTable
ALTER TABLE "shelters" ADD COLUMN     "admin_status" "ShelterAdminStatus" NOT NULL DEFAULT 'NORMAL',
ADD COLUMN     "admin_status_at" TIMESTAMPTZ(3),
ADD COLUMN     "admin_status_reason" TEXT,
ADD COLUMN     "allow_media_save" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "banner_image_id" TEXT,
ADD COLUMN     "consultation_hours" TEXT,
ADD COLUMN     "founded_at" DATE,
ADD COLUMN     "intro" TEXT,
ADD COLUMN     "profile_image_id" TEXT,
ADD COLUMN     "publish_at" TIMESTAMPTZ(3),
ADD COLUMN     "representative" TEXT NOT NULL,
ADD COLUMN     "sido" TEXT NOT NULL,
ADD COLUMN     "sigungu" TEXT NOT NULL,
ADD COLUMN     "welcome_message" TEXT;

-- AlterTable
ALTER TABLE "shelter_applications" ADD COLUMN     "account_holder_name" TEXT,
ADD COLUMN     "account_last4" TEXT,
ADD COLUMN     "account_number_encrypted" TEXT,
ADD COLUMN     "address" TEXT NOT NULL,
ADD COLUMN     "bank_code" TEXT,
ADD COLUMN     "business_number" TEXT,
ADD COLUMN     "contact" TEXT NOT NULL,
ADD COLUMN     "founded_at" DATE,
ADD COLUMN     "identity_verification_id" TEXT NOT NULL,
ADD COLUMN     "intro" TEXT,
ADD COLUMN     "name" TEXT NOT NULL,
ADD COLUMN     "operation_type" "ShelterOperationType" NOT NULL,
ADD COLUMN     "profile_image_id" TEXT,
ADD COLUMN     "representative" TEXT NOT NULL,
ADD COLUMN     "review_started_at" TIMESTAMPTZ(3),
ADD COLUMN     "reviewed_at" TIMESTAMPTZ(3),
ADD COLUMN     "reviewer_user_id" TEXT,
ADD COLUMN     "revision_due_at" TIMESTAMPTZ(3),
ADD COLUMN     "revision_requested_at" TIMESTAMPTZ(3),
ADD COLUMN     "shelter_id" TEXT,
ADD COLUMN     "site_checked_at" TIMESTAMPTZ(3),
ADD COLUMN     "submitted_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- AlterTable
ALTER TABLE "devices" ADD COLUMN     "app_version" TEXT,
ADD COLUMN     "client_device_id" TEXT NOT NULL,
ADD COLUMN     "language" TEXT NOT NULL DEFAULT 'ko';

-- AlterTable
ALTER TABLE "sponsorships" DROP COLUMN "platform",
ADD COLUMN     "billing_key_id" TEXT,
ADD COLUMN     "cancel_at_period_end" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "cancel_reason" TEXT,
ADD COLUMN     "cancel_reason_code" TEXT,
ADD COLUMN     "canceled_at" TIMESTAMPTZ(3),
ADD COLUMN     "current_period_start" TIMESTAMPTZ(3) NOT NULL,
ADD COLUMN     "ended_at" TIMESTAMPTZ(3),
ADD COLUMN     "failed_attempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "grace_period_ends_at" TIMESTAMPTZ(3),
ADD COLUMN     "last_failed_at" TIMESTAMPTZ(3),
ADD COLUMN     "next_billing_at" TIMESTAMPTZ(3),
ADD COLUMN     "pending_product_id" TEXT,
ADD COLUMN     "product_id" TEXT NOT NULL;

-- AlterTable
ALTER TABLE "settlements" DROP COLUMN "store_fee",
ADD COLUMN     "account_holder_name" TEXT,
ADD COLUMN     "account_last4" TEXT,
ADD COLUMN     "bank_code" TEXT,
ADD COLUMN     "failure_reason" TEXT,
ADD COLUMN     "hold_reason" TEXT,
ADD COLUMN     "net_amount" INTEGER NOT NULL,
ADD COLUMN     "pg_fee" INTEGER NOT NULL,
ADD COLUMN     "sponsor_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "transfer_fee" INTEGER;

-- AlterTable
ALTER TABLE "animals" ADD COLUMN     "breed" TEXT,
ADD COLUMN     "health_notes" TEXT,
ADD COLUMN     "hidden_at" TIMESTAMPTZ(3),
ADD COLUMN     "intake_location" TEXT,
ADD COLUMN     "intake_reason" TEXT,
ADD COLUMN     "neutered" BOOLEAN,
ADD COLUMN     "notice_end_date" DATE,
ADD COLUMN     "personality" TEXT,
ADD COLUMN     "story" TEXT,
ADD COLUMN     "traits" TEXT[],
ADD COLUMN     "vaccination" TEXT,
ADD COLUMN     "view_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "weight_kg" DECIMAL(5,2),
ALTER COLUMN "status" SET DEFAULT 'SHELTERED';

-- AlterTable
ALTER TABLE "adoption_applications" DROP COLUMN "answers",
ADD COLUMN     "agree_contact_shelter_if_rehoming" BOOLEAN NOT NULL,
ADD COLUMN     "agree_neutering_and_vaccination" BOOLEAN NOT NULL,
ADD COLUMN     "agree_share_updates" BOOLEAN NOT NULL,
ADD COLUMN     "alone_hours_per_day" INTEGER NOT NULL,
ADD COLUMN     "applicant_name" TEXT NOT NULL,
ADD COLUMN     "birth_date" DATE NOT NULL,
ADD COLUMN     "care_when_away" TEXT,
ADD COLUMN     "consultation_message" TEXT,
ADD COLUMN     "consultation_type" "ConsultationType",
ADD COLUMN     "current_pets" TEXT,
ADD COLUMN     "daytime_schedule" TEXT,
ADD COLUMN     "expected_monthly_cost" INTEGER,
ADD COLUMN     "experience" TEXT,
ADD COLUMN     "family_allergy" BOOLEAN NOT NULL,
ADD COLUMN     "family_consent" "FamilyConsent" NOT NULL,
ADD COLUMN     "family_members" INTEGER NOT NULL,
ADD COLUMN     "housing_ownership" "HousingOwnership" NOT NULL,
ADD COLUMN     "housing_type" "HousingType" NOT NULL,
ADD COLUMN     "pet_allowed" BOOLEAN NOT NULL,
ADD COLUMN     "phone_encrypted" TEXT,
ADD COLUMN     "phone_last4" TEXT NOT NULL,
ADD COLUMN     "reason" TEXT NOT NULL,
ADD COLUMN     "region" TEXT NOT NULL,
ADD COLUMN     "reject_message" TEXT,
ADD COLUMN     "reject_reason_code" TEXT,
ADD COLUMN     "remind_day_before" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shelter_id" TEXT NOT NULL,
ADD COLUMN     "shelter_note" TEXT,
ADD COLUMN     "status_changed_at" TIMESTAMPTZ(3),
ADD COLUMN     "waitlisted" BOOLEAN NOT NULL DEFAULT false;

-- AlterTable
ALTER TABLE "adoptions" ADD COLUMN     "consultation_done" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "contract_media_id" TEXT,
ADD COLUMN     "contract_signed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "handover_method" TEXT,
ADD COLUMN     "records_delivered" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "registration_changed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "shelter_id" TEXT NOT NULL,
ADD COLUMN     "status_before_adoption" "AnimalStatus" NOT NULL,
ALTER COLUMN "adopter_user_id" DROP NOT NULL;

-- AlterTable
ALTER TABLE "messages" DROP COLUMN "animal_id",
ADD COLUMN     "allow_replies" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "canceled_at" TIMESTAMPTZ(3),
ADD COLUMN     "emoticon_id" TEXT,
ADD COLUMN     "hidden_at" TIMESTAMPTZ(3),
ADD COLUMN     "send_push" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "status" "MessageStatus" NOT NULL DEFAULT 'SENT';

-- AlterTable
ALTER TABLE "replies" ADD COLUMN     "emoticon_id" TEXT,
ADD COLUMN     "hidden_at" TIMESTAMPTZ(3),
ADD COLUMN     "hidden_by_shelter_at" TIMESTAMPTZ(3),
ADD COLUMN     "shelter_id" TEXT NOT NULL,
ALTER COLUMN "text" DROP NOT NULL;

-- AlterTable
ALTER TABLE "channel_nicknames" ADD COLUMN     "changed_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
ALTER COLUMN "nickname" DROP NOT NULL;

-- AlterTable
ALTER TABLE "lives" ADD COLUMN     "description" TEXT,
ADD COLUMN     "egress_id" TEXT,
ADD COLUMN     "heart_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "members_only" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "peak_viewers" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "publisher_left_at" TIMESTAMPTZ(3),
ADD COLUMN     "room_name" TEXT NOT NULL,
ADD COLUMN     "save_vod" BOOLEAN NOT NULL DEFAULT true,
ADD COLUMN     "scheduled_at" TIMESTAMPTZ(3),
ADD COLUMN     "thumbnail_media_id" TEXT,
ADD COLUMN     "vod_duration_ms" INTEGER,
ADD COLUMN     "vod_expires_at" TIMESTAMPTZ(3),
ADD COLUMN     "vod_playlist_key" TEXT,
ADD COLUMN     "vod_status" "VodStatus" NOT NULL DEFAULT 'NONE';

-- AlterTable
ALTER TABLE "posts" ADD COLUMN     "animal_id" TEXT,
ADD COLUMN     "deleted_at" TIMESTAMPTZ(3),
ADD COLUMN     "hidden_at" TIMESTAMPTZ(3),
ADD COLUMN     "is_notice" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "is_pinned" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "like_count" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "view_count" INTEGER NOT NULL DEFAULT 0,
DROP COLUMN "board",
ADD COLUMN     "board" "CommunityBoard";

-- AlterTable
ALTER TABLE "comments" ADD COLUMN     "deleted_at" TIMESTAMPTZ(3),
ADD COLUMN     "emoticon_id" TEXT,
ADD COLUMN     "hidden_at" TIMESTAMPTZ(3),
ADD COLUMN     "shelter_id" TEXT;

-- DropTable
DROP TABLE "store_transactions";

-- DropEnum
DROP TYPE "SocialProvider";

-- DropEnum
DROP TYPE "StorePlatform";

-- DropEnum
DROP TYPE "StoreTransactionType";

-- CreateTable
CREATE TABLE "media" (
    "id" TEXT NOT NULL,
    "owner_user_id" TEXT NOT NULL,
    "purpose" "MediaPurpose" NOT NULL,
    "type" "MediaType" NOT NULL,
    "content_type" TEXT NOT NULL,
    "size" INTEGER NOT NULL,
    "storage_key" TEXT NOT NULL,
    "status" "MediaStatus" NOT NULL DEFAULT 'PENDING',
    "width" INTEGER,
    "height" INTEGER,
    "duration_ms" INTEGER,
    "thumbnail_key" TEXT,
    "attached_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "media_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "hashtags" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "hashtags_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_sessions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "device_id" TEXT,
    "last_used_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "revoked_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_sessions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "refresh_tokens" (
    "id" TEXT NOT NULL,
    "session_id" TEXT NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "refresh_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "auth_tokens" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "purpose" "AuthTokenPurpose" NOT NULL,
    "token_hash" TEXT NOT NULL,
    "expires_at" TIMESTAMPTZ(3) NOT NULL,
    "used_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "auth_tokens_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notification_settings" (
    "user_id" TEXT NOT NULL,
    "push_enabled" BOOLEAN NOT NULL DEFAULT true,
    "new_follower" BOOLEAN NOT NULL DEFAULT true,
    "adoption_status" BOOLEAN NOT NULL DEFAULT true,
    "favorite_animal" BOOLEAN NOT NULL DEFAULT true,
    "nearby_urgent_animal" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "notification_settings_pkey" PRIMARY KEY ("user_id")
);

-- CreateTable
CREATE TABLE "shelter_notification_settings" (
    "user_id" TEXT NOT NULL,
    "shelter_id" TEXT NOT NULL,
    "message" BOOLEAN NOT NULL DEFAULT true,
    "live" BOOLEAN NOT NULL DEFAULT true,
    "post" BOOLEAN NOT NULL DEFAULT true,
    "adoption" BOOLEAN NOT NULL DEFAULT true,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "shelter_notification_settings_pkey" PRIMARY KEY ("user_id","shelter_id")
);

-- CreateTable
CREATE TABLE "shelter_application_documents" (
    "application_id" TEXT NOT NULL,
    "media_id" TEXT NOT NULL,
    "type" "ShelterDocumentType" NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shelter_application_documents_pkey" PRIMARY KEY ("application_id","media_id")
);

-- CreateTable
CREATE TABLE "shelter_application_revision_items" (
    "id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "document_type" "ShelterDocumentType",
    "comment" TEXT NOT NULL,
    "resolved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shelter_application_revision_items_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shelter_application_memos" (
    "id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "author_user_id" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shelter_application_memos_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shelter_notices" (
    "id" TEXT NOT NULL,
    "shelter_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "created_by_user_id" TEXT NOT NULL,
    "read_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shelter_notices_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sponsorship_products" (
    "id" TEXT NOT NULL,
    "monthly_amount" INTEGER NOT NULL,
    "is_popular" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sponsorship_products_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "billing_keys" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "billing_key_encrypted" TEXT NOT NULL,
    "billing_key_hash" TEXT NOT NULL,
    "pg_provider" TEXT,
    "card_company" TEXT,
    "card_number_masked" TEXT,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "billing_keys_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payments" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "shelter_id" TEXT NOT NULL,
    "sponsorship_id" TEXT,
    "pg_payment_id" TEXT NOT NULL,
    "pg_transaction_id" TEXT,
    "amount" INTEGER NOT NULL,
    "vat" INTEGER NOT NULL,
    "pg_fee" INTEGER NOT NULL DEFAULT 0,
    "status" "PaymentStatus" NOT NULL DEFAULT 'PENDING',
    "attempt" INTEGER NOT NULL DEFAULT 1,
    "period_start" TIMESTAMPTZ(3),
    "period_end" TIMESTAMPTZ(3),
    "card_company" TEXT,
    "card_number_masked" TEXT,
    "receipt_url" TEXT,
    "failure_reason" TEXT,
    "refunded_amount" INTEGER,
    "paid_at" TIMESTAMPTZ(3),
    "failed_at" TIMESTAMPTZ(3),
    "cancelled_at" TIMESTAMPTZ(3),
    "settlement_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "payments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "payment_webhook_events" (
    "id" TEXT NOT NULL,
    "provider" TEXT NOT NULL DEFAULT 'PORTONE',
    "webhook_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "pg_payment_id" TEXT,
    "status" "WebhookEventStatus" NOT NULL DEFAULT 'RECEIVED',
    "error" TEXT,
    "processed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "payment_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_accounts" (
    "shelter_id" TEXT NOT NULL,
    "bank_code" TEXT NOT NULL,
    "account_number_encrypted" TEXT NOT NULL,
    "account_last4" TEXT NOT NULL,
    "holder_name" TEXT NOT NULL,
    "business_number" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "verified_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settlement_accounts_pkey" PRIMARY KEY ("shelter_id")
);

-- CreateTable
CREATE TABLE "settlement_account_change_requests" (
    "id" TEXT NOT NULL,
    "shelter_id" TEXT NOT NULL,
    "bank_code" TEXT NOT NULL,
    "account_number_encrypted" TEXT NOT NULL,
    "account_last4" TEXT NOT NULL,
    "holder_name" TEXT NOT NULL,
    "document_media_id" TEXT,
    "reason" TEXT,
    "status" "SettlementAccountChangeStatus" NOT NULL DEFAULT 'PENDING',
    "reject_reason" TEXT,
    "reviewer_user_id" TEXT,
    "reviewed_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "settlement_account_change_requests_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "settlement_logs" (
    "id" TEXT NOT NULL,
    "settlement_id" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "from_status" "SettlementStatus",
    "to_status" "SettlementStatus" NOT NULL,
    "memo" TEXT,
    "actor_user_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "settlement_logs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "idempotency_keys" (
    "scope" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "request_hash" TEXT NOT NULL,
    "status_code" INTEGER,
    "response_body" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "idempotency_keys_pkey" PRIMARY KEY ("scope","user_id","key")
);

-- CreateTable
CREATE TABLE "fund_usage_reports" (
    "id" TEXT NOT NULL,
    "shelter_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "amount" INTEGER,
    "used_on" DATE,
    "deleted_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "fund_usage_reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fund_usage_report_media" (
    "report_id" TEXT NOT NULL,
    "media_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "fund_usage_report_media_pkey" PRIMARY KEY ("report_id","media_id")
);

-- CreateTable
CREATE TABLE "animal_media" (
    "animal_id" TEXT NOT NULL,
    "media_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "animal_media_pkey" PRIMARY KEY ("animal_id","media_id")
);

-- CreateTable
CREATE TABLE "animal_status_histories" (
    "id" TEXT NOT NULL,
    "animal_id" TEXT NOT NULL,
    "from_status" "AnimalStatus",
    "to_status" "AnimalStatus" NOT NULL,
    "euthanasia_date" DATE,
    "memo" TEXT,
    "changed_by_user_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "animal_status_histories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "animal_favorites" (
    "user_id" TEXT NOT NULL,
    "animal_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "animal_favorites_pkey" PRIMARY KEY ("user_id","animal_id")
);

-- CreateTable
CREATE TABLE "animal_alerts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "sido" TEXT,
    "sigungu" TEXT,
    "species" "AnimalSpecies",
    "sex" "AnimalSex",
    "age_min_months" INTEGER,
    "age_max_months" INTEGER,
    "urgent_only" BOOLEAN NOT NULL DEFAULT false,
    "is_active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "animal_alerts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "adoption_application_documents" (
    "application_id" TEXT NOT NULL,
    "media_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "adoption_application_documents_pkey" PRIMARY KEY ("application_id","media_id")
);

-- CreateTable
CREATE TABLE "adoption_application_drafts" (
    "user_id" TEXT NOT NULL,
    "animal_id" TEXT NOT NULL,
    "data" JSONB NOT NULL,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "adoption_application_drafts_pkey" PRIMARY KEY ("user_id","animal_id")
);

-- CreateTable
CREATE TABLE "consultation_slots" (
    "id" TEXT NOT NULL,
    "application_id" TEXT NOT NULL,
    "start_at" TIMESTAMPTZ(3) NOT NULL,
    "selected_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "consultation_slots_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "adoption_recommendations" (
    "application_id" TEXT NOT NULL,
    "animal_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "adoption_recommendations_pkey" PRIMARY KEY ("application_id","animal_id")
);

-- CreateTable
CREATE TABLE "message_animals" (
    "message_id" TEXT NOT NULL,
    "animal_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "message_animals_pkey" PRIMARY KEY ("message_id","animal_id")
);

-- CreateTable
CREATE TABLE "message_media" (
    "message_id" TEXT NOT NULL,
    "media_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "message_media_pkey" PRIMARY KEY ("message_id","media_id")
);

-- CreateTable
CREATE TABLE "message_hashtags" (
    "message_id" TEXT NOT NULL,
    "hashtag_id" TEXT NOT NULL,

    CONSTRAINT "message_hashtags_pkey" PRIMARY KEY ("message_id","hashtag_id")
);

-- CreateTable
CREATE TABLE "message_hearts" (
    "message_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "message_hearts_pkey" PRIMARY KEY ("message_id","user_id")
);

-- CreateTable
CREATE TABLE "channel_read_states" (
    "user_id" TEXT NOT NULL,
    "shelter_id" TEXT NOT NULL,
    "last_read_message_id" TEXT,
    "last_read_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "channel_read_states_pkey" PRIMARY KEY ("user_id","shelter_id")
);

-- CreateTable
CREATE TABLE "reply_media" (
    "reply_id" TEXT NOT NULL,
    "media_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "reply_media_pkey" PRIMARY KEY ("reply_id","media_id")
);

-- CreateTable
CREATE TABLE "live_animals" (
    "live_id" TEXT NOT NULL,
    "animal_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "live_animals_pkey" PRIMARY KEY ("live_id","animal_id")
);

-- CreateTable
CREATE TABLE "live_hashtags" (
    "live_id" TEXT NOT NULL,
    "hashtag_id" TEXT NOT NULL,

    CONSTRAINT "live_hashtags_pkey" PRIMARY KEY ("live_id","hashtag_id")
);

-- CreateTable
CREATE TABLE "live_viewers" (
    "live_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "first_joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "last_joined_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_viewers_pkey" PRIMARY KEY ("live_id","user_id")
);

-- CreateTable
CREATE TABLE "live_kicks" (
    "live_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reason" TEXT,
    "kicked_by_user_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_kicks_pkey" PRIMARY KEY ("live_id","user_id")
);

-- CreateTable
CREATE TABLE "live_clips" (
    "id" TEXT NOT NULL,
    "live_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "start_offset_ms" INTEGER NOT NULL,
    "end_offset_ms" INTEGER NOT NULL,
    "status" "LiveClipStatus" NOT NULL DEFAULT 'PROCESSING',
    "storage_key" TEXT,
    "created_by_user_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "live_clips_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "live_webhook_events" (
    "id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "live_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "live_webhook_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "user_blocks" (
    "blocker_id" TEXT NOT NULL,
    "blocked_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "user_blocks_pkey" PRIMARY KEY ("blocker_id","blocked_id")
);

-- CreateTable
CREATE TABLE "shelter_blocks" (
    "shelter_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "reason" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "shelter_blocks_pkey" PRIMARY KEY ("shelter_id","user_id")
);

-- CreateTable
CREATE TABLE "reports" (
    "id" TEXT NOT NULL,
    "target_type" "ReportTargetType" NOT NULL,
    "target_id" TEXT NOT NULL,
    "target_user_id" TEXT,
    "target_preview" TEXT,
    "reason" "ReportReason" NOT NULL,
    "report_count" INTEGER NOT NULL DEFAULT 0,
    "status" "ReportStatus" NOT NULL DEFAULT 'OPEN',
    "auto_hidden_at" TIMESTAMPTZ(3),
    "content_action" "ReportContentAction",
    "memo" TEXT,
    "notify_reporter" BOOLEAN NOT NULL DEFAULT true,
    "resolver_user_id" TEXT,
    "resolved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "reports_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "report_entries" (
    "id" TEXT NOT NULL,
    "report_id" TEXT NOT NULL,
    "reporter_user_id" TEXT NOT NULL,
    "reason" "ReportReason" NOT NULL,
    "detail" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "report_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sanctions" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" "SanctionType" NOT NULL,
    "restrictions" "SanctionRestriction"[],
    "reason" TEXT NOT NULL,
    "report_id" TEXT,
    "starts_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ends_at" TIMESTAMPTZ(3),
    "issued_by_user_id" TEXT,
    "lifted_at" TIMESTAMPTZ(3),
    "lifted_by_user_id" TEXT,
    "appeal_text" TEXT,
    "appealed_at" TIMESTAMPTZ(3),
    "appeal_status" "AppealStatus",
    "appeal_response" TEXT,
    "appeal_resolved_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "sanctions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inquiries" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "status" "InquiryStatus" NOT NULL DEFAULT 'OPEN',
    "answer" TEXT,
    "answered_by_user_id" TEXT,
    "answered_at" TIMESTAMPTZ(3),
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "inquiries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "post_media" (
    "post_id" TEXT NOT NULL,
    "media_id" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "post_media_pkey" PRIMARY KEY ("post_id","media_id")
);

-- CreateTable
CREATE TABLE "post_hashtags" (
    "post_id" TEXT NOT NULL,
    "hashtag_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_hashtags_pkey" PRIMARY KEY ("post_id","hashtag_id")
);

-- CreateTable
CREATE TABLE "post_likes" (
    "post_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "post_likes_pkey" PRIMARY KEY ("post_id","user_id")
);

-- CreateTable
CREATE TABLE "comment_likes" (
    "comment_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "comment_likes_pkey" PRIMARY KEY ("comment_id","user_id")
);

-- CreateTable
CREATE TABLE "schedules" (
    "id" TEXT NOT NULL,
    "shelter_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "type" "ScheduleType" NOT NULL,
    "start_at" TIMESTAMPTZ(3) NOT NULL,
    "end_at" TIMESTAMPTZ(3),
    "live_id" TEXT,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "schedules_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "media_storage_key_key" ON "media"("storage_key");

-- CreateIndex
CREATE INDEX "media_owner_user_id_idx" ON "media"("owner_user_id");

-- CreateIndex
CREATE INDEX "media_status_created_at_idx" ON "media"("status", "created_at");

-- CreateIndex
CREATE UNIQUE INDEX "hashtags_name_key" ON "hashtags"("name");

-- CreateIndex
CREATE INDEX "auth_sessions_user_id_revoked_at_idx" ON "auth_sessions"("user_id", "revoked_at");

-- CreateIndex
CREATE INDEX "auth_sessions_device_id_idx" ON "auth_sessions"("device_id");

-- CreateIndex
CREATE UNIQUE INDEX "refresh_tokens_token_hash_key" ON "refresh_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "refresh_tokens_session_id_idx" ON "refresh_tokens"("session_id");

-- CreateIndex
CREATE INDEX "refresh_tokens_expires_at_idx" ON "refresh_tokens"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "auth_tokens_token_hash_key" ON "auth_tokens"("token_hash");

-- CreateIndex
CREATE INDEX "auth_tokens_user_id_purpose_idx" ON "auth_tokens"("user_id", "purpose");

-- CreateIndex
CREATE INDEX "shelter_notification_settings_shelter_id_idx" ON "shelter_notification_settings"("shelter_id");

-- CreateIndex
CREATE INDEX "shelter_application_documents_media_id_idx" ON "shelter_application_documents"("media_id");

-- CreateIndex
CREATE INDEX "shelter_application_revision_items_application_id_idx" ON "shelter_application_revision_items"("application_id");

-- CreateIndex
CREATE INDEX "shelter_application_memos_application_id_created_at_idx" ON "shelter_application_memos"("application_id", "created_at");

-- CreateIndex
CREATE INDEX "shelter_notices_shelter_id_id_idx" ON "shelter_notices"("shelter_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "billing_keys_billing_key_hash_key" ON "billing_keys"("billing_key_hash");

-- CreateIndex
CREATE INDEX "billing_keys_user_id_idx" ON "billing_keys"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_pg_payment_id_key" ON "payments"("pg_payment_id");

-- CreateIndex
CREATE INDEX "payments_user_id_id_idx" ON "payments"("user_id", "id");

-- CreateIndex
CREATE INDEX "payments_sponsorship_id_id_idx" ON "payments"("sponsorship_id", "id");

-- CreateIndex
CREATE INDEX "payments_shelter_id_paid_at_idx" ON "payments"("shelter_id", "paid_at");

-- CreateIndex
CREATE INDEX "payments_status_paid_at_idx" ON "payments"("status", "paid_at");

-- CreateIndex
CREATE INDEX "payments_settlement_id_idx" ON "payments"("settlement_id");

-- CreateIndex
CREATE UNIQUE INDEX "payments_sponsorship_id_period_start_attempt_key" ON "payments"("sponsorship_id", "period_start", "attempt");

-- CreateIndex
CREATE INDEX "payment_webhook_events_pg_payment_id_idx" ON "payment_webhook_events"("pg_payment_id");

-- CreateIndex
CREATE UNIQUE INDEX "payment_webhook_events_provider_webhook_id_key" ON "payment_webhook_events"("provider", "webhook_id");

-- CreateIndex
CREATE INDEX "settlement_account_change_requests_shelter_id_created_at_idx" ON "settlement_account_change_requests"("shelter_id", "created_at");

-- CreateIndex
CREATE INDEX "settlement_account_change_requests_status_id_idx" ON "settlement_account_change_requests"("status", "id");

-- CreateIndex
CREATE INDEX "settlement_logs_settlement_id_created_at_idx" ON "settlement_logs"("settlement_id", "created_at");

-- CreateIndex
CREATE INDEX "idempotency_keys_created_at_idx" ON "idempotency_keys"("created_at");

-- CreateIndex
CREATE INDEX "fund_usage_reports_shelter_id_id_idx" ON "fund_usage_reports"("shelter_id", "id");

-- CreateIndex
CREATE INDEX "fund_usage_report_media_media_id_idx" ON "fund_usage_report_media"("media_id");

-- CreateIndex
CREATE INDEX "animal_media_animal_id_sort_order_idx" ON "animal_media"("animal_id", "sort_order");

-- CreateIndex
CREATE INDEX "animal_media_media_id_idx" ON "animal_media"("media_id");

-- CreateIndex
CREATE INDEX "animal_status_histories_animal_id_created_at_idx" ON "animal_status_histories"("animal_id", "created_at");

-- CreateIndex
CREATE INDEX "animal_favorites_animal_id_idx" ON "animal_favorites"("animal_id");

-- CreateIndex
CREATE INDEX "animal_favorites_user_id_created_at_idx" ON "animal_favorites"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "animal_alerts_user_id_idx" ON "animal_alerts"("user_id");

-- CreateIndex
CREATE INDEX "animal_alerts_is_active_sido_species_idx" ON "animal_alerts"("is_active", "sido", "species");

-- CreateIndex
CREATE INDEX "adoption_application_documents_media_id_idx" ON "adoption_application_documents"("media_id");

-- CreateIndex
CREATE INDEX "consultation_slots_application_id_idx" ON "consultation_slots"("application_id");

-- CreateIndex
CREATE INDEX "adoption_recommendations_animal_id_idx" ON "adoption_recommendations"("animal_id");

-- CreateIndex
CREATE INDEX "message_animals_animal_id_idx" ON "message_animals"("animal_id");

-- CreateIndex
CREATE INDEX "message_media_media_id_idx" ON "message_media"("media_id");

-- CreateIndex
CREATE INDEX "message_hashtags_hashtag_id_idx" ON "message_hashtags"("hashtag_id");

-- CreateIndex
CREATE INDEX "message_hearts_user_id_idx" ON "message_hearts"("user_id");

-- CreateIndex
CREATE INDEX "channel_read_states_shelter_id_last_read_at_idx" ON "channel_read_states"("shelter_id", "last_read_at");

-- CreateIndex
CREATE INDEX "reply_media_media_id_idx" ON "reply_media"("media_id");

-- CreateIndex
CREATE INDEX "live_animals_animal_id_idx" ON "live_animals"("animal_id");

-- CreateIndex
CREATE INDEX "live_hashtags_hashtag_id_idx" ON "live_hashtags"("hashtag_id");

-- CreateIndex
CREATE INDEX "live_viewers_user_id_idx" ON "live_viewers"("user_id");

-- CreateIndex
CREATE INDEX "live_kicks_user_id_idx" ON "live_kicks"("user_id");

-- CreateIndex
CREATE INDEX "live_clips_live_id_id_idx" ON "live_clips"("live_id", "id");

-- CreateIndex
CREATE INDEX "live_webhook_events_live_id_idx" ON "live_webhook_events"("live_id");

-- CreateIndex
CREATE INDEX "user_blocks_blocked_id_idx" ON "user_blocks"("blocked_id");

-- CreateIndex
CREATE INDEX "shelter_blocks_user_id_idx" ON "shelter_blocks"("user_id");

-- CreateIndex
CREATE INDEX "reports_status_id_idx" ON "reports"("status", "id");

-- CreateIndex
CREATE INDEX "reports_target_user_id_idx" ON "reports"("target_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "reports_target_type_target_id_key" ON "reports"("target_type", "target_id");

-- CreateIndex
CREATE INDEX "report_entries_reporter_user_id_idx" ON "report_entries"("reporter_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "report_entries_report_id_reporter_user_id_key" ON "report_entries"("report_id", "reporter_user_id");

-- CreateIndex
CREATE INDEX "sanctions_user_id_created_at_idx" ON "sanctions"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "sanctions_appeal_status_idx" ON "sanctions"("appeal_status");

-- CreateIndex
CREATE INDEX "inquiries_user_id_id_idx" ON "inquiries"("user_id", "id");

-- CreateIndex
CREATE INDEX "inquiries_status_id_idx" ON "inquiries"("status", "id");

-- CreateIndex
CREATE INDEX "post_media_media_id_idx" ON "post_media"("media_id");

-- CreateIndex
CREATE INDEX "post_hashtags_hashtag_id_created_at_idx" ON "post_hashtags"("hashtag_id", "created_at");

-- CreateIndex
CREATE INDEX "post_likes_user_id_created_at_idx" ON "post_likes"("user_id", "created_at");

-- CreateIndex
CREATE INDEX "comment_likes_user_id_idx" ON "comment_likes"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "schedules_live_id_key" ON "schedules"("live_id");

-- CreateIndex
CREATE INDEX "schedules_shelter_id_start_at_idx" ON "schedules"("shelter_id", "start_at");

-- CreateIndex
CREATE INDEX "users_status_suspended_until_idx" ON "users"("status", "suspended_until");

-- CreateIndex
CREATE INDEX "users_withdrawal_scheduled_at_idx" ON "users"("withdrawal_scheduled_at");

-- CreateIndex
CREATE INDEX "auth_providers_email_idx" ON "auth_providers"("email");

-- CreateIndex
CREATE UNIQUE INDEX "auth_providers_provider_provider_user_id_key" ON "auth_providers"("provider", "provider_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "auth_providers_user_id_provider_key" ON "auth_providers"("user_id", "provider");

-- CreateIndex
CREATE INDEX "shelters_is_published_sido_sigungu_idx" ON "shelters"("is_published", "sido", "sigungu");

-- CreateIndex
CREATE INDEX "shelters_admin_status_idx" ON "shelters"("admin_status");

-- CreateIndex
CREATE INDEX "shelters_name_idx" ON "shelters"("name");

-- CreateIndex
CREATE UNIQUE INDEX "shelter_applications_shelter_id_key" ON "shelter_applications"("shelter_id");

-- CreateIndex
CREATE INDEX "shelter_applications_user_id_status_idx" ON "shelter_applications"("user_id", "status");

-- CreateIndex
CREATE INDEX "shelter_applications_status_id_idx" ON "shelter_applications"("status", "id");

-- CreateIndex
CREATE UNIQUE INDEX "devices_user_id_client_device_id_key" ON "devices"("user_id", "client_device_id");

-- CreateIndex
CREATE INDEX "sponsorships_shelter_id_status_id_idx" ON "sponsorships"("shelter_id", "status", "id");

-- CreateIndex
CREATE INDEX "sponsorships_shelter_id_status_started_at_idx" ON "sponsorships"("shelter_id", "status", "started_at");

-- CreateIndex
CREATE INDEX "sponsorships_status_next_billing_at_idx" ON "sponsorships"("status", "next_billing_at");

-- CreateIndex
CREATE INDEX "sponsorships_billing_key_id_idx" ON "sponsorships"("billing_key_id");

-- CreateIndex
CREATE UNIQUE INDEX "sponsorships_user_id_shelter_id_key" ON "sponsorships"("user_id", "shelter_id");

-- CreateIndex
CREATE INDEX "settlements_month_status_idx" ON "settlements"("month", "status");

-- CreateIndex
CREATE INDEX "settlements_status_id_idx" ON "settlements"("status", "id");

-- CreateIndex
CREATE INDEX "animals_shelter_id_status_id_idx" ON "animals"("shelter_id", "status", "id");

-- CreateIndex
CREATE INDEX "animals_status_intake_date_idx" ON "animals"("status", "intake_date");

-- CreateIndex
CREATE INDEX "animals_species_status_idx" ON "animals"("species", "status");

-- CreateIndex
CREATE INDEX "adoption_applications_animal_id_user_id_idx" ON "adoption_applications"("animal_id", "user_id");

-- CreateIndex
CREATE INDEX "adoption_applications_animal_id_status_created_at_idx" ON "adoption_applications"("animal_id", "status", "created_at");

-- CreateIndex
CREATE INDEX "adoption_applications_shelter_id_status_id_idx" ON "adoption_applications"("shelter_id", "status", "id");

-- CreateIndex
CREATE INDEX "adoption_applications_shelter_id_consultation_at_idx" ON "adoption_applications"("shelter_id", "consultation_at");

-- CreateIndex
CREATE INDEX "adoption_applications_user_id_id_idx" ON "adoption_applications"("user_id", "id");

-- CreateIndex
CREATE INDEX "adoptions_shelter_id_adopted_at_idx" ON "adoptions"("shelter_id", "adopted_at");

-- CreateIndex
CREATE INDEX "adoptions_adopted_at_idx" ON "adoptions"("adopted_at");

-- CreateIndex
CREATE INDEX "messages_shelter_id_status_id_idx" ON "messages"("shelter_id", "status", "id");

-- CreateIndex
CREATE INDEX "messages_status_scheduled_at_idx" ON "messages"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "replies_message_id_user_id_idx" ON "replies"("message_id", "user_id");

-- CreateIndex
CREATE INDEX "replies_shelter_id_id_idx" ON "replies"("shelter_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "lives_room_name_key" ON "lives"("room_name");

-- CreateIndex
CREATE UNIQUE INDEX "lives_egress_id_key" ON "lives"("egress_id");

-- CreateIndex
CREATE INDEX "lives_shelter_id_status_id_idx" ON "lives"("shelter_id", "status", "id");

-- CreateIndex
CREATE INDEX "lives_status_scheduled_at_idx" ON "lives"("status", "scheduled_at");

-- CreateIndex
CREATE INDEX "lives_vod_status_vod_expires_at_idx" ON "lives"("vod_status", "vod_expires_at");

-- CreateIndex
CREATE INDEX "posts_shelter_id_type_id_idx" ON "posts"("shelter_id", "type", "id");

-- CreateIndex
CREATE INDEX "posts_type_board_id_idx" ON "posts"("type", "board", "id");

-- CreateIndex
CREATE INDEX "posts_type_like_count_idx" ON "posts"("type", "like_count");

-- CreateIndex
CREATE INDEX "posts_author_user_id_type_id_idx" ON "posts"("author_user_id", "type", "id");

-- CreateIndex
CREATE INDEX "posts_animal_id_idx" ON "posts"("animal_id");

-- CreateIndex
CREATE INDEX "comments_post_id_parent_comment_id_id_idx" ON "comments"("post_id", "parent_comment_id", "id");

-- CreateIndex
CREATE INDEX "comments_user_id_idx" ON "comments"("user_id");

-- AddForeignKey
ALTER TABLE "media" ADD CONSTRAINT "media_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "users" ADD CONSTRAINT "users_profile_image_id_fkey" FOREIGN KEY ("profile_image_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_sessions" ADD CONSTRAINT "auth_sessions_device_id_fkey" FOREIGN KEY ("device_id") REFERENCES "devices"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "refresh_tokens" ADD CONSTRAINT "refresh_tokens_session_id_fkey" FOREIGN KEY ("session_id") REFERENCES "auth_sessions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "auth_tokens" ADD CONSTRAINT "auth_tokens_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notification_settings" ADD CONSTRAINT "notification_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_notification_settings" ADD CONSTRAINT "shelter_notification_settings_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_notification_settings" ADD CONSTRAINT "shelter_notification_settings_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelters" ADD CONSTRAINT "shelters_profile_image_id_fkey" FOREIGN KEY ("profile_image_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelters" ADD CONSTRAINT "shelters_banner_image_id_fkey" FOREIGN KEY ("banner_image_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_applications" ADD CONSTRAINT "shelter_applications_profile_image_id_fkey" FOREIGN KEY ("profile_image_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_applications" ADD CONSTRAINT "shelter_applications_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_applications" ADD CONSTRAINT "shelter_applications_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_application_documents" ADD CONSTRAINT "shelter_application_documents_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "shelter_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_application_documents" ADD CONSTRAINT "shelter_application_documents_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_application_revision_items" ADD CONSTRAINT "shelter_application_revision_items_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "shelter_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_application_memos" ADD CONSTRAINT "shelter_application_memos_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "shelter_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_application_memos" ADD CONSTRAINT "shelter_application_memos_author_user_id_fkey" FOREIGN KEY ("author_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_notices" ADD CONSTRAINT "shelter_notices_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_notices" ADD CONSTRAINT "shelter_notices_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "billing_keys" ADD CONSTRAINT "billing_keys_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_product_id_fkey" FOREIGN KEY ("product_id") REFERENCES "sponsorship_products"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_pending_product_id_fkey" FOREIGN KEY ("pending_product_id") REFERENCES "sponsorship_products"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sponsorships" ADD CONSTRAINT "sponsorships_billing_key_id_fkey" FOREIGN KEY ("billing_key_id") REFERENCES "billing_keys"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_sponsorship_id_fkey" FOREIGN KEY ("sponsorship_id") REFERENCES "sponsorships"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "payments" ADD CONSTRAINT "payments_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_accounts" ADD CONSTRAINT "settlement_accounts_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_account_change_requests" ADD CONSTRAINT "settlement_account_change_requests_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_account_change_requests" ADD CONSTRAINT "settlement_account_change_requests_document_media_id_fkey" FOREIGN KEY ("document_media_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_account_change_requests" ADD CONSTRAINT "settlement_account_change_requests_reviewer_user_id_fkey" FOREIGN KEY ("reviewer_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_logs" ADD CONSTRAINT "settlement_logs_settlement_id_fkey" FOREIGN KEY ("settlement_id") REFERENCES "settlements"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "settlement_logs" ADD CONSTRAINT "settlement_logs_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_usage_reports" ADD CONSTRAINT "fund_usage_reports_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_usage_report_media" ADD CONSTRAINT "fund_usage_report_media_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "fund_usage_reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "fund_usage_report_media" ADD CONSTRAINT "fund_usage_report_media_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_media" ADD CONSTRAINT "animal_media_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_media" ADD CONSTRAINT "animal_media_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_status_histories" ADD CONSTRAINT "animal_status_histories_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_status_histories" ADD CONSTRAINT "animal_status_histories_changed_by_user_id_fkey" FOREIGN KEY ("changed_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_favorites" ADD CONSTRAINT "animal_favorites_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_favorites" ADD CONSTRAINT "animal_favorites_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "animal_alerts" ADD CONSTRAINT "animal_alerts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoption_applications" ADD CONSTRAINT "adoption_applications_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoption_application_documents" ADD CONSTRAINT "adoption_application_documents_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "adoption_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoption_application_documents" ADD CONSTRAINT "adoption_application_documents_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoption_application_drafts" ADD CONSTRAINT "adoption_application_drafts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoption_application_drafts" ADD CONSTRAINT "adoption_application_drafts_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "consultation_slots" ADD CONSTRAINT "consultation_slots_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "adoption_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoption_recommendations" ADD CONSTRAINT "adoption_recommendations_application_id_fkey" FOREIGN KEY ("application_id") REFERENCES "adoption_applications"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoption_recommendations" ADD CONSTRAINT "adoption_recommendations_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoptions" ADD CONSTRAINT "adoptions_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoptions" ADD CONSTRAINT "adoptions_adopter_user_id_fkey" FOREIGN KEY ("adopter_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "adoptions" ADD CONSTRAINT "adoptions_contract_media_id_fkey" FOREIGN KEY ("contract_media_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_animals" ADD CONSTRAINT "message_animals_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_animals" ADD CONSTRAINT "message_animals_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_media" ADD CONSTRAINT "message_media_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_media" ADD CONSTRAINT "message_media_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_hashtags" ADD CONSTRAINT "message_hashtags_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_hashtags" ADD CONSTRAINT "message_hashtags_hashtag_id_fkey" FOREIGN KEY ("hashtag_id") REFERENCES "hashtags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_hearts" ADD CONSTRAINT "message_hearts_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "message_hearts" ADD CONSTRAINT "message_hearts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_read_states" ADD CONSTRAINT "channel_read_states_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "channel_read_states" ADD CONSTRAINT "channel_read_states_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "replies" ADD CONSTRAINT "replies_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reply_media" ADD CONSTRAINT "reply_media_reply_id_fkey" FOREIGN KEY ("reply_id") REFERENCES "replies"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reply_media" ADD CONSTRAINT "reply_media_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lives" ADD CONSTRAINT "lives_thumbnail_media_id_fkey" FOREIGN KEY ("thumbnail_media_id") REFERENCES "media"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_animals" ADD CONSTRAINT "live_animals_live_id_fkey" FOREIGN KEY ("live_id") REFERENCES "lives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_animals" ADD CONSTRAINT "live_animals_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_hashtags" ADD CONSTRAINT "live_hashtags_live_id_fkey" FOREIGN KEY ("live_id") REFERENCES "lives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_hashtags" ADD CONSTRAINT "live_hashtags_hashtag_id_fkey" FOREIGN KEY ("hashtag_id") REFERENCES "hashtags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_viewers" ADD CONSTRAINT "live_viewers_live_id_fkey" FOREIGN KEY ("live_id") REFERENCES "lives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_viewers" ADD CONSTRAINT "live_viewers_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_kicks" ADD CONSTRAINT "live_kicks_live_id_fkey" FOREIGN KEY ("live_id") REFERENCES "lives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_kicks" ADD CONSTRAINT "live_kicks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_kicks" ADD CONSTRAINT "live_kicks_kicked_by_user_id_fkey" FOREIGN KEY ("kicked_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_clips" ADD CONSTRAINT "live_clips_live_id_fkey" FOREIGN KEY ("live_id") REFERENCES "lives"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "live_clips" ADD CONSTRAINT "live_clips_created_by_user_id_fkey" FOREIGN KEY ("created_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocker_id_fkey" FOREIGN KEY ("blocker_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "user_blocks" ADD CONSTRAINT "user_blocks_blocked_id_fkey" FOREIGN KEY ("blocked_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_blocks" ADD CONSTRAINT "shelter_blocks_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shelter_blocks" ADD CONSTRAINT "shelter_blocks_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_target_user_id_fkey" FOREIGN KEY ("target_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "reports" ADD CONSTRAINT "reports_resolver_user_id_fkey" FOREIGN KEY ("resolver_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_entries" ADD CONSTRAINT "report_entries_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "report_entries" ADD CONSTRAINT "report_entries_reporter_user_id_fkey" FOREIGN KEY ("reporter_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_report_id_fkey" FOREIGN KEY ("report_id") REFERENCES "reports"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_issued_by_user_id_fkey" FOREIGN KEY ("issued_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "sanctions" ADD CONSTRAINT "sanctions_lifted_by_user_id_fkey" FOREIGN KEY ("lifted_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inquiries" ADD CONSTRAINT "inquiries_answered_by_user_id_fkey" FOREIGN KEY ("answered_by_user_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "posts" ADD CONSTRAINT "posts_animal_id_fkey" FOREIGN KEY ("animal_id") REFERENCES "animals"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_media" ADD CONSTRAINT "post_media_media_id_fkey" FOREIGN KEY ("media_id") REFERENCES "media"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_hashtags" ADD CONSTRAINT "post_hashtags_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_hashtags" ADD CONSTRAINT "post_hashtags_hashtag_id_fkey" FOREIGN KEY ("hashtag_id") REFERENCES "hashtags"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_post_id_fkey" FOREIGN KEY ("post_id") REFERENCES "posts"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "post_likes" ADD CONSTRAINT "post_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_likes" ADD CONSTRAINT "comment_likes_comment_id_fkey" FOREIGN KEY ("comment_id") REFERENCES "comments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comment_likes" ADD CONSTRAINT "comment_likes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_shelter_id_fkey" FOREIGN KEY ("shelter_id") REFERENCES "shelters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "schedules" ADD CONSTRAINT "schedules_live_id_fkey" FOREIGN KEY ("live_id") REFERENCES "lives"("id") ON DELETE CASCADE ON UPDATE CASCADE;
