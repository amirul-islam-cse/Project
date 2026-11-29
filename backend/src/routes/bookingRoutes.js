const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listBookings,
  getBookingById,
  createBooking,
  reassignBooking,
} = require('../controllers/bookingController');

const router = express.Router();

router.get('/', authenticateJWT, authorizeRoles('customer', 'technician'), listBookings);
router.get('/:id', authenticateJWT, getBookingById);
router.post('/', authenticateJWT, authorizeRoles('customer'), createBooking);
router.patch('/:id/reassign', authenticateJWT, authorizeRoles('customer'), reassignBooking);

module.exports = router;
