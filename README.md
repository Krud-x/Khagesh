# TaskBoard - Real-Time Task Collaboration Platform

A full-stack real-time task collaboration platform (Trello/Notion hybrid) built with React, Node.js, PostgreSQL, and Socket.IO. Users can create boards, lists, tasks, assign members, and see real-time updates across multiple browsers.

## Demo Credentials

| Email | Password | Role |
|---|---|---|
| alice@demo.com | demo123 | Owner of "Project Alpha" |
| bob@demo.com | demo123 | Owner of "Team Standup" |

Both users are members of both boards.

---

## Quick Start (Local Setup)

### Prerequisites

- **Node.js** >= 18
- **Docker** & Docker Compose (for PostgreSQL)
- **npm** >= 9

### 1. Clone and install

```bash
git clone <repo-url>
cd taskboard

# Install server dependencies
cd server && npm install && cd ..

# Install client dependencies
cd client && npm install && cd ..
```

### 2. Start PostgreSQL

```bash
docker-compose up -d
```

This starts a PostgreSQL 16 instance on port 5432.

### 3. Set up database

```bash
cd server

# Run migrations
npx prisma db push

# Seed demo data
npm run db:seed
```

### 4. Start the application

```bash
# Terminal 1: Start backend (port 3001)
cd server && npm run dev

# Terminal 2: Start frontend (port 5173)
cd client && npm run dev
```

Open **http://localhost:5173** in your browser.

### 5. Test real-time sync

Open two browser windows/tabs, log in with different demo accounts, open the same board, and make changes - they'll appear in real-time!

---

## Architecture

### Frontend Architecture

```
client/src/
├── components/      # Reusable UI components
│   ├── ActivitySidebar.tsx   # Paginated activity feed
│   ├── KanbanList.tsx        # List column with droppable zone
│   ├── ProtectedRoute.tsx    # Auth guard for routes
│   ├── TaskCard.tsx          # Draggable task card
│   └── TaskModal.tsx         # Task edit modal
├── hooks/
│   └── useSocket.ts          # Socket.IO connection hook
├── pages/
│   ├── LoginPage.tsx         # Authentication
│   ├── SignupPage.tsx         # Registration
│   ├── DashboardPage.tsx     # Board listing
│   └── BoardPage.tsx         # Kanban board with DnD
├── services/
│   └── api.ts                # Axios instance with interceptors
├── store/
│   ├── authStore.ts          # Auth state (Zustand)
│   └── boardStore.ts         # Board/list/task state (Zustand)
└── types/
    └── index.ts              # TypeScript interfaces
```

**Key decisions:**
- **Zustand** for state management: lightweight, no boilerplate, supports real-time event patching
- **@dnd-kit** for drag-and-drop: modern, accessible, works with React 18
- **Tailwind CSS** for styling: utility-first, rapid UI development
- **Optimistic updates**: UI updates immediately on user action, rolls back on server error

### Backend Architecture

```
server/src/
├── index.ts                  # Express app + HTTP server + Socket.IO
├── lib/
│   ├── prisma.ts             # Prisma client singleton
│   └── env.ts                # Environment config
├── middleware/
│   ├── auth.ts               # JWT auth middleware + token utils
│   └── errorHandler.ts       # Global error handler
├── routes/
│   ├── auth.ts               # POST signup/login/refresh, GET me
│   ├── boards.ts             # CRUD boards + member management
│   ├── lists.ts              # CRUD lists within boards
│   ├── tasks.ts              # CRUD tasks + move + search
│   └── activity.ts           # Paginated activity feed
├── services/
│   └── activity.ts           # Activity logging + socket broadcast
└── socket/
    └── index.ts              # Socket.IO setup, auth, room management
```

**Key decisions:**
- **Express + TypeScript**: familiar, robust, excellent middleware ecosystem
- **Prisma ORM**: type-safe queries, migrations, excellent DX
- **Zod validation**: runtime schema validation for all request bodies
- **REST over GraphQL**: simpler for this use case, fewer moving parts

---

## Database Schema

```
┌──────────────┐     ┌──────────────┐     ┌──────────────┐
│    users      │     │   boards     │     │    lists     │
├──────────────┤     ├──────────────┤     ├──────────────┤
│ id (PK, UUID)│◄────│ ownerId (FK) │     │ id (PK, UUID)│
│ email (UQ)   │     │ id (PK, UUID)│◄────│ boardId (FK) │
│ name         │     │ title        │     │ title        │
│ passwordHash │     │ createdAt    │     │ position     │
│ createdAt    │     │ updatedAt    │     └──────┬───────┘
└──────┬───────┘     └──────┬───────┘            │
       │                    │              ┌─────▼────────┐
       │             ┌──────▼───────┐      │    tasks     │
       │             │board_members │      ├──────────────┤
       │             ├──────────────┤      │ id (PK, UUID)│
       └─────────────│ userId (FK)  │      │ listId (FK)  │
                     │ boardId (FK) │      │ title        │
                     │ role         │      │ description  │
                     │ UQ(board,user)│     │ position     │
                     └──────────────┘      │ assigneeId   │
                                           │ dueDate      │
┌──────────────┐                           │ createdAt    │
│  activities  │                           │ updatedAt    │
├──────────────┤                           └──────────────┘
│ id (PK, UUID)│
│ action       │
│ entityType   │
│ entityId     │
│ metadata (JSON)│
│ userId (FK)  │
│ boardId (FK) │
│ createdAt    │
│ IDX(board,created)│
└──────────────┘
```

**Key indexes:**
- `tasks(listId, position)` - fast task ordering within lists
- `activities(boardId, createdAt DESC)` - fast activity feed queries
- `board_members(boardId, userId)` UNIQUE - prevent duplicate memberships
- `users(email)` UNIQUE - fast lookups

---

## API Documentation

All endpoints (except auth) require `Authorization: Bearer <token>` header.

### Authentication

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| POST | `/api/auth/signup` | `{ email, password, name }` | Register new user |
| POST | `/api/auth/login` | `{ email, password }` | Login, returns JWT tokens |
| POST | `/api/auth/refresh` | `{ refreshToken }` | Refresh access token |
| GET | `/api/auth/me` | - | Get current user profile |

### Boards

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| GET | `/api/boards?page=1&limit=20` | - | List user's boards (paginated) |
| POST | `/api/boards` | `{ title }` | Create new board |
| GET | `/api/boards/:id` | - | Get board with lists, tasks, members |
| PUT | `/api/boards/:id` | `{ title }` | Update board title |
| DELETE | `/api/boards/:id` | - | Delete board (owner only) |
| POST | `/api/boards/:id/members` | `{ email }` | Add member by email |

### Lists

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| POST | `/api/boards/:boardId/lists` | `{ title }` | Create list |
| PUT | `/api/lists/:id` | `{ title?, position? }` | Update list |
| DELETE | `/api/lists/:id` | - | Delete list and its tasks |

### Tasks

| Method | Endpoint | Body | Description |
|--------|----------|------|-------------|
| POST | `/api/lists/:listId/tasks` | `{ title, description? }` | Create task |
| PUT | `/api/tasks/:id` | `{ title?, description?, assigneeId?, dueDate? }` | Update task |
| DELETE | `/api/tasks/:id` | - | Delete task |
| PUT | `/api/tasks/:id/move` | `{ listId, position }` | Move task (drag-and-drop) |
| GET | `/api/boards/:boardId/tasks/search?q=...&page=1` | - | Search tasks |

### Activity

| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/boards/:boardId/activity?page=1&limit=20` | Paginated activity log |

---

## Real-Time Sync Strategy

```
User A (Browser)          Server            User B (Browser)
      │                     │                     │
      │── join board room ──►│                     │
      │                     │◄── join board room ──│
      │                     │                     │
      │── REST: create task ►│                     │
      │                     │── persist to DB      │
      │                     │                     │
      │◄── socket: task:created ──────────────────►│
      │                     │                     │
      │   Update local      │    Update local     │
      │   Zustand store     │    Zustand store    │
```

**Implementation:**
- Each board is a Socket.IO "room" - users join when opening a board
- REST mutations trigger server-side socket broadcasts to the board room
- Events: `task:created`, `task:updated`, `task:moved`, `task:deleted`, `list:created`, `list:updated`, `list:deleted`, `member:added`, `activity:new`
- Socket connections authenticated via JWT in handshake
- Frontend Zustand store has dedicated handlers for each event type

---

## Scalability Considerations

1. **Horizontal scaling**: Socket.IO supports Redis adapter for multi-instance broadcasting
2. **Database**: Prisma connection pooling, indexed queries, potential read replicas
3. **Caching**: Redis for frequently accessed board data
4. **Task positioning**: Float-based positions (average of neighbors on drop) avoids O(n) reindexing
5. **Rate limiting**: Should be added on auth endpoints for production
6. **CDN**: Static frontend assets can be served from a CDN
7. **Pagination**: All list endpoints are paginated to limit payload size

---

## Running Tests

```bash
# Backend tests (Jest + Supertest)
cd server && npm test

# Frontend tests (Vitest + React Testing Library)
cd client && npx vitest run
```

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, TypeScript, Vite, Tailwind CSS |
| State Management | Zustand |
| Drag & Drop | @dnd-kit/core + @dnd-kit/sortable |
| Backend | Node.js, Express, TypeScript |
| Database | PostgreSQL 16 |
| ORM | Prisma |
| Real-time | Socket.IO |
| Auth | JWT (access + refresh tokens), bcryptjs |
| Validation | Zod |
| Testing | Jest, Supertest, Vitest, React Testing Library |

---

## Assumptions & Trade-offs

1. **Float positions**: Task/list ordering uses float positions (average of neighbors). This avoids reindexing but may need periodic rebalancing for very active boards. For the scope of this project, this is sufficient.

2. **Simple search**: Uses PostgreSQL `ILIKE` for task search. For production, a full-text search with `tsvector` or Elasticsearch would be more performant at scale.

3. **No email verification**: Simplified signup without email verification for demo purposes.

4. **JWT in localStorage**: For demo simplicity. Production should use HttpOnly cookies.

5. **Single database**: No read replicas or sharding. Sufficient for the demo but would need scaling for production.

6. **No file uploads**: Task attachments are out of scope for this implementation.
