const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listParts,
  createPart,
  updatePart,
  listPartnerShops,
  createPartnerShop,
  verifyPartnerShopVoucher,
} = require('../controllers/inventoryController');

const router = express.Router();

router.get('/parts', listParts);
router.post('/parts', authenticateJWT, authorizeRoles('inventory_manager', 'admin'), createPart);
router.put('/parts/:id', authenticateJWT, authorizeRoles('inventory_manager', 'admin'), updatePart);

router.get('/partner-shops', authenticateJWT, listPartnerShops);
router.post(
  '/partner-shops',
  authenticateJWT,
  authorizeRoles('inventory_manager', 'admin'),
  createPartnerShop
);
router.post(
  '/partner-shops/voucher/verify',
  authenticateJWT,
  authorizeRoles('technician', 'inventory_manager', 'admin'),
  verifyPartnerShopVoucher
);

module.exports = router;
