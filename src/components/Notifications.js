import { useState, useEffect } from "react";
import { Bell, X, CheckCircle2, Mail, MessageSquare, CalendarDays, AlertTriangle, FileText, User, RefreshCw, Filter, ChevronDown } from "lucide-react";
import axios from "axios";
import API from "../config/api";
import "./Notifications.css";

function Notifications({ userRole, onClose }) {
  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState("all"); // all, unread, read
  const [showFilter, setShowFilter] = useState(false);

  const getToken = () => {
    if (userRole === "teacher") {
      return localStorage.getItem("teacherToken") || sessionStorage.getItem("teacherToken");
    } else if (userRole === "parent") {
      return localStorage.getItem("parentToken") || sessionStorage.getItem("parentToken");
    } else if (userRole === "student") {
      return localStorage.getItem("studentToken") || sessionStorage.getItem("studentToken");
    }
    return localStorage.getItem("adminToken") || sessionStorage.getItem("adminToken");
  };

  const getAuthConfig = () => ({
    headers: { Authorization: `Bearer ${getToken()}` },
  });

  const fetchNotifications = async () => {
    try {
      setLoading(true);
      const token = getToken();
      if (!token) throw new Error("Authentication required");

      const response = await axios.get(
        `${API.notification}`,
        getAuthConfig()
      );

      if (response.data.success) {
        setNotifications(response.data.notifications || []);
      }
    } catch (err) {
      // Demo data
      setNotifications([
        { _id: "1", title: "Low Attendance Alert", message: "Rahul Sharma has 65% attendance", type: "attendance", priority: "high", isRead: false, createdAt: "2027-01-15T10:30:00Z" },
        { _id: "2", title: "New Assignment", message: "Mathematics assignment due tomorrow", type: "assignment", priority: "medium", isRead: false, createdAt: "2027-01-15T09:00:00Z" },
        { _id: "3", title: "Exam Results Published", message: "Physics midterm results are now available", type: "result", priority: "high", isRead: true, createdAt: "2027-01-14T16:00:00Z" },
        { _id: "4", title: "Parent Meeting Request", message: "Parent of Priya Patel requested a meeting", type: "meeting", priority: "medium", isRead: false, createdAt: "2027-01-14T14:00:00Z" },
        { _id: "5", title: "New Message", message: "You have a new message from Ms. Johnson", type: "message", priority: "low", isRead: true, createdAt: "2027-01-13T11:00:00Z" },
        { _id: "6", title: "Improvement Plan Updated", message: "Rahul's improvement plan progress: 70%", type: "improvement_plan", priority: "medium", isRead: true, createdAt: "2027-01-12T10:00:00Z" },
      ]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchNotifications();
  }, []);

  const filteredNotifications = notifications.filter(n => {
    if (filter === "unread") return !n.isRead;
    if (filter === "read") return n.isRead;
    return true;
  });

  const unreadCount = notifications.filter(n => !n.isRead).length;

  const handleMarkRead = async (id) => {
    try {
      const token = getToken();
      // await axios.put(`${API.notification}/${id}/read`, {}, getAuthConfig());
      setNotifications(prev => prev.map(n => n._id === id ? { ...n, isRead: true } : n));
    } catch (err) {
      console.error("Error marking as read:", err);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const token = getToken();
      // await axios.put(`${API.notification}/mark-all-read`, {}, getAuthConfig());
      setNotifications(prev => prev.map(n => ({ ...n, isRead: true })));
    } catch (err) {
      console.error("Error marking all as read:", err);
    }
  };

  const handleDelete = async (id) => {
    try {
      const token = getToken();
      // await axios.delete(`${API.notification}/${id}`, getAuthConfig());
      setNotifications(prev => prev.filter(n => n._id !== id));
    } catch (err) {
      console.error("Error deleting notification:", err);
    }
  };

  const getTypeIcon = (type) => {
    switch (type) {
      case "attendance": return <CalendarDays size={18} />;
      case "assignment": return <FileText size={18} />;
      case "result": return <AlertTriangle size={18} />;
      case "meeting": return <CalendarDays size={18} />;
      case "message": return <MessageSquare size={18} />;
      case "improvement_plan": return <FileText size={18} />;
      default: return <Bell size={18} />;
    }
  };

  const getTypeColor = (type) => {
    switch (type) {
      case "attendance": return "type-attendance";
      case "assignment": return "type-assignment";
      case "result": return "type-result";
      case "meeting": return "type-meeting";
      case "message": return "type-message";
      case "improvement_plan": return "type-improvement";
      default: return "";
    }
  };

  const formatTime = (dateString) => {
    const date = new Date(dateString);
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);

    if (diffMins < 1) return "Just now";
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    if (diffDays < 7) return `${diffDays}d ago`;
    return date.toLocaleDateString();
  };

  if (loading) {
    return (
      <div className="notifications-loading">
        <div className="spin-loader"></div>
        <p>Loading notifications...</p>
      </div>
    );
  }

  return (
    <div className="notifications-container">
      <div className="notifications-header">
        <div className="header-left">
          <h2>Notifications</h2>
          <span className={`unread-badge ${unreadCount > 0 ? 'has-unread' : ''}`}>
            {unreadCount} unread
          </span>
        </div>
        <div className="header-right">
          <div className="filter-dropdown">
            <button className="filter-button" onClick={() => setShowFilter(!showFilter)}>
              <Filter size={16} />
              <span>{filter.charAt(0).toUpperCase() + filter.slice(1)}</span>
              <ChevronDown size={14} />
            </button>
            {showFilter && (
              <div className="filter-menu">
                {["all", "unread", "read"].map(f => (
                  <button
                    key={f}
                    className={`filter-option ${filter === f ? 'active' : ''}`}
                    onClick={() => { setFilter(f); setShowFilter(false); }}
                  >
                    {f.charAt(0).toUpperCase() + f.slice(1)}
                  </button>
                ))}
              </div>
            )}
          </div>
          {unreadCount > 0 && (
            <button className="mark-all-read" onClick={handleMarkAllRead}>
              <CheckCircle2 size={16} />
              Mark all read
            </button>
          )}
          {onClose && (
            <button className="close-button" onClick={onClose}>
              <X size={20} />
            </button>
          )}
        </div>
      </div>

      <div className="notifications-list">
        {filteredNotifications.length > 0 ? (
          filteredNotifications.map(notification => (
            <div
              key={notification._id}
              className={`notification-item ${!notification.isRead ? 'unread' : ''} ${getTypeColor(notification.type)}`}
              onClick={() => !notification.isRead && handleMarkRead(notification._id)}
            >
              <div className="notification-icon">
                {getTypeIcon(notification.type)}
              </div>
              <div className="notification-content">
                <div className="notification-header">
                  <h4>{notification.title}</h4>
                  <span className="notification-time">{formatTime(notification.createdAt)}</span>
                </div>
                <p className="notification-message">{notification.message}</p>
                <div className="notification-meta">
                  <span className="notification-type">{notification.type}</span>
                  <span className={`priority-${notification.priority}`}>{notification.priority}</span>
                </div>
              </div>
              <div className="notification-actions">
                {!notification.isRead && (
                  <button className="action-btn" onClick={(e) => { e.stopPropagation(); handleMarkRead(notification._id); }} title="Mark as read">
                    <CheckCircle2 size={16} />
                  </button>
                )}
                <button className="action-btn danger" onClick={(e) => { e.stopPropagation(); handleDelete(notification._id); }} title="Delete">
                  <X size={16} />
                </button>
              </div>
            </div>
          ))
        ) : (
          <div className="notifications-empty">
            <Bell size={48} />
            <h3>No notifications</h3>
            <p>{filter === "all" ? "You're all caught up!" : `No ${filter} notifications`}</p>
          </div>
        )}
      </div>
    </div>
  );
}

export default Notifications;