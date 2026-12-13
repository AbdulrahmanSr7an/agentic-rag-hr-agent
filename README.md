# HR Agent

A full-stack HR conversation app for structured employee check-ins, onboarding,
reviews, surveys, and exit interviews.

## 🚀 Features

- **Structured HR sessions** with employee selection and five session types
- **Context-aware Gemini conversations** tailored to each session type, with question, rating, and choice inputs
- **RAG over approved HR documents** using Pinecone embeddings and similarity search
- **Persistent session memory** with SQLite-backed LangGraph checkpoints
- **Operational metrics** for API requests and HR tool calls at `/metrics`
- **MCP server** exposing HR tools over local stdio
- **SQLite persistence** for session questions and employee answers
- **Chat interface** with conversation history and typing indicators

## 🏗️ Architecture

### Backend (Node.js/Express)

- **Server**: Express.js API server with CORS and session routes
- **Agent**: LangGraph ReAct agent with Google Gemini 3.5 Flash-Lite
- **Knowledge retrieval**: Pinecone vector store with `llama-text-embed-v2` embeddings
- **Database**: SQLite for employee, session, and answer data

### Frontend (React/Vite)

- **UI Framework**: React with Vite for fast development
- **Styling**: ChatGPT-inspired dark theme interface
- **Session selection**: Employee and HR conversation type
- **Chat Interface**: Messaging, generated questions, and answer controls

## 📋 Prerequisites

- Node.js (v18 or higher)
- npm or yarn
- Google Gemini API key

## 🛠️ Setup

1. **Clone the repository**

   ```bash
   git clone <repository-url>
   cd agentic-personal-assistant
   ```

2. **Install dependencies**

   ```bash
   npm run install:all
   ```

3. **Environment Configuration**

   ```bash
   Copy-Item server\.env.example server\.env
   ```

   Set the required Gemini API key in `server\.env`:

   ```env
   GOOGLE_API_KEY=your_google_ai_api_key
   ```

   To enable HR knowledge retrieval, also set `PINECONE_API_KEY` and `PINECONE_INDEX` to an index configured for the selected embedding model.

4. **Add HR knowledge documents** (optional)
   Place approved `.md` or `.txt` HR documents in `server\knowledge-base`, then index them:
   ```bash
   npm --prefix server run ingest:knowledge
   ```

## 🚀 Running the Application

### Development Mode

```bash
npm run dev
```

This starts both the server (port 3001) and client (port 5173) concurrently.

The application exposes Prometheus-style aggregate metrics at `http://localhost:3001/metrics`.
Restrict this endpoint to trusted networks when deploying outside local development.
The metrics are held in memory and reset when the server restarts; they do not include employee messages or IDs.

### Connect through MCP

Run the local stdio server for a compatible MCP host:

```bash
npm --prefix server run mcp:hr
```

The MCP server exposes employee lookup, HR knowledge search, and session question/answer tools. Session-changing tools require an active `sessionId`.
It is intended for trusted local MCP hosts; do not expose it to untrusted clients.

### Session limits and memory

- Each session allows at most seven recorded interview questions, including follow-ups.
- Agent conversation checkpoints are stored in `server/hr_agent_checkpoints.db` and survive server restarts.
- Checkpoints contain conversation context; protect the database file and apply an appropriate retention policy.

Run the server checks with:

```bash
npm --prefix server test
```

### Individual Services

```bash
# Server only
npm run dev:server

# Client only
npm run dev:client
```

## 📁 Project Structure

```
agentic-personal-assistant/
├── server/                 # Backend API server
│   ├── index.js           # Express server and API routes
│   ├── agent.js           # Agent logic and memory management
│   ├── checkpointer.js    # SQLite-backed LangGraph session checkpoints
│   ├── tools.js           # Employee and session tools
│   ├── metrics.js         # In-memory HTTP and tool metrics
│   ├── mcp-server.js      # Local MCP server for HR tools
│   ├── session-policy.js  # Interview question limit
│   ├── vectorstore.js     # Pinecone vector search
│   ├── ingest-knowledge.js # Chunk and index HR documents
│   ├── knowledge-base/    # Add approved .md and .txt source documents here
│   └── package.json       # Server dependencies
├── client/                # Frontend React app
│   ├── src/
│   │   ├── App.jsx        # Main application component
│   │   ├── App.css        # ChatGPT-like styling
│   │   └── main.jsx       # React entry point
│   └── package.json       # Client dependencies
├── server/.env.example    # Environment variables template
├── package.json           # Root package with scripts
└── README.md              # This file
```

## 🔄 How It Works

### Chat Flow

1. Select an employee and a session type.
2. The API creates an agent session and a Gemini-backed conversation.
3. The agent asks one structured question at a time.
4. For company-specific HR facts, the agent searches the Pinecone knowledge base and uses relevant passages in its reasoning.
5. If the knowledge base is unavailable or has no relevant information, the agent says it cannot verify the answer rather than guessing.
6. The agent acknowledges answers and chooses relevant follow-up questions for the selected session type.
7. Questions and answers are stored in SQLite.

## 🔧 Key Components

### Agent (`server/agent.js`)

- ReAct agent using LangGraph's `createReactAgent`
- `MemorySaver` stores conversation context while the server is running
- Gemini tools look up employee profiles, retrieve HR knowledge, save questions and answers, and end sessions

### HR Tools (`server/tools.js`)

- Look up employee profiles
- Search approved company HR documents through Pinecone
- Persist questions and answers
- Mark sessions complete with a summary

### Frontend (`client/src/App.jsx`)

- React state management for session setup and chat
- Interactive inputs for rating, yes/no, and multiple-choice questions
- Real-time chat interface with auto-scroll

## 🐛 Troubleshooting

### Common Issues

1. **Connection Refused Error**
   - Ensure server is running on port 3001
   - Check for port conflicts with `Get-NetTCPConnection -LocalPort 3001`

2. **Gemini API errors**
   - Verify `GOOGLE_API_KEY` is set in `server/.env`
   - Check that the selected Gemini model is enabled for your API key

3. **Dependency Installation Errors**
   - Use `--legacy-peer-deps` flag for peer dependency conflicts
   - Clear node_modules and reinstall if needed

## 📚 Technologies Used

- **Backend**: Node.js, Express.js
- **Frontend**: React, Vite
- **AI/ML**: LangChain, Google Gemini 3.5 Flash-Lite
- **Database**: SQLite
- **Development**: Concurrently, ESLint

## 🤝 Contributing

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Test thoroughly
5. Submit a pull request

## 📄 License

This project is licensed under the MIT License.
