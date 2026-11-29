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
  verifyCompletionOtp,
  payForBooking,
  submitReview,
} = require('../controllers/bookingController');

const router = express.Router();

router.get('/', authenticateJWT, authorizeRoles('customer', 'technician'), listBookings);
router.get('/:id', authenticateJWT, getBookingById);
router.post('/', authenticateJWT, authorizeRoles('customer'), createBooking);
router.patch('/:id/reassign', authenticateJWT, authorizeRoles('customer'), reassignBooking);
router.post('/:id/quotation', authenticateJWT, authorizeRoles('technician'), createQuotation);
router.patch('/:id/quotation/customize', authenticateJWT, authorizeRoles('customer'), customizeBookingQuotation);
router.patch('/:id/status', authenticateJWT, authorizeRoles('technician'), updateBookingStatus);
router.post('/:id/verify-otp', authenticateJWT, authorizeRoles('technician'), verifyCompletionOtp);
router.post('/:id/pay', authenticateJWT, authorizeRoles('customer'), payForBooking);
router.post('/:id/review', authenticateJWT, authorizeRoles('customer'), submitReview);

module.exports = router;
