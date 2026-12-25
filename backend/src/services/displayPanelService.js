const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');
const {
  assertCloudinaryAssetExists,
  deleteDisplayPanelCloudinaryAssets,
} = require('./uploadService');
const {
  lockCloudinaryAssetReferences,
  withCloudinaryAssetReferenceLock,
} = require('./cloudinaryAssetReferences');
const { isDisplayPanelPublicId } = require('../config/displayPanel');

const PUBLIC_SLIDE_SELECT = {
  id: true,
  imageUrl: true,
  title: true,
  description: true,
  buttonText: true,
  buttonUrl: true,
  isActive: true,
  displayOrder: true,
  altText: true,
  createdAt: true,
  updatedAt: true,
};

function normalizeSlideData(data) {
  const payload = {
    imageUrl: String(data.imageUrl).trim(),
    publicId: String(data.publicId).trim(),
  };

  for (const field of ['title', 'description', 'buttonText', 'buttonUrl', 'altText']) {
    if (data[field] !== undefined) {
      const value = typeof data[field] === 'string' ? data[field].trim() : '';
      payload[field] = value || null;
    }
  }
  if (data.isActive !== undefined) payload.isActive = Boolean(data.isActive);
  if (data.displayOrder !== undefined) payload.displayOrder = Number(data.displayOrder);
  return payload;
}

function createDisplayPanelService({
  db = prisma,
  assertAssetExists = assertCloudinaryAssetExists,
  destroyAsset,
} = {}) {
  async function cleanupOwnedAssets(publicIds = []) {
    const safeIds = Array.from(
      new Set((Array.isArray(publicIds) ? publicIds : []).filter(isDisplayPanelPublicId))
    );
    if (safeIds.length === 0) return { requested: 0, deleted: 0, failed: 0, preserved: 0 };
    return deleteDisplayPanelCloudinaryAssets(safeIds, { db, destroyAsset });
  }

  async function getPublicSlides() {
    return db.displaySlide.findMany({
      where: { isActive: true },
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
      select: PUBLIC_SLIDE_SELECT,
    });
  }

  async function getAdminSlides() {
    return db.displaySlide.findMany({
      orderBy: [{ displayOrder: 'asc' }, { createdAt: 'asc' }],
    });
  }

  async function createSlide(data) {
    return withCloudinaryAssetReferenceLock(db, [data.publicId], async (tx) => {
      await assertAssetExists(data.publicId);
      let displayOrder = data.displayOrder;
      if (displayOrder === undefined) {
        const lastSlide = await tx.displaySlide.findFirst({
          orderBy: { displayOrder: 'desc' },
          select: { displayOrder: true },
        });
        displayOrder = (lastSlide?.displayOrder ?? -1) + 1;
      }
      return tx.displaySlide.create({
        data: { ...normalizeSlideData(data), displayOrder },
      });
    });
  }

  async function updateSlide(id, data) {
    const { existing, slide } = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "DisplaySlide" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.displaySlide.findUnique({ where: { id } });
      if (!current) throw new ApiError(404, 'Display panel slide not found.');
      await lockCloudinaryAssetReferences(tx, [current.publicId, data.publicId]);
      if (current.publicId !== data.publicId) await assertAssetExists(data.publicId);

      const updated = await tx.displaySlide.update({
        where: { id },
        data: normalizeSlideData(data),
      });
      return { existing: current, slide: updated };
    }, { maxWait: 10000, timeout: 25000 });
    const cloudinaryCleanup =
      existing.publicId && existing.publicId !== slide.publicId
        ? await cleanupOwnedAssets([existing.publicId])
        : { requested: 0, deleted: 0, failed: 0, preserved: 0 };
    return { slide, cloudinaryCleanup };
  }

  async function setSlideActive(id, isActive) {
    try {
      return await db.displaySlide.update({ where: { id }, data: { isActive } });
    } catch (error) {
      if (error?.code === 'P2025') throw new ApiError(404, 'Display panel slide not found.');
      throw error;
    }
  }

  async function reorderSlides(slideIds) {
    const existing = await db.displaySlide.findMany({ select: { id: true } });
    const currentIds = new Set(existing.map((slide) => slide.id));
    if (
      slideIds.length !== currentIds.size ||
      slideIds.some((id) => !currentIds.has(id))
    ) {
      throw new ApiError(400, 'slideIds must include every existing slide exactly once.');
    }

    await db.$transaction(
      slideIds.map((id, displayOrder) =>
        db.displaySlide.update({ where: { id }, data: { displayOrder } })
      )
    );
    return getAdminSlides();
  }

  async function deleteSlide(id) {
    const existing = await db.$transaction(async (tx) => {
      await tx.$queryRaw`SELECT "id" FROM "DisplaySlide" WHERE "id" = ${id} FOR UPDATE`;
      const current = await tx.displaySlide.findUnique({ where: { id } });
      if (!current) throw new ApiError(404, 'Display panel slide not found.');
      await lockCloudinaryAssetReferences(tx, [current.publicId]);
      await tx.displaySlide.delete({ where: { id } });
      return current;
    });
    const cloudinaryCleanup = await cleanupOwnedAssets([existing.publicId]);
    return { deleted: true, cloudinaryCleanup };
  }

  return {
    cleanupOwnedAssets,
    getPublicSlides,
    getAdminSlides,
    createSlide,
    updateSlide,
    setSlideActive,
    reorderSlides,
    deleteSlide,
  };
}

module.exports = { ...createDisplayPanelService(), createDisplayPanelService, normalizeSlideData };
