import { useEffect, useState } from "react";
import {
  AlertCircle,
  Award,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Send,
  Sparkles,
  XCircle,
} from "lucide-react";

import aiLearningService from "../../services/aiLearningService";

function QuizGenerator({
  role = "student",
  selectedDocIds = [],
  subjectId = "",
  language = "English",
  hasReadyDocs = false,
  assignedClasses = [],
}) {
  const [questionCount, setQuestionCount] = useState(5);
  const [difficulty, setDifficulty] = useState("medium");
  const [questionType, setQuestionType] = useState("mcq");
  const [title, setTitle] = useState("");

  const [quizzes, setQuizzes] = useState([]);
  const [activeQuiz, setActiveQuiz] = useState(null);
  const [answers, setAnswers] = useState({});
  const [submissionResult, setSubmissionResult] = useState(null);

  // Teacher publish state
  const [publishCohortKey, setPublishCohortKey] = useState("");
  const [publishing, setPublishing] = useState(false);

  const [generating, setGenerating] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const loadQuizzes = async () => {
    try {
      const res = await aiLearningService.getQuizzes(role);
      setQuizzes(res?.quizzes || []);
    } catch {
      // ignore initial list failure
    }
  };

  useEffect(() => {
    loadQuizzes();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [role]);

  const handleGenerate = async (e) => {
    e.preventDefault();
    setError("");
    setSuccess("");
    setSubmissionResult(null);

    try {
      setGenerating(true);
      const res = await aiLearningService.generateQuiz(role, {
        documentIds: selectedDocIds,
        subjectId: subjectId && subjectId !== "all" ? subjectId : null,
        questionCount: Number(questionCount),
        difficulty,
        questionType,
        language,
        title: title.trim(),
      });
      if (res?.quiz) {
        setActiveQuiz(res.quiz);
        setAnswers({});
        setTitle("");
        await loadQuizzes();
      }
    } catch (err) {
      setError(
        err.response?.data?.message || "Failed to generate practice quiz."
      );
    } finally {
      setGenerating(false);
    }
  };

  const handleOpenQuiz = async (quizId) => {
    try {
      setError("");
      setSuccess("");
      setSubmissionResult(null);
      const res = await aiLearningService.getQuizById(role, quizId);
      setActiveQuiz(res?.quiz || null);
      setAnswers({});
    } catch (err) {
      setError(err.response?.data?.message || "Failed to load quiz.");
    }
  };

  const handleSubmitQuiz = async (e) => {
    e.preventDefault();
    if (!activeQuiz) return;

    try {
      setSubmitting(true);
      setError("");
      const payload = (activeQuiz.questions || []).map((q) => ({
        questionIndex: q.questionIndex,
        answer: answers[q.questionIndex] || "",
      }));
      const res = await aiLearningService.submitQuiz(activeQuiz._id, payload);
      setSubmissionResult(res);
      await loadQuizzes();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to submit quiz answers.");
    } finally {
      setSubmitting(false);
    }
  };

  const handleTeacherPublish = async () => {
    if (!activeQuiz || !publishCohortKey) {
      setError("Please select an assigned class cohort to publish this quiz.");
      return;
    }

    const cls = assignedClasses.find((c) => c._id === publishCohortKey);
    if (!cls) return;

    try {
      setPublishing(true);
      setError("");
      setSuccess("");
      const res = await aiLearningService.publishQuiz(activeQuiz._id, {
        title: activeQuiz.title,
        questions: activeQuiz.questions,
        course: cls.course,
        department: cls.department,
        academicYear: cls.academicYear,
        semester: cls.semester,
        section: cls.section,
        subjectName: cls.subject,
      });
      setActiveQuiz(res?.quiz || activeQuiz);
      setSuccess(
        `Quiz published! Notified ${res?.notifiedStudents || 0} student(s).`
      );
      await loadQuizzes();
    } catch (err) {
      setError(err.response?.data?.message || "Failed to publish quiz.");
    } finally {
      setPublishing(false);
    }
  };

  const updateTeacherQuestionField = (qIdx, field, val) => {
    setActiveQuiz((prev) => {
      if (!prev) return prev;
      const nextQuestions = prev.questions.map((q) =>
        q.questionIndex === qIdx ? { ...q, [field]: val } : q
      );
      return { ...prev, questions: nextQuestions };
    });
  };

  return (
    <div className="space-y-5">
      {/* Generator Card */}
      <form
        onSubmit={handleGenerate}
        className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold text-slate-900">
              <HelpCircle className="h-4 w-4 text-[#2160F5]" />
              AI Quiz Generator
            </h3>
            <p className="text-xs text-slate-500">
              Generate grounded MCQs, True/False, or Short-Answer quizzes from
              your study materials
            </p>
          </div>
          <button
            type="submit"
            disabled={generating || !hasReadyDocs}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#2160F5] px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
          >
            {generating ? (
              <RefreshCw className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Sparkles className="h-3.5 w-3.5" />
            )}
            {generating ? "Generating Quiz..." : "Generate Quiz"}
          </button>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Custom quiz title (optional)"
            className="rounded-xl border border-slate-200 px-3 py-2 text-xs outline-none focus:border-[#2160F5]"
          />
          <select
            value={questionType}
            onChange={(e) => setQuestionType(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#2160F5]"
          >
            <option value="mcq">Multiple Choice (MCQ)</option>
            <option value="true_false">True / False</option>
            <option value="short_answer">Short Answer</option>
            <option value="mixed">Mixed Types</option>
          </select>
          <select
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value)}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#2160F5]"
          >
            <option value="easy">Easy</option>
            <option value="medium">Medium</option>
            <option value="hard">Hard</option>
          </select>
          <select
            value={questionCount}
            onChange={(e) => setQuestionCount(Number(e.target.value))}
            className="rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs outline-none focus:border-[#2160F5]"
          >
            {[3, 5, 8, 10, 15].map((cnt) => (
              <option key={cnt} value={cnt}>
                {cnt} Questions
              </option>
            ))}
          </select>
        </div>
      </form>

      {error ? (
        <div className="flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs text-rose-700">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      ) : null}

      {success ? (
        <div className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-700">
          <CheckCircle2 className="h-4 w-4 shrink-0" />
          <span>{success}</span>
        </div>
      ) : null}

      {/* Saved / Published Quizzes Bar */}
      {quizzes.length > 0 ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-4 shadow-xs">
          <p className="mb-2.5 text-xs font-bold text-slate-700">
            Your & Published Practice Quizzes ({quizzes.length})
          </p>
          <div className="flex flex-wrap gap-2">
            {quizzes.map((q) => (
              <button
                key={q._id}
                type="button"
                onClick={() => handleOpenQuiz(q._id)}
                className={`rounded-xl border px-3 py-2 text-left text-xs transition cursor-pointer ${
                  activeQuiz?._id === q._id
                    ? "border-[#2160F5] bg-blue-50/70 text-[#2160F5]"
                    : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                }`}
              >
                <span className="font-semibold block">{q.title}</span>
                <span className="text-[10px] text-slate-500">
                  {q.totalQuestions} Qs · {q.difficulty}
                  {q.isPublishedToStudents ? " · Published" : ""}
                  {q.latestAttempt
                    ? ` · Last: ${q.latestAttempt.percentage}%`
                    : ""}
                </span>
              </button>
            ))}
          </div>
        </div>
      ) : null}

      {/* Active Quiz Interactive Runner / Teacher Reviewer */}
      {activeQuiz ? (
        <div className="rounded-2xl border border-slate-200/80 bg-white p-5 shadow-xs space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-3">
            <div>
              <h4 className="text-sm font-bold text-slate-900">
                {activeQuiz.title}
              </h4>
              <p className="text-[11px] text-slate-500">
                {activeQuiz.totalQuestions} Questions · Difficulty:{" "}
                {activeQuiz.difficulty}
              </p>
            </div>

            {role === "teacher" && assignedClasses.length > 0 ? (
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={publishCohortKey}
                  onChange={(e) => setPublishCohortKey(e.target.value)}
                  className="rounded-xl border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs outline-none"
                >
                  <option value="">Select class to publish...</option>
                  {assignedClasses.map((c) => (
                    <option key={c._id} value={c._id}>
                      {c.course} Sec {c.section} · {c.subject}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={publishing}
                  onClick={handleTeacherPublish}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50 cursor-pointer"
                >
                  <Send className="h-3.5 w-3.5" />
                  {publishing ? "Publishing..." : "Publish to Students"}
                </button>
              </div>
            ) : null}
          </div>

          {submissionResult ? (
            <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 text-emerald-800 font-bold text-sm">
                  <Award className="h-5 w-5" />
                  Score: {submissionResult.score} /{" "}
                  {submissionResult.totalQuestions} (
                  {submissionResult.percentage}%)
                </div>
              </div>

              <div className="space-y-3">
                {(submissionResult.results || []).map((r) => (
                  <div
                    key={r.questionIndex}
                    className="rounded-xl border border-slate-200 bg-white p-3.5 text-xs space-y-1.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-bold text-slate-900">
                        Q{r.questionIndex + 1}. {r.questionText}
                      </p>
                      {r.isCorrect ? (
                        <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600" />
                      ) : (
                        <XCircle className="h-4 w-4 shrink-0 text-rose-600" />
                      )}
                    </div>
                    <p className="text-slate-600">
                      Your answer:{" "}
                      <strong
                        className={
                          r.isCorrect ? "text-emerald-700" : "text-rose-700"
                        }
                      >
                        {r.studentAnswer || "No answer"}
                      </strong>
                    </p>
                    <p className="text-emerald-800">
                      Correct answer: <strong>{r.correctAnswer}</strong>
                    </p>
                    {r.explanation ? (
                      <p className="rounded-lg bg-slate-50 p-2 text-slate-600">
                        {r.explanation}
                      </p>
                    ) : null}
                    {r.sourceRef?.title ? (
                      <p className="text-[11px] text-[#2160F5]">
                        Source: {r.sourceRef.title} (Page{" "}
                        {r.sourceRef.pageNumber || 1})
                      </p>
                    ) : null}
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmitQuiz} className="space-y-4">
              {(activeQuiz.questions || []).map((q) => (
                <div
                  key={q.questionIndex}
                  className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs"
                >
                  {role === "teacher" ? (
                    <>
                      <input
                        type="text"
                        value={q.questionText}
                        onChange={(e) =>
                          updateTeacherQuestionField(
                            q.questionIndex,
                            "questionText",
                            e.target.value
                          )
                        }
                        className="w-full rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 font-bold text-slate-900"
                      />
                      {q.options?.length > 0 ? (
                        <p className="text-[11px] text-slate-600">
                          Options: {q.options.join(" | ")}
                        </p>
                      ) : null}
                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                        <input
                          type="text"
                          value={q.correctAnswer || ""}
                          onChange={(e) =>
                            updateTeacherQuestionField(
                              q.questionIndex,
                              "correctAnswer",
                              e.target.value
                            )
                          }
                          placeholder="Correct Answer"
                          className="rounded-lg border border-emerald-200 bg-white px-2.5 py-1.5 text-emerald-800"
                        />
                        <input
                          type="text"
                          value={q.explanation || ""}
                          onChange={(e) =>
                            updateTeacherQuestionField(
                              q.questionIndex,
                              "explanation",
                              e.target.value
                            )
                          }
                          placeholder="Explanation"
                          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-slate-700"
                        />
                      </div>
                    </>
                  ) : (
                    <>
                      <p className="font-bold text-slate-900">
                        Q{q.questionIndex + 1}. {q.questionText}
                      </p>

                      {q.type === "short_answer" ? (
                        <textarea
                          rows={2}
                          value={answers[q.questionIndex] || ""}
                          onChange={(e) =>
                            setAnswers((prev) => ({
                              ...prev,
                              [q.questionIndex]: e.target.value,
                            }))
                          }
                          placeholder="Write your concise answer..."
                          className="w-full rounded-xl border border-slate-200 bg-white p-2.5 text-xs outline-none focus:border-[#2160F5]"
                        />
                      ) : (
                        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                          {(q.options || []).map((opt) => {
                            const checked = answers[q.questionIndex] === opt;
                            return (
                              <label
                                key={opt}
                                className={`flex items-center gap-2 rounded-xl border px-3 py-2 cursor-pointer transition ${
                                  checked
                                    ? "border-[#2160F5] bg-blue-50 text-[#2160F5] font-semibold"
                                    : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                                }`}
                              >
                                <input
                                  type="radio"
                                  name={`q-${q.questionIndex}`}
                                  value={opt}
                                  checked={checked}
                                  onChange={() =>
                                    setAnswers((prev) => ({
                                      ...prev,
                                      [q.questionIndex]: opt,
                                    }))
                                  }
                                  className="accent-[#2160F5]"
                                />
                                <span>{opt}</span>
                              </label>
                            );
                          })}
                        </div>
                      )}
                    </>
                  )}
                </div>
              ))}

              {role === "student" ? (
                <div className="flex justify-end">
                  <button
                    type="submit"
                    disabled={submitting}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#2160F5] px-5 py-2.5 text-xs font-semibold text-white hover:bg-blue-700 disabled:opacity-50 cursor-pointer"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {submitting ? "Grading..." : "Submit Quiz Answers"}
                  </button>
                </div>
              ) : null}
            </form>
          )}
        </div>
      ) : null}
    </div>
  );
}

export default QuizGenerator;