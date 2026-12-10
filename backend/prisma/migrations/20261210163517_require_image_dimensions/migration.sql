/*
  Warnings:

  - Made the column `width` on table `product_image` required. This step will fail if there are existing NULL values in that column.
  - Made the column `height` on table `product_image` required. This step will fail if there are existing NULL values in that column.

*/
-- AlterTable
ALTER TABLE "product_image" ALTER COLUMN "width" SET NOT NULL,
ALTER COLUMN "height" SET NOT NULL;
