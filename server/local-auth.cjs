const crypto = require("node:crypto");
const fs = require("node:fs");
const COOKIE = "aasu_session";
const SESSION_MS = 12 * 60 * 60 * 1000;
const ROLES = new Set(["super_admin", "admin", "hr", "manager", "employee"]);
const PRIVILEGED = new Set(["super_admin", "admin", "hr"]);
const GLOBAL_READ = new Set(["Department", "Designation", "Holiday", "LeaveType", "Location", "Shift"]);
const OWN_READ = new Set([
  "Attendance", "AttendanceCorrection", "LeaveRequest", "LeaveBalance",
  "Payslip", "EmployeeSalary", "EmployeeDocument", "EmployeeGoal",
  "PerformanceReview", "Notification"
]);
const EMPLOYEE_CREATE = new Set(["LeaveRequest", "AttendanceCorrection"]);
const loginAttempts = new Map();

function passwordHash(password) {
  const salt = crypto.randomBytes(16).toString("hex");
  const hash = crypto.scryptSync(password, salt, 64, {
    N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024
  }).toString("hex");
  return `scrypt$16384$8$1$${salt}$${hash}`;
}

function verifyPassword(password, stored) {
  try {
    const [algorithm, n, r, p, salt, expected] = stored.split("$");
    if (algorithm !== "scrypt") return false;
    const actual = crypto.scryptSync(password, salt, 64, {
      N: Number(n), r: Number(r), p: Number(p), maxmem: 64 * 1024 * 1024
    });
    const wanted = Buffer.from(expected, "hex");
    return actual.length === wanted.length && crypto.timingSafeEqual(actual, wanted);
  } catch {
    return false;
  }
}

function publicUser(row) {
  return {
    id: row.id,
    username: row.username || null,
    email: row.email,
    full_name: row.full_name,
    role: row.role,
    employee_id: row.employee_id || null,
    status: row.status,
    must_change_password: Boolean(row.must_change_password)
  };
}

function employeeRows(db) {
  return db.prepare('SELECT id, data FROM "Employee"').all().map(row => {
    const data = JSON.parse(row.data);
    return { id: row.id, ...data };
  });
}

function findEmployeeByEmail(db, email) {
  return employeeRows(db).find(e => String(e.email || "").toLowerCase() === email) || null;
}

function findEmployeeById(db, id) {
  return employeeRows(db).find(e => e.id === id) || null;
}

function generatedPassword() {
  return crypto.randomBytes(24).toString("base64url");
}

function registerAuth({ app, db }) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS LocalAuthUser (
      id TEXT PRIMARY KEY,
      email TEXT NOT NULL COLLATE NOCASE UNIQUE,
      full_name TEXT NOT NULL,
      role TEXT NOT NULL,
      employee_id TEXT,
      password_hash TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'active',
      must_change_password INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS LocalAuthSession (
      token_hash TEXT PRIMARY KEY,
      user_id TEXT NOT NULL,
      expires_at INTEGER NOT NULL,
      created_at TEXT NOT NULL,
      FOREIGN KEY(user_id) REFERENCES LocalAuthUser(id) ON DELETE CASCADE
    );
    CREATE INDEX IF NOT EXISTS idx_auth_session_user ON LocalAuthSession(user_id);
    CREATE INDEX IF NOT EXISTS idx_auth_session_expiry ON LocalAuthSession(expires_at);
  `);


  db.exec(`
    CREATE TABLE IF NOT EXISTS LocalAuthSetting (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL,
      updated_at TEXT NOT NULL
    );
  `);

  // Backward-compatible username migration.
  const authColumns = new Set(
    db.pragma("table_info(LocalAuthUser)").map(column => column.name)
  );

  if (!authColumns.has("username")) {
    db.exec("ALTER TABLE LocalAuthUser ADD COLUMN username TEXT");
  }

  const usersWithoutUsername = db.prepare(
    "SELECT id, email FROM LocalAuthUser WHERE username IS NULL OR username=''"
  ).all();

  const usernameExists = db.prepare(
    "SELECT id FROM LocalAuthUser WHERE username=? COLLATE NOCASE"
  );

  const saveUsername = db.prepare(
    "UPDATE LocalAuthUser SET username=? WHERE id=?"
  );

  for (const user of usersWithoutUsername) {
    const localPart = String(user.email || "")
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "_")
      .replace(/^_+|_+$/g, "")
      .slice(0, 24);

    const base = localPart || "user";
    let username = base;
    let suffix = 1;

    while (usernameExists.get(username)) {
      username = `${base.slice(0, 20)}_${suffix++}`;
    }

    saveUsername.run(username, user.id);
  }

  db.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_auth_user_username
    ON LocalAuthUser(username COLLATE NOCASE)
    WHERE username IS NOT NULL AND username <> ''
  `);

  const savedPrimary = db.prepare(
    "SELECT value FROM LocalAuthSetting WHERE key='primary_admin_id'"
  ).get();

  if (!savedPrimary) {
    const existingAdmin = db.prepare(
      "SELECT id FROM LocalAuthUser WHERE role='super_admin' AND status='active' ORDER BY created_at LIMIT 1"
    ).get();

    if (existingAdmin) {
      db.prepare("INSERT OR IGNORE INTO LocalAuthSetting (key,value,updated_at) VALUES ('primary_admin_id',?,?)")
        .run(existingAdmin.id, new Date().toISOString());
    }
  }

  function primaryAdminId() {
    return db.prepare("SELECT value FROM LocalAuthSetting WHERE key='primary_admin_id'").get()?.value || null;
  }

  app.get("/api/auth/setup-status", (_req, res) => {
    res.json({ setup_required: !primaryAdminId() });
  });

  app.post("/api/auth/setup", (req, res) => {
    if (primaryAdminId()) {
      return res.status(409).json({ error: "Initial setup has already been completed." });
    }

    const fullName = String(req.body?.full_name || "").trim();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (fullName.length < 2 || fullName.length > 120 ||
        !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Enter a valid name and email address." });
    }

    if (password.length < 12 || password.length > 256) {
      return res.status(400).json({ error: "Password must contain at least 12 characters." });
    }

    if (db.prepare("SELECT id FROM LocalAuthUser WHERE email=?").get(email)) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    const createAdmin = db.transaction(() => {
      db.prepare(`
        INSERT INTO LocalAuthUser
        (id,email,full_name,role,employee_id,password_hash,status,must_change_password,created_at,updated_at)
        VALUES (?,?,?,'super_admin',NULL,?,'active',0,?,?)
      `).run(id, email, fullName, passwordHash(password), now, now);

      db.prepare("INSERT INTO LocalAuthSetting (key,value,updated_at) VALUES ('primary_admin_id',?,?)")
        .run(id, now);
    });

    createAdmin();
    res.status(201).json({ success: true });
  });

  function tokenFromRequest(req) {
    const cookie = String(req.headers.cookie || "");
    const part = cookie.split(";").map(v => v.trim()).find(v => v.startsWith(`${COOKIE}=`));
    return part ? part.slice(COOKIE.length + 1) : null;
  }

  function setSessionCookie(res, token) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    res.setHeader("Set-Cookie",
      `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}${secure}`
    );
  }

  function clearSessionCookie(res) {
    const secure = process.env.NODE_ENV === "production" ? "; Secure" : "";
    res.setHeader("Set-Cookie", `${COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`);
  }

  function requireAuth(req, res, next) {
    const token = tokenFromRequest(req);
    if (!token) return res.status(401).json({ error: "Authentication required." });

    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const session = db.prepare("SELECT * FROM LocalAuthSession WHERE token_hash=?").get(tokenHash);
    if (!session || session.expires_at <= Date.now()) {
      if (session) db.prepare("DELETE FROM LocalAuthSession WHERE token_hash=?").run(tokenHash);
      clearSessionCookie(res);
      return res.status(401).json({ error: "Session expired. Please log in again." });
    }

    const user = db.prepare("SELECT * FROM LocalAuthUser WHERE id=?").get(session.user_id);
    if (!user || user.status !== "active") {
      db.prepare("DELETE FROM LocalAuthSession WHERE token_hash=?").run(tokenHash);
      clearSessionCookie(res);
      return res.status(401).json({ error: "Account is unavailable." });
    }

    req.user = publicUser(user);
    next();
  }

  function requireRoles(...roles) {
    return (req, res, next) => {
      if (!req.user || !roles.includes(req.user.role)) {
        return res.status(403).json({ error: "You do not have permission to perform this action." });
      }
      next();
    };
  }

  app.post("/api/auth/register", (req, res) => {
    const fullName = String(req.body?.full_name || "").trim();
    const username = String(req.body?.username || "").trim().toLowerCase();
    const email = String(req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (fullName.length < 2 || fullName.length > 120) {
      return res.status(400).json({ error: "Enter your full name (2–120 characters)." });
    }
    if (!/^[a-z0-9_]{3,24}$/.test(username)) {
      return res.status(400).json({
        error: "Username must be 3–24 characters using letters, numbers or underscores."
      });
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ error: "Enter a valid email address." });
    }
    if (password.length < 12 || password.length > 256) {
      return res.status(400).json({ error: "Password must contain at least 12 characters." });
    }

    if (db.prepare("SELECT id FROM LocalAuthUser WHERE email=?").get(email)) {
      return res.status(409).json({ error: "An account with this email already exists." });
    }
    if (db.prepare("SELECT id FROM LocalAuthUser WHERE username=? COLLATE NOCASE").get(username)) {
      return res.status(409).json({ error: "That username is already taken." });
    }

    const id = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO LocalAuthUser
      (id,username,email,full_name,role,employee_id,password_hash,status,must_change_password,created_at,updated_at)
      VALUES (?,?,?,?,'employee',NULL,?,'pending',0,?,?)
    `).run(id, username, email, fullName, passwordHash(password), now, now);

    res.status(201).json({
      success: true,
      status: "pending",
      message: "Registration received. Your account will be available after administrator approval."
    });
  });

  app.post("/api/auth/login", (req, res) => {
    const identifier = String(req.body?.identifier || req.body?.email || "").trim().toLowerCase();
    const password = String(req.body?.password || "");

    if (!identifier || identifier.length > 254 || !password || password.length > 256) {
      return res.status(400).json({ error: "Enter your username or email and password." });
    }

    const attemptKey = `${req.ip || "local"}:${identifier}`;
    const attempt = loginAttempts.get(attemptKey);

    if (attempt && attempt.count >= 10 && Date.now() - attempt.started < 15 * 60 * 1000) {
      return res.status(429).json({ error: "Too many login attempts. Try again in 15 minutes." });
    }

    const user = db.prepare(`
      SELECT * FROM LocalAuthUser
      WHERE email=? COLLATE NOCASE OR username=? COLLATE NOCASE
      LIMIT 1
    `).get(identifier, identifier);

    if (!user || !verifyPassword(password, user.password_hash)) {
      const current = loginAttempts.get(attemptKey);
      if (!current || Date.now() - current.started >= 15 * 60 * 1000) {
        loginAttempts.set(attemptKey, { count: 1, started: Date.now() });
      } else {
        current.count++;
      }
      return res.status(401).json({ error: "Invalid username/email or password." });
    }

    if (user.status === "pending") {
      return res.status(403).json({ error: "Your account is awaiting administrator approval." });
    }

    if (user.status !== "active") {
      return res.status(401).json({ error: "Invalid username/email or password." });
    }

    if (user.role === "employee" &&
        (!user.employee_id || !findEmployeeById(db, user.employee_id))) {
      return res.status(403).json({ error: "Your employee account is not linked. Contact the administrator." });
    }

    loginAttempts.delete(attemptKey);

    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    const now = new Date().toISOString();

    db.prepare("DELETE FROM LocalAuthSession WHERE expires_at<=?").run(Date.now());
    db.prepare("INSERT INTO LocalAuthSession (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)")
      .run(tokenHash, user.id, Date.now() + SESSION_MS, now);

    setSessionCookie(res, token);
    res.json({ user: publicUser(user) });
  });

  app.get("/api/auth/me", requireAuth, (req, res) => {
    res.json({ user: req.user });
  });

  app.post("/api/auth/logout", (req, res) => {
    const token = tokenFromRequest(req);
    if (token) {
      const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
      db.prepare("DELETE FROM LocalAuthSession WHERE token_hash=?").run(tokenHash);
    }
    clearSessionCookie(res);
    res.json({ success: true });
  });

  app.post("/api/auth/change-password", requireAuth, (req, res) => {
    const currentPassword = String(req.body?.current_password || "");
    const newPassword = String(req.body?.new_password || "");
    if (newPassword.length < 12 || newPassword.length > 256) {
      return res.status(400).json({ error: "New password must be at least 12 characters." });
    }

    const user = db.prepare("SELECT * FROM LocalAuthUser WHERE id=?").get(req.user.id);
    if (!user || !verifyPassword(currentPassword, user.password_hash)) {
      return res.status(401).json({ error: "Current password is incorrect." });
    }

    db.prepare("UPDATE LocalAuthUser SET password_hash=?,must_change_password=0,updated_at=? WHERE id=?")
      .run(passwordHash(newPassword), new Date().toISOString(), user.id);
    db.prepare("DELETE FROM LocalAuthSession WHERE user_id=?").run(user.id);

    const token = crypto.randomBytes(32).toString("base64url");
    const tokenHash = crypto.createHash("sha256").update(token).digest("hex");
    db.prepare("INSERT INTO LocalAuthSession (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)")
      .run(tokenHash, user.id, Date.now() + SESSION_MS, new Date().toISOString());
    setSessionCookie(res, token);
    res.json({ success: true });
  });

  app.get("/api/auth/users", requireAuth, requireRoles("super_admin"), (req, res) => {
    const users = db.prepare(`
      SELECT id,username,email,full_name,role,employee_id,status,must_change_password,created_at
      FROM LocalAuthUser ORDER BY created_at
    `).all().map(u => ({ ...u, must_change_password: Boolean(u.must_change_password) }));
    res.json(users);
  });

  app.post("/api/auth/users", requireAuth, requireRoles("super_admin"), (_req, res) => {
    return res.status(410).json({
      error: "Use employee self-registration and the account approval workflow."
    });
  });

  app.patch("/api/auth/users/:id", requireAuth, requireRoles("super_admin"), (req, res) => {
    const target = db.prepare("SELECT * FROM LocalAuthUser WHERE id=?").get(req.params.id);
    if (!target) return res.status(404).json({ error: "Account not found." });

    if (target.id === primaryAdminId()) {
      return res.status(403).json({ error: "The primary Super Admin account cannot be managed here." });
    }

    if (target.role !== "employee") {
      return res.status(403).json({ error: "Only employee accounts can be managed here." });
    }

    const status = req.body?.status === undefined
      ? target.status
      : String(req.body.status);

    const employeeId = req.body?.employee_id === undefined
      ? target.employee_id
      : String(req.body.employee_id || "").trim() || null;

    if (!["pending", "active", "disabled"].includes(status)) {
      return res.status(400).json({ error: "Invalid account status." });
    }

    if (status === "active") {
      if (!employeeId) {
        return res.status(400).json({ error: "Select an employee record before approving this account." });
      }

      const employee = findEmployeeById(db, employeeId);
      if (!employee) {
        return res.status(400).json({ error: "The selected employee record does not exist." });
      }

      if (String(employee.email || "").trim().toLowerCase() !== target.email.toLowerCase()) {
        return res.status(400).json({
          error: "The employee record email must exactly match the registered account email."
        });
      }
    }

    const now = new Date().toISOString();
    db.prepare(`
      UPDATE LocalAuthUser
      SET employee_id=?,status=?,updated_at=?
      WHERE id=?
    `).run(employeeId, status, now, target.id);

    if (status !== "active") {
      db.prepare("DELETE FROM LocalAuthSession WHERE user_id=?").run(target.id);
    }

    res.json({ success: true, status, employee_id: employeeId });
  });

  app.post("/api/auth/users/:id/reset-password", requireAuth, requireRoles("super_admin"), (req, res) => {
    const target = db.prepare("SELECT id FROM LocalAuthUser WHERE id=?").get(req.params.id);
    if (!target) return res.status(404).json({ error: "Account not found." });

    const password = generatedPassword();
    db.prepare("UPDATE LocalAuthUser SET password_hash=?,must_change_password=1,updated_at=? WHERE id=?")
      .run(passwordHash(password), new Date().toISOString(), target.id);
    db.prepare("DELETE FROM LocalAuthSession WHERE user_id=?").run(target.id);
    res.json({ success: true, temporary_password: password });
  });

  function isPrivileged(user) {
    return PRIVILEGED.has(user?.role);
  }

  function canAccessEntity(user, entity, action) {
    if (isPrivileged(user)) return true;
    if (!["employee", "manager"].includes(user?.role)) return false;
    if (action === "read") {
      return entity === "Employee" || GLOBAL_READ.has(entity) || OWN_READ.has(entity);
    }
    return EMPLOYEE_CREATE.has(entity);
  }

  function canReadEntityRecord(user, entity, row) {
    if (!row) return false;
    if (isPrivileged(user)) return true;
    if (!["employee", "manager"].includes(user?.role)) return false;
    if (GLOBAL_READ.has(entity)) return true;
    if (entity === "Employee") return row.id === user.employee_id;

    const ownerFields = [
      "employee_id", "employee", "employeeId", "staff_id",
      "employee_email", "employeeEmail", "created_by_email", "email",
      "employee_name"
    ];
    return ownerFields.some(key => {
      const value = row[key];
      const candidate = value && typeof value === "object"
        ? (value.id || value.email || value.employee_id)
        : value;
      if (candidate === undefined || candidate === null) return false;
      const normalized = String(candidate).trim().toLowerCase();
      return normalized === String(user.employee_id || "").toLowerCase()
        || normalized === String(user.email || "").toLowerCase()
        || normalized === String(user.full_name || "").toLowerCase();
    });
  }

  function filterEntityRecords(user, entity, rows) {
    if (isPrivileged(user)) return rows;
    return rows.filter(row => canReadEntityRecord(user, entity, row));
  }

  function prepareEntityInput(user, entity, input) {
    if (isPrivileged(user)) return input;
    return {
      ...input,
      employee: user.employee_id,
      employee_id: user.employee_id,
      employee_email: user.email,
      employee_name: user.full_name
    };
  }

  return {
    requireAuth, requireRoles, isPrivileged, canAccessEntity,
    canReadEntityRecord, filterEntityRecords, prepareEntityInput
  };
}

module.exports = { registerAuth };
