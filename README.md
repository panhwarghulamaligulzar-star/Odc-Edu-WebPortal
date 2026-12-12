# React + Vite

This template provides a minimal setup to get React working in Vite with HMR and some ESLint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Babel](https://babeljs.io/) for Fast Refresh
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/) for Fast Refresh

## Expanding the ESLint configuration

If you are developing a production application, we recommend using TypeScript with type-aware lint rules enabled. Check out the [TS template](https://github.com/vitejs/vite/tree/main/packages/create-vite/template-react-ts) for information on how to integrate TypeScript and [`typescript-eslint`](https://typescript-eslint.io) in your project.

## Notifications and WhatsApp setup

The Notifications module creates an admin review queue for absent-student alerts and fee installments due in two days. The backend checks the previous academy-local calendar day for attendance and runs the check every 15 minutes. Missing attendance is recorded as **Absent** only for active enrollments on a scheduled, non-holiday batch day. Notification source keys prevent duplicate queue entries.

Sending is manual and requires the `notifications.approve` permission. Configure WhatsApp Cloud API credentials in the backend environment (never in the Vite frontend):

```env
WHATSAPP_ACCESS_TOKEN=your_meta_cloud_api_token
WHATSAPP_PHONE_NUMBER_ID=your_whatsapp_business_phone_number_id
WHATSAPP_ATTENDANCE_TEMPLATE=approved_attendance_template_name
WHATSAPP_FEE_TEMPLATE=approved_fee_template_name
WHATSAPP_TEMPLATE_LANGUAGE=en_US
WHATSAPP_GRAPH_API_VERSION=v22.0
NOTIFICATION_TIME_ZONE=Asia/Karachi
```

Create and get Meta approval for both business-initiated templates before sending. The attendance template body must accept four text parameters, in order: student name, father/guardian name, batch name, attendance date. The fee template body must accept five: student name, father/guardian name, installment number, due date, and outstanding amount. The dedicated parent WhatsApp number must include its country calling code (for example `+923001234567`) and is stored separately from the student's own `whatsappNumber`. Confirm and record the parent's/guardian's opt-in in the Notifications module before sending. Until the provider credentials and templates are configured, queued notifications can be reviewed and filtered but cannot be sent.
