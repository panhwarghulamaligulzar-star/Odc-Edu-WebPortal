import api from "../api/axiosInstance";

export const getNotifications = async (params = {}) => {
  const response = await api.get("/notifications", { params });
  return response.data;
};

export const generateNotifications = async () => {
  const response = await api.post("/notifications/generate");
  return response.data;
};

export const updateStudentWhatsApp = async (studentId, parentWhatsAppNumber, parentWhatsAppOptIn) => {
  const response = await api.patch(`/notifications/students/${studentId}/whatsapp`, {
    parentWhatsAppNumber,
    parentWhatsAppOptIn,
  });
  return response.data;
};

export const sendNotifications = async (notificationIds) => {
  const response = await api.post("/notifications/send", { notificationIds });
  return response.data;
};

export const dismissNotification = async (notificationId) => {
  const response = await api.post(`/notifications/${notificationId}/dismiss`);
  return response.data;
};
