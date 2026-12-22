const prisma = require('../config/prisma');
const ApiError = require('../utils/ApiError');

async function listUserAddresses(userId) {
  return prisma.address.findMany({
    where: { userId, isArchived: false },
    orderBy: [{ isDefault: 'desc' }, { id: 'asc' }],
  });
}

async function createUserAddress(userId, data) {
  const payload = {
    userId,
    fullName: String(data.fullName).trim(),
    phone: String(data.phone).trim(),
    addressLine: String(data.addressLine).trim(),
    city: String(data.city).trim(),
    state: String(data.state).trim(),
    postalCode: String(data.postalCode).trim(),
    country: String(data.country || 'India').trim() || 'India',
  };

  return prisma.$transaction(async (tx) => {
    const activeCount = await tx.address.count({ where: { userId, isArchived: false } });
    const makeDefault = Boolean(data.isDefault) || activeCount === 0;

    if (makeDefault) {
      await tx.address.updateMany({
        where: { userId, isArchived: false, isDefault: true },
        data: { isDefault: false },
      });
    }

    return tx.address.create({
      data: { ...payload, isDefault: makeDefault, isArchived: false },
    });
  });
}

async function updateUserAddress(userId, addressId, data) {
  const existing = await prisma.address.findFirst({
    where: { id: addressId, userId, isArchived: false },
  });
  if (!existing) {
    throw new ApiError(404, 'Delivery address not found.');
  }

  return prisma.$transaction(async (tx) => {
    const nextDefault =
      data.isDefault !== undefined ? Boolean(data.isDefault) : existing.isDefault;

    if (nextDefault) {
      await tx.address.updateMany({
        where: { userId, isArchived: false, isDefault: true, id: { not: addressId } },
        data: { isDefault: false },
      });
    }

    return tx.address.update({
      where: { id: addressId },
      data: {
        fullName: String(data.fullName).trim(),
        phone: String(data.phone).trim(),
        addressLine: String(data.addressLine).trim(),
        city: String(data.city).trim(),
        state: String(data.state).trim(),
        postalCode: String(data.postalCode).trim(),
        country: String(data.country || existing.country || 'India').trim() || 'India',
        isDefault: nextDefault,
      },
    });
  });
}

async function deleteOrArchiveUserAddress(userId, addressId) {
  return prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT id FROM "Address" WHERE "id" = ${addressId} AND "userId" = ${userId} FOR UPDATE`;

    const existing = await tx.address.findFirst({
      where: { id: addressId, userId, isArchived: false },
    });
    if (!existing) {
      throw new ApiError(404, 'Delivery address not found.');
    }

    const linkedOrderCount = await tx.order.count({ where: { addressId } });
    let archived = false;
    if (linkedOrderCount > 0) {
      await tx.address.update({
        where: { id: addressId },
        data: { isArchived: true, isDefault: false },
      });
      archived = true;
    } else {
      await tx.address.delete({ where: { id: addressId } });
    }

    if (existing.isDefault) {
      const replacement = await tx.address.findFirst({
        where: { userId, isArchived: false },
        orderBy: { id: 'asc' },
      });
      if (replacement) {
        await tx.address.update({
          where: { id: replacement.id },
          data: { isDefault: true },
        });
      }
    }

    return {
      id: addressId,
      archived,
      deleted: !archived,
      message: archived
        ? 'Address archived because it is referenced by existing orders.'
        : 'Address deleted.',
    };
  });
}

module.exports = {
  listUserAddresses,
  createUserAddress,
  updateUserAddress,
  deleteOrArchiveUserAddress,
};
