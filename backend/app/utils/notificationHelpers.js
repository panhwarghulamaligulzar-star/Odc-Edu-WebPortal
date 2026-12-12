const formatDate = (date) =>
  new Intl.DateTimeFormat("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(date);

export const getDateOnly = (date, timeZone = process.env.NOTIFICATION_TIME_ZONE || "Asia/Karachi") => {
  const parts = new Intl.DateTimeFormat("en-CA", {
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    timeZone,
  }).formatToParts(date);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return new Date(Date.UTC(Number(values.year), Number(values.month) - 1, Number(values.day), 12));
};

export const addDaysToDateOnly = (date, days) => {
  const result = new Date(date);
  result.setUTCDate(result.getUTCDate() + days);
  return result;
};

export const isBatchWorkingDay = (date, days) => {
  const weekdays = {
    "Monday to Saturday": [1, 2, 3, 4, 5, 6],
    "Monday to Thursday": [1, 2, 3, 4],
    "Saturday & Sunday": [6, 0],
  };
  return (weekdays[days] || []).includes(date.getUTCDay());
};

export const isWithinBatchDateRange = (date, batch) => {
  const target = date.getTime();
  const start = batch?.startDate ? new Date(batch.startDate) : null;
  const end = batch?.endDate ? new Date(batch.endDate) : null;
  return (!start || target >= Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate(), 0)) &&
    (!end || target <= Date.UTC(end.getUTCFullYear(), end.getUTCMonth(), end.getUTCDate(), 23, 59, 59, 999));
};

export const buildAttendanceMessage = ({ studentName, fatherName, batchName, attendanceDate }) =>
  `Attendance alert for ${studentName}${fatherName ? `, son/daughter of ${fatherName}` : ""}: marked absent from ${batchName} on ${formatDate(attendanceDate)}. Please contact the academy if this is incorrect.`;

export const buildFeeMessage = ({
  studentName,
  fatherName,
  installmentNumber,
  dueDate,
  amountDue,
  courseName,
}) =>
  `Fee reminder for ${studentName}${fatherName ? `, son/daughter of ${fatherName}` : ""}: installment ${installmentNumber}${courseName ? ` for ${courseName}` : ""} of PKR ${Number(amountDue).toLocaleString("en-PK")} is due on ${formatDate(dueDate)}. Please contact the academy if already paid.`;

export const normalizeWhatsAppNumber = (value) => {
  const raw = String(value || "").trim().replace(/[\s()-]/g, "");
  const normalized = raw.startsWith("00") ? `+${raw.slice(2)}` : raw;
  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) return null;
  return normalized.slice(1);
};

export const getNotificationSourceKey = ({ type, studentId, batchId, eventDate, feeStructureId, installmentId }) => {
  if (type === "attendance_absent") {
    return `attendance:${studentId}:${batchId}:${eventDate.toISOString().slice(0, 10)}`;
  }
  return `fee:${feeStructureId}:${installmentId}`;
};
