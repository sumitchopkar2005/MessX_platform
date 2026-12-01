const express = require('express');
const { superAdminOnly } = require('../../middleware/auth');
const { adminAudit } = require('../../services/adminAudit');

const router = express.Router();

router.use(superAdminOnly);
router.use(adminAudit);

router.use(require('./overview.routes'));
router.use(require('./messes.routes'));
router.use(require('./accounts.routes'));
router.use(require('./billing.routes'));
router.use(require('./communications.routes'));
router.use(require('./support.routes'));
router.use(require('./settings.routes'));
router.use(require('./security.routes'));

module.exports = router;
