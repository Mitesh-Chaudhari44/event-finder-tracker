const express = require('express');
const { param } = require('express-validator');
const validate = require('../middleware/validateMiddleware');
const { protect } = require('../middleware/authMiddleware');
const {
  getNotifications,
  markNotificationRead,
  markAllNotificationsRead,
} = require('../controllers/notificationController');

const router = express.Router();

const notificationIdValidation = [
  param('id').isMongoId().withMessage('Invalid notification ID'),
];

router.use(protect);

router.get('/', getNotifications);
router.patch('/read-all', markAllNotificationsRead);
router.patch('/:id/read', notificationIdValidation, validate, markNotificationRead);

module.exports = router;
