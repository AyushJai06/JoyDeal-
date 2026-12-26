const asyncHandler = require('../utils/asyncHandler');
const addressService = require('../services/addressService');
const userService = require('../services/userService');

const getProfile = asyncHandler(async (req, res) => {
  const user = await userService.getUserProfile(req.user.id);
  res.status(200).json({ success: true, data: { user } });
});

const updateProfile = asyncHandler(async (req, res) => {
  const user = await userService.updateUserProfile(req.user.id, req.body);
  res.status(200).json({
    success: true,
    message: 'Profile updated successfully.',
    data: { user },
  });
});

const listAddresses = asyncHandler(async (req, res) => {
  const addresses = await addressService.listUserAddresses(req.user.id);
  res.status(200).json({ success: true, data: addresses });
});

const createAddress = asyncHandler(async (req, res) => {
  const address = await addressService.createUserAddress(req.user.id, req.body);
  res.status(201).json({ success: true, message: 'Delivery address saved.', data: address });
});

const updateAddress = asyncHandler(async (req, res) => {
  const address = await addressService.updateUserAddress(req.user.id, req.params.id, req.body);
  res.status(200).json({ success: true, message: 'Delivery address updated.', data: address });
});

const deleteAddress = asyncHandler(async (req, res) => {
  const result = await addressService.deleteOrArchiveUserAddress(req.user.id, req.params.id);
  res.status(200).json({ success: true, message: result.message, data: result });
});

module.exports = {
  getProfile,
  updateProfile,
  listAddresses,
  createAddress,
  updateAddress,
  deleteAddress,
};
