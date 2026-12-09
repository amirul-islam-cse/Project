const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listPendingTechnicians,
  verifyTechnician,
  listDisputes,
  resolveDispute,
  getRevenueAnalytics,
} = require('../controllers/adminController');

const router = express.Router();

router.use(authenticateJWT, authorizeRoles('admin'));

router.get('/technicians/pending', listPendingTechnicians);
router.patch('/technicians/:id/verify', verifyTechnician);
router.get('/disputes', listDisputes);
router.patch('/disputes/:id/resolve', resolveDispute);
router.get('/analytics/revenue', getRevenueAnalytics);

module.exports = router;
