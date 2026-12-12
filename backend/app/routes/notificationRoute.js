import express from "express";
import authMiddleware from "../midlewear/authMiddleware.js";
import authorize from "../midlewear/authorize.js";
import {
  dismissNotification,
  generateNotifications,
  getNotifications,
  sendNotifications,
  updateStudentWhatsApp,
} from "../controller/notificationController.js";

const router = express.Router();
router.use(authMiddleware);

router.get("/", authorize("notifications", "view"), getNotifications);
router.post("/generate", authorize("notifications", "create"), generateNotifications);
router.patch("/students/:studentId/whatsapp", authorize("notifications", "update"), updateStudentWhatsApp);
router.post("/send", authorize("notifications", "approve"), sendNotifications);
router.post("/:notificationId/dismiss", authorize("notifications", "update"), dismissNotification);

export default router;
