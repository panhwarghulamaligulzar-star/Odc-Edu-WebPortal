import React, { useEffect, useMemo, useState } from "react";
import {
  Button,
  Card,
  Checkbox,
  Empty,
  Input,
  InputNumber,
  message,
  Modal,
  Select,
  Table,
  Tag,
  Upload,
} from "antd";
import {
  CloseOutlined,
  DeleteOutlined,
  DownloadOutlined,
  EditOutlined,
  EyeOutlined,
  PlusOutlined,
  UploadOutlined,
} from "@ant-design/icons";
import * as XLSX from "xlsx";
import dayjs from "dayjs";
import jsPDF from "jspdf";
import autoTable from "jspdf-autotable";
import { useModulePermissions } from "../../hooks/usePermissions";
import {
  deleteQuestionBankItem,
  deleteSyllabus,
  getQuestionBank,
  getSyllabi,
  getTestStudioOptions,
  importQuestionBank,
  saveQuestionBankItem,
  saveSyllabus,
  updateQuestionBankItem,
  updateSyllabus,
} from "../../services/testStudioService";

const questionTypeOptions = [
  { label: "MCQ - Single Correct", value: "mcq_single" },
  { label: "MCQ - Multiple Select", value: "mcq_multiple" },
  { label: "True / False", value: "true_false" },
  { label: "Short Answer", value: "short_answer" },
  { label: "Long Answer / Essay", value: "long_answer" },
  { label: "Fill in the Blanks", value: "fill_blank" },
];

const emptyQuestion = (questionType = "mcq_single") => ({
  questionType,
  difficulty: "medium",
  questionText: "",
  options:
    questionType === "true_false"
      ? [
          { text: "True", isCorrect: true },
          { text: "False", isCorrect: false },
        ]
      : [
          { text: "", isCorrect: false },
          { text: "", isCorrect: false },
        ],
  correctAnswers: [],
  modelAnswer: "",
  explanation: "",
  marks: 1,
  tags: [],
});

const QuestionBank = () => {
  const permissions = useModulePermissions("test_studio");
  const [options, setOptions] = useState([]);
  const [syllabi, setSyllabi] = useState([]);
  const [questions, setQuestions] = useState([]);
  const [courseId, setCourseId] = useState("");
  const [syllabusId, setSyllabusId] = useState("");
  const [chapterName, setChapterName] = useState("");
  const [loading, setLoading] = useState(false);
  const [syllabusModal, setSyllabusModal] = useState(false);
  const [editingSyllabus, setEditingSyllabus] = useState(null);
  const [syllabusForm, setSyllabusForm] = useState({
    title: "",
    description: "",
    allowedQuestionTypes: ["mcq_single"],
    chapters: [],
  });
  const [chapterNameInput, setChapterNameInput] = useState("");
  const [questionModal, setQuestionModal] = useState(false);
  const [viewModal, setViewModal] = useState(false);
  const [importSummaryModal, setImportSummaryModal] = useState(false);
  const [importSummary, setImportSummary] = useState(null);
  const [editingQuestion, setEditingQuestion] = useState(null);
  const [viewQuestion, setViewQuestion] = useState(null);
  const [questionForm, setQuestionForm] = useState(emptyQuestion());

  const courseOptions = useMemo(
    () =>
      (options.courses || options || []).map((course) => ({
        value: course._id,
        label: course.courseName || course.label || course.courseId,
      })),
    [options],
  );

  const selectedSyllabus = syllabi.find((item) => item._id === syllabusId);
  const chapterOptions = (selectedSyllabus?.chapters || [])
    .slice()
    .sort((a, b) => (a.order || 0) - (b.order || 0))
    .map((chapter) => ({ value: chapter.title, label: chapter.title }));

  const loadOptions = async () => {
    const response = await getTestStudioOptions();
    setOptions(response.data || {});
  };

  const loadSyllabi = async () => {
    if (!courseId) {
      setSyllabi([]);
      setSyllabusId("");
      return;
    }
    setLoading(true);
    try {
      const response = await getSyllabi({ courseId });
      setSyllabi(response.data || []);
    } catch (error) {
      message.error(error.message || "Failed to load syllabi");
    } finally {
      setLoading(false);
    }
  };

  const loadQuestions = async () => {
    if (!courseId) {
      setQuestions([]);
      return;
    }
    setLoading(true);
    try {
      const response = await getQuestionBank({
        courseId,
        syllabus: syllabusId || undefined,
        chapter: chapterName || undefined,
      });
      setQuestions(response.data || []);
    } catch (error) {
      message.error(error.message || "Failed to load questions");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadOptions();
  }, []);

  useEffect(() => {
    loadSyllabi();
  }, [courseId]);

  useEffect(() => {
    loadQuestions();
  }, [courseId, syllabusId, chapterName]);

  const openSyllabusModal = (syllabus = null) => {
    setEditingSyllabus(syllabus);
    setSyllabusForm(
      syllabus
        ? {
            title: syllabus.title,
            description: syllabus.description || "",
            allowedQuestionTypes: syllabus.allowedQuestionTypes || [],
            chapters: syllabus.chapters || [],
          }
        : {
            title: "",
            description: "",
            allowedQuestionTypes: ["mcq_single"],
            chapters: [],
          },
    );
    setChapterNameInput("");
    setSyllabusModal(true);
  };

  const saveSyllabusModal = async () => {
    if (!courseId) return message.warning("Select a course first.");
    if (!syllabusForm.title.trim()) return message.warning("Enter a syllabus title.");
    if (!syllabusForm.allowedQuestionTypes.length) return message.warning("Select at least one question type.");
    if (!syllabusForm.chapters.length) return message.warning("Add at least one chapter.");
    try {
      const payload = {
        courseId,
        title: syllabusForm.title,
        description: syllabusForm.description,
        allowedQuestionTypes: syllabusForm.allowedQuestionTypes,
        chapters: syllabusForm.chapters,
      };
      if (editingSyllabus) {
        await updateSyllabus(editingSyllabus._id, payload);
        message.success("Syllabus updated");
      } else {
        await saveSyllabus(payload);
        message.success("Syllabus created");
      }
      setSyllabusModal(false);
      await loadSyllabi();
    } catch (error) {
      message.error(error.message || "Failed to save syllabus");
    }
  };

  const addChapter = () => {
    const title = chapterNameInput.trim();
    if (!title) return;
    if (syllabusForm.chapters.some((chapter) => chapter.title.toLowerCase() === title.toLowerCase())) {
      message.warning("This chapter already exists.");
      return;
    }
    setSyllabusForm((current) => ({
      ...current,
      chapters: [...current.chapters, { title, description: "", order: current.chapters.length }],
    }));
    setChapterNameInput("");
  };

  const removeSyllabus = (syllabus) => {
    Modal.confirm({
      title: "Delete syllabus?",
      content: "Its chapters and questions will be deleted.",
      okType: "danger",
      onOk: async () => {
        await deleteSyllabus(syllabus._id);
        message.success("Syllabus deleted");
        await loadSyllabi();
        setSyllabusId("");
        setChapterName("");
      },
    });
  };

  const openQuestionModal = (question = null) => {
    if (!selectedSyllabus) return message.warning("Select a syllabus first.");
    if (!chapterName) return message.warning("Select a chapter first.");
    setEditingQuestion(question);
    setQuestionForm(
      question
        ? {
            questionType: question.questionType,
            difficulty: question.difficulty || "medium",
            questionText: question.questionText,
            options: question.options?.length ? question.options : emptyQuestion(question.questionType).options,
            correctAnswers: question.correctAnswers || [],
            modelAnswer: question.modelAnswer || "",
            explanation: question.explanation || "",
            marks: question.defaultMarks || 1,
            tags: question.tags || [],
          }
        : emptyQuestion(selectedSyllabus.allowedQuestionTypes?.[0] || "mcq_single"),
    );
    setQuestionModal(true);
  };

  const saveQuestion = async () => {
    if (!questionForm.questionText.trim()) return message.warning("Enter question text.");
    if (!selectedSyllabus.allowedQuestionTypes.includes(questionForm.questionType)) {
      return message.warning("This question type is not allowed by the selected syllabus.");
    }
    if (["mcq_single", "mcq_multiple", "true_false"].includes(questionForm.questionType)) {
      const validOptions = questionForm.options.filter((option) => option.text.trim());
      const correctOptions = validOptions.filter((option) => option.isCorrect);
      if (validOptions.length < 2) return message.warning("Add at least two options.");
      if (!correctOptions.length) return message.warning("Select at least one correct answer.");
      if (questionForm.questionType === "mcq_single" && correctOptions.length !== 1) {
        return message.warning("Select exactly one correct answer.");
      }
    }
    try {
      const payload = {
        courseId,
        syllabusId,
        chapter: chapterName,
        question: questionForm,
      };
      if (editingQuestion) {
        await updateQuestionBankItem(editingQuestion._id, payload);
        message.success("Question updated");
      } else {
        await saveQuestionBankItem(payload);
        message.success("Question added");
      }
      setQuestionModal(false);
      await loadQuestions();
    } catch (error) {
      message.error(error.message || "Failed to save question");
    }
  };

  const removeQuestion = (question) => {
    Modal.confirm({
      title: "Delete question?",
      okType: "danger",
      onOk: async () => {
        await deleteQuestionBankItem(question._id);
        message.success("Question deleted");
        await loadQuestions();
      },
    });
  };

  const downloadTemplate = () => {
    if (!selectedSyllabus) return message.warning("Select a syllabus first.");
    if (!chapterName) return message.warning("Select a chapter first.");
    const selectedTypes = selectedSyllabus.allowedQuestionTypes || [];
    const rows = selectedTypes.map((questionType) => {
      const row = {
        Chapter: chapterName,
        Question: "",
        Type: questionType,
        Difficulty: "medium",
        Marks: 1,
        "Option A": "",
        "Option B": "",
        "Option C": "",
        "Option D": "",
        "Correct Answer": "",
        "Model Answer": "",
        Explanation: "",
        Tags: "",
      };
      if (questionType === "mcq_single") {
        return { ...row, Question: "Which option is correct?", "Option A": "Option 1", "Option B": "Option 2", "Option C": "Option 3", "Option D": "Option 4", "Correct Answer": "A" };
      }
      if (questionType === "mcq_multiple") {
        return { ...row, Question: "Which options are correct?", "Option A": "Option 1", "Option B": "Option 2", "Option C": "Option 3", "Option D": "Option 4", "Correct Answer": "A, C" };
      }
      if (questionType === "true_false") {
        return { ...row, Question: "This statement is true.", "Option A": "True", "Option B": "False", "Correct Answer": "True" };
      }
      if (questionType === "short_answer") return { ...row, Question: "Write a short answer.", "Model Answer": "Expected answer" };
      if (questionType === "long_answer") return { ...row, Question: "Write a detailed answer.", "Model Answer": "Marking guideline" };
      return { ...row, Question: "Complete the blank: ____", "Model Answer": "Expected answer" };
    });
    const workbook = XLSX.utils.book_new();
    const sheet = XLSX.utils.json_to_sheet(rows);
    sheet["!cols"] = [{ wch: 22 }, { wch: 42 }, { wch: 18 }, { wch: 12 }, { wch: 10 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 18 }, { wch: 22 }, { wch: 32 }, { wch: 28 }, { wch: 20 }];
    XLSX.utils.book_append_sheet(workbook, sheet, "Questions");
    XLSX.writeFile(workbook, "question-bank-template.xlsx");
  };

  const downloadQuestionNotesPdf = () => {
    if (!selectedSyllabus || !chapterName) {
      message.warning("Select a syllabus and chapter first.");
      return;
    }
    if (!questions.length) {
      message.info("There are no questions in this chapter to export.");
      return;
    }

    try {
      const courseName =
        courseOptions.find((option) => option.value === courseId)?.label || "Course";
      const doc = new jsPDF({ unit: "mm", format: "a4" });
      const pageWidth = doc.internal.pageSize.getWidth();
      const correctAnswersFor = (question) => {
        const answerKeys = new Set((question.correctAnswers || []).map((answer) => String(answer).toLowerCase()));
        return (question.options || []).filter((option, index) =>
          option.isCorrect ||
          answerKeys.has(String(option._id || "").toLowerCase()) ||
          answerKeys.has(String.fromCharCode(97 + index)) ||
          answerKeys.has(String(option.text || "").toLowerCase()),
        );
      };

      doc.setProperties({
        title: `${selectedSyllabus.title} - ${chapterName} Question Notes`,
        subject: "Question Bank notes",
      });
      doc.setFont("helvetica", "bold");
      doc.setFontSize(17);
      doc.text("Question Bank Notes", 14, 17);
      doc.setFont("helvetica", "normal");
      doc.setFontSize(10);
      doc.text(`Course: ${courseName}`, 14, 25);
      doc.text(`Syllabus: ${selectedSyllabus.title}`, 14, 31);
      doc.text(`Chapter: ${chapterName}`, 14, 37);
      doc.text(`Questions: ${questions.length}`, pageWidth - 14, 25, { align: "right" });
      doc.text(`Generated: ${dayjs().format("DD MMM YYYY, hh:mm A")}`, pageWidth - 14, 31, { align: "right" });

      autoTable(doc, {
        startY: 43,
        margin: { left: 14, right: 14 },
        head: [["#", "Question and options", "Answers / notes", "Marks"]],
        body: questions.map((question, index) => {
          const correctOptions = correctAnswersFor(question);
          const optionLines = (question.options || []).map(
            (option, optionIndex) =>
              `${String.fromCharCode(65 + optionIndex)}. ${option.text || ""}`,
          );
          const noteLines = [
            `Type: ${questionTypeOptions.find((item) => item.value === question.questionType)?.label || question.questionType}`,
            `Difficulty: ${question.difficulty || "medium"}`,
            correctOptions.length
              ? `Correct: ${correctOptions.map((option) => option.text).join(", ")}`
              : "",
            question.modelAnswer ? `Model answer: ${question.modelAnswer}` : "",
            question.explanation ? `Explanation: ${question.explanation}` : "",
          ].filter(Boolean);

          return [
            String(index + 1),
            [question.questionText, ...optionLines].filter(Boolean).join("\n"),
            noteLines.join("\n"),
            String(question.defaultMarks || 1),
          ];
        }),
        theme: "grid",
        styles: {
          font: "helvetica",
          fontSize: 9,
          cellPadding: 3,
          overflow: "linebreak",
          valign: "top",
        },
        headStyles: { fillColor: [1, 19, 76] },
        columnStyles: {
          0: { cellWidth: 10, halign: "center" },
          1: { cellWidth: 80 },
          2: { cellWidth: 72 },
          3: { cellWidth: 20, halign: "center" },
        },
      });

      const filePart = `${selectedSyllabus.title}-${chapterName}`
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .replace(/\s+/g, "-");
      doc.save(`question-notes-${filePart}.pdf`);
    } catch (error) {
      console.error("Failed to export Question Bank notes PDF", error);
      message.error("Could not create the Question Bank PDF.");
    }
  };

  const importExcel = async (file) => {
    if (!courseId || !syllabusId || !chapterName) {
      message.warning("Select course, syllabus, and chapter first.");
      return Upload.LIST_IGNORE;
    }
    try {
      const response = await importQuestionBank({
        file,
        courseId,
        syllabusId,
        chapter: chapterName,
        topic: selectedSyllabus.title,
      });
      setImportSummary(response.data || null);
      setImportSummaryModal(true);
      if (response.data?.imported) {
        message.success(`${response.data.imported} question${response.data.imported === 1 ? "" : "s"} imported`);
      } else {
        message.warning("No questions were imported");
      }
      await loadQuestions();
    } catch (error) {
      message.error(error.message || "Excel import failed");
    }
    return Upload.LIST_IGNORE;
  };

  const columns = [
    { title: "Question", dataIndex: "questionText", ellipsis: true },
    {
      title: "Type",
      dataIndex: "questionType",
      render: (value) => questionTypeOptions.find((item) => item.value === value)?.label || value,
      width: 180,
    },
    { title: "Difficulty", dataIndex: "difficulty", width: 110 },
    { title: "Marks", dataIndex: "defaultMarks", width: 80 },
    {
      title: "Actions",
      width: 180,
      render: (_, question) => (
        <div className="flex gap-1">
          <Button size="small" icon={<EyeOutlined />} onClick={() => { setViewQuestion(question); setViewModal(true); }} />
          {permissions.update ? <Button size="small" icon={<EditOutlined />} onClick={() => openQuestionModal(question)} /> : null}
          {permissions.delete ? <Button size="small" danger icon={<DeleteOutlined />} onClick={() => removeQuestion(question)} /> : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Question Bank</h1>
          <p className="text-sm text-slate-500">Build reusable syllabus, chapter, and question libraries.</p>
        </div>
        {permissions.create ? (
          <Button type="primary" icon={<PlusOutlined />} onClick={() => openSyllabusModal()} disabled={!courseId}>
            Add Syllabus
          </Button>
        ) : null}
      </div>

      <Card className="rounded-2xl">
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <Select
            size="large"
            allowClear
            placeholder="Select course"
            value={courseId || undefined}
            options={courseOptions}
            onChange={(value) => {
              setCourseId(value || "");
              setSyllabusId("");
              setChapterName("");
            }}
          />
          <Select
            size="large"
            allowClear
            placeholder="Select syllabus"
            value={syllabusId || undefined}
            options={syllabi.map((item) => ({ value: item._id, label: item.title }))}
            onChange={(value) => {
              setSyllabusId(value || "");
              setChapterName("");
            }}
            disabled={!courseId}
          />
          <Select
            size="large"
            allowClear
            placeholder="Select chapter"
            value={chapterName || undefined}
            options={chapterOptions}
            onChange={(value) => setChapterName(value || "")}
            disabled={!syllabusId}
          />
        </div>
      </Card>

      {selectedSyllabus ? (
        <Card
          className="rounded-2xl"
          title={selectedSyllabus.title}
          extra={
            <div className="flex gap-2">
              {permissions.update ? <Button icon={<EditOutlined />} onClick={() => openSyllabusModal(selectedSyllabus)}>Edit</Button> : null}
              {permissions.delete ? <Button danger icon={<DeleteOutlined />} onClick={() => removeSyllabus(selectedSyllabus)}>Delete</Button> : null}
            </div>
          }
        >
          <div className="flex flex-wrap gap-2">
            {(selectedSyllabus.allowedQuestionTypes || []).map((type) => (
              <Tag key={type} color="blue">
                {questionTypeOptions.find((item) => item.value === type)?.label || type}
              </Tag>
            ))}
          </div>
        </Card>
      ) : null}

      <Card className="rounded-2xl">
        <div className="mb-4 flex flex-wrap gap-2">
          <Button icon={<PlusOutlined />} type="primary" disabled={!chapterName} onClick={() => openQuestionModal()}>
            Add Question
          </Button>
          <Button icon={<DownloadOutlined />} disabled={!chapterName} onClick={downloadTemplate}>
            Download Excel Template
          </Button>
          <Button
            icon={<DownloadOutlined />}
            disabled={!chapterName || !questions.length}
            onClick={downloadQuestionNotesPdf}
          >
            Download Notes PDF
          </Button>
          <Upload accept=".xlsx,.xls,.csv" beforeUpload={importExcel} showUploadList={false}>
            <Button icon={<UploadOutlined />} disabled={!chapterName}>
              Upload Excel
            </Button>
          </Upload>
        </div>
        {courseId && syllabusId && chapterName ? (
          <Table
            rowKey="_id"
            loading={loading}
            columns={columns}
            dataSource={questions}
            locale={{ emptyText: <Empty description="No questions in this chapter" /> }}
            pagination={{ pageSize: 10 }}
          />
        ) : (
          <Empty description="Select a course, syllabus, and chapter to view questions" />
        )}
      </Card>

      <Modal
        open={syllabusModal}
        title={editingSyllabus ? "Edit Syllabus" : "Create Syllabus"}
        onCancel={() => setSyllabusModal(false)}
        onOk={saveSyllabusModal}
        width={760}
      >
        <div className="space-y-4">
          <Input
            value={syllabusForm.title}
            onChange={(event) => setSyllabusForm((current) => ({ ...current, title: event.target.value }))}
            placeholder="Syllabus name"
          />
          <Input.TextArea
            rows={2}
            value={syllabusForm.description}
            onChange={(event) => setSyllabusForm((current) => ({ ...current, description: event.target.value }))}
            placeholder="Syllabus description"
          />
          <div>
            <div className="mb-2 font-semibold">Allowed Question Types</div>
            <Checkbox.Group
              options={questionTypeOptions}
              value={syllabusForm.allowedQuestionTypes}
              onChange={(values) => setSyllabusForm((current) => ({ ...current, allowedQuestionTypes: values }))}
            />
          </div>
          <div>
            <div className="mb-2 font-semibold">Chapters</div>
            <div className="flex gap-2">
              <Input
                value={chapterNameInput}
                onChange={(event) => setChapterNameInput(event.target.value)}
                onPressEnter={addChapter}
                placeholder="Chapter name"
              />
              <Button onClick={addChapter}>Add Chapter</Button>
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {syllabusForm.chapters.map((chapter, index) => (
                <Tag
                  key={chapter._id || chapter.title}
                  closable
                  onClose={() =>
                    setSyllabusForm((current) => ({
                      ...current,
                      chapters: current.chapters.filter((_, chapterIndex) => chapterIndex !== index),
                    }))
                  }
                >
                  {chapter.title}
                </Tag>
              ))}
            </div>
          </div>
        </div>
      </Modal>

      <Modal
        open={questionModal}
        title={editingQuestion ? "Edit Question" : "Add Question"}
        onCancel={() => setQuestionModal(false)}
        onOk={saveQuestion}
        width={780}
      >
        <div className="space-y-3">
          <Select
            value={questionForm.questionType}
            options={(selectedSyllabus?.allowedQuestionTypes || []).map((value) =>
              questionTypeOptions.find((item) => item.value === value),
            ).filter(Boolean)}
            onChange={(value) => setQuestionForm((current) => ({
              ...emptyQuestion(value),
              difficulty: current.difficulty,
              marks: current.marks,
            }))}
          />
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            <Select
              value={questionForm.difficulty}
              options={[
                { value: "easy", label: "Easy" },
                { value: "medium", label: "Medium" },
                { value: "hard", label: "Hard" },
              ]}
              onChange={(value) => setQuestionForm((current) => ({ ...current, difficulty: value }))}
            />
            <InputNumber
              className="w-full"
              min={0.25}
              step={0.25}
              value={questionForm.marks}
              onChange={(value) => setQuestionForm((current) => ({ ...current, marks: value || 1 }))}
              addonBefore="Marks"
            />
          </div>
          <Input.TextArea
            rows={3}
            value={questionForm.questionText}
            onChange={(event) => setQuestionForm((current) => ({ ...current, questionText: event.target.value }))}
            placeholder="Question text"
          />
          {["mcq_single", "mcq_multiple", "true_false"].includes(questionForm.questionType) ? (
            <div className="space-y-2">
              {questionForm.options.map((option, index) => (
                <div className="flex items-center gap-2" key={index}>
                  <Checkbox
                    checked={option.isCorrect}
                    onChange={(event) =>
                      setQuestionForm((current) => ({
                        ...current,
                        options: current.options.map((item, itemIndex) => ({
                          ...item,
                          isCorrect:
                            questionForm.questionType === "mcq_single" || questionForm.questionType === "true_false"
                              ? itemIndex === index
                                ? event.target.checked
                                : false
                              : itemIndex === index
                                ? event.target.checked
                                : item.isCorrect,
                        })),
                      }))
                    }
                  />
                  <Input
                    value={option.text}
                    disabled={questionForm.questionType === "true_false"}
                    onChange={(event) =>
                      setQuestionForm((current) => ({
                        ...current,
                        options: current.options.map((item, itemIndex) =>
                          itemIndex === index ? { ...item, text: event.target.value } : item,
                        ),
                      }))
                    }
                  />
                  {questionForm.questionType !== "true_false" ? (
                    <Button
                      type="text"
                      danger
                      aria-label={`Remove option ${index + 1}`}
                      title={`Remove option ${index + 1}`}
                      icon={<CloseOutlined />}
                      disabled={questionForm.options.length <= 2}
                      onClick={() =>
                        setQuestionForm((current) => {
                          if (current.options.length <= 2) return current;
                          const removedWasCorrect = current.options[index]?.isCorrect;
                          const nextOptions = current.options.filter((_, itemIndex) => itemIndex !== index);
                          if (
                            removedWasCorrect &&
                            current.questionType === "mcq_single"
                          ) {
                            return {
                              ...current,
                              options: nextOptions.map((item, itemIndex) => ({
                                ...item,
                                isCorrect: itemIndex === 0 ? true : item.isCorrect,
                              })),
                            };
                          }
                          return { ...current, options: nextOptions };
                        })
                      }
                    />
                  ) : null}
                </div>
              ))}
              {questionForm.questionType !== "true_false" ? (
                <Button onClick={() => setQuestionForm((current) => ({ ...current, options: [...current.options, { text: "", isCorrect: false }] }))}>
                  Add Option
                </Button>
              ) : null}
            </div>
          ) : (
            <Input.TextArea
              rows={3}
              value={questionForm.modelAnswer}
              onChange={(event) => setQuestionForm((current) => ({ ...current, modelAnswer: event.target.value }))}
              placeholder="Model answer / marking guideline"
            />
          )}
          <Input.TextArea
            rows={2}
            value={questionForm.explanation}
            onChange={(event) => setQuestionForm((current) => ({ ...current, explanation: event.target.value }))}
            placeholder="Explanation (optional)"
          />
        </div>
      </Modal>

      <Modal
        open={importSummaryModal}
        title="Excel Import Summary"
        onCancel={() => setImportSummaryModal(false)}
        footer={<Button type="primary" onClick={() => setImportSummaryModal(false)}>Close</Button>}
        width={620}
      >
        {importSummary ? (
          <div className="space-y-4">
            <div className="grid grid-cols-3 gap-3">
              <Card size="small" className="text-center">
                <div className="text-2xl font-bold text-slate-900">{importSummary.totalRows || 0}</div>
                <div className="text-xs text-slate-500">Rows Found</div>
              </Card>
              <Card size="small" className="text-center">
                <div className="text-2xl font-bold text-green-600">{importSummary.imported || 0}</div>
                <div className="text-xs text-slate-500">Uploaded</div>
              </Card>
              <Card size="small" className="text-center">
                <div className="text-2xl font-bold text-red-500">{importSummary.skipped || 0}</div>
                <div className="text-xs text-slate-500">Skipped</div>
              </Card>
            </div>

            {importSummary.byType && Object.keys(importSummary.byType).length ? (
              <div>
                <div className="mb-2 font-semibold">Uploaded by Question Type</div>
                <div className="flex flex-wrap gap-2">
                  {Object.entries(importSummary.byType).map(([type, count]) => (
                    <Tag key={type} color="blue">
                      {questionTypeOptions.find((item) => item.value === type)?.label || type}: {count}
                    </Tag>
                  ))}
                </div>
              </div>
            ) : null}

            {importSummary.errors?.length ? (
              <div>
                <div className="mb-2 font-semibold text-red-600">Rows Not Imported</div>
                <div className="max-h-48 space-y-2 overflow-y-auto">
                  {importSummary.errors.map((error, index) => (
                    <div key={`${error.row}-${index}`} className="rounded-lg border border-red-100 bg-red-50 px-3 py-2 text-sm">
                      Row {error.row}: {error.reason}
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>

      <Modal
        open={viewModal}
        title="Question Details"
        onCancel={() => setViewModal(false)}
        footer={<Button onClick={() => setViewModal(false)}>Close</Button>}
        width={700}
      >
        {viewQuestion ? (
          <div className="space-y-3">
            <div className="text-base font-semibold">{viewQuestion.questionText}</div>
            <div className="flex gap-2">
              <Tag>{viewQuestion.difficulty}</Tag>
              <Tag>{viewQuestion.defaultMarks || 1} marks</Tag>
              <Tag>{questionTypeOptions.find((item) => item.value === viewQuestion.questionType)?.label}</Tag>
            </div>
            {viewQuestion.options?.length ? (
              <div className="space-y-2">
                {viewQuestion.options.map((option, index) => (
                  <div key={index} className={option.isCorrect ? "rounded-lg border border-green-300 bg-green-50 px-3 py-2" : "rounded-lg border px-3 py-2"}>
                    {option.text}
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-lg border bg-slate-50 px-3 py-2">{viewQuestion.modelAnswer || "No model answer"}</div>
            )}
            {viewQuestion.explanation ? <div><strong>Explanation:</strong> {viewQuestion.explanation}</div> : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default QuestionBank;
