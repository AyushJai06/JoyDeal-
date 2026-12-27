const asyncHandler = require('../utils/asyncHandler');
const prisma = require('../config/prisma');
const cartService = require('../services/cartService');
const {
  CUSTOMIZATION_UPLOAD_FOLDER,
  uploadProductImageBuffer,
  isCustomizationPublicId,
  deleteCustomizationCloudinaryAssets,
} = require('../services/uploadService');

const getCart = asyncHandler(async (req, res) => {
  const cart = await cartService.getCart(req.user.id, {
    paymentMethod: req.query?.paymentMethod,
  });
  res.status(200).json({ success: true, data: cart });
});

const uploadCustomizationImage = asyncHandler(async (req, res) => {
  const asset = await uploadProductImageBuffer(req.file, {
    folder: CUSTOMIZATION_UPLOAD_FOLDER,
  });
  res.status(201).json({
    success: true,
    message: 'Customization image uploaded.',
    data: asset,
  });
});

const cleanupCustomizationImage = asyncHandler(async (req, res) => {
  const publicId = typeof req.body?.publicId === 'string' ? req.body.publicId.trim() : '';
  if (!isCustomizationPublicId(publicId)) {
    return res.status(200).json({ success: true, data: { deleted: 0 } });
  }
  const orphaned = await cartService.collectOrphanedCustomizationAssets(prisma, [publicId]);
  if (orphaned.length === 0) {
    return res.status(200).json({ success: true, data: { deleted: 0, preserved: true } });
  }
  const result = await deleteCustomizationCloudinaryAssets(orphaned);
  return res.status(200).json({ success: true, data: result });
});

const addItem = asyncHandler(async (req, res) => {
  const cart = await cartService.addCartItem(req.user.id, req.body);
  res.status(201).json({ success: true, message: 'Item added to cart.', data: cart });
});

const updateItem = asyncHandler(async (req, res) => {
  const cart = await cartService.updateCartItem(req.user.id, req.params.itemId, req.body);
  res.status(200).json({ success: true, message: 'Cart updated.', data: cart });
});

const removeItem = asyncHandler(async (req, res) => {
  const result = await cartService.removeCartItem(req.user.id, req.params.itemId);
  res.status(200).json({
    success: true,
    message: 'Item removed from cart.',
    data: result.cart,
    cloudinaryCleanup: result.cloudinaryCleanup,
  });
});

const clearCart = asyncHandler(async (req, res) => {
  const result = await cartService.clearCart(req.user.id);
  res.status(200).json({
    success: true,
    message: 'Cart cleared.',
    data: result.cart,
    cloudinaryCleanup: result.cloudinaryCleanup,
  });
});

module.exports = {
  getCart,
  uploadCustomizationImage,
  cleanupCustomizationImage,
  addItem,
  updateItem,
  removeItem,
  clearCart,
};
