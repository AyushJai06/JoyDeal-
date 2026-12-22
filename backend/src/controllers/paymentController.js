const asyncHandler = require('../utils/asyncHandler');
const { FREE_SHIPPING_THRESHOLD, FLAT_SHIPPING_FEE } = require('../utils/pricing');

const getPaymentMethods = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      methods: [
        {
          code: 'COD',
          name: 'Cash on Delivery',
          enabled: true,
          description: 'Pay in cash or UPI upon delivery of your order.',
        },
        {
          code: 'ONLINE',
          name: 'Online Payment (UPI / Cards / NetBanking)',
          enabled: false,
          status: 'COMING_SOON',
          description: 'Online payment gateway integration will be enabled in the next phase.',
        },
      ],
      shippingPolicy: {
        freeThreshold: FREE_SHIPPING_THRESHOLD,
        flatFeeBelowThreshold: FLAT_SHIPPING_FEE,
      },
    },
  });
});

module.exports = { getPaymentMethods };
