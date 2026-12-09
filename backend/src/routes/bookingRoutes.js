const express = require('express');
const { authenticateJWT, authorizeRoles } = require('../middleware/auth');
const {
  listBookings,
  getBookingById,
  createBooking,
  updateBookingStatus,
  createDispute,
  payForBooking,
  submitReview,
} = require('../controllers/bookingController');

const router = express.Router();

router.get('/', authenticateJWT, authorizeRoles('customer', 'technician', 'admin'), listBookings);
router.get('/:id', authenticateJWT, getBookingById);
router.post('/', authenticateJWT, authorizeRoles('customer'), createBooking);
router.patch('/:id/status', authenticateJWT, authorizeRoles('technician', 'admin'), updateBookingStatus);
router.post('/:id/dispute', authenticateJWT, authorizeRoles('customer', 'technician'), createDispute);
router.post('/:id/pay', authenticateJWT, authorizeRoles('customer'), payForBooking);
router.post('/:id/review', authenticateJWT, authorizeRoles('customer'), submitReview);

module.exports = router;
