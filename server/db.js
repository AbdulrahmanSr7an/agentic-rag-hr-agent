import Database from "better-sqlite3";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dbPath = process.env.HR_DATABASE_PATH || path.join(__dirname, "hr_agent.db");

const db = new Database(dbPath);
db.pragma("journal_mode = WAL");

export function initDB({ logger = console.log } = {}) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS employees (
      id TEXT PRIMARY KEY,
      name TEXT NOT NULL,
      email TEXT UNIQUE NOT NULL,
      role TEXT,
      department TEXT,
      hire_date TEXT DEFAULT (date('now')),
      manager_id TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS agent_sessions (
      id TEXT PRIMARY KEY,
      employee_id TEXT,
      session_type TEXT NOT NULL,
      status TEXT DEFAULT 'active',
      started_at TEXT DEFAULT (datetime('now')),
      completed_at TEXT,
      summary TEXT,
      metadata TEXT DEFAULT '{}'
    );

    CREATE TABLE IF NOT EXISTS session_messages (
      id TEXT PRIMARY KEY,
      session_id TEXT,
      role TEXT NOT NULL,
      question_text TEXT,
      answer_text TEXT,
      question_type TEXT DEFAULT 'text',
      options TEXT,
      category TEXT,
      sentiment TEXT,
      created_at TEXT DEFAULT (datetime('now'))
    );
  `);

  const count = db.prepare("SELECT COUNT(*) as count FROM employees").get();
  if (count.count === 0) {
    const insertEmployee = db.prepare(
      `INSERT INTO employees (id, name, email, role, department)
       VALUES (@id, @name, @email, @role, @department)`
    );

    const employees = [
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

    const insertMany = db.transaction((emps) => {
      for (const emp of emps) insertEmployee.run(emp);
    });
    insertMany(employees);
    logger("✅ Added 5 demo employees");
  }

  logger("✅ Database initialized (SQLite)");
}

export { db };
