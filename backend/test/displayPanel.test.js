const test = require('node:test');
const assert = require('node:assert/strict');
const { authorizeAdmin } = require('../src/middleware/authMiddleware');
const { DISPLAY_PANEL_UPLOAD_FOLDER } = require('../src/config/displayPanel');
const {
  validateSlidePayload,
  validateDisplayPanelOrder,
  isSafeButtonDestination,
} = require('../src/validators/displayPanelValidator');
const { createDisplayPanelService } = require('../src/services/displayPanelService');
const { validateUploadedImage } = require('../src/middleware/uploadMiddleware');

function asset(name) {
  return {
    imageUrl: `https://res.cloudinary.com/joydeal/image/upload/v1/${DISPLAY_PANEL_UPLOAD_FOLDER}/${name}.jpg`,
    publicId: `${DISPLAY_PANEL_UPLOAD_FOLDER}/${name}`,
  };
}

function createMemoryDb() {
  const records = new Map();
  const productImages = [];
  const customizations = [];
  const orderSnapshots = [];
  let nextId = 1;

  function sortRecords(items, orderBy) {
    const clauses = Array.isArray(orderBy) ? orderBy : orderBy ? [orderBy] : [];
    return items.sort((left, right) => {
      for (const clause of clauses) {
        const [field, direction] = Object.entries(clause)[0];
        const a = left[field];
        const b = right[field];
        if (a === b) continue;
        const result = a < b ? -1 : 1;
        return direction === 'desc' ? -result : result;
      }
      return 0;
    });
  }

  const displaySlide = {
    async count({ where }) {
      return [...records.values()].filter((slide) => slide.publicId === where.publicId).length;
    },
    async findMany(options = {}) {
      let items = [...records.values()];
      if (options.where?.isActive !== undefined) {
        items = items.filter((slide) => slide.isActive === options.where.isActive);
      }
      items = sortRecords(items, options.orderBy);
      if (options.take !== undefined) items = items.slice(0, options.take);
      if (!options.select) return items.map((slide) => ({ ...slide }));
      return items.map((slide) =>
        Object.fromEntries(Object.entries(options.select).filter(([, selected]) => selected).map(([key]) => [key, slide[key]]))
      );
    },
    async findFirst(options = {}) {
      return (await this.findMany({ ...options, take: 1 }))[0] || null;
    },
    async findUnique({ where }) {
      const slide = records.get(where.id);
      return slide ? { ...slide } : null;
    },
    async create({ data }) {
      const slide = {
        ...data,
        id: `slide-${nextId++}`,
        isActive: data.isActive ?? true,
        createdAt: new Date(),
        updatedAt: new Date(),
      };
      records.set(slide.id, slide);
      return { ...slide };
    },
    async update({ where, data }) {
      const current = records.get(where.id);
      if (!current) throw Object.assign(new Error('missing'), { code: 'P2025' });
      const slide = { ...current, ...data, updatedAt: new Date() };
      records.set(where.id, slide);
      return { ...slide };
    },
    async delete({ where }) {
      const current = records.get(where.id);
      if (!current) throw Object.assign(new Error('missing'), { code: 'P2025' });
      records.delete(where.id);
      return { ...current };
    },
  };

  return {
    displaySlide,
    productImage: {
      async count({ where }) {
        return productImages.filter((image) => image.publicId === where.publicId).length;
      },
    },
    customization: {
      async count({ where }) {
        return customizations.filter((item) => item.publicId === where.publicId).length;
      },
    },
    orderItem: {
      async count({ where }) {
        if (where.customizationSnapshot) {
          const publicId = where.customizationSnapshot.equals;
          return orderSnapshots.filter((item) => item.publicId === publicId).length;
        }
        const fragment = where.imageUrl.contains;
        return orderSnapshots.filter((item) => item.imageUrl?.includes(fragment)).length;
      },
    },
    references: { productImages, customizations, orderSnapshots },
    async $queryRaw() {
      return [];
    },
    async $executeRaw() {
      return 0;
    },
    async $transaction(operation) {
      return typeof operation === 'function' ? operation(this) : Promise.all(operation);
    },
  };
}

test('image-only slides validate and unsafe CTA destinations are rejected', () => {
  const image = asset('image-only');
  assert.deepEqual(validateSlidePayload(image), []);
  assert.equal(isSafeButtonDestination('/shop'), true);
  assert.equal(isSafeButtonDestination('https://joydeal.store/shop'), true);
  assert.equal(isSafeButtonDestination('//example.com'), false);
  assert.equal(isSafeButtonDestination('javascript:alert(1)'), false);

  assert.ok(
    validateSlidePayload({
      ...image,
      buttonText: 'Shop now',
      buttonUrl: 'javascript:alert(1)',
    }).some((error) => error.field === 'buttonUrl')
  );
  assert.ok(
    validateSlidePayload({
      imageUrl: image.imageUrl,
      publicId: 'joydeal/products/catalog/product-image',
    }).some((error) => error.field === 'publicId')
  );
});

test('slide order validation rejects duplicate ids', () => {
  assert.deepEqual(validateDisplayPanelOrder({ slideIds: ['slide-1', 'slide-2'] }), []);
  assert.ok(validateDisplayPanelOrder({ slideIds: ['slide-1', 'slide-1'] }).length > 0);
});

test('display panel upload accepts supported image bytes and rejects mismatched content', () => {
  const validRequest = {
    file: {
      buffer: Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0, 16, 74, 70, 73, 70, 0, 1]),
      size: 12,
      mimetype: 'image/jpeg',
    },
  };
  let validError = null;
  validateUploadedImage(validRequest, {}, (error) => { validError = error || null; });
  assert.equal(validError, null);
  assert.equal(validRequest.validatedImageFormat, 'jpeg');

  let invalidError = null;
  validateUploadedImage(
    { file: { buffer: Buffer.alloc(12), size: 12, mimetype: 'image/jpeg' } },
    {},
    (error) => { invalidError = error; }
  );
  assert.equal(invalidError.statusCode, 400);
});

test('public reads filter inactive slides and never include Cloudinary public ids', async () => {
  const db = createMemoryDb();
  const service = createDisplayPanelService({ db, assertAssetExists: async () => {} });
  const active = await service.createSlide(asset('active'));
  await service.createSlide({ ...asset('inactive'), isActive: false });

  const publicSlides = await service.getPublicSlides();
  assert.deepEqual(publicSlides.map((slide) => slide.id), [active.id]);
  assert.equal(Object.hasOwn(publicSlides[0], 'publicId'), false);
});

test('admin slide create, edit, activate, reorder, replace, and delete use safe Cloudinary cleanup', async () => {
  const db = createMemoryDb();
  const removedAssets = [];
  const service = createDisplayPanelService({
    db,
    assertAssetExists: async () => {},
    destroyAsset: async (id) => {
      removedAssets.push(id);
      return { result: 'ok' };
    },
  });

  const first = await service.createSlide(asset('first'));
  const second = await service.createSlide({ ...asset('second'), title: 'Second', isActive: false });
  assert.equal(first.displayOrder, 0);
  assert.equal(second.displayOrder, 1);
  await assert.rejects(service.reorderSlides([first.id]), (error) => error.statusCode === 400);

  const activated = await service.setSlideActive(second.id, true);
  assert.equal(activated.isActive, true);

  const reordered = await service.reorderSlides([second.id, first.id]);
  assert.deepEqual(reordered.map((slide) => slide.id), [second.id, first.id]);
  assert.equal(reordered[0].displayOrder, 0);

  const replacement = asset('replacement');
  const updated = await service.updateSlide(second.id, { ...replacement, title: 'Updated' });
  assert.equal(updated.slide.title, 'Updated');
  assert.deepEqual(updated.cloudinaryCleanup, { requested: 1, deleted: 1, failed: 0, preserved: 0 });
  assert.deepEqual(removedAssets, [asset('second').publicId]);

  const deleted = await service.deleteSlide(first.id);
  assert.equal(deleted.deleted, true);
  assert.deepEqual(removedAssets, [asset('second').publicId, asset('first').publicId]);
});

test('replacing one of two slides sharing an image preserves the shared old image', async () => {
  const db = createMemoryDb();
  const removedAssets = [];
  const service = createDisplayPanelService({
    db,
    assertAssetExists: async () => {},
    destroyAsset: async (id) => {
      removedAssets.push(id);
      return { result: 'ok' };
    },
  });
  const shared = asset('shared');
  const first = await service.createSlide(shared);
  await service.createSlide(shared);

  const result = await service.updateSlide(first.id, asset('replacement'));
  assert.equal(result.cloudinaryCleanup.preserved, 1);
  assert.equal(result.cloudinaryCleanup.deleted, 0);
  assert.deepEqual(removedAssets, []);
});

test('deleting a shared slide keeps the image until the last reference is deleted', async () => {
  const db = createMemoryDb();
  const removedAssets = [];
  const service = createDisplayPanelService({
    db,
    assertAssetExists: async () => {},
    destroyAsset: async (id) => {
      removedAssets.push(id);
      return { result: 'ok' };
    },
  });
  const shared = asset('shared-delete');
  const first = await service.createSlide(shared);
  const second = await service.createSlide(shared);

  const firstDelete = await service.deleteSlide(first.id);
  assert.equal(firstDelete.cloudinaryCleanup.preserved, 1);
  assert.deepEqual(removedAssets, []);

  const lastDelete = await service.deleteSlide(second.id);
  assert.equal(lastDelete.cloudinaryCleanup.deleted, 1);
  assert.deepEqual(removedAssets, [shared.publicId]);
});

test('deleting a slide preserves an image referenced by a ProductImage row', async () => {
  const db = createMemoryDb();
  const removedAssets = [];
  const service = createDisplayPanelService({
    db,
    assertAssetExists: async () => {},
    destroyAsset: async (id) => {
      removedAssets.push(id);
      return { result: 'ok' };
    },
  });
  const shared = asset('shared-with-product');
  const slide = await service.createSlide(shared);
  db.references.productImages.push({ publicId: shared.publicId });

  const result = await service.deleteSlide(slide.id);
  assert.equal(result.cloudinaryCleanup.preserved, 1);
  assert.deepEqual(removedAssets, []);
});

test('admin authorization denies guests and non-admin users', () => {
  let error;
  authorizeAdmin({}, {}, (nextError) => { error = nextError; });
  assert.equal(error.statusCode, 401);

  error = null;
  authorizeAdmin({ user: { role: 'CUSTOMER' } }, {}, (nextError) => { error = nextError; });
  assert.equal(error.statusCode, 403);

  let passed = false;
  authorizeAdmin({ user: { role: 'ADMIN' } }, {}, (nextError) => { passed = !nextError; });
  assert.equal(passed, true);
});
