import { useState, useEffect, useRef } from "react";
import ReactMarkdown from "react-markdown";
import "./App.css";

// ============ Constants ============
const SESSION_TYPES = [
  { id: "checkin", icon: "☀️", title: "Daily Check-in", desc: "Quick wellbeing check" },
  { id: "onboarding", icon: "🎉", title: "Onboarding", desc: "Welcome new employee" },
  { id: "review", icon: "🎯", title: "Performance Review", desc: "Goals & growth" },
  { id: "survey", icon: "📊", title: "Employee Survey", desc: "Feedback & satisfaction" },
  { id: "exit", icon: "👋", title: "Exit Interview", desc: "Farewell conversation" },
];

// Fallback employees if API is not available
const FALLBACK_EMPLOYEES = [
  {
    id: "1",
    name: "Ahmed Hassan",
    email: "ahmed@company.com",
    role: "Software Engineer",
    department: "Engineering",
  },
  {
    id: "2",
    name: "Sara Mohamed",
    email: "sara@company.com",
    role: "Product Manager",
    department: "Product",
  },
  {
    id: "3",
    name: "Mohamed Ali",
    email: "mohamed@company.com",
    role: "Designer",
    department: "Design",
  },
  {
    id: "4",
    name: "Fatma Ibrahim",
    email: "fatma@company.com",
    role: "HR Specialist",
    department: "Human Resources",
  },
  {
    id: "5",
    name: "Omar Khaled",
    email: "omar@company.com",
    role: "Data Scientist",
    department: "Data",
  },
];

const API_BASE = import.meta.env.VITE_API_BASE || "";

function toMarkdownText(content) {
  if (typeof content === "string") return content;
  if (!Array.isArray(content)) return "";

  return content
    .map((part) => {
      if (typeof part === "string") return part;
      if (part && typeof part === "object" && typeof part.text === "string") {
        return part.text;
      }
      return "";
    })
    .filter(Boolean)
    .join("\n");
}

// ============ Main App Component ============
export default function App() {
  const [employees, setEmployees] = useState(FALLBACK_EMPLOYEES);
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [sessionType, setSessionType] = useState(null);
  const [sessionId, setSessionId] = useState(null);
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState("");
  const [loading, setLoading] = useState(false);
  const [currentQuestion, setCurrentQuestion] = useState(null);
  const [apiError, setApiError] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const chatEndRef = useRef(null);

  // Try to fetch employees from API on mount
  useEffect(() => {
    fetch(`${API_BASE}/api/employees`)
      .then((r) => {
        if (!r.ok) throw new Error("API not available");
        return r.json();
      })
      .then((data) => {
        if (data && data.length > 0) {
          setEmployees(data);
          setApiError(false);
        }
      })
      .catch(() => {
        console.warn("⚠️ API not available, using fallback employees");
        setApiError(true);
        setEmployees(FALLBACK_EMPLOYEES);
      });
  }, []);

  // Auto-scroll to bottom
  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, currentQuestion]);

  // ============ Session Management ============
  const startSession = async () => {
    if (!selectedEmployee || !sessionType) return;

    setLoading(true);
    setErrorMessage("");
    try {
      const res = await fetch(`${API_BASE}/api/sessions/start`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employeeId: selectedEmployee.id,
          sessionType,
        }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => null);
        throw new Error(error?.error || "Failed to start session");
      }

      const data = await res.json();
      const employee =
        data.employee && typeof data.employee.name === "string" ? data.employee : selectedEmployee;
      if (typeof data.sessionId !== "string" || !data.sessionId || !employee?.name) {
        throw new Error("The server returned incomplete session data.");
      }

      setSessionId(data.sessionId);
      setSelectedEmployee(employee);

      await sendMessage("Hi! Let's start the session.", null, data.sessionId);
    } catch (err) {
      console.error("Error starting session:", err);
      setErrorMessage(err.message || "Unable to start the session.");
    } finally {
      setLoading(false);
    }
  };

  const sendMessage = async (text, questionId = null, targetSessionId = null) => {
    const messageText = text || input;
    const activeSessionId = targetSessionId || sessionId;
    if (!messageText.trim() || !activeSessionId) return;

    setMessages((prev) => [...prev, { role: "user", content: messageText }]);
    setInput("");
    setLoading(true);

    try {
      const res = await fetch(`${API_BASE}/api/sessions/${activeSessionId}/message`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          message: messageText,
          ...(questionId ? { questionId } : {}),
        }),
      });

      if (!res.ok) {
        const error = await res.json().catch(() => null);
        throw new Error(error?.error || "Failed to send message");
      }

      const data = await res.json();

      const response = toMarkdownText(data.response);
      if (response) {
        setMessages((prev) => [...prev, { role: "agent", content: response }]);
      }
      if (data.question && typeof data.question.question === "string") {
        setCurrentQuestion(data.question);
      }
    } catch (err) {
      console.error("Error sending message:", err);
      setApiError(true);
      setMessages((prev) => [
        ...prev,
        {
          role: "agent",
          content: `⚠️ ${err.message || "Unable to connect to the HR agent."}`,
        },
      ]);
      setCurrentQuestion(null);
    } finally {
      setLoading(false);
    }
  };

  const submitAnswer = (answer) => {
    const questionId = currentQuestion?.questionId || null;
    setCurrentQuestion(null);
    sendMessage(answer, questionId);
  };

  const resetSession = () => {
    setSessionId(null);
    setMessages([]);
    setCurrentQuestion(null);
    setSelectedEmployee(null);
    setSessionType(null);
  };

  // ============ Screen 1: Select Employee ============
  if (!sessionId) {
    return (
      <div className="app">
        <div className="screen setup-screen">
          <h1>🤖 HR Agent</h1>
          <p className="subtitle">Select an employee to start a session</p>

          {apiError && <div className="api-warning">⚠️ API not connected. Using demo data.</div>}
          {errorMessage && (
            <div className="api-warning" role="alert">
              ⚠️ {errorMessage}
            </div>
          )}

          <div className="employee-list">
            {employees.map((emp) => (
              <div
                key={emp.id}
                className={`employee-card ${selectedEmployee?.id === emp.id ? "selected" : ""}`}
                onClick={() => {
                  setSelectedEmployee(emp);
                  setErrorMessage("");
                }}
              >
                <div className="avatar">{emp.name.charAt(0)}</div>
                <div>
                  <div className="emp-name">{emp.name}</div>
                  <div className="emp-role">
                    {emp.role} • {emp.department}
                  </div>
                </div>
              </div>
            ))}
          </div>

          {selectedEmployee && (
            <>
              <h3 className="section-title">Choose session type:</h3>
              <div className="session-types">
                {SESSION_TYPES.map((st) => (
                  <div
                    key={st.id}
                    className={`session-card ${sessionType === st.id ? "selected" : ""}`}
                    onClick={() => setSessionType(st.id)}
                  >
                    <div className="session-icon">{st.icon}</div>
                    <div className="session-title">{st.title}</div>
                    <div className="session-desc">{st.desc}</div>
                  </div>
                ))}
              </div>

              {sessionType && (
                <button className="start-btn" onClick={startSession} disabled={loading}>
                  {loading ? "Starting..." : "Start Session →"}
                </button>
              )}
            </>
          )}
        </div>
      </div>
    );
  }

  // ============ Screen 2: Chat ============
  return (
    <div className="app">
      <div className="chat-container">
        <div className="chat-header">
          <button className="back-btn" onClick={resetSession}>
            ← Back
          </button>
          <div className="header-info">
            <div className="avatar small">{selectedEmployee.name.charAt(0)}</div>
            <div>
              <div className="header-name">{selectedEmployee.name}</div>
              <div className="header-type">
                {SESSION_TYPES.find((s) => s.id === sessionType)?.icon}{" "}
                {SESSION_TYPES.find((s) => s.id === sessionType)?.title}
              </div>
            </div>
          </div>
        </div>

        <div className="chat-messages">
          {messages.map((msg, i) => (
            <div key={i} className={`message ${msg.role}`}>
              <div className="message-content">
                <ReactMarkdown>{toMarkdownText(msg.content)}</ReactMarkdown>
              </div>
            </div>
          ))}

          {loading && (
            <div className="message agent">
              <div className="typing-indicator">
                <span></span>
                <span></span>
                <span></span>
              </div>
            </div>
          )}

          {currentQuestion && (
            <QuestionInput
              key={currentQuestion.questionId || currentQuestion.question}
              question={currentQuestion}
              onSubmit={submitAnswer}
            />
          )}

          <div ref={chatEndRef} />
        </div>

        {!currentQuestion && !loading && (
          <div className="chat-input-area">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && sendMessage()}
              placeholder="Type your message..."
              className="chat-input"
            />
            <button onClick={() => sendMessage()} className="send-btn">
              ➤
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

// ============ Question Input Component ============
function QuestionInput({ question, onSubmit }) {
  const [value, setValue] = useState("");

  // Rating question (1-5 stars)
  if (question.questionType === "rating") {
    return (
      <div className="question-input">
        <div className="question-text">{question.question}</div>
        <div className="rating-stars">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              className={`star ${value === String(n) ? "active" : ""}`}
              onClick={() => setValue(String(n))}
            >
              {Number(value) >= n ? "⭐" : "☆"}
            </button>
          ))}
        </div>
        {value && (
          <button className="submit-btn" onClick={() => onSubmit(value)}>
            Submit
          </button>
        )}
      </div>
    );
  }

  // Yes/No question
  if (question.questionType === "yes_no") {
    return (
      <div className="question-input">
        <div className="question-text">{question.question}</div>
        <div className="choice-buttons">
          <button onClick={() => onSubmit("Yes")}>✅ Yes</button>
          <button onClick={() => onSubmit("No")}>❌ No</button>
        </div>
      </div>
    );
  }

  // Multiple choice question
  if (question.questionType === "multiple_choice" && question.options?.length) {
    return (
      <div className="question-input">
        <div className="question-text">{question.question}</div>
        <div className="choice-buttons vertical">
          {question.options.map((opt, i) => (
            <button key={i} onClick={() => onSubmit(opt)}>
              {opt}
            </button>
          ))}
        </div>
      </div>
    );
  }

  // Default: text question
  return (
    <div className="question-input">
      <div className="question-text">{question.question}</div>
      <div className="text-answer">
        <textarea
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder="Your answer..."
          rows={3}
        />
        <button
          className="submit-btn"
          onClick={() => value.trim() && onSubmit(value)}
          disabled={!value.trim()}
        >
          Submit
        </button>
      </div>
    </div>
  );
}
