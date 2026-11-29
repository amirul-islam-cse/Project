const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listPendingTechnicians,
  verifyTechnician,
  listEmergencyQueue,
  reassignEmergencyBooking,
  listDisputes,
  getRevenueAnalytics,
} = require('../controllers/adminController');

const router = express.Router();

router.use(authenticateJWT, authorizeRoles('admin'));

router.get('/technicians/pending', listPendingTechnicians);
router.patch('/technicians/:id/verify', verifyTechnician);
router.get('/emergency-queue', listEmergencyQueue);
router.post('/reassign-booking', reassignEmergencyBooking);
router.get('/disputes', listDisputes);
router.get('/analytics/revenue', getRevenueAnalytics);

module.exports = router;
