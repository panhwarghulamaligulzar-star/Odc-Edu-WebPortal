import mongoose from "mongoose";

const NotificationSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      default: () => new mongoose.Types.ObjectId().toString(),
    },
    sourceKey: { type: String, required: true, unique: true },
    type: {
      type: String,
      enum: ["attendance_absent", "fee_due"],
      required: true,
    },
    student: { type: String, ref: "Admission", required: true },
    studentName: { type: String, required: true },
    fatherName: { type: String, default: "" },
    registrationNo: { type: String, default: "" },
    courseName: { type: String, default: "" },
    batchName: { type: String, default: "" },
    batch: { type: String, ref: "Batch" },
    feeStructure: { type: String, ref: "FeeStructure" },
    installmentId: { type: String },
    attendanceDate: { type: Date },
    dueDate: { type: Date },
    installmentNumber: { type: Number },
    amountDue: { type: Number },
    message: { type: String, required: true },
    status: {
      type: String,
      enum: ["pending", "sending", "sent", "failed", "dismissed"],
      default: "pending",
      index: true,
    },
    sentAt: { type: Date },
    sentBy: { type: String, ref: "User" },
    approvedAt: { type: Date },
    approvedBy: { type: String, ref: "User" },
    providerMessageId: { type: String, default: "" },
    lastError: { type: String, default: "" },
    attemptCount: { type: Number, default: 0 },
  },
  { timestamps: true },
);

NotificationSchema.index({ type: 1, status: 1, createdAt: -1 });
NotificationSchema.index({ student: 1, createdAt: -1 });

export default mongoose.model("Notification", NotificationSchema);
