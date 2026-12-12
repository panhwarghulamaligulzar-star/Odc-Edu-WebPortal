import Attendance from "../modules/attendanceModule.js";
import Batch from "../modules/batchModule.js";
import Enrollment from "../modules/enrollmentModule.js";
import FeeStructure from "../modules/feeStructureModule.js";
import Holiday from "../modules/holidayModule.js";
import Notification from "../modules/notificationModule.js";
import {
  addDaysToDateOnly,
  buildAttendanceMessage,
  buildFeeMessage,
  getDateOnly,
  getNotificationSourceKey,
  isBatchWorkingDay,
  isWithinBatchDateRange,
} from "../utils/notificationHelpers.js";

const academyHolidayForBatch = (holiday, batchId, date) => {
  if (!holiday.isActive || holiday.type !== "academy") return false;
  const start = new Date(holiday.date);
  const end = holiday.endDate ? new Date(holiday.endDate) : start;
  const targetDate = new Date(date);
  const dateStart = Date.UTC(
    targetDate.getUTCFullYear(),
    targetDate.getUTCMonth(),
    targetDate.getUTCDate(),
  );
  const startDay = Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate());
  const endDay = Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate());
  const matchesDate = holiday.isRecurring
    ? [-1, 0].some((yearOffset) => {
        const recurringStart = Date.UTC(
          targetDate.getUTCFullYear() + yearOffset,
          start.getUTCMonth(),
          start.getUTCDate(),
        );
        return dateStart >= recurringStart && dateStart <= recurringStart + (endDay - startDay);
      })
    : dateStart >= startDay && dateStart <= endDay;

  return matchesDate &&
    (!holiday.affectedBatches?.length || holiday.affectedBatches.some((id) => String(id) === String(batchId)));
};

const createAttendanceNotifications = async (attendanceDate) => {
  const enrollments = await Enrollment.find({
    status: { $in: ["Active", "Enrolled", "On Hold"] },
    batch: { $ne: null },
  })
    .populate("student", "studentName fatherName registrationNo isActive")
    .populate("batch", "batchName days startDate endDate status isActive")
    .lean();
  const holidays = await Holiday.find({ isActive: true, type: "academy" }).lean();
  const notificationOps = [];
  const attendanceOps = [];
  const eligibleEnrollments = enrollments.filter((enrollment) => {
    const student = enrollment.student;
    const batch = enrollment.batch;
    return student &&
      student.isActive !== false &&
      batch &&
      batch.isActive !== false &&
      batch.status === "Active" &&
      isBatchWorkingDay(attendanceDate, batch.days) &&
      isWithinBatchDateRange(attendanceDate, batch) &&
      !holidays.some((holiday) => academyHolidayForBatch(holiday, batch._id, attendanceDate.getTime()));
  });
  const batchIds = [...new Set(eligibleEnrollments.map((enrollment) => String(enrollment.batch._id)))];
  const attendanceRecords = batchIds.length
    ? await Attendance.find({
        batch: { $in: batchIds },
        date: attendanceDate,
        personType: "student",
      }).select("batch person status").lean()
    : [];
  const attendanceByStudentAndBatch = new Map(
    attendanceRecords.map((record) => [
      `${record.batch}:${record.person}`,
      record,
    ]),
  );

  for (const enrollment of eligibleEnrollments) {
    const student = enrollment.student;
    const batch = enrollment.batch;
    const attendance = attendanceByStudentAndBatch.get(`${batch._id}:${student._id}`);

    if (!attendance) {
      attendanceOps.push({
        updateOne: {
          filter: { batch: batch._id, date: attendanceDate, person: student._id },
          update: {
            $setOnInsert: {
              batch: batch._id,
              date: attendanceDate,
              person: student._id,
              personModel: "Admission",
              personType: "student",
              status: "Absent",
              method: "system",
              notes: "Automatically marked absent after the class day ended",
            },
          },
          upsert: true,
        },
      });
    } else if (attendance.status !== "Absent") {
      continue;
    }

    const sourceKey = getNotificationSourceKey({
      type: "attendance_absent",
      studentId: student._id,
      batchId: batch._id,
      eventDate: attendanceDate,
    });
    notificationOps.push({
      updateOne: {
        filter: { sourceKey },
        update: {
          $setOnInsert: {
            sourceKey,
            type: "attendance_absent",
            student: student._id,
            studentName: student.studentName,
            fatherName: student.fatherName || "",
            registrationNo: student.registrationNo || "",
            batchName: batch.batchName,
            batch: batch._id,
            attendanceDate,
            message: buildAttendanceMessage({
              studentName: student.studentName,
              fatherName: student.fatherName,
              batchName: batch.batchName,
              attendanceDate,
            }),
          },
        },
        upsert: true,
      },
    });
  }

  if (attendanceOps.length) await Attendance.bulkWrite(attendanceOps, { ordered: false });
  if (!notificationOps.length) return 0;
  const result = await Notification.bulkWrite(notificationOps, { ordered: false });
  return result.upsertedCount || 0;
};

const createFeeNotifications = async (dueDate) => {
  const feeStructures = await FeeStructure.find({
    feeStatus: { $ne: "Paid" },
    "installments.dueDate": dueDate,
  })
    .populate("student", "studentName fatherName registrationNo isActive")
    .populate("course", "courseName")
    .lean();
  const notificationOps = [];

  for (const feeStructure of feeStructures) {
    const student = feeStructure.student;
    if (!student || student.isActive === false) continue;

    for (const installment of feeStructure.installments || []) {
      if (new Date(installment.dueDate).getTime() !== dueDate.getTime()) continue;
      if (["Paid", "Overdue"].includes(installment.status)) continue;
      const amountDue = Math.max(0, Number(installment.amount || 0) - Number(installment.paidAmount || 0));
      if (!amountDue) continue;

      const sourceKey = getNotificationSourceKey({
        type: "fee_due",
        feeStructureId: feeStructure._id,
        installmentId: installment._id || `${installment.installmentNumber}-${dueDate.toISOString().slice(0, 10)}`,
      });
      notificationOps.push({
        updateOne: {
          filter: { sourceKey },
          update: {
            $setOnInsert: {
              sourceKey,
              type: "fee_due",
              student: student._id,
              studentName: student.studentName,
              fatherName: student.fatherName || "",
              registrationNo: student.registrationNo || "",
              courseName: feeStructure.course?.courseName || "",
              feeStructure: feeStructure._id,
              installmentId: String(installment._id || installment.installmentNumber),
              dueDate,
              installmentNumber: installment.installmentNumber,
              amountDue,
              message: buildFeeMessage({
                studentName: student.studentName,
                fatherName: student.fatherName,
                installmentNumber: installment.installmentNumber,
                dueDate,
                amountDue,
                courseName: feeStructure.course?.courseName,
              }),
            },
          },
          upsert: true,
        },
      });
    }
  }

  if (!notificationOps.length) return 0;
  const result = await Notification.bulkWrite(notificationOps, { ordered: false });
  return result.upsertedCount || 0;
};

export const generateNotificationsForDates = async ({ attendanceDate, feeDueDate }) => {
  const attendanceCount = attendanceDate
    ? await createAttendanceNotifications(attendanceDate)
    : 0;
  const feeCount = feeDueDate ? await createFeeNotifications(feeDueDate) : 0;
  return { attendanceCount, feeCount };
};

export const runNotificationScheduler = async () => {
  const today = getDateOnly(new Date());
  const attendanceDate = addDaysToDateOnly(today, -1);
  const feeDueDate = addDaysToDateOnly(today, 2);
  return generateNotificationsForDates({ attendanceDate, feeDueDate });
};

export const startNotificationScheduler = () => {
  const run = () => {
    runNotificationScheduler().catch((error) => {
      console.error("Notification scheduler failed:", error);
    });
  };
  run();
  setInterval(run, 15 * 60 * 1000);
};
