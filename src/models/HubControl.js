const mongoose = require('mongoose');

const hubControlSchema = new mongoose.Schema(
  {
    hubId: {
      type: String,
      default: 'NODE_04',
      unique: true,
      immutable: true
    },
    hubName: {
      type: String,
      default: 'Chandni Chowk Peripheral Hub - Node 04',
      trim: true
    },
    totalCapacity: {
      type: Number,
      default: 15,
      min: 1
    },
    operationalStatus: {
      type: String,
      enum: ['ONLINE', 'ESTOP'],
      default: 'ONLINE'
    },
    shuttleSchedule: {
      routeName: {
        type: String,
        default: 'Node 04 <-> Chandni Chowk Metro Gate 3'
      },
      frequencyMinutes: {
        type: Number,
        default: 10
      },
      nextDeparture: {
        type: String,
        default: 'Every 10 mins'
      },
      shuttleActive: {
        type: Boolean,
        default: true
      }
    }
  },
  {
    timestamps: true
  }
);

module.exports = mongoose.model('HubControl', hubControlSchema);
