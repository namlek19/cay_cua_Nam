import mongoose from "mongoose";

const TreeStateSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: "main_tree",
      unique: true,
    },
    ownerWaterCount: {
      type: Number,
      default: 0,
    },
    guestWaterCount: {
      type: Number,
      default: 0,
    },
    streak: {
      type: Number,
      default: 0,
    },
    lastOwnerWaterDate: {
      type: String,
      default: null,
    },
    lastWaterDate: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

const BranchSchema = new mongoose.Schema({
  visitorHash: {
    type: String,
    required: true,
    index: true,
  },
  dateStr: {
    type: String,
    required: true,
    index: true,
  },
  name: {
    type: String,
    default: null,
  },
  waterCountOnBranch: {
    type: Number,
    default: 1,
  },
  note: {
    type: String,
    default: "",
    maxLength: 1000,
  },
  isPublic: {
    type: Boolean,
    default: true,
  },
  posX: {
    type: Number,
    default: null,
  },
  posY: {
    type: Number,
    default: null,
  },
  createdAt: {
    type: Date,
    default: Date.now,
  },
});

export const TreeState =
  mongoose.models.TreeState || mongoose.model("TreeState", TreeStateSchema);

export const Branch =
  mongoose.models.Branch || mongoose.model("Branch", BranchSchema);
