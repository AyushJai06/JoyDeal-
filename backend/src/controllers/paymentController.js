const asyncHandler = require('../utils/asyncHandler');
const { getShippingPolicy } = require('../utils/pricing');

const getPaymentMethods = asyncHandler(async (_req, res) => {
  res.status(200).json({
    success: true,
    data: {
      methods: [
        {
          code: 'COD',
          name: 'Cash on Delivery',
          enabled: true,
          description: 'Pay in cash or UPI upon delivery of your order (₹49 below ₹699 · FREE at ₹699+).',
        },
        {
          code: 'ONLINE',
          name: 'Online Payment (UPI / Cards / NetBanking)',
          enabled: false,
          status: 'COMING_SOON',
          description:
            'Online payment gateway integration will be enabled in the next phase (₹49 on ₹499 or below · FREE above ₹499).',
        },
      ],
      shippingPolicy: getShippingPolicy(),
    },
  });
});

module.exports = { getPaymentMethods };
