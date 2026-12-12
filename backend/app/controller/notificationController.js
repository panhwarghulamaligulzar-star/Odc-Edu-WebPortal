import Admission from "../modules/AdmissionModule.js";
import Attendance from "../modules/attendanceModule.js";
import FeeStructure from "../modules/feeStructureModule.js";
import Notification from "../modules/notificationModule.js";
import { generateNotificationsForDates } from "../jobs/notificationScheduler.js";
import {
  addDaysToDateOnly,
  buildFeeMessage,
  getDateOnly,
  normalizeWhatsAppNumber,
} from "../utils/notificationHelpers.js";

const populateStudent = (query) =>
  query.populate(
    "student",
    "studentName fatherName registrationNo parentWhatsAppNumber parentWhatsAppOptIn mobileNumber fatherContact guardianContact",
  );

const getWhatsappConfig = (type) => {
  const templateName =
    type === "attendance_absent"
      ? process.env.WHATSAPP_ATTENDANCE_TEMPLATE
      : process.env.WHATSAPP_FEE_TEMPLATE;
  const accessToken = process.env.WHATSAPP_ACCESS_TOKEN;
  const phoneNumberId = process.env.WHATSAPP_PHONE_NUMBER_ID;
  if (!accessToken || !phoneNumberId || !templateName) return null;

  const version = process.env.WHATSAPP_GRAPH_API_VERSION;
  if (!version || !/^v\d+\.\d+$/.test(version)) {
    throw new Error("WHATSAPP_GRAPH_API_VERSION must use the format vNN.N.");
  }
  return {
    accessToken,
    templateName,
    url: `https://graph.facebook.com/${version}/${phoneNumberId}/messages`,
    language: process.env.WHATSAPP_TEMPLATE_LANGUAGE || "en",
  };
};

const getTemplateParameters = (notification) => {
  if (notification.type === "attendance_absent") {
    return [
      notification.studentName,
      notification.fatherName || "Parent/guardian",
      notification.batchName,
      new Intl.DateTimeFormat("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
        timeZone: "UTC",
      }).format(notification.attendanceDate),
    ];
  }

  return [
    notification.studentName,
    notification.fatherName || "Parent/guardian",
    String(notification.installmentNumber),
    new Intl.DateTimeFormat("en-GB", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      timeZone: "UTC",
    }).format(notification.dueDate),
    Number(notification.amountDue).toLocaleString("en-PK"),
  ];
};

const sendTemplateMessage = async (notification, recipient) => {
  const config = getWhatsappConfig(notification.type);
  if (!config) {
    throw new Error(
      notification.type === "attendance_absent"
        ? "WhatsApp Cloud API and attendance template are not configured."
        : "WhatsApp Cloud API and fee template are not configured.",
    );
  }

  const response = await fetch(config.url, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${config.accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      messaging_product: "whatsapp",
      to: recipient,
      type: "template",
      template: {
        name: config.templateName,
        language: { code: config.language },
        components: [
          {
            type: "body",
            parameters: getTemplateParameters(notification).map((text) => ({
              type: "text",
              text: String(text || "-"),
            })),
          },
        ],
      },
    }),
  });

  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(
      result?.error?.message || `WhatsApp provider returned HTTP ${response.status}.`,
    );
  }
  return result;
};

export const getNotifications = async (req, res) => {
  try {
    const page = Math.max(1, Number.parseInt(req.query.page, 10) || 1);
    const limit = Math.min(100, Math.max(1, Number.parseInt(req.query.limit, 10) || 25));
    const filter = {};
    if (["attendance_absent", "fee_due"].includes(req.query.type)) {
      filter.type = req.query.type;
    }
    if (["pending", "sent", "failed", "dismissed", "sending"].includes(req.query.status)) {
      filter.status = req.query.status;
    }
    const search = String(req.query.search || "").trim();
    if (search) {
      const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      filter.$or = [
        { studentName: { $regex: escaped, $options: "i" } },
        { fatherName: { $regex: escaped, $options: "i" } },
        { registrationNo: { $regex: escaped, $options: "i" } },
        { batchName: { $regex: escaped, $options: "i" } },
        { courseName: { $regex: escaped, $options: "i" } },
      ];
    }

    const [notifications, total, statusCounts] = await Promise.all([
      populateStudent(Notification.find(filter))
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Notification.countDocuments(filter),
      Notification.aggregate([
        {
          $group: {
            _id: "$status",
            count: { $sum: 1 },
          },
        },
      ]),
    ]);

    res.json({
      success: true,
      data: notifications,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
      stats: statusCounts.reduce(
        (result, item) => ({ ...result, [item._id]: item.count }),
        { pending: 0, sending: 0, sent: 0, failed: 0, dismissed: 0 },
      ),
    });
  } catch (error) {
    console.error("getNotifications error:", error);
    res.status(500).json({ success: false, message: "Failed to fetch notifications." });
  }
};

export const generateNotifications = async (_req, res) => {
  try {
    const today = getDateOnly(new Date());
    const result = await generateNotificationsForDates({
      attendanceDate: addDaysToDateOnly(today, -1),
      feeDueDate: addDaysToDateOnly(today, 2),
    });
    res.json({ success: true, data: result });
  } catch (error) {
    console.error("generateNotifications error:", error);
    res.status(500).json({ success: false, message: "Failed to generate notifications." });
  }
};

export const updateStudentWhatsApp = async (req, res) => {
  try {
    const number = normalizeWhatsAppNumber(req.body?.parentWhatsAppNumber);
    if (!number) {
      return res.status(400).json({
        success: false,
        message: "Enter a valid international WhatsApp number, for example +923001234567.",
      });
    }
    if (typeof req.body?.parentWhatsAppOptIn !== "boolean") {
      return res.status(400).json({
        success: false,
        message: "Confirm whether the parent/guardian has opted in to WhatsApp messages.",
      });
    }

    const update = {
      parentWhatsAppNumber: `+${number}`,
      parentWhatsAppOptIn: req.body.parentWhatsAppOptIn,
      parentWhatsAppOptInAt: req.body.parentWhatsAppOptIn ? new Date() : null,
      parentWhatsAppOptInBy: req.body.parentWhatsAppOptIn ? req.currentUser._id : null,
    };

    const student = await Admission.findByIdAndUpdate(
      req.params.studentId,
      { $set: update },
      { new: true, runValidators: true },
    ).select("studentName parentWhatsAppNumber parentWhatsAppOptIn parentWhatsAppOptInAt");

    if (!student) {
      return res.status(404).json({ success: false, message: "Student not found." });
    }
    res.json({ success: true, data: student });
  } catch (error) {
    console.error("updateStudentWhatsApp error:", error);
    res.status(500).json({ success: false, message: "Failed to update WhatsApp number." });
  }
};

export const sendNotifications = async (req, res) => {
  const notificationIds = Array.isArray(req.body?.notificationIds)
    ? [...new Set(req.body.notificationIds.map(String))]
    : [];
  if (!notificationIds.length || notificationIds.length > 50) {
    return res.status(400).json({
      success: false,
      message: "Select between 1 and 50 notifications to send.",
    });
  }

  try {
    const notifications = await Notification.find({
      _id: { $in: notificationIds },
      status: { $in: ["pending", "failed"] },
    }).select("type");
    const availableTypes = new Set(notifications.map((item) => item.type));
    try {
      for (const type of availableTypes) {
        if (!getWhatsappConfig(type)) {
          return res.status(503).json({
            success: false,
            message:
              "WhatsApp Cloud API credentials and approved templates must be configured before sending.",
          });
        }
      }
    } catch (error) {
      return res.status(503).json({ success: false, message: error.message });
    }

    const results = [];
    for (const notificationId of notificationIds) {
      const notification = await Notification.findOneAndUpdate(
        { _id: notificationId, status: { $in: ["pending", "failed"] } },
        {
          $set: {
            status: "sending",
            lastError: "",
            providerMessageId: "",
            approvedAt: new Date(),
            approvedBy: req.currentUser._id,
          },
          $inc: { attemptCount: 1 },
        },
        { new: true },
      );
      if (!notification) {
        results.push({ notificationId, success: false, message: "Notification is no longer available to send." });
        continue;
      }

      try {
        const populated = await populateStudent(Notification.findById(notification._id)).lean();
        const recipient = normalizeWhatsAppNumber(populated?.student?.parentWhatsAppNumber);
        if (!recipient || populated?.student?.parentWhatsAppOptIn !== true) {
          const errorMessage = !recipient
            ? "Add a valid international WhatsApp number for this student first."
            : "Confirm parent/guardian WhatsApp opt-in before sending.";
          await Notification.updateOne(
            { _id: notification._id, status: "sending" },
            { $set: { status: "pending", lastError: errorMessage } },
          );
          results.push({
            notificationId,
            success: false,
            message: errorMessage,
          });
          continue;
        }

        if (populated.type === "attendance_absent") {
          const attendance = await Attendance.findOne({
            batch: populated.batch,
            date: populated.attendanceDate,
            person: populated.student._id,
            personType: "student",
          }).select("status").lean();
          if (attendance?.status !== "Absent") {
            await Notification.updateOne(
              { _id: notification._id, status: "sending" },
              { $set: { status: "dismissed", lastError: "Attendance is no longer marked absent; message not sent." } },
            );
            results.push({ notificationId, success: false, message: "Attendance was corrected; message not sent." });
            continue;
          }
        } else {
          const feeStructure = await FeeStructure.findById(populated.feeStructure).lean();
          const installment = feeStructure?.installments?.find(
            (item) => String(item._id || item.installmentNumber) === String(populated.installmentId),
          );
          const amountDue = installment
            ? Math.max(0, Number(installment.amount || 0) - Number(installment.paidAmount || 0))
            : 0;
          if (!installment || ["Paid", "Overdue"].includes(installment.status) || amountDue <= 0) {
            await Notification.updateOne(
              { _id: notification._id, status: "sending" },
              { $set: { status: "dismissed", lastError: "Installment is no longer outstanding; message not sent." } },
            );
            results.push({ notificationId, success: false, message: "Installment is no longer due; message not sent." });
            continue;
          }
          populated.amountDue = amountDue;
          populated.message = buildFeeMessage({
            studentName: populated.studentName,
            fatherName: populated.fatherName,
            installmentNumber: installment.installmentNumber,
            dueDate: installment.dueDate,
            amountDue,
            courseName: populated.courseName,
          });
          await Notification.updateOne(
            { _id: notification._id, status: "sending" },
            { $set: { amountDue, message: populated.message } },
          );
        }

        const providerResult = await sendTemplateMessage(populated, recipient);
        await Notification.updateOne(
          { _id: notification._id, status: "sending" },
          {
            $set: {
              status: "sent",
              sentAt: new Date(),
              sentBy: req.currentUser._id,
              providerMessageId: providerResult?.messages?.[0]?.id || "",
              lastError: "",
            },
          },
        );
        results.push({ notificationId, success: true });
      } catch (error) {
        console.error(`WhatsApp send failed for notification ${notificationId}:`, error);
        await Notification.updateOne(
          { _id: notification._id, status: "sending" },
          { $set: { status: "failed", lastError: error.message } },
        );
        results.push({ notificationId, success: false, message: error.message });
      }
    }

    const sentCount = results.filter((item) => item.success).length;
    res.status(sentCount === results.length ? 200 : 207).json({
      success: sentCount === results.length,
      message: `${sentCount} of ${results.length} selected notification(s) sent.`,
      data: results,
    });
  } catch (error) {
    console.error("sendNotifications error:", error);
    res.status(500).json({ success: false, message: "Failed to send selected notifications." });
  }
};

export const dismissNotification = async (req, res) => {
  try {
    const notification = await Notification.findOneAndUpdate(
      { _id: req.params.notificationId, status: { $in: ["pending", "failed"] } },
      { $set: { status: "dismissed" } },
      { new: true },
    );
    if (!notification) {
      return res.status(404).json({
        success: false,
        message: "Notification not found or it has already been processed.",
      });
    }
    res.json({ success: true, data: notification });
  } catch (error) {
    console.error("dismissNotification error:", error);
    res.status(500).json({ success: false, message: "Failed to dismiss notification." });
  }
};
