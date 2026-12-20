const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listTechnicians,
  updateTechnicianStatus,
} = require('../controllers/technicianController');

const router = express.Router();

router.get('/', authenticateJWT, listTechnicians);
router.patch('/status', authenticateJWT, authorizeRoles('technician'), updateTechnicianStatus);

module.exports = router;
