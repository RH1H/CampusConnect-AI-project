import { useState, useEffect, useRef } from "react";
import { MessageSquare, Send, Paperclip, Search, X, ChevronLeft, User, MoreVertical, CheckCircle2, Clock, Globe, Mic } from "lucide-react";
import axios from "axios";
import API from "../config/api";
import "./Messaging.css";

function Messaging({ userRole, selectedContact: initialSelectedContact, onClose }) {
  const [contacts, setContacts] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [newMessage, setNewMessage] = useState("");
  const [showContacts, setShowContacts] = useState(true);
  const [selectedContactId, setSelectedContactId] = useState(initialSelectedContact?._id || null);
  const [sending, setSending] = useState(false);
  const messagesEndRef = useRef(null);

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

  const fetchContacts = async () => {
    try {
      const token = getToken();
      if (!token) throw new Error("Authentication required");

      // In production: await axios.get(`${API.messages}/contacts`, getAuthConfig());
      // Demo data
      setContacts([
        { _id: "1", name: "Ms. Johnson", role: "teacher", email: "johnson@school.edu", avatar: "J", lastMessage: "Please review the homework", time: "10:30 AM", unread: 2 },
        { _id: "2", name: "Mr. Sharma", role: "parent", email: "sharma@email.com", avatar: "S", lastMessage: "Thank you for the update", time: "Yesterday", unread: 0 },
        { _id: "3", name: "Rahul Sharma", role: "student", email: "rahul@student.edu", avatar: "R", lastMessage: "I completed the assignment", time: "2 days ago", unread: 1 },
        { _id: "4", name: "Priya Patel", role: "student", email: "priya@student.edu", avatar: "P", lastMessage: "When is the next test?", time: "3 days ago", unread: 0 },
        { _id: "5", name: "Dr. Williams", role: "teacher", email: "williams@school.edu", avatar: "W", lastMessage: "Meeting scheduled for Friday", time: "1 week ago", unread: 0 },
      ]);
    } catch (err) {
      console.error("Error fetching contacts:", err);
    } finally {
      setLoading(false);
    }
  };

  const fetchMessages = async (contactId) => {
    try {
      const token = getToken();
      if (!token) throw new Error("Authentication required");

      // In production: await axios.get(`${API.messages}/conversation/${contactId}`, getAuthConfig());
      // Demo data
      setMessages([
        { _id: "1", senderId: "1", senderName: "Ms. Johnson", senderRole: "teacher", content: "Hello! Please review the math homework assigned yesterday.", isRead: true, createdAt: "2027-01-15T09:30:00Z" },
        { _id: "2", senderId: "current", senderName: "You", senderRole: userRole, content: "Sure, I'll review it today.", isRead: true, createdAt: "2027-01-15T10:00:00Z" },
        { _id: "3", senderId: "1", senderName: "Ms. Johnson", senderRole: "teacher", content: "Great! Let me know if you have any questions.", isRead: false, createdAt: "2027-01-15T10:30:00Z" },
      ]);
    } catch (err) {
      console.error("Error fetching messages:", err);
    }
  };

  useEffect(() => {
    fetchContacts();
  }, []);

  useEffect(() => {
    if (selectedContactId) {
      fetchMessages(selectedContactId);
    } else {
      setMessages([]);
    }
  }, [selectedContactId]);

  // Scroll to bottom when messages change
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages]);

  const handleSelectContact = (contact) => {
    setSelectedContactId(contact._id);
    setShowContacts(false);
  };

  const handleSendMessage = async (e) => {
    e.preventDefault();
    if (!newMessage.trim() || !selectedContactId) return;

    setSending(true);
    try {
      // await axios.post(`${API.messages}/send`, { receiver: selectedContactId, content: newMessage }, getAuthConfig());
      const message = {
        _id: Date.now().toString(),
        senderId: "current",
        senderName: "You",
        senderRole: userRole,
        content: newMessage,
        isRead: true,
        createdAt: new Date().toISOString(),
      };
      setMessages(prev => [...prev, message]);
      setNewMessage("");
    } catch (err) {
      console.error("Error sending message:", err);
      setError("Failed to send message");
    } finally {
      setSending(false);
    }
  };

  const formatTime = (dateString) => {
    const date = new Date(dateString);
    return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  };

  const formatDate = (dateString) => {
    const date = new Date(dateString);
    const today = new Date();
    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);

    if (date.toDateString() === today.toDateString()) {
      return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } else if (date.toDateString() === yesterday.toDateString()) {
      return "Yesterday";
    } else {
      return date.toLocaleDateString();
    }
  };

  const selectedContact = contacts.find(c => c._id === selectedContactId);

  if (loading) {
    return (
      <div className="messaging-loading">
        <div className="spin-loader"></div>
        <p>Loading messages...</p>
      </div>
    );
  }

  return (
    <div className={`messaging-container ${showContacts && window.innerWidth < 768 ? 'show-contacts' : ''}`}>
      {/* Contacts Sidebar */}
      <aside className="messaging-sidebar">
        <div className="sidebar-header">
          <h2>Messages</h2>
          <div className="sidebar-actions">
            <button className="icon-btn" title="New message">
              <MessageSquare size={18} />
            </button>
            <button className="icon-btn" title="Search">
              <Search size={18} />
            </button>
          </div>
        </div>

        <div className="sidebar-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search conversations..."
            value=""
            onChange={() => {}}
          />
        </div>

        <div className="contacts-list">
          {contacts.map(contact => (
            <button
              key={contact._id}
              className={`contact-item ${selectedContactId === contact._id ? 'active' : ''} ${contact.unread > 0 ? 'unread' : ''}`}
              onClick={() => handleSelectContact(contact)}
            >
              <div className="contact-avatar">
                {contact.avatar}
                {contact.unread > 0 && (
                  <span className="unread-badge">{contact.unread}</span>
                )}
              </div>
              <div className="contact-info">
                <div className="contact-header">
                  <strong>{contact.name}</strong>
                  <span className="contact-time">{contact.time}</span>
                </div>
                <div className="contact-preview">
                  <span className="contact-role">{contact.role}</span>
                  <span>{contact.lastMessage}</span>
                </div>
              </div>
            </button>
          ))}
        </div>
      </aside>

      {/* Chat Area */}
      <div className="messaging-chat">
        {window.innerWidth < 768 && (
          <div className="chat-mobile-header" onClick={() => setShowContacts(true)}>
            <ChevronLeft size={20} />
            <span>Messages</span>
          </div>
        )}

        <div className="chat-header">
          {selectedContact ? (
            <>
              <div className="contact-avatar-large">{selectedContact.avatar}</div>
              <div className="contact-details">
                <strong>{selectedContact.name}</strong>
                <span className="contact-status">{selectedContact.role} • Online</span>
              </div>
            </>
          ) : (
            <div className="no-contact-selected">
              <MessageSquare size={48} />
              <h3>Select a conversation</h3>
              <p>Choose a contact from the list to start messaging</p>
            </div>
          )}
          <div className="chat-actions">
            <button className="icon-btn" title="Video call"><Globe size={18} /></button>
            <button className="icon-btn" title="Voice call"><Mic size={18} /></button>
            <button className="icon-btn" title="More options"><MoreVertical size={18} /></button>
          </div>
        </div>

        <div className="chat-messages" ref={messagesEndRef}>
          {selectedContact ? (
            messages.length > 0 ? (
              messages.map((message, idx) => (
                <div key={idx} className={`message-bubble ${message.senderId === "current" ? 'sent' : 'received'}`}>
                  {message.senderId !== "current" && (
                    <div className="message-sender">{message.senderName}</div>
                  )}
                  <div className="message-content">
                    <p>{message.content}</p>
                  </div>
                  <div className="message-meta">
                    <span>{formatTime(message.createdAt)}</span>
                    {message.senderId === "current" && message.isRead && (
                      <CheckCircle2 size={14} className="read-receipt" />
                    )}
                  </div>
                </div>
              ))
            ) : (
              <div className="chat-empty">
                <MessageSquare size={48} />
                <h3>No messages yet</h3>
                <p>Start the conversation!</p>
              </div>
            )
          ) : (
            <div className="chat-welcome">
              <MessageSquare size={64} />
              <h2>Welcome to Messages</h2>
              <p>Select a conversation from the left to start chatting</p>
            </div>
          )}
          <div ref={messagesEndRef} />
        </div>

        {selectedContact && (
          <form className="chat-input" onSubmit={handleSendMessage}>
            <div className="input-wrapper">
              <button type="button" className="icon-btn" title="Attach file">
                <Paperclip size={20} />
              </button>
              <input
                type="text"
                value={newMessage}
                onChange={(e) => setNewMessage(e.target.value)}
                placeholder="Type a message..."
                disabled={sending}
              />
              <button type="button" className="icon-btn" title="Record audio">
                <Mic size={20} />
              </button>
            </div>
            <button
              type="submit"
              className="send-button"
              disabled={!newMessage.trim() || sending}
            >
              {sending ? <Clock size={20} className="spin" /> : <Send size={20} />}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}

export default Messaging;