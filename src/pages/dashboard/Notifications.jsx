import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Alert,
  Button,
  Card,
  Checkbox,
  Empty,
  Input,
  Modal,
  Select,
  Space,
  Statistic,
  Table,
  Tag,
  Tooltip,
  message,
} from "antd";
import {
  BellRing,
  CalendarDays,
  CheckCircle2,
  CircleDollarSign,
  Eye,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  UserRound,
} from "lucide-react";
import dayjs from "dayjs";
import {
  dismissNotification,
  generateNotifications,
  getNotifications,
  sendNotifications,
  updateStudentWhatsApp,
} from "../../services/notificationService";
import { usePermission } from "../../hooks/usePermissions";

const PAGE_SIZE = 25;

const dateLabel = (value) => (value ? dayjs(value).format("DD MMM YYYY") : "—");

const statusColor = {
  pending: "gold",
  sending: "processing",
  sent: "green",
  failed: "red",
  dismissed: "default",
};

const Notifications = () => {
  const [rows, setRows] = useState([]);
  const [stats, setStats] = useState({});
  const [pagination, setPagination] = useState({ current: 1, total: 0 });
  const [type, setType] = useState("all");
  const [status, setStatus] = useState("all");
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [sending, setSending] = useState(false);
  const [selectedIds, setSelectedIds] = useState([]);
  const [preview, setPreview] = useState(null);
  const [phoneModal, setPhoneModal] = useState(null);
  const [phoneValue, setPhoneValue] = useState("");
  const [parentOptIn, setParentOptIn] = useState(false);
  const [savingPhone, setSavingPhone] = useState(false);
  const canGenerate = usePermission("notifications", "create");
  const canSend = usePermission("notifications", "approve");
  const canUpdate = usePermission("notifications", "update");

  const loadNotifications = useCallback(async (page = 1) => {
    setLoading(true);
    try {
      const response = await getNotifications({
        page,
        limit: PAGE_SIZE,
        type: type === "all" ? undefined : type,
        status: status === "all" ? undefined : status,
        search: search.trim() || undefined,
      });
      setRows(response.data || []);
      setStats(response.stats || {});
      setPagination({
        current: response.pagination?.page || page,
        total: response.pagination?.total || 0,
      });
    } catch (error) {
      message.error(error?.response?.data?.message || error?.message || "Could not load notifications.");
    } finally {
      setLoading(false);
    }
  }, [search, status, type]);

  useEffect(() => {
    setSelectedIds([]);
    loadNotifications(1);
  }, [loadNotifications]);

  const handleGenerate = async () => {
    setGenerating(true);
    try {
      const response = await generateNotifications();
      const created = response.data || {};
      message.success(
        `Notification generation completed. Attendance checked: ${created.attendanceCount || 0}; fee reminders checked: ${created.feeCount || 0}.`,
      );
      await loadNotifications(1);
    } catch (error) {
      message.error(error?.response?.data?.message || error?.message || "Could not generate notifications.");
    } finally {
      setGenerating(false);
    }
  };

  const handleSend = () => {
    if (!selectedIds.length || selectedIds.length > 50) return;
    Modal.confirm({
      title: `Send ${selectedIds.length} WhatsApp notification${selectedIds.length === 1 ? "" : "s"}?`,
      content: "Only selected students with a saved international WhatsApp number will be sent. Failed messages can be retried.",
      okText: "Send now",
      okButtonProps: { danger: false },
      onOk: async () => {
        setSending(true);
        try {
          const response = await sendNotifications(selectedIds);
          const results = response.data?.data || response.data || [];
          const sentCount = results.filter((item) => item.success).length;
          if (sentCount === results.length) {
            message.success(response.message || "Selected notifications sent.");
          } else {
            message.warning(response.message || `${sentCount} notification(s) sent; review the remaining rows.`);
          }
          setSelectedIds([]);
          await loadNotifications(1);
        } catch (error) {
          message.error(error?.response?.data?.message || error?.message || "Could not send notifications.");
          await loadNotifications(1);
        } finally {
          setSending(false);
        }
      },
    });
  };

  const handleSavePhone = async () => {
    if (!phoneModal?.student?._id) return;
    setSavingPhone(true);
    try {
      await updateStudentWhatsApp(phoneModal.student._id, phoneValue, parentOptIn);
      message.success("Student WhatsApp number saved.");
      setPhoneModal(null);
      await loadNotifications();
    } catch (error) {
      message.error(error?.response?.data?.message || error?.message || "Could not save WhatsApp number.");
    } finally {
      setSavingPhone(false);
    }
  };

  const handlePhoneNumberChange = (value) => {
    if (value !== (phoneModal?.student?.parentWhatsAppNumber || "")) {
      setParentOptIn(false);
    }
    setPhoneValue(value);
  };

  const handleDismiss = useCallback((record) => {
    Modal.confirm({
      title: "Dismiss this notification?",
      content: "Dismissed notifications remain in the history and cannot be sent.",
      okText: "Dismiss",
      onOk: async () => {
        try {
          await dismissNotification(record._id);
          message.success("Notification dismissed.");
          setSelectedIds((previous) => previous.filter((id) => id !== record._id));
          await loadNotifications();
        } catch (error) {
          message.error(error?.response?.data?.message || error?.message || "Could not dismiss notification.");
        }
      },
    });
  }, [loadNotifications]);

  const columns = useMemo(() => [
    {
      title: "Student",
      key: "student",
      fixed: "left",
      width: 220,
      render: (_, record) => (
        <div className="min-w-[180px]">
          <div className="font-semibold text-slate-800">{record.studentName}</div>
          <div className="text-xs text-slate-500">
            {record.registrationNo || "No registration number"}
            {record.fatherName ? ` · ${record.fatherName}` : ""}
          </div>
        </div>
      ),
    },
    {
      title: "Notification",
      key: "type",
      width: 160,
      render: (_, record) => (
        <Tag color={record.type === "attendance_absent" ? "volcano" : "blue"}>
          {record.type === "attendance_absent" ? "Attendance absent" : "Fee due"}
        </Tag>
      ),
    },
    {
      title: "Class / Course",
      key: "class",
      render: (_, record) => (
        <div className="min-w-[140px]">
          <div className="font-medium">{record.batchName || record.courseName || "—"}</div>
          {record.batchName && record.courseName ? (
            <div className="text-xs text-slate-500">{record.courseName}</div>
          ) : null}
        </div>
      ),
    },
    {
      title: "Date / Fee details",
      key: "event",
      width: 190,
      render: (_, record) =>
        record.type === "attendance_absent" ? (
          <span>{dateLabel(record.attendanceDate)}</span>
        ) : (
          <div>
            <div>Due {dateLabel(record.dueDate)}</div>
            <div className="text-xs text-slate-500">
              Installment {record.installmentNumber} · PKR {Number(record.amountDue || 0).toLocaleString("en-PK")}
            </div>
          </div>
        ),
    },
    {
      title: "Parent WhatsApp",
      key: "whatsapp",
      width: 200,
      render: (_, record) => (
        <div className="flex items-center gap-2">
          <span className={!record.student?.parentWhatsAppNumber ? "text-rose-600" : record.student?.parentWhatsAppOptIn ? "text-slate-700" : "text-amber-700"}>
            {!record.student?.parentWhatsAppNumber
              ? "Number required"
              : record.student?.parentWhatsAppOptIn
                ? record.student.parentWhatsAppNumber
                : "Opt-in required"}
          </span>
          {canUpdate && (
            <Button
              size="small"
              onClick={() => {
                setPhoneModal(record);
                setPhoneValue(record.student?.parentWhatsAppNumber || "");
                setParentOptIn(record.student?.parentWhatsAppOptIn === true);
              }}
            >
              {record.student?.parentWhatsAppNumber ? "Edit" : "Add"}
            </Button>
          )}
        </div>
      ),
    },
    {
      title: "Status",
      dataIndex: "status",
      key: "status",
      width: 110,
      render: (value, record) => (
        <Tooltip title={record.lastError || value}>
          <Tag color={statusColor[value]}>{value}</Tag>
        </Tooltip>
      ),
    },
    {
      title: "Created",
      dataIndex: "createdAt",
      key: "createdAt",
      width: 130,
      render: dateLabel,
    },
    {
      title: "Actions",
      key: "actions",
      fixed: "right",
      width: 150,
      render: (_, record) => (
        <Space size="small">
          <Tooltip title="Preview message">
            <Button
              aria-label="Preview notification"
              icon={<Eye size={16} />}
              onClick={() => setPreview(record)}
            />
          </Tooltip>
          {canUpdate && ["pending", "failed"].includes(record.status) && (
            <Button size="small" onClick={() => handleDismiss(record)}>
              Dismiss
            </Button>
          )}
        </Space>
      ),
    },
  ], [canUpdate, handleDismiss]);

  const rowSelection = {
    selectedRowKeys: selectedIds,
    onChange: (keys) => setSelectedIds(keys),
    getCheckboxProps: (record) => ({
      disabled:
        !canSend ||
        !["pending", "failed"].includes(record.status) ||
        !record.student?.parentWhatsAppNumber ||
        record.student?.parentWhatsAppOptIn !== true,
    }),
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-2xl bg-primary p-5 text-white shadow-sm md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2 text-accent">
            <BellRing size={22} />
            <span className="text-sm font-semibold uppercase tracking-wide">Family communication</span>
          </div>
          <h1 className="mb-1 mt-2 text-2xl font-bold text-white">Notifications</h1>
          <p className="m-0 max-w-2xl text-sm text-blue-100">
            Review automatic absence and upcoming-fee reminders before sending them to parents on WhatsApp.
          </p>
        </div>
        <Space wrap>
          <Button
            icon={<RefreshCw size={16} />}
            onClick={() => loadNotifications(1)}
            loading={loading}
          >
            Refresh
          </Button>
          {canGenerate && (
            <Button
              type="primary"
              icon={<BellRing size={16} />}
              onClick={handleGenerate}
              loading={generating}
            >
              Generate now
            </Button>
          )}
        </Space>
      </div>

      <Alert
        type="info"
        showIcon
        message="WhatsApp is sent only after an authorized user selects notifications and confirms Send."
        description="Automatic messages use approved WhatsApp Cloud API templates. Configure provider credentials, template names, and matching template variables on the backend before sending."
      />

      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          { label: "Awaiting review", value: stats.pending || 0, icon: BellRing, color: "text-amber-600" },
          { label: "Sent", value: stats.sent || 0, icon: CheckCircle2, color: "text-emerald-600" },
          { label: "Failed / retry", value: stats.failed || 0, icon: MessageCircle, color: "text-rose-600" },
          { label: "Sending", value: stats.sending || 0, icon: Send, color: "text-blue-600" },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.label} className="rounded-xl shadow-sm">
              <Statistic
                title={<span className="text-slate-500">{item.label}</span>}
                value={item.value}
                prefix={<Icon size={18} className={item.color} />}
              />
            </Card>
          );
        })}
      </div>

      <Card className="rounded-2xl shadow-sm">
        <div className="mb-4 flex flex-col gap-3 xl:flex-row xl:items-center xl:justify-between">
          <div className="flex flex-1 flex-wrap gap-2">
            <Input
              allowClear
              prefix={<Search size={16} className="text-slate-400" />}
              placeholder="Search student, registration, batch or course"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              className="w-full md:max-w-sm"
            />
            <Select
              value={type}
              onChange={setType}
              className="min-w-[170px]"
              options={[
                { value: "all", label: "All notification types" },
                { value: "attendance_absent", label: "Attendance absent" },
                { value: "fee_due", label: "Fee reminders" },
              ]}
            />
            <Select
              value={status}
              onChange={setStatus}
              className="min-w-[150px]"
              options={[
                { value: "all", label: "All statuses" },
                { value: "pending", label: "Awaiting review" },
                { value: "failed", label: "Failed / retry" },
                { value: "sent", label: "Sent" },
                { value: "sending", label: "Sending" },
                { value: "dismissed", label: "Dismissed" },
              ]}
            />
          </div>
          <Space wrap>
            <span className="text-sm text-slate-500">
              {selectedIds.length} selected
              {selectedIds.length > 50 ? " (maximum 50 per send)" : ""}
            </span>
            {canSend && (
              <Button
                type="primary"
                icon={<Send size={16} />}
                disabled={!selectedIds.length || selectedIds.length > 50}
                loading={sending}
                onClick={handleSend}
              >
                Send selected
              </Button>
            )}
          </Space>
        </div>

        <Table
          rowKey="_id"
          rowSelection={rowSelection}
          columns={columns}
          dataSource={rows}
          loading={loading}
          locale={{ emptyText: <Empty description="No notifications match these filters" /> }}
          scroll={{ x: 1250 }}
          pagination={{
            current: pagination.current,
            pageSize: PAGE_SIZE,
            total: pagination.total,
            showSizeChanger: false,
            showTotal: (total) => `${total} notification${total === 1 ? "" : "s"}`,
            onChange: (page) => loadNotifications(page),
          }}
        />
      </Card>

      <Modal
        title="Notification preview"
        open={Boolean(preview)}
        onCancel={() => setPreview(null)}
        footer={<Button onClick={() => setPreview(null)}>Close</Button>}
      >
        {preview && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 gap-3 rounded-xl bg-slate-50 p-4 sm:grid-cols-2">
              <div><UserRound size={15} className="mr-1 inline" />{preview.studentName}</div>
              <div>{preview.fatherName || "Parent/guardian not recorded"}</div>
              <div>
                {preview.type === "attendance_absent" ? (
                  <><CalendarDays size={15} className="mr-1 inline" />{dateLabel(preview.attendanceDate)}</>
                ) : (
                  <><CircleDollarSign size={15} className="mr-1 inline" />Due {dateLabel(preview.dueDate)}</>
                )}
              </div>
              <div>
                {preview.student?.parentWhatsAppNumber || "WhatsApp number not added"}
                {preview.student?.parentWhatsAppNumber && !preview.student?.parentWhatsAppOptIn
                  ? " · Opt-in required"
                  : ""}
              </div>
            </div>
            <div>
              <div className="mb-1 text-sm font-semibold text-slate-600">Message preview</div>
              <div className="whitespace-pre-wrap rounded-xl border border-slate-200 p-4 text-slate-700">
                {preview.message}
              </div>
            </div>
            {preview.lastError && (
              <Alert type="warning" showIcon message={preview.lastError} />
            )}
            <p className="m-0 text-xs text-slate-500">
              The WhatsApp provider sends the configured approved template with matching student details.
            </p>
          </div>
        )}
      </Modal>

      <Modal
        title={phoneModal?.student?.parentWhatsAppNumber ? "Update parent WhatsApp number" : "Add parent WhatsApp number"}
        open={Boolean(phoneModal)}
        onCancel={() => setPhoneModal(null)}
        onOk={handleSavePhone}
        confirmLoading={savingPhone}
        okText="Save number"
      >
        <p className="text-sm text-slate-600">
          {phoneModal?.studentName} · Enter the parent/guardian number in international format.
        </p>
        <Input
          autoComplete="tel"
          placeholder="+923001234567"
          value={phoneValue}
          onChange={(event) => handlePhoneNumberChange(event.target.value)}
          onPressEnter={handleSavePhone}
        />
        <p className="mb-0 mt-2 text-xs text-slate-500">
          Include the country code (for example, +92). The number is saved to this student’s profile.
        </p>
        <Checkbox
          className="mt-4"
          checked={parentOptIn}
          onChange={(event) => setParentOptIn(event.target.checked)}
        >
          Parent/guardian has agreed to receive WhatsApp messages from the academy
        </Checkbox>
      </Modal>
    </div>
  );
};

export default Notifications;
