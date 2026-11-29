const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listBookings,
  getBookingById,
  createBooking,
  reassignBooking,
  createQuotation,
  customizeBookingQuotation,
  updateBookingStatus,
} = require('../controllers/bookingController');

const router = express.Router();

router.get('/', authenticateJWT, authorizeRoles('customer', 'technician'), listBookings);
router.get('/:id', authenticateJWT, getBookingById);
router.post('/', authenticateJWT, authorizeRoles('customer'), createBooking);
router.patch('/:id/reassign', authenticateJWT, authorizeRoles('customer'), reassignBooking);
router.post('/:id/quotation', authenticateJWT, authorizeRoles('technician'), createQuotation);
router.patch('/:id/quotation/customize', authenticateJWT, authorizeRoles('customer'), customizeBookingQuotation);
router.patch('/:id/status', authenticateJWT, authorizeRoles('technician'), updateBookingStatus);

module.exports = router;
