const test = require('node:test');
const assert = require('node:assert/strict');
const {
  resolveCloudinaryFolders,
  createCloudinaryScope,
  deleteProductCloudinaryAssets,
  deleteCustomizationCloudinaryAssets,
  deleteDisplayPanelCloudinaryAssets,
} = require('../src/services/uploadService');
const { DISPLAY_PANEL_UPLOAD_FOLDER } = require('../src/config/displayPanel');

function createReferenceDb() {
  const references = {
    productImages: [],
    slides: [],
    customizations: [],
    orderSnapshots: [],
    categories: [],
  };
  const db = {
    references,
    category: {
      async count({ where }) {
        const fragment = where?.image?.contains;
        return references.categories.filter((item) => item.image?.includes(fragment)).length;
      },
    },
    productImage: {
      async count({ where }) {
        return references.productImages.filter((item) => item.publicId === where.publicId).length;
      },
    },
    displaySlide: {
      async count({ where }) {
        return references.slides.filter((item) => item.publicId === where.publicId).length;
      },
    },
    customization: {
      async count({ where }) {
        return references.customizations.filter((item) => item.publicId === where.publicId).length;
      },
    },
    orderItem: {
      async count({ where }) {
        if (where.customizationSnapshot) {
          const publicId = where.customizationSnapshot.equals;
          return references.orderSnapshots.filter((item) => item.publicId === publicId).length;
        }
        const fragment = where.imageUrl.contains;
        return references.orderSnapshots.filter((item) => item.imageUrl?.includes(fragment)).length;
      },
    },
    async $queryRaw() {
      return [];
    },
    async $executeRaw() {
      return 0;
    },
    async $transaction(callback) {
      return callback(this);
    },
  };
  return db;
}

test('product cleanup cannot delete Display Panel assets', async () => {
  const db = createReferenceDb();
  const deleted = [];
  const panelId = `${DISPLAY_PANEL_UPLOAD_FOLDER}/hero-image`;
  const productId = 'joydeal/products/catalog-image';

  const result = await deleteProductCloudinaryAssets([panelId, productId], {
    db,
    destroyAsset: async (id) => {
      deleted.push(id);
      return { result: 'ok' };
    },
  });

  assert.deepEqual(deleted, [productId]);
  assert.equal(result.requested, 1);
  assert.equal(result.deleted, 1);
});

test('Display Panel cleanup cannot delete product assets', async () => {
  const db = createReferenceDb();
  const deleted = [];
  const panelId = `${DISPLAY_PANEL_UPLOAD_FOLDER}/hero-image`;
  const productId = 'joydeal/products/catalog-image';

  const result = await deleteDisplayPanelCloudinaryAssets([productId, panelId], {
    db,
    destroyAsset: async (id) => {
      deleted.push(id);
      return { result: 'ok' };
    },
  });

  assert.deepEqual(deleted, [panelId]);
  assert.equal(result.requested, 1);
  assert.equal(result.deleted, 1);
});

test('product cleanup preserves a Cloudinary image still used by another ProductImage', async () => {
  const db = createReferenceDb();
  const deleted = [];
  const productId = 'joydeal/products/shared-catalog-image';
  db.references.productImages.push({ publicId: productId });

  const result = await deleteProductCloudinaryAssets([productId], {
    db,
    destroyAsset: async (id) => {
      deleted.push(id);
      return { result: 'ok' };
    },
  });

  assert.equal(result.preserved, 1);
  assert.deepEqual(deleted, []);
});

test('cleanup reports Cloudinary failures and leaves reference records untouched', async () => {
  const db = createReferenceDb();
  const productId = 'joydeal/products/catalog-image';

  const result = await deleteProductCloudinaryAssets([productId], {
    db,
    destroyAsset: async () => {
      throw new Error('temporary Cloudinary outage');
    },
  });

  assert.equal(result.failed, 1);
  assert.equal(result.preserved, 0);
});

test('customization cleanup preserves order snapshots that retain the publicId', async () => {
  const db = createReferenceDb();
  const deleted = [];
  const publicId = 'joydeal/customizations/order-photo';
  db.references.orderSnapshots.push({ publicId });

  const result = await deleteCustomizationCloudinaryAssets([publicId], {
    db,
    destroyAsset: async (id) => {
      deleted.push(id);
      return { result: 'ok' };
    },
  });

  assert.equal(result.preserved, 1);
  assert.deepEqual(deleted, []);
});

test('product cleanup preserves historical OrderItem image URLs', async () => {
  const db = createReferenceDb();
  const deleted = [];
  const publicId = 'joydeal/products/order-image';
  db.references.orderSnapshots.push({
    imageUrl: `https://res.cloudinary.com/joydeal/image/upload/v1/${publicId}.jpg`,
  });

  const result = await deleteProductCloudinaryAssets([publicId], {
    db,
    destroyAsset: async (id) => {
      deleted.push(id);
      return { result: 'ok' };
    },
  });

  assert.equal(result.preserved, 1);
  assert.deepEqual(deleted, []);
});

test('folder resolution preserves Production joydeal/customizations and isolates Preview to joydeal/preview/customizations', () => {
  const prod = resolveCloudinaryFolders({ cloudinaryFolder: 'joydeal/products', customizationFolder: '' });
  assert.equal(prod.PRODUCT_UPLOAD_FOLDER, 'joydeal/products');
  assert.equal(prod.DISPLAY_PANEL_UPLOAD_FOLDER, 'joydeal/products/display-panel');
  assert.equal(prod.CUSTOMIZATION_UPLOAD_FOLDER, 'joydeal/customizations');

  const preview = resolveCloudinaryFolders({ cloudinaryFolder: 'joydeal/preview', customizationFolder: '' });
  assert.equal(preview.PRODUCT_UPLOAD_FOLDER, 'joydeal/preview');
  assert.equal(preview.DISPLAY_PANEL_UPLOAD_FOLDER, 'joydeal/preview/display-panel');
  assert.equal(preview.CUSTOMIZATION_UPLOAD_FOLDER, 'joydeal/preview/customizations');
});

test('Preview Cloudinary cleanup cannot delete Production assets or cross subfolder boundaries', async () => {
  const db = createReferenceDb();
  const previewScope = createCloudinaryScope({
    cloudinaryFolder: 'joydeal/preview',
    customizationFolder: '',
  });
  const deleted = [];
  const destroyAsset = async (id) => {
    deleted.push(id);
    return { result: 'ok' };
  };

  // Preview customization cleanup must reject Production customizations, products, and traversal IDs
  const custResult = await previewScope.deleteCustomizationCloudinaryAssets(
    [
      'joydeal/customizations/prod-photo',
      'joydeal/products/prod-catalog',
      'joydeal/preview/customizations/../products/escaped',
      'joydeal/preview/customizations/preview-cust-1',
    ],
    { db, destroyAsset }
  );
  assert.equal(custResult.requested, 1);
  assert.equal(custResult.deleted, 1);
  assert.deepEqual(deleted, ['joydeal/preview/customizations/preview-cust-1']);

  deleted.length = 0;

  // Preview product cleanup must reject Production products, Preview display-panel, and Preview customizations
  const prodResult = await previewScope.deleteProductCloudinaryAssets(
    [
      'joydeal/products/prod-catalog',
      'joydeal/preview/display-panel/preview-slide',
      'joydeal/preview/customizations/preview-cust-1',
      'joydeal/preview/preview-product-1',
    ],
    { db, destroyAsset }
  );
  assert.equal(prodResult.requested, 1);
  assert.equal(prodResult.deleted, 1);
  assert.deepEqual(deleted, ['joydeal/preview/preview-product-1']);

  deleted.length = 0;

  // Preview display-panel cleanup must reject Production slides
  const panelResult = await previewScope.deleteDisplayPanelCloudinaryAssets(
    [
      'joydeal/products/display-panel/prod-slide',
      'joydeal/preview/display-panel/preview-slide',
    ],
    { db, destroyAsset }
  );
  assert.equal(panelResult.requested, 1);
  assert.equal(panelResult.deleted, 1);
  assert.deepEqual(deleted, ['joydeal/preview/display-panel/preview-slide']);
});

test('cartValidator enforces environment-scoped customization publicIds via uploadService', () => {
  const prevFolder = process.env.CLOUDINARY_FOLDER;
  const prevCustom = process.env.CLOUDINARY_CUSTOMIZATION_FOLDER;
  const modulesToReset = [
    '../src/config/env',
    '../src/config/displayPanel',
    '../src/services/uploadService',
    '../src/validators/cartValidator',
  ];

  const loadCartValidatorWithFolder = (folder) => {
    process.env.CLOUDINARY_FOLDER = folder;
    delete process.env.CLOUDINARY_CUSTOMIZATION_FOLDER;
    for (const mod of modulesToReset) {
      delete require.cache[require.resolve(mod)];
    }
    return require('../src/validators/cartValidator');
  };

  try {
    const prodValidator = loadCartValidatorWithFolder('joydeal/products');
    assert.equal(
      prodValidator.validateAddCartItem({
        productId: 'p1',
        customization: { frameSize: 'A4', publicId: 'joydeal/customizations/abc' },
      }).length,
      0
    );
    assert.equal(
      prodValidator.validateAddCartItem({
        productId: 'p1',
        customization: { frameSize: 'A4', publicId: 'joydeal/preview/customizations/abc' },
      }).length,
      1
    );

    const previewValidator = loadCartValidatorWithFolder('joydeal/preview');
    assert.equal(
      previewValidator.validateAddCartItem({
        productId: 'p1',
        customization: { frameSize: 'A4', publicId: 'joydeal/preview/customizations/abc' },
      }).length,
      0
    );
    assert.equal(
      previewValidator.validateAddCartItem({
        productId: 'p1',
        customization: { frameSize: 'A4', publicId: 'joydeal/customizations/abc' },
      }).length,
      1
    );
  } finally {
    if (prevFolder === undefined) delete process.env.CLOUDINARY_FOLDER;
    else process.env.CLOUDINARY_FOLDER = prevFolder;
    if (prevCustom === undefined) delete process.env.CLOUDINARY_CUSTOMIZATION_FOLDER;
    else process.env.CLOUDINARY_CUSTOMIZATION_FOLDER = prevCustom;
    for (const mod of modulesToReset) {
      delete require.cache[require.resolve(mod)];
    }
  }
});

test('product cleanup preserves a Cloudinary image referenced as a Category thumbnail', async () => {
  const db = createReferenceDb();
  const catThumbId = 'joydeal/products/english-quote-thumb';
  db.references.categories.push({
    image: `https://res.cloudinary.com/demo/image/upload/v1/${catThumbId}.png`,
  });

  const deleted = [];
  const result = await deleteProductCloudinaryAssets([catThumbId], {
    db,
    destroyAsset: async (id) => {
      deleted.push(id);
      return { result: 'ok' };
    },
  });

  assert.equal(deleted.length, 0);
  assert.equal(result.requested, 1);
  assert.equal(result.preserved, 1);
  assert.equal(result.deleted, 0);
});
