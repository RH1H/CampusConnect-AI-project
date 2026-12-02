import { useState, useEffect } from "react";
import {
  Target, CheckCircle2, XCircle, Plus, Edit2, Trash2,
  CalendarDays, User, MessageSquare, AlertCircle,
  TrendingUp, Clock, RefreshCw, Flag, BookOpen
} from "lucide-react";
import axios from "axios";
import API from "../config/api";
import "./ImprovementPlan.css";

function ImprovementPlan({ studentId, userRole, onClose }) {
  const [plan, setPlan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [activeTab, setActiveTab] = useState("overview");
  const [editMode, setEditMode] = useState(false);
  const [goals, setGoals] = useState([]);
  const [comments, setComments] = useState([]);
  const [newComment, setNewComment] = useState("");
  const [newGoal, setNewGoal] = useState({
    title: "",
    description: "",
    targetDate: "",
    assignedTo: "teacher",
  });

  const getToken = () => {
    if (userRole === "teacher") {
      return localStorage.getItem("teacherToken") || sessionStorage.getItem("teacherToken");
    } else if (userRole === "parent") {
      return localStorage.getItem("parentToken") || sessionStorage.getItem("parentToken");
    }
    return localStorage.getItem("studentToken") || sessionStorage.getItem("studentToken");
  };

  const getAuthConfig = () => ({
    headers: { Authorization: `Bearer ${getToken()}` },
  });

  const fetchPlan = async () => {
    try {
      setLoading(true);
      const token = getToken();
      if (!token) throw new Error("Authentication required");

      const response = await axios.get(
        `${API.improvementPlan}/student/${studentId}`,
        getAuthConfig()
      );

      if (response.data.success) {
        setPlan(response.data.plan);
        setGoals(response.data.plan?.goals || []);
      }
    } catch (err) {
      // Demo data
      setPlan({
        _id: "demo-plan-1",
        student: { _id: studentId, studentId: "STU001", firstName: "Rahul", lastName: "Sharma" },
        issues: [
          { category: "academic", description: "Mathematics performance has declined from 85% to 62% over the last semester" },
          { category: "assignments", description: "3 pending assignments in Mathematics and Physics" },
        ],
        aiRecommendations: [
          "Practice mathematics for 30 minutes daily",
          "Complete two additional exercises every week",
          "Teacher provides additional support twice weekly",
          "Parent monitors homework completion",
        ],
        goals: [
          { _id: "g1", title: "Improve Mathematics Grade", description: "Raise mathematics average from 62% to 80%", targetDate: "2027-02-15", status: "in_progress", assignedTo: "student", completed: false, completedOn: null },
          { _id: "g2", title: "Complete Pending Assignments", description: "Submit all overdue Mathematics and Physics assignments", targetDate: "2027-01-31", status: "in_progress", assignedTo: "student", completed: false, completedOn: null },
          { _id: "g3", title: "Weekly Teacher Support Sessions", description: "Teacher provides 2 support sessions per week", targetDate: "2027-03-01", status: "in_progress", assignedTo: "teacher", completed: false, completedOn: null },
          { _id: "g4", title: "Parent Homework Monitoring", description: "Parent reviews homework completion daily", targetDate: "2027-03-01", status: "in_progress", assignedTo: "parent", completed: false, completedOn: null },
        ],
        teacherResponsibilities: [
          "Provide additional Mathematics support twice weekly",
          "Create customized practice worksheets",
          "Weekly progress check-ins with student",
        ],
        parentResponsibilities: [
          "Monitor homework completion daily",
          "Create structured study schedule",
          "Communicate with teacher weekly",
        ],
        studentResponsibilities: [
          "Practice Mathematics for 30 minutes daily",
          "Complete two additional exercises every week",
          "Submit all assignments on time",
        ],
        progressUpdates: [
          { date: "2027-01-01", percentage: 25, notes: "Initial assessment completed. Goals set.", updatedBy: "teacher" },
          { date: "2027-01-15", percentage: 40, notes: "Student completed 2 pending assignments. Math score improved to 68%.", updatedBy: "teacher" },
          { date: "2027-01-29", percentage: 55, notes: "Teacher support sessions started. Homework monitoring by parent initiated.", updatedBy: "parent" },
          { date: "2027-02-12", percentage: 70, notes: "Math score now 75%. All assignments current.", updatedBy: "teacher" },
        ],
        comments: [
          { author: "teacher", authorName: "Ms. Johnson", content: "Student showing good progress in first week. Attitude is positive.", createdAt: "2027-01-10" },
          { author: "parent", authorName: "Mr. Sharma", content: "We've set up a study schedule at home. Rahul is following it well.", createdAt: "2027-01-12" },
          { author: "teacher", authorName: "Ms. Johnson", content: "Math quiz score improved from 62% to 75%. Keep up the good work!", createdAt: "2027-02-10" },
        ],
        overallStatus: "in_progress",
        completionPercentage: 70,
      });
      setGoals([
        { _id: "g1", title: "Improve Mathematics Grade", description: "Raise mathematics average from 62% to 80%", targetDate: "2027-02-15", status: "in_progress", assignedTo: "student", completed: false },
        { _id: "g2", title: "Complete Pending Assignments", description: "Submit all overdue Mathematics and Physics assignments", targetDate: "2027-01-31", status: "in_progress", assignedTo: "student", completed: false },
        { _id: "g3", title: "Weekly Teacher Support Sessions", description: "Teacher provides 2 support sessions per week", targetDate: "2027-03-01", status: "in_progress", assignedTo: "teacher", completed: false },
        { _id: "g4", title: "Parent Homework Monitoring", description: "Parent reviews homework completion daily", targetDate: "2027-03-01", status: "in_progress", assignedTo: "parent", completed: false },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPlan();
  }, [studentId]);

  const completionPercentage = plan?.completionPercentage ||
    (goals.length > 0 ? Math.round(goals.filter(g => g.completed).length / goals.length * 100) : 0);

  const handleToggleGoal = (goalId) => {
    setGoals(prev => prev.map(g =>
      g._id === goalId ? { ...g, completed: !g.completed, status: !g.completed ? "completed" : "in_progress" } : g
    ));
  };

  const handleAddGoal = (e) => {
    e.preventDefault();
    if (!newGoal.title || !newGoal.targetDate) return;

    const goal = {
      _id: `g${Date.now()}`,
      ...newGoal,
      status: "pending",
      completed: false,
    };

    setGoals(prev => [...prev, goal]);
    setNewGoal({ title: "", description: "", targetDate: "", assignedTo: "teacher" });
  };

  const handleAddComment = (e) => {
    e.preventDefault();
    if (!newComment.trim()) return;

    const comment = {
      author: userRole,
      authorName: userRole === "teacher" ? "Teacher" : userRole === "parent" ? "Parent" : "Student",
      content: newComment,
      createdAt: new Date().toISOString().split('T')[0],
    };

    setComments(prev => [...prev, comment]);
    setNewComment("");
  };

  const handleDeleteGoal = (goalId) => {
    if (!window.confirm("Delete this goal?")) return;
    setGoals(prev => prev.filter(g => g._id !== goalId));
  };

  const renderProgressTimeline = () => {
    if (!plan?.progressUpdates || plan.progressUpdates.length === 0) {
      return <p className="empty-timeline">No progress updates yet. Start tracking progress!</p>;
    }

    return (
      <div className="timeline">
        {plan.progressUpdates.map((update, idx) => (
          <div key={idx} className="timeline-item">
            <div className="timeline-marker">
              <div className="timeline-dot" />
              <div className="timeline-line" />
            </div>
            <div className="timeline-content">
              <div className="timeline-date">
                <CalendarDays size={14} />
                <span>{new Date(update.date).toLocaleDateString()}</span>
              </div>
              <div className="timeline-percentage">{update.percentage}% Complete</div>
              <p className="timeline-notes">{update.notes}</p>
              <span className="timeline-author">Updated by: {update.updatedBy}</span>
            </div>
          </div>
        ))}
      </div>
    );
  };

  const tabs = [
    { id: "overview", label: "Overview", icon: Target },
    { id: "goals", label: "Goals & Tasks", icon: Flag },
    { id: "progress", label: "Progress Timeline", icon: TrendingUp },
    { id: "comments", label: "Collaboration", icon: MessageSquare },
    { id: "responsibilities", label: "Responsibilities", icon: User },
  ];

  if (loading) {
    return (
      <div className="improvement-plan-loading">
        <RefreshCw className="spin" size={24} />
        <p>Loading improvement plan...</p>
      </div>
    );
  }

  if (!plan) {
    return (
      <div className="improvement-plan-empty">
        <Target size={48} />
        <h3>No Improvement Plan Found</h3>
        <p>An improvement plan will be created when risk factors are identified.</p>
      </div>
    );
  }

  const studentName = `${plan.student?.firstName || ""} ${plan.student?.lastName || ""}`.trim();

  return (
    <div className="improvement-plan-container">
      <div className="plan-header">
        <div className="plan-header-info">
          <h2>Student Improvement Plan</h2>
          <p className="student-name">{studentName}</p>
          <p className="student-id">Student ID: {plan.student?.studentId || "N/A"}</p>
        </div>
        <div className="plan-header-actions">
          <div className="completion-ring">
            <svg width="80" height="80">
              <circle
                cx="40" cy="40" r="35"
                stroke="#e5e7eb"
                strokeWidth="8"
                fill="none"
              />
              <circle
                cx="40" cy="40" r="35"
                stroke="#2160f5"
                strokeWidth="8"
                fill="none"
                strokeDasharray={2 * Math.PI * 35}
                strokeDashoffset={2 * Math.PI * 35 * (1 - completionPercentage / 100)}
                strokeLinecap="round"
                style={{ transform: "rotate(-90deg)", transformOrigin: "center" }}
              />
              <text x="40" y="45" textAnchor="middle" fontSize="18" fontWeight="600" fill="#111827">
                {completionPercentage}%
              </text>
            </svg>
          </div>
          <div className="status-badge status-{plan.overallStatus}">
            <span>{plan.overallStatus === "in_progress" ? "In Progress" : plan.overallStatus === "completed" ? "Completed" : "Cancelled"}</span>
          </div>
        </div>
      </div>

      <div className="plan-tabs">
        {tabs.map(tab => (
          <button
            key={tab.id}
            className={`plan-tab ${activeTab === tab.id ? 'active' : ''}`}
            onClick={() => setActiveTab(tab.id)}
          >
            <tab.icon size={16} />
            <span>{tab.label}</span>
          </button>
        ))}
      </div>

      <div className="plan-content">
        {activeTab === "overview" && (
          <div className="overview-tab">
            <div className="overview-grid">
              <div className="overview-card">
                <h3>Identified Issues</h3>
                {plan.issues?.length > 0 ? (
                  <ul className="issues-list">
                    {plan.issues.map((issue, idx) => (
                      <li key={idx}>
                        <span className="issue-category">{issue.category}:</span>
                        {issue.description}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="empty-state">No specific issues identified</p>
                )}
              </div>

              <div className="overview-card">
                <h3>AI Recommendations</h3>
                {plan.aiRecommendations?.length > 0 ? (
                  <ol className="recommendations-list">
                    {plan.aiRecommendations.map((rec, idx) => (
                      <li key={idx}>{rec}</li>
                    ))}
                  </ol>
                ) : (
                  <p className="empty-state">No AI recommendations available</p>
                )}
              </div>
            </div>

            <div className="overview-summary">
              <h3>Plan Summary</h3>
              <div className="summary-stats">
                <div className="stat">
                  <span className="stat-value">{goals.length}</span>
                  <span className="stat-label">Total Goals</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{goals.filter(g => g.completed).length}</span>
                  <span className="stat-label">Completed</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{goals.filter(g => !g.completed).length}</span>
                  <span className="stat-label">In Progress</span>
                </div>
                <div className="stat">
                  <span className="stat-value">{plan.progressUpdates?.length || 0}</span>
                  <span className="stat-label">Progress Updates</span>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeTab === "goals" && (
          <div className="goals-tab">
            <div className="goals-header">
              <h3>Goals & Tasks</h3>
              <form onSubmit={handleAddGoal} className="add-goal-form">
                <input
                  type="text"
                  placeholder="Goal title"
                  value={newGoal.title}
                  onChange={(e) => setNewGoal({...newGoal, title: e.target.value})}
                  required
                />
                <input
                  type="date"
                  value={newGoal.targetDate}
                  onChange={(e) => setNewGoal({...newGoal, targetDate: e.target.value})}
                  required
                />
                <select
                  value={newGoal.assignedTo}
                  onChange={(e) => setNewGoal({...newGoal, assignedTo: e.target.value})}
                >
                  <option value="student">Student</option>
                  <option value="teacher">Teacher</option>
                  <option value="parent">Parent</option>
                </select>
                <button type="submit" className="module-primary-button">
                  <Plus size={14} /> Add Goal
                </button>
              </form>
            </div>

            <div className="goals-list">
              {goals.length > 0 ? (
                goals.map(goal => (
                  <div key={goal._id} className={`goal-card ${goal.completed ? 'completed' : ''}`}>
                    <div className="goal-main">
                      <label className="goal-checkbox">
                        <input
                          type="checkbox"
                          checked={goal.completed}
                          onChange={() => handleToggleGoal(goal._id)}
                        />
                        <span className="checkmark" />
                      </label>
                      <div className="goal-info">
                        <h4>{goal.title}</h4>
                        {goal.description && <p>{goal.description}</p>}
                        <div className="goal-meta">
                          <span><CalendarDays size={14} /> Due: {new Date(goal.targetDate).toLocaleDateString()}</span>
                          <span className={`assigned-to ${goal.assignedTo}`}>
                            {goal.assignedTo.charAt(0).toUpperCase() + goal.assignedTo.slice(1)}
                          </span>
                          <span className={`goal-status ${goal.status}`}>{goal.status}</span>
                        </div>
                      </div>
                    </div>
                    <div className="goal-actions">
                      <button onClick={() => handleDeleteGoal(goal._id)} className="icon-button danger" title="Delete">
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                ))
              ) : (
                <p className="empty-state">No goals added yet. Add your first goal above!</p>
              )}
            </div>
          </div>
        )}

        {activeTab === "progress" && (
          <div className="progress-tab">
            <div className="progress-header">
              <h3>Progress Timeline</h3>
              <div className="progress-overall">
                <span>Overall Progress: {completionPercentage}%</span>
                <div className="progress-bar">
                  <div className="progress-fill" style={{ width: `${completionPercentage}%` }} />
                </div>
              </div>
            </div>
            {renderProgressTimeline()}
          </div>
        )}

        {activeTab === "comments" && (
          <div className="comments-tab">
            <div className="comments-header">
              <h3>Collaboration & Comments</h3>
            </div>
            <div className="comments-list">
              {comments.length > 0 ? (
                comments.map((comment, idx) => (
                  <div key={idx} className="comment-card">
                    <div className="comment-header">
                      <div className="comment-author">
                        <div className="comment-avatar">
                          {comment.authorName.charAt(0)}
                        </div>
                        <div>
                          <strong>{comment.authorName}</strong>
                          <span className="comment-role">{comment.author}</span>
                        </div>
                      </div>
                      <span className="comment-date">
                        <Clock size={12} />
                        {new Date(comment.createdAt).toLocaleDateString()}
                      </span>
                    </div>
                    <p className="comment-content">{comment.content}</p>
                  </div>
                ))
              ) : (
                <p className="empty-state">No comments yet. Start the conversation!</p>
              )}
            </div>
            <form onSubmit={handleAddComment} className="add-comment-form">
              <textarea
                placeholder="Add a comment or update..."
                value={newComment}
                onChange={(e) => setNewComment(e.target.value)}
                rows={3}
                required
              />
              <button type="submit" className="module-primary-button">
                <MessageSquare size={14} /> Post Comment
              </button>
            </form>
          </div>
        )}

        {activeTab === "responsibilities" && (
          <div className="responsibilities-tab">
            <div className="responsibilities-grid">
              <div className="responsibility-card teacher">
                <div className="responsibility-header">
                  <User size={24} />
                  <h3>Teacher Responsibilities</h3>
                </div>
                <ul>
                  {plan.teacherResponsibilities?.map((resp, idx) => (
                    <li key={idx}>{resp}</li>
                  ))}
                </ul>
              </div>
              <div className="responsibility-card parent">
                <div className="responsibility-header">
                  <User size={24} />
                  <h3>Parent Responsibilities</h3>
                </div>
                <ul>
                  {plan.parentResponsibilities?.map((resp, idx) => (
                    <li key={idx}>{resp}</li>
                  ))}
                </ul>
              </div>
              <div className="responsibility-card student">
                <div className="responsibility-header">
                  <BookOpen size={24} />
                  <h3>Student Responsibilities</h3>
                </div>
                <ul>
                  {plan.studentResponsibilities?.map((resp, idx) => (
                    <li key={idx}>{resp}</li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default ImprovementPlan;