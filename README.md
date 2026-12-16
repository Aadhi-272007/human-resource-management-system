# AASU HRMS

A locally hosted Human Resource Management System built with React, TanStack Start, Express and SQLite.

## Features

- Employee and organization management
- Attendance, shifts and leave management
- Recruitment, candidates and job openings
- Payroll and salary management
- Performance reviews and employee goals
- Documents, holidays and audit logs
- Local AI assistant and resume analysis through Ollama

## Requirements

- Node.js 22 or compatible supported release
- npm
- Ollama (optional, for AI features)

## Installation

Install dependencies:

    npm install

Start the backend in one terminal:

    npm run server

Start the frontend in another terminal:

    npm run dev

Open http://127.0.0.1:5173 in your browser.

The local API normally listens on port 3001.

## First-time administrator setup

A fresh installation displays the initial administrator setup screen. Create an administrator using a name, email and password of at least 12 characters.

Existing installations retain their existing administrator and database records.

## Local AI setup

Install Ollama from https://ollama.com.

Download the configured model:

    ollama pull qwen2.5:3b

Keep Ollama running locally at 127.0.0.1:11434.

AI features are optional. Review AI-generated information before using it for HR decisions.

## Local storage

Application data is stored in the data directory:

- data/aasu-hrms.db — application database
- data/uploads/ — uploaded documents

The database is initialized automatically on first startup.

Back up the database and uploaded files securely. Never commit local databases, uploads, credentials, session files or backups to source control.

## Build and validation

    npm run build
    npm run lint

## Technology

- React 19
- TanStack Start
- Vite
- Express
- SQLite / better-sqlite3
- Tailwind CSS
- Ollama (optional)

## Security

The development configuration binds services to localhost. Before exposing this application to a network or deploying it publicly, configure HTTPS, secure hosting, access controls and appropriate production security measures.

## License

All rights reserved unless a separate license is provided.
