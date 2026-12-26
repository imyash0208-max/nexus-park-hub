const mongoose = require('mongoose');

const vehicleSessionSchema = new mongoose.Schema(
  {
    plate: {
      type: String,
      required: [true, 'Registration plate is required'],
      uppercase: true,
      trim: true
    },
    vehicleName: {
      type: String,
      required: [true, 'Vehicle name/class is required'],
      trim: true
    },
    driverName: {
      type: String,
      required: [true, 'Driver identity is required'],
      trim: true
    },
    bayNumber: {
      type: Number,
      required: [true, 'Assigned bay number is required'],
      min: 1,
      max: 15
    },
    entryTime: {
      type: Date,
      default: Date.now
    },
    exitTime: {
      type: Date,
      default: null
    },
    status: {
      type: String,
      enum: ['ACTIVE', 'EXITED'],
      default: 'ACTIVE'
    }
  },
  {
    timestamps: true
  }
);

// Compound & partial index: speeds up active plate lookups and enforces unique active plates
vehicleSessionSchema.index(
  { plate: 1 },
  {
    unique: true,
    partialFilterExpression: { status: 'ACTIVE' }
  }
);
vehicleSessionSchema.index({ status: 1 });

module.exports = mongoose.model('VehicleSession', vehicleSessionSchema);
