const express = require('express');
const router = express.Router();
const {
  getDashboardState,
  processGateEntry,
  processVehicleExit,
  toggleEmergencyStop
} = require('../controllers/HubControllers');

router.get('/state', getDashboardState);
router.post('/entry', processGateEntry);
router.patch('/exit/:id', processVehicleExit);
router.patch('/estop', toggleEmergencyStop);

module.exports = router;


