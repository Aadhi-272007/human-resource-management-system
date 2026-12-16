# AASU HRMS Project Instructions

## Architecture
- React and TanStack Start frontend.
- Express backend in server/.
- SQLite database using better-sqlite3.
- Local application data in data/.
- Optional AI integration through local Ollama.

## Data protection
- Never reset or delete the existing database without explicit approval.
- Preserve the existing primary administrator and HR records.
- Never commit databases, WAL/SHM files, uploads, credentials or backups.
- Fresh installations must initialize their own database and administrator.
- Do not label application records as demo data.

## Authentication
- Maintain one primary administrator login.
- Preserve first-run administrator setup.
- Keep server-side authentication and authorization enabled.
- Do not reintroduce hosted authentication without approval.

## AI
- Ground HR answers in actual local records.
- Never invent employee, attendance, payroll or recruitment information.
- Never modify HR records without an explicit authorized action.

## Workflow
- npm run server starts the local API.
- npm run dev starts the frontend.
- npm run build validates the application.
- Make focused changes and verify each change.
- Give concise, sequential terminal instructions.
