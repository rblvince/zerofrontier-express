-- CreateTable
CREATE TABLE `Category` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `name` VARCHAR(191) NOT NULL,

    UNIQUE INDEX `Category_name_key`(`name`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Volunteer` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `nickname` VARCHAR(191) NOT NULL,
    `nicknameKey` VARCHAR(191) NOT NULL,
    `keyHash` VARCHAR(191) NULL,
    `passwordHash` VARCHAR(191) NULL,
    `trustLevel` INTEGER NOT NULL DEFAULT 0,
    `isCurator` BOOLEAN NOT NULL DEFAULT false,
    `githubId` VARCHAR(191) NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Volunteer_nicknameKey_key`(`nicknameKey`),
    UNIQUE INDEX `Volunteer_githubId_key`(`githubId`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Project` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `title` VARCHAR(191) NOT NULL,
    `pitch` VARCHAR(160) NOT NULL,
    `description` TEXT NOT NULL,
    `language` VARCHAR(5) NOT NULL DEFAULT 'en',
    `license` ENUM('MIT', 'APACHE_2', 'CC_BY_4', 'CC_BY_SA_4') NOT NULL,
    `homeUrl` VARCHAR(191) NOT NULL,
    `communityUrl` VARCHAR(191) NULL,
    `demoUrl` VARCHAR(191) NULL,
    `demoVerified` BOOLEAN NOT NULL DEFAULT false,
    `handlesPersonalData` BOOLEAN NOT NULL DEFAULT false,
    `dataPolicy` TEXT NULL,
    `isPublished` BOOLEAN NOT NULL DEFAULT false,
    `isPinned` BOOLEAN NOT NULL DEFAULT false,
    `isFlagged` BOOLEAN NOT NULL DEFAULT false,
    `captainId` INTEGER NOT NULL,
    `categoryId` INTEGER NOT NULL,
    `createdAt` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    UNIQUE INDEX `Project_title_key`(`title`),
    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- CreateTable
CREATE TABLE `Mission` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `title` VARCHAR(191) NOT NULL,
    `brief` TEXT NOT NULL,
    `role` VARCHAR(191) NOT NULL,
    `size` ENUM('S', 'M', 'L') NOT NULL,
    `status` ENUM('DRAFT', 'OPEN', 'TAKEN', 'IN_REVIEW', 'DONE') NOT NULL DEFAULT 'DRAFT',
    `volunteerId` INTEGER NULL,
    `takenAt` DATETIME(3) NULL,
    `dueAt` DATETIME(3) NULL,
    `licenseAcceptedAt` DATETIME(3) NULL,
    `deliveryUrl` VARCHAR(191) NULL,
    `toolsUsed` VARCHAR(200) NULL,
    `deliveredAt` DATETIME(3) NULL,
    `submittedAt` DATETIME(3) NULL,
    `reviewNote` VARCHAR(280) NULL,
    `reviewedAt` DATETIME(3) NULL,
    `reviewedById` INTEGER NULL,
    `projectId` INTEGER NOT NULL,

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;

-- AddForeignKey
ALTER TABLE `Project` ADD CONSTRAINT `Project_captainId_fkey` FOREIGN KEY (`captainId`) REFERENCES `Volunteer`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Project` ADD CONSTRAINT `Project_categoryId_fkey` FOREIGN KEY (`categoryId`) REFERENCES `Category`(`id`) ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Mission` ADD CONSTRAINT `Mission_volunteerId_fkey` FOREIGN KEY (`volunteerId`) REFERENCES `Volunteer`(`id`) ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE `Mission` ADD CONSTRAINT `Mission_projectId_fkey` FOREIGN KEY (`projectId`) REFERENCES `Project`(`id`) ON DELETE CASCADE ON UPDATE CASCADE;
