const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listTechnicians,
  updateSchedule,
  toggleEmergencyLeave,
} = require('../controllers/technicianController');

const router = express.Router();

router.get('/', listTechnicians);
router.post('/schedule', authenticateJWT, authorizeRoles('technician'), updateSchedule);
router.post('/emergency-leave', authenticateJWT, authorizeRoles('technician'), toggleEmergencyLeave);

module.exports = router;
