# Tempo — Personal Task Management & Auto-Scheduling Web Application

**Tempo** is a full-stack task management and automated calendar scheduling web application built with **TypeScript, React 19, NestJS, PostgreSQL, and Prisma ORM**. Instead of leaving tasks in a static to-do list, Tempo automatically allocates tasks into available working-hour time slots around fixed calendar events while respecting task dependencies, priorities, deadlines, and user-locked sessions.

> **Academic Context:** Capstone Project 1 (`HK261-DAGD1-137`) — Ho Chi Minh City University of Technology (HCMUT – VNU-HCM), 3-Member Team Project.

---

## Team & My Contributions

This system was collaboratively developed by a 3-member engineering team following a **Modular Monolith** architecture:

- **Manh Hung Le (`codemiy282` — Backend & Scheduling Module Developer):**
  - Designed and implemented the standalone **Core Scheduling Engine** (`packages/scheduling-engine/`) in TypeScript with zero database/framework coupling.
  - Built **task dependency validation** (detecting and blocking circular dependencies), priority/deadline ordering, and **free-slot calculation** (subtracting fixed busy events and safety buffers from weekly working hours with local timezone handling).
  - Implemented **rescheduling logic** that keeps user-locked work sessions fixed (`isLocked = true`) while shifting remaining unlocked sessions around newly added schedule conflicts.
  - Integrated the scheduling engine into the **NestJS** backend (`backend/src/scheduler/`) and connected the **React** workspace views (`src/services/`, `src/context/AuthContext.tsx`, `src/views/`) to live REST APIs and PostgreSQL.
  - Authored **14 automated unit tests** using **Vitest** (`packages/scheduling-engine/test/`) covering free-slot subtraction, circular dependency checks, locked-session preservation, and deadline risk warnings.
- **Teammates:**
  - **Huy Le:** Core Backend REST APIs (Auth, Tasks, Calendar Events) & PostgreSQL/Prisma schema design.
  - **Hung Luu:** Multi-view Frontend UI layout & interactive workspace views (Task List, Calendar, Kanban, Gantt, Focus Timer, Progress Dashboard).

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 19, TypeScript, Vite, Tailwind CSS v4, FullCalendar, React Router |
| **Backend** | NestJS, TypeScript, JWT Authentication, bcrypt |
| **Scheduling Core** | Pure TypeScript (`packages/scheduling-engine`) |
| **Database & ORM** | PostgreSQL 16 (Docker), Prisma ORM |
| **Testing** | Vitest (14 automated scheduling engine test cases) |

---

## Repository Structure

```text
tempo-task-scheduler/
├── packages/
│   └── scheduling-engine/     # Core auto-scheduling & rescheduling module + Vitest suite
├── backend/                   # NestJS REST API, Prisma schema, and SchedulingModule adapter
├── src/                       # React + TypeScript frontend views, context, and API services
├── public/                    # Static frontend assets
└── package.json               # Frontend dependencies & scripts
```

---

## Running Locally

### Prerequisites
- **Node.js** `>= 20`
- **Docker Desktop** (for running PostgreSQL 16)

### 1. Start PostgreSQL & Backend API (`http://localhost:3000`)
```bash
cd backend
cp .env.example .env
npm install
npm run db:up
npm run db:migrate
npm run start:dev
```

### 2. Start Frontend Application (`http://localhost:5173`)
Open a second terminal at the project root:
```bash
npm install
npm run dev
```

### 3. Run Scheduling Engine Unit Tests (Vitest)
```bash
cd packages/scheduling-engine
npm install
npm test
```
