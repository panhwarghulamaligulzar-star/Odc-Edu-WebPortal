import test from "node:test";
import assert from "node:assert/strict";
import {
  buildAttendanceMessage,
  buildFeeMessage,
  getDateOnly,
  getNotificationSourceKey,
  isBatchWorkingDay,
  normalizeWhatsAppNumber,
} from "./notificationHelpers.js";

test("attendance and fee reminders include meaningful student and event details", () => {
  const date = new Date("2026-12-09T12:00:00.000Z");
  assert.match(
    buildAttendanceMessage({
      studentName: "Amina",
      fatherName: "Khalid",
      batchName: "Morning English",
      attendanceDate: date,
    }),
    /Amina.*Khalid.*Morning English.*09 Dec 2026/,
  );
  assert.match(
    buildFeeMessage({
      studentName: "Amina",
      fatherName: "Khalid",
      installmentNumber: 2,
      dueDate: date,
      amountDue: 5000,
      courseName: "English",
    }),
    /installment 2 for English.*5,000.*09 Dec 2026/,
  );
});

test("WhatsApp numbers must include an international calling code", () => {
  assert.equal(normalizeWhatsAppNumber("+923001234567"), "923001234567");
  assert.equal(normalizeWhatsAppNumber("00923001234567"), "923001234567");
  assert.equal(normalizeWhatsAppNumber("+92 (300) 123-4567"), "923001234567");
  assert.equal(normalizeWhatsAppNumber("03001234567"), null);
});

test("notification calendar dates follow the configured academy timezone", () => {
  const date = getDateOnly(new Date("2026-12-09T20:30:00.000Z"), "Asia/Karachi");
  assert.equal(date.toISOString(), "2026-12-10T12:00:00.000Z");
});

test("attendance dates are keyed per student, batch and calendar day", () => {
  const key = getNotificationSourceKey({
    type: "attendance_absent",
    studentId: "student-1",
    batchId: "batch-2",
    eventDate: new Date("2026-12-09T12:00:00.000Z"),
  });
  assert.equal(key, "attendance:student-1:batch-2:2026-12-09");
  assert.equal(isBatchWorkingDay(new Date("2026-12-12T12:00:00.000Z"), "Saturday & Sunday"), true);
});
