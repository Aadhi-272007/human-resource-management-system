const express = require("express");
const Database = require("better-sqlite3");
const { randomUUID } = require("node:crypto");
const path = require("node:path");
const fs = require("node:fs");
const multer = require("multer");
const { registerAIRoutes } = require("./local-ai.cjs");
const { registerAuth } = require("./local-auth.cjs");

const app = express();
const PORT = 3001;
const dataDir = path.join(__dirname, "../data");
const uploadsDir = path.join(dataDir, "uploads");

// Create local storage before opening SQLite on a fresh installation.
fs.mkdirSync(uploadsDir, { recursive: true });

const db = new Database(path.join(dataDir, "aasu-hrms.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");

db.exec(`
  CREATE TABLE IF NOT EXISTS LocalFile (
    id TEXT PRIMARY KEY,
    stored_name TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    file_size INTEGER NOT NULL,
    created_date TEXT NOT NULL
  )
`);

const storage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadsDir),
  filename: (_req, file, callback) => {
    const ext = path.extname(file.originalname).toLowerCase()
      .replace(/[^a-z0-9.]/g, "");
    callback(null, randomUUID() + ext);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 10 * 1024 * 1024 },
});


app.use(express.json({ limit: "20mb" }));

const allowedOrigins = new Set([
  "http://localhost:5173", "http://127.0.0.1:5173",
  "http://localhost:4173", "http://127.0.0.1:4173"
]);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin && !allowedOrigins.has(origin)) {
    return res.status(403).json({ error: "Origin not allowed." });
  }
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
  }
  res.setHeader("Access-Control-Allow-Credentials", "true");
  res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,PATCH,DELETE,OPTIONS");
  res.setHeader("Access-Control-Allow-Headers", "Content-Type");
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});

const ENTITIES = [
  "AIConversation", "AIMessage", "Application", "AppSettings",
  "Attendance", "AttendanceCorrection", "AuditLog", "Candidate",
  "Department", "Designation", "DocumentCategory", "Employee",
  "EmployeeDocument", "EmployeeGoal", "EmployeeSalary", "Holiday",
  "Interview", "JobOpening", "LeaveBalance", "LeaveRequest",
  "LeaveType", "Location", "Notification", "PayrollRun", "Payslip",
  "PerformanceCycle", "PerformanceReview", "ResumeAnalysis",
  "ResumeDocument", "SalaryStructure", "Shift"
];

const tables = new Set(ENTITIES);

for (const entity of ENTITIES) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS "${entity}" (
      id TEXT PRIMARY KEY,
      data TEXT NOT NULL,
      created_date TEXT NOT NULL,
      updated_date TEXT NOT NULL
    )
  `);
}

const parse = (row) => {
  if (!row) return null;
  return { ...JSON.parse(row.data), id: row.id,
    created_date: row.created_date, updated_date: row.updated_date };
};

function tableFor(name) {
  if (!tables.has(name)) throw new Error("Unknown entity: " + name);
  return `"${name}"`;
}

function createRecord(entity, input = {}) {
  const table = tableFor(entity);
  const now = new Date().toISOString();
  const id = input.id || randomUUID();
  const data = { ...input, id, created_date: input.created_date || now, updated_date: now };

  db.prepare(`INSERT INTO ${table} (id,data,created_date,updated_date) VALUES (?,?,?,?)`)
    .run(id, JSON.stringify(data), data.created_date, now);

  return data;
}

function updateRecord(entity, id, patch = {}) {
  const table = tableFor(entity);
  const existing = db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(id);
  if (!existing) throw new Error(`${entity} record not found: ${id}`);

  const current = parse(existing);
  const now = new Date().toISOString();
  const data = { ...current, ...patch, id, created_date: current.created_date, updated_date: now };

  db.prepare(`UPDATE ${table} SET data=?, updated_date=? WHERE id=?`)
    .run(JSON.stringify(data), now, id);

  return data;
}

function listRecords(entity, sort, limit) {
  const table = tableFor(entity);
  let rows = db.prepare(`SELECT * FROM ${table}`).all().map(parse);

  if (sort) {
    const descending = sort.startsWith("-");
    const field = descending ? sort.slice(1) : sort;
    rows.sort((a, b) => {
      const av = a[field] ?? "";
      const bv = b[field] ?? "";
      const result = String(av).localeCompare(String(bv), undefined, { numeric: true });
      return descending ? -result : result;
    });
  } else {
    rows.sort((a, b) => String(b.created_date).localeCompare(String(a.created_date)));
  }

  const count = Number(limit);
  return Number.isFinite(count) && count > 0 ? rows.slice(0, count) : rows;
}

function matches(record, criteria = {}) {
  return Object.entries(criteria).every(([key, expected]) => {
    const actual = record[key];
    if (Array.isArray(expected)) return expected.includes(actual);
    if (expected && typeof expected === "object") {
      return JSON.stringify(actual) === JSON.stringify(expected);
    }
    return actual === expected;
  });
}


const auth = registerAuth({ app, db });
const { requireAuth, requireRoles } = auth;

app.post("/api/files", requireAuth, requireRoles("super_admin", "admin", "hr"), (req, res) => {
  upload.single("file")(req, res, (error) => {
    if (error) {
      return res.status(400).json({ error: error.message });
    }

    if (!req.file) {
      return res.status(400).json({ error: "No file was uploaded." });
    }

    try {
      const id = randomUUID();
      const created = new Date().toISOString();

      db.prepare(`
        INSERT INTO LocalFile
        (id, stored_name, original_name, mime_type, file_size, created_date)
        VALUES (?, ?, ?, ?, ?, ?)
      `).run(
        id,
        req.file.filename,
        req.file.originalname,
        req.file.mimetype || "application/octet-stream",
        req.file.size,
        created
      );

      res.status(201).json({
        id,
        file_uri: `local://${id}`,
        file_name: req.file.originalname,
        file_size: req.file.size,
        mime_type: req.file.mimetype,
      });
    } catch (err) {
      fs.unlink(req.file.path, () => {});
      res.status(500).json({ error: "Could not save file metadata." });
    }
  });
});

app.get("/api/files/:id", requireAuth, requireRoles("super_admin", "admin", "hr"), (req, res) => {
  try {
    const record = db.prepare(
      "SELECT * FROM LocalFile WHERE id = ?"
    ).get(req.params.id);

    if (!record) {
      return res.status(404).json({ error: "File not found." });
    }

    const filePath = path.join(uploadsDir, record.stored_name);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ error: "Stored file is missing." });
    }

    res.setHeader("Content-Type", record.mime_type);
    res.setHeader(
      "Content-Disposition",
      `inline; filename*=UTF-8''${encodeURIComponent(record.original_name)}`
    );
    res.sendFile(filePath);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

app.get("/api/health", (req, res) => {
  res.json({ ok: true, database: "SQLite", entities: ENTITIES.length });
});

app.use("/api/entities", requireAuth, (req, res, next) => {
  const entity = req.path.split("/").filter(Boolean)[0];
  const isFilter = req.method === "POST" && req.path.endsWith("/filter");
  const action = req.method === "GET" || isFilter ? "read" : "write";
  if (!auth.canAccessEntity(req.user, entity, action)) {
    return res.status(403).json({ error: "Access to this HR record is not permitted." });
  }
  next();
});

app.get("/api/entities/:entity", (req, res) => {
  try {
    const rows = listRecords(req.params.entity, req.query.sort, req.query.limit);
    res.json(auth.filterEntityRecords(req.user, req.params.entity, rows));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get("/api/entities/:entity/:id", (req, res) => {
  try {
    const table = tableFor(req.params.entity);
    const record = parse(db.prepare(`SELECT * FROM ${table} WHERE id=?`).get(req.params.id));
    if (record && !auth.canReadEntityRecord(req.user, req.params.entity, record)) {
      return res.status(404).json({ error: "Record not found." });
    }
    res.json(record);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/entities/:entity/filter", (req, res) => {
  try {
    const { criteria = {}, options = {} } = req.body || {};
    let rows = listRecords(req.params.entity, options.sort, options.limit);
    rows = auth.filterEntityRecords(req.user, req.params.entity, rows);
    rows = rows.filter((row) => matches(row, criteria));
    res.json(rows);
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/entities/:entity", (req, res) => {
  try {
    res.status(201).json(createRecord(req.params.entity, auth.prepareEntityInput(req.user, req.params.entity, req.body)));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.put("/api/entities/:entity/:id", (req, res) => {
  try {
    res.json(updateRecord(req.params.entity, req.params.id, req.body));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete("/api/entities/:entity/:id", (req, res) => {
  try {
    const table = tableFor(req.params.entity);
    const result = db.prepare(`DELETE FROM ${table} WHERE id=?`).run(req.params.id);
    res.json({ success: result.changes > 0 });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.post("/api/entities/:entity/bulk", (req, res) => {
  try {
    const table = tableFor(req.params.entity);
    const { operation, rows = [] } = req.body || {};
    const run = db.transaction(() => {
      if (operation === "create") return rows.map((row) => createRecord(req.params.entity, row));
      if (operation === "update") return rows.map((row) => {
        const { id, ...patch } = row;
        return updateRecord(req.params.entity, id, patch);
      });
      throw new Error("Unsupported bulk operation");
    });
    res.json(run());
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.use("/api/ai", requireAuth, requireRoles("super_admin", "admin", "hr"));

registerAIRoutes({
  app,
  db,
  listRecords,
  createRecord,
  updateRecord,
});

app.listen(PORT, "127.0.0.1", () => {
  console.log(`AASU local API running at http://127.0.0.1:${PORT}`);
  console.log(`SQLite database: ${path.join(__dirname, "../data/aasu-hrms.db")}`);
});
