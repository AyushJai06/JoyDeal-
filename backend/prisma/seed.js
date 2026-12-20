require('dotenv').config();
const bcrypt = require('bcrypt');
const { PrismaClient } = require('@prisma/client');

const prisma = new PrismaClient();

const CATEGORIES = [
  {
    name: 'Customized Photo Frames',
    slug: 'customized-photo-frames',
    description:
      'Turn your treasured memories into museum-grade framed prints with custom sizing, orientation, and personalized captions.',
    image:
      'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Motivational Photo Frames',
    slug: 'motivational-photo-frames',
    description:
      'Editorial typography wall frames crafted on 300 GSM matte paper for workspaces, home gyms, and study corners.',
    image:
      'https://images.unsplash.com/photo-1582582494705-f8ce0b0c24f0?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Postcards',
    slug: 'postcards',
    description:
      'Collector-grade 300 GSM matte postcards and curated wall-grid packs ideal for desks, journals, and gifting.',
    image:
      'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Wallpapers',
    slug: 'wallpapers',
    description:
      'Breathable textured non-woven and renter-friendly peel-and-stick wallpapers printed to elevate entire rooms.',
    image:
      'https://images.unsplash.com/photo-1615873968403-89e068629265?auto=format&fit=crop&w=900&q=80',
  },
  {
    name: 'Banners',
    slug: 'banners',
    description:
      'Sharp high-DPI Star Flex, vinyl, and fabric banners built for storefronts, exhibitions, weddings, and events.',
    image:
      'https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=900&q=80',
  },
];

const PRODUCTS = [
  {
    name: 'Heirloom Custom Wooden Frame',
    slug: 'heirloom-custom-wooden-frame',
    categorySlug: 'customized-photo-frames',
    sku: 'JD-CF-001',
    price: 1299.0,
    discountPrice: 799.0,
    stock: 80,
    description:
      'Crafted with solid engineered wood moulding, shatterproof clear acrylic front, and archival 300 GSM matte printing. Built for portrait, landscape, or square photos with optional personalized text.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1513519245088-0e12902e5a38?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
      {
        imageUrl:
          'https://images.unsplash.com/photo-1583847268964-b28dc8f51f92?auto=format&fit=crop&w=1000&q=80',
        isPrimary: false,
      },
    ],
    variants: [
      { name: 'Size', value: 'A4 (8x12 in)', additionalPrice: 0, stock: 30 },
      { name: 'Size', value: 'A3 (12x18 in)', additionalPrice: 350, stock: 30 },
      { name: 'Finish', value: 'Matte Black', additionalPrice: 0, stock: 40 },
      { name: 'Finish', value: 'Natural Oak', additionalPrice: 150, stock: 40 },
    ],
  },
  {
    name: 'Gallery Mat Portrait Frame',
    slug: 'gallery-mat-portrait-frame',
    categorySlug: 'customized-photo-frames',
    sku: 'JD-CF-002',
    price: 1599.0,
    discountPrice: 999.0,
    stock: 60,
    description:
      'Classic acid-free white bevel mat border elevates family portraits, wedding vows, and travel photography to exhibition quality.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1579783902614-a3fb3927b6a5?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
    ],
    variants: [
      { name: 'Size', value: '12x16 in', additionalPrice: 0, stock: 30 },
      { name: 'Size', value: '16x24 in', additionalPrice: 500, stock: 30 },
    ],
  },
  {
    name: 'Discipline Over Motivation Frame',
    slug: 'discipline-over-motivation-frame',
    categorySlug: 'motivational-photo-frames',
    sku: 'JD-MF-001',
    price: 999.0,
    discountPrice: 499.0,
    stock: 120,
    description:
      'Stark monochrome editorial typography printed on zero-glare 300 GSM matte art paper and mounted inside a ready-to-hang gallery frame.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1582582494705-f8ce0b0c24f0?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
      {
        imageUrl:
          'https://images.unsplash.com/photo-1497366216548-37526070297c?auto=format&fit=crop&w=1000&q=80',
        isPrimary: false,
      },
    ],
    variants: [
      { name: 'Size', value: 'A4 (8x12 in)', additionalPrice: 0, stock: 60 },
      { name: 'Size', value: 'A3 (12x18 in)', additionalPrice: 300, stock: 60 },
    ],
  },
  {
    name: 'Focus & Consistency Framed Print',
    slug: 'focus-consistency-framed-print',
    categorySlug: 'motivational-photo-frames',
    sku: 'JD-MF-002',
    price: 1099.0,
    discountPrice: 549.0,
    stock: 90,
    description:
      'Warm stone-ivory background with refined serif lettering — designed to bring calm ambition to studios, offices, and reading nooks.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1545239351-1141bd82e8a6?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
    ],
    variants: [
      { name: 'Finish', value: 'Matte Black', additionalPrice: 0, stock: 45 },
      { name: 'Finish', value: 'Espresso Walnut', additionalPrice: 150, stock: 45 },
    ],
  },
  {
    name: 'Relentless Mindset Gym Frame',
    slug: 'relentless-mindset-gym-frame',
    categorySlug: 'motivational-photo-frames',
    sku: 'JD-MF-003',
    price: 1199.0,
    discountPrice: 649.0,
    stock: 75,
    description:
      'High-contrast black-and-brass statement frame with moisture-sealed MDF backing engineered for home gyms and fitness studios.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
    ],
    variants: [
      { name: 'Size', value: 'A3 (12x18 in)', additionalPrice: 0, stock: 45 },
      { name: 'Size', value: '16x24 in', additionalPrice: 450, stock: 30 },
    ],
  },
  {
    name: 'Minimalist Focus Postcard Set (12)',
    slug: 'minimalist-focus-postcard-set-12',
    categorySlug: 'postcards',
    sku: 'JD-PC-001',
    price: 599.0,
    discountPrice: 299.0,
    stock: 150,
    description:
      'Curated deck of 12 thick 300 GSM velvet-matte A6 postcards featuring original typography and calm architectural motifs.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
      {
        imageUrl:
          'https://images.unsplash.com/photo-1455390582262-044cdead277a?auto=format&fit=crop&w=1000&q=80',
        isPrimary: false,
      },
    ],
    variants: [
      { name: 'Pack', value: '12 Cards', additionalPrice: 0, stock: 90 },
      { name: 'Pack', value: '24 Cards + Clips', additionalPrice: 200, stock: 60 },
    ],
  },
  {
    name: 'Coastal Horizon Postcard Kit (18)',
    slug: 'coastal-horizon-postcard-kit-18',
    categorySlug: 'postcards',
    sku: 'JD-PC-002',
    price: 699.0,
    discountPrice: 349.0,
    stock: 100,
    description:
      'Eighteen sunlit coastal and travel aesthetic cards printed on archival silk-matte card stock with wall-safe mounting dots included.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
    ],
    variants: [{ name: 'Pack', value: '18 Cards', additionalPrice: 0, stock: 100 }],
  },
  {
    name: 'Warm Limestone Plaster Wallpaper',
    slug: 'warm-limestone-plaster-wallpaper',
    categorySlug: 'wallpapers',
    sku: 'JD-WP-001',
    price: 3999.0,
    discountPrice: 2499.0,
    stock: 40,
    description:
      'Soft Venetian lime-plaster texture printed on PVC-free breathable non-woven matte wallpaper (57 sq.ft standard roll coverage).',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1615873968403-89e068629265?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
      {
        imageUrl:
          'https://images.unsplash.com/photo-1616486338812-3dadae4b4ace?auto=format&fit=crop&w=1000&q=80',
        isPrimary: false,
      },
    ],
    variants: [
      { name: 'Material', value: 'Non-Woven Matte', additionalPrice: 0, stock: 20 },
      { name: 'Material', value: 'Peel & Stick', additionalPrice: 600, stock: 20 },
    ],
  },
  {
    name: 'Botanical Sage Linen Wallpaper Roll',
    slug: 'botanical-sage-linen-wallpaper-roll',
    categorySlug: 'wallpapers',
    sku: 'JD-WP-002',
    price: 4299.0,
    discountPrice: 2799.0,
    stock: 35,
    description:
      'Delicate hand-drawn botanical silhouettes on warm ivory linen texture — tailored for serene bedrooms, cafes, and lounges.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
    ],
    variants: [{ name: 'Roll', value: '57 sq.ft Standard', additionalPrice: 0, stock: 35 }],
  },
  {
    name: 'Event & Storefront Star Flex Banner',
    slug: 'event-storefront-star-flex-banner',
    categorySlug: 'banners',
    sku: 'JD-BN-001',
    price: 1299.0,
    discountPrice: 899.0,
    stock: 200,
    description:
      'Weather-resistant 340 GSM Star Flex banner printed at 1440 DPI with UV-stable inks, heat-welded edges, and brass eyelets for instant hanging.',
    images: [
      {
        imageUrl:
          'https://images.unsplash.com/photo-1557804506-669a67965ba0?auto=format&fit=crop&w=1000&q=80',
        isPrimary: true,
      },
      {
        imageUrl:
          'https://images.unsplash.com/photo-1511578314322-379afb476865?auto=format&fit=crop&w=1000&q=80',
        isPrimary: false,
      },
    ],
    variants: [
      { name: 'Size', value: '6 x 3 ft', additionalPrice: 0, stock: 100 },
      { name: 'Size', value: '8 x 4 ft', additionalPrice: 450, stock: 100 },
    ],
  },
];

async function main() {
  console.log('Seeding Joydeal.store PostgreSQL database...');

  // 1. Seed initial ADMIN account from environment variables (never hardcoded secrets)
  const adminEmail = process.env.ADMIN_EMAIL;
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME || 'Joydeal Admin';
  const adminPhone = process.env.ADMIN_PHONE || null;

  if (adminEmail && adminPassword) {
    const hashedPassword = await bcrypt.hash(adminPassword, 12);
    await prisma.user.upsert({
      where: { email: adminEmail.toLowerCase() },
      update: { role: 'ADMIN' },
      create: {
        name: adminName,
        email: adminEmail.toLowerCase(),
        password: hashedPassword,
        phone: adminPhone,
        role: 'ADMIN',
      },
    });
    console.log(`Admin account ensured for: ${adminEmail}`);
  } else {
    console.warn(
      'Skipping admin seed: set ADMIN_EMAIL and ADMIN_PASSWORD in backend/.env to create the initial ADMIN user securely.'
    );
  }

  // 2. Seed the 5 core categories
  const categoryIdBySlug = new Map();
  for (const cat of CATEGORIES) {
    const record = await prisma.category.upsert({
      where: { slug: cat.slug },
      update: cat,
      create: { ...cat, isActive: true },
    });
    categoryIdBySlug.set(cat.slug, record.id);
  }
  console.log(`Ensured ${CATEGORIES.length} categories.`);

  // 3. Seed sample products with images and variants
  for (const prod of PRODUCTS) {
    const categoryId = categoryIdBySlug.get(prod.categorySlug);
    if (!categoryId) continue;

    const existing = await prisma.product.findUnique({ where: { slug: prod.slug } });
    if (existing) continue;

    await prisma.product.create({
      data: {
        name: prod.name,
        slug: prod.slug,
        description: prod.description,
        price: prod.price,
        discountPrice: prod.discountPrice,
        sku: prod.sku,
        stock: prod.stock,
        categoryId,
        isActive: true,
        images: {
          create: prod.images,
        },
        variants: {
          create: prod.variants,
        },
      },
    });
  }
  console.log('Seeded catalog products across all 5 categories.');
}

main()
  .catch((err) => {
    console.error('Seed error:', err);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
