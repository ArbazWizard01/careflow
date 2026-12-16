-- CreateTable
CREATE TABLE `AiDailyUsage` (
    `userId` CHAR(36) NOT NULL,
    `usageDate` DATE NOT NULL,
    `messages` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `providerCalls` INTEGER UNSIGNED NOT NULL DEFAULT 0,

    INDEX `AiDailyUsage_usageDate_idx`(`usageDate`),
    PRIMARY KEY (`userId`, `usageDate`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiGlobalUsage` (
    `usageDate` DATE NOT NULL,
    `messages` INTEGER UNSIGNED NOT NULL DEFAULT 0,
    `providerCalls` INTEGER UNSIGNED NOT NULL DEFAULT 0,

    PRIMARY KEY (`usageDate`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiRequestGate` (
    `userId` CHAR(36) NOT NULL,
    `attempts` JSON NOT NULL,
    `leaseId` CHAR(36) NULL,
    `leaseUntil` DATETIME(3) NULL,

    PRIMARY KEY (`userId`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiConversation` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `title` VARCHAR(100) NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `updatedAt` DATETIME(3) NOT NULL,

    INDEX `AiConversation_userId_updatedAt_idx`(`userId`, `updatedAt`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiMessage` (
    `id` CHAR(36) NOT NULL,
    `conversationId` CHAR(36) NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `role` ENUM('USER', 'ASSISTANT') NOT NULL,
    `text` TEXT NOT NULL,
    `blocks` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `AiMessage_conversationId_createdAt_idx`(`conversationId`, `createdAt`),
    UNIQUE INDEX `AiMessage_conversationId_requestId_role_key`(`conversationId`, `requestId`, `role`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `AiPendingAction` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `requestId` CHAR(36) NOT NULL,
    `type` ENUM('BOOK', 'RESCHEDULE', 'CANCEL') NOT NULL,
    `status` ENUM('PENDING', 'SUCCEEDED') NOT NULL DEFAULT 'PENDING',
    `payload` JSON NOT NULL,
    `summary` JSON NOT NULL,
    `result` JSON NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),
    `expiresAt` DATETIME(3) NOT NULL,
    `executedAt` DATETIME(3) NULL,

    INDEX `AiPendingAction_userId_expiresAt_idx`(`userId`, `expiresAt`),
    UNIQUE INDEX `AiPendingAction_userId_requestId_key`(`userId`, `requestId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `AiDailyUsage` ADD CONSTRAINT `AiDailyUsage_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `AiRequestGate` ADD CONSTRAINT `AiRequestGate_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `AiConversation` ADD CONSTRAINT `AiConversation_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `AiMessage` ADD CONSTRAINT `AiMessage_conversationId_fkey` FOREIGN KEY (`conversationId`) REFERENCES `AiConversation`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE `AiPendingAction` ADD CONSTRAINT `AiPendingAction_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT;
