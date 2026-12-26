const VehicleSession = require('../models/VehicleSession');
const HubControl = require('../models/HubControl');

// Helper: ensures the singleton NODE_04 control document always exists
const getOrCreateHub = async () => {
  return HubControl.findOneAndUpdate(
    { hubId: 'NODE_04' },
    { $setOnInsert: { hubId: 'NODE_04' } },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  );
};

// @desc    Register a new vehicle entry at the gate and assign an open bay (1-15)
// @route   POST /hub/entry
const processGateEntry = async (req, res, next) => {
  try {
    const { plate, vehicleName, driverName } = req.body;

    // 1. Input Validation
    if (!plate || !vehicleName || !driverName) {
      return res.status(400).json({
        success: false,
        message: 'Plate, vehicle name, and driver name are all required.'
      });
    }

    const normalizedPlate = plate.trim().toUpperCase();
    const normalizedVehicleName = vehicleName.trim();
    const normalizedDriverName = driverName.trim();

// Validate standard Indian vehicle registration format (e.g., DL 01 AB 1234 or DL01AB1234)
const plateRegex = /^[A-Z]{2}\s?[0-9]{1,2}\s?[A-Z]{1,3}\s?[0-9]{4}$/;
if (!plateRegex.test(normalizedPlate)) {
  return res.status(400).json({
    success: false,
    message: 'Invalid registration plate format (expected e.g., DL 01 AB 1234).'
  });
}
  
    // 2. E-STOP Lockdown Check (Phase 4 Edge Case)
    const hub = await getOrCreateHub();
    if (hub.operationalStatus === 'ESTOP') {
      return res.status(403).json({
        success: false,
        message: 'GATE LOCKED: Emergency E-STOP is currently active.'
      });
    }

    // 3. Duplicate Active Plate Check
    const existingActive = await VehicleSession.findOne({
      plate: normalizedPlate,
      status: 'ACTIVE'
    });
    if (existingActive) {
      return res.status(409).json({
        success: false,
        message: `Vehicle ${normalizedPlate} is already parked in Bay ${existingActive.bayNumber}.`
      });
    }

    // 4. Capacity & Lowest-Available Bay Allocation (1 to 15)
    const activeSessions = await VehicleSession.find({ status: 'ACTIVE' }).select('bayNumber');
    if (activeSessions.length >= hub.totalCapacity) {
      return res.status(409).json({
        success: false,
        message: 'HUB AT CAPACITY: All 15 bays are currently occupied.'
      });
    }

    const occupiedBays = new Set(activeSessions.map((session) => session.bayNumber));
    let assignedBay = null;
    for (let bay = 1; bay <= hub.totalCapacity; bay++) {
      if (!occupiedBays.has(bay)) {
        assignedBay = bay;
        break;
      }
    }

    // 5. Create & Persist Vehicle Session
    const newSession = await VehicleSession.create({
      plate: normalizedPlate,
      vehicleName: normalizedVehicleName,
      driverName: normalizedDriverName,
      bayNumber: assignedBay,
      status: 'ACTIVE'
    });

    res.status(201).json({
      success: true,
      message: `Gate entry approved. Assigned to Bay ${assignedBay}.`,
      session: newSession
    });
  } catch (error) {
    // Catch MongoDB duplicate key error (code 11000) if two requests hit at the exact same millisecond
    if (error.code === 11000) {
      return res.status(409).json({
        success: false,
        message: 'Duplicate active registration plate detected.'
      });
    }
    next(error);
  }
};

// @desc    Mark an active vehicle session as EXITED and free its bay
// @route   PATCH /hub/exit/:id
const processVehicleExit = async (req, res, next) => {
  try {
    const { id } = req.params;

    // 1. Validate MongoDB ObjectId format before querying
    if (!id.match(/^[0-9a-fA-F]{24}$/)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid vehicle session ID format.'
      });
    }

    // 2. Find the session in MongoDB
    const session = await VehicleSession.findById(id);
    if (!session) {
      return res.status(404).json({
        success: false,
        message: 'Vehicle session not found.'
      });
    }

    // 3. Guard against exiting an already-exited session
    if (session.status === 'EXITED') {
      return res.status(400).json({
        success: false,
        message: `Vehicle ${session.plate} has already exited at ${session.exitTime.toISOString()}.`
      });
    }

    // 4. Update status to EXITED and stamp exitTime
    session.status = 'EXITED';
    session.exitTime = new Date();
    await session.save();

    res.status(200).json({
      success: true,
      message: `Vehicle ${session.plate} exited. Bay ${session.bayNumber} is now available.`,
      session
    });
  } catch (error) {
    next(error);
  }
};

// @desc    Toggle or explicitly set the hub E-STOP lockdown status
// @route   PATCH /hub/estop
const toggleEmergencyStop = async (req, res, next) => {
  try {
    const hub = await getOrCreateHub();
    const { operationalStatus } = req.body || {};

    // Support either an explicit status ('ONLINE' / 'ESTOP') or an automatic flip
    if (operationalStatus) {
      const normalizedStatus = operationalStatus.trim().toUpperCase();
      if (!['ONLINE', 'ESTOP'].includes(normalizedStatus)) {
        return res.status(400).json({
          success: false,
          message: "Invalid status. Must be either 'ONLINE' or 'ESTOP'."
        });
      }
      hub.operationalStatus = normalizedStatus;
    } else {
      hub.operationalStatus = hub.operationalStatus === 'ONLINE' ? 'ESTOP' : 'ONLINE';
    }

    await hub.save();

    res.status(200).json({
      success: true,
      message:
        hub.operationalStatus === 'ESTOP'
          ? 'EMERGENCY STOP ACTIVATED: All gate entries are now locked.'
          : 'SYSTEM ONLINE: Normal gate operations restored.',
      operationalStatus: hub.operationalStatus,
      hub
    });
  } catch (error) {
    next(error);
  }
};

const escapeRegex = (value) => value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// @desc    Get aggregated hub metrics + active vehicles (with optional search filter)
// @route   GET /hub/state?search=
const getDashboardState = async (req, res, next) => {
  try {
    const hub = await getOrCreateHub();

    if (!hub) {
      const error = new Error('Unable to initialize hub control data');
      error.statusCode = 500;
      throw error;
    }

    const totalCapacity = Math.max(1, Number(hub.totalCapacity) || 1);

    // Always count ALL active vehicles for accurate bay capacity metrics
    const totalActiveCount = await VehicleSession.countDocuments({ status: 'ACTIVE' });
    const availableSlots = Math.max(0, totalCapacity - totalActiveCount);
    const occupancyPercentage = Math.min(
      100,
      Math.max(0, Math.round((totalActiveCount / totalCapacity) * 100))
    );

    // Build filter for the vehicle registry list (supports ?search= query)
    const listFilter = { status: 'ACTIVE' };
    const { search } = req.query;

    if (typeof search === 'string' && search.trim() !== '') {
      const regex = new RegExp(escapeRegex(search.trim()), 'i');
      listFilter.$or = [
        { plate: regex },
        { vehicleName: regex },
        { driverName: regex }
      ];
    }

    const activeVehicles = await VehicleSession.find(listFilter).sort({ bayNumber: 1 });

    res.status(200).json({
      success: true,
      hub: {
        hubId: hub.hubId,
        hubName: hub.hubName,
        totalCapacity,
        activeCount: totalActiveCount,
        availableSlots,
        occupancyPercentage,
        operationalStatus: hub.operationalStatus,
        shuttleSchedule: hub.shuttleSchedule
      },
      vehicles: activeVehicles
    });
  } catch (error) {
    next(error);
  }
};

module.exports = {
  getOrCreateHub,
  getDashboardState,
  processGateEntry,
  processVehicleExit,
  toggleEmergencyStop
};


