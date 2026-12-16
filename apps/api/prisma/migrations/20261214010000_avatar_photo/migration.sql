CREATE TABLE `AvatarPhoto` (
    `id` CHAR(36) NOT NULL,
    `userId` CHAR(36) NOT NULL,
    `image` MEDIUMBLOB NOT NULL,
    UNIQUE INDEX `AvatarPhoto_userId_key`(`userId`),
    PRIMARY KEY (`id`),
    CONSTRAINT `AvatarPhoto_userId_fkey` FOREIGN KEY (`userId`) REFERENCES `User`(`id`) ON DELETE CASCADE ON UPDATE RESTRICT
) ENGINE=InnoDB DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
