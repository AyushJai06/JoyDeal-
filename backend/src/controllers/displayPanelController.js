const asyncHandler = require('../utils/asyncHandler');
const displayPanelService = require('../services/displayPanelService');
const { applyPublicEdgeCacheHeaders } = require('../utils/cacheHeaders');
const { uploadProductImageBuffer } = require('../services/uploadService');
const { DISPLAY_PANEL_UPLOAD_FOLDER } = require('../config/displayPanel');

const getPublicSlides = asyncHandler(async (req, res) => {
  const slides = await displayPanelService.getPublicSlides();
  res.status(200);
  applyPublicEdgeCacheHeaders(req, res);
  res.json({ success: true, data: slides });
});

const getAdminSlides = asyncHandler(async (_req, res) => {
  const slides = await displayPanelService.getAdminSlides();
  res.status(200).json({ success: true, data: slides });
});

const createSlide = asyncHandler(async (req, res) => {
  const slide = await displayPanelService.createSlide(req.body);
  res.status(201).json({ success: true, message: 'Display slide created.', data: slide });
});

const updateSlide = asyncHandler(async (req, res) => {
  const result = await displayPanelService.updateSlide(req.params.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Display slide updated.',
    data: result.slide,
    cloudinaryCleanup: result.cloudinaryCleanup,
  });
});

const setSlideActive = asyncHandler(async (req, res) => {
  const slide = await displayPanelService.setSlideActive(req.params.id, req.body.isActive);
  res.status(200).json({ success: true, message: 'Display slide status updated.', data: slide });
});

const reorderSlides = asyncHandler(async (req, res) => {
  const slides = await displayPanelService.reorderSlides(req.body.slideIds);
  res.status(200).json({ success: true, message: 'Display slide order updated.', data: slides });
});

const deleteSlide = asyncHandler(async (req, res) => {
  const result = await displayPanelService.deleteSlide(req.params.id);
  res.status(200).json({
    success: true,
    message: 'Display slide deleted.',
    data: { deleted: result.deleted },
    cloudinaryCleanup: result.cloudinaryCleanup,
  });
});

const uploadDisplayPanelImage = asyncHandler(async (req, res) => {
  const asset = await uploadProductImageBuffer(req.file, {
    folder: DISPLAY_PANEL_UPLOAD_FOLDER,
  });
  res.status(201).json({
    success: true,
    message: 'Display panel image uploaded to Cloudinary.',
    data: asset,
  });
});

const cleanupDisplayPanelUploads = asyncHandler(async (req, res) => {
  const publicIds = Array.isArray(req.body?.publicIds) ? req.body.publicIds.slice(0, 20) : [];
  const result = await displayPanelService.cleanupOwnedAssets(publicIds);
  res.status(200).json({
    success: true,
    message: 'Unused display panel uploads cleaned up.',
    data: result,
  });
});

module.exports = {
  getPublicSlides,
  getAdminSlides,
  createSlide,
  updateSlide,
  setSlideActive,
  reorderSlides,
  deleteSlide,
  uploadDisplayPanelImage,
  cleanupDisplayPanelUploads,
};
