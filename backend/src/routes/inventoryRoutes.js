const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listParts,
  createPart,
  updatePart,
  listRequisitions,
  createRequisition,
  resolveRequisition,
  consumeRequisition,
  getFieldStock,
} = require('../controllers/inventoryController');

const router = express.Router();

router.get('/parts', authenticateJWT, listParts);
router.post('/parts', authenticateJWT, authorizeRoles('inventory_manager', 'admin'), createPart);
router.put('/parts/:id', authenticateJWT, authorizeRoles('inventory_manager', 'admin'), updatePart);

router.get(
  '/requisitions',
  authenticateJWT,
  authorizeRoles('technician', 'inventory_manager', 'admin'),
  listRequisitions
);
router.post(
  '/requisitions',
  authenticateJWT,
  authorizeRoles('technician'),
  createRequisition
);
router.patch(
  '/requisitions/:id/resolve',
  authenticateJWT,
  authorizeRoles('inventory_manager', 'admin'),
  resolveRequisition
);
router.post(
  '/requisitions/:id/consume',
  authenticateJWT,
  authorizeRoles('technician'),
  consumeRequisition
);

router.get(
  '/field-stock',
  authenticateJWT,
  authorizeRoles('technician'),
  getFieldStock
);

module.exports = router;
