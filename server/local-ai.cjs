const path = require("node:path");
const fs = require("node:fs");
const { randomUUID } = require("node:crypto");
const pdfParse = require("pdf-parse");
const mammoth = require("mammoth");

const MODEL = "qwen2.5:3b";
const OLLAMA_URL = "http:" + "/" + "/" + "127.0.0.1:11434" + "/api/chat";

const norm = (value) => String(value || "").toLowerCase().trim();

function skillMatches(skill, candidateSkills) {
  const target = norm(skill);
  if (!target) return false;
  return candidateSkills.some(
    (owned) => owned === target || owned.includes(target) || target.includes(owned)
  );
}

function buildSnapshot({ employees, departments, leaveRequests, applications, jobs, attendance, payrollRuns, documents, holidays }) {
  const active = employees.filter((e) => e.employment_status === "Active");
  const byDepartment = {};

  active.forEach((employee) => {
    const dept = departments.find((d) => d.id === employee.department);
    const key = dept?.name || "Unassigned";
    byDepartment[key] = (byDepartment[key] || 0) + 1;
  });

  const stageCounts = {};
  applications.forEach((app) => {
    stageCounts[app.stage || "Applied"] = (stageCounts[app.stage || "Applied"] || 0) + 1;
  });

  const candidatesByJob = {};
  applications.forEach((app) => {
    const key = app.job_title || "Unassigned";
    candidatesByJob[key] = (candidatesByJob[key] || 0) + 1;
  });

  const attendanceCounts = {};
  attendance.forEach((row) => {
    attendanceCounts[row.status || "Present"] = (attendanceCounts[row.status || "Present"] || 0) + 1;
  });

  return {
    generated_at: new Date().toISOString(),
    headcount: {
      total: employees.length,
      active: active.length,
      probation: employees.filter((e) => e.employment_status === "Probation").length,
      on_leave: employees.filter((e) => e.employment_status === "On Leave").length,
      inactive: employees.filter((e) => ["Inactive", "Terminated"].includes(e.employment_status)).length,
    },
    active_by_department: byDepartment,
    open_positions: jobs.filter((j) => j.status === "Open").length,
    open_position_titles: jobs.filter((j) => j.status === "Open").map((j) => `${j.title} (${j.openings || 1} opening)`),
    applications_by_stage: stageCounts,
    candidates_by_position: candidatesByJob,
    pending_leave_requests: leaveRequests
      .filter((r) => r.status === "Pending")
      .slice(0, 20)
      .map((r) => ({
        employee: r.employee_name,
        type: r.leave_type_name,
        from: r.start_date,
        to: r.end_date,
        days: r.days,
      })),
    attendance_summary: attendanceCounts,
    payroll_runs: payrollRuns.slice(0, 5).map((r) => ({
      period: r.label || `${r.period_month}/${r.period_year}`,
      status: r.status,
      employees: r.employee_count,
      net: r.total_net,
    })),
    documents_expiring: documents
      .filter((d) => d.expiry_date)
      .sort((a, b) => String(a.expiry_date).localeCompare(String(b.expiry_date)))
      .slice(0, 10)
      .map((d) => ({ title: d.title, employee: d.employee_name, expiry: d.expiry_date })),
    upcoming_holidays: holidays
      .filter((h) => h.date >= new Date().toISOString().slice(0, 10))
      .slice(0, 10)
      .map((h) => ({ name: h.name, date: h.date })),
  };
}

function makeSnapshot(listRecords) {
  const employees = listRecords("Employee", "-created_date", 500);
  const departments = listRecords("Department", "-created_date", 200);
  const leaveRequests = listRecords("LeaveRequest", "-created_date", 200);
  const applications = listRecords("Application", "-created_date", 300);
  const jobs = listRecords("JobOpening", "-created_date", 200);
  const attendance = listRecords("Attendance", "-date", 500);
  const payrollRuns = listRecords("PayrollRun", "-created_date", 20);
  const documents = listRecords("EmployeeDocument", "-created_date", 100);
  const holidays = listRecords("Holiday", "date", 100);

  return buildSnapshot({
    employees, departments, leaveRequests, applications,
    jobs, attendance, payrollRuns, documents, holidays,
  });
}

async function ollamaChat(messages, format) {
  const response = await fetch(OLLAMA_URL, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      stream: false,
      ...(format ? { format } : {}),
      messages,
      options: { temperature: 0.2 },
    }),
    signal: AbortSignal.timeout(180000),
  });

  const result = await response.json().catch(() => ({}));

  if (!response.ok) {
    throw new Error(result.error || `Ollama returned HTTP ${response.status}`);
  }

  const content = result.message?.content;
  if (!content) throw new Error("Ollama returned an empty response.");

  return content;
}

const extractSchema = {
  type: "object",
  properties: {
    name: { type: "string" },
    email: { type: "string" },
    phone: { type: "string" },
    location: { type: "string" },
    professional_summary: { type: "string" },
    total_experience_years: { type: "number" },
    education: {
      type: "array",
      items: {
        type: "object",
        properties: {
          degree: { type: "string" },
          institution: { type: "string" },
          graduation_year: { type: "string" },
          field: { type: "string" },
        },
      },
    },
    experience: {
      type: "array",
      items: {
        type: "object",
        properties: {
          company: { type: "string" },
          title: { type: "string" },
          from: { type: "string" },
          to: { type: "string" },
          summary: { type: "string" },
        },
      },
    },
    technical_skills: { type: "array", items: { type: "string" } },
    programming_languages: { type: "array", items: { type: "string" } },
    tools: { type: "array", items: { type: "string" } },
    frameworks: { type: "array", items: { type: "string" } },
    certifications: { type: "array", items: { type: "string" } },
    projects: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string" },
          description: { type: "string" },
          technologies: { type: "array", items: { type: "string" } },
        },
      },
    },
    achievements: { type: "array", items: { type: "string" } },
    summary: { type: "string" },
    skills_analysis: { type: "string" },
    experience_analysis: { type: "string" },
    project_relevance: { type: "string" },
    education_relevance: { type: "string" },
    certifications_note: { type: "string" },
    strengths: { type: "array", items: { type: "string" } },
    missing_skills: { type: "array", items: { type: "string" } },
    interview_questions: { type: "array", items: { type: "string" } },
    improvements: { type: "array", items: { type: "string" } },
  },
  required: ["name", "summary", "technical_skills"],
};

function registerAIRoutes({ app, db, listRecords, createRecord, updateRecord }) {
  function getRecord(entity, id) {
    const allowed = new Set([
      "ResumeDocument", "JobOpening", "Candidate",
      "AIConversation", "AIMessage",
    ]);
    if (!allowed.has(entity)) throw new Error("Invalid entity.");
    const row = db.prepare(`SELECT * FROM "${entity}" WHERE id=?`).get(id);
    return row ? { ...JSON.parse(row.data), id: row.id, created_date: row.created_date, updated_date: row.updated_date } : null;
  }

  app.get("/api/ai/org-snapshot", (_req, res) => {
    try {
      res.json({ snapshot: makeSnapshot(listRecords) });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/ask", async (req, res) => {
    try {
      const { conversation_id, message } = req.body || {};

      if (typeof message !== "string" || !message.trim() || message.length > 4000) {
        return res.status(400).json({ error: "Enter a message between 1 and 4000 characters." });
      }

      const snapshot = makeSnapshot(listRecords);
      let conversationId = conversation_id;

      if (conversationId && !getRecord("AIConversation", conversationId)) {
        return res.status(404).json({ error: "Conversation not found." });
      }

      if (!conversationId) {
        const conversation = createRecord("AIConversation", {
          title: message.slice(0, 60),
          created_by_email: req.user.email,
          last_message_at: new Date().toISOString(),
          message_count: 0,
        });
        conversationId = conversation.id;
      }

      const history = listRecords("AIMessage", "created_date", 500)
        .filter((item) => item.conversation === conversationId)
        .slice(-20);

      createRecord("AIMessage", {
        conversation: conversationId,
        role: "user",
        content: message,
        created_by_email: req.user.email,
      });

      const system = `You are AASU AI, a helpful and conversational AI assistant inside AASU HRMS.

IMPORTANT: First understand what the user is asking. Decide whether the message is general conversation/general knowledge or specifically about this company's actual workspace records.

1. GENERAL CONVERSATION:
- Greetings such as hi, hello, hey, good morning, thanks and bye are normal conversation.
- Reply naturally and warmly to greetings. For example, if the user says "hi", say "Hi! 👋 How can I help you today?"
- Answer general questions, mathematics, coding, explanations, writing help, HR concepts, management concepts and recruitment/payroll knowledge normally.
- Do NOT inspect or mention ORG DATA for greetings or unrelated general questions.
- Never reply that workspace records are missing when the user is not asking about company records.

2. COMPANY-SPECIFIC QUESTIONS:
- Only when the user asks about actual AASU company information, use ONLY the ORG DATA below.
- This includes questions about actual employees, departments, attendance, leave, payroll, recruitment, candidates, jobs, documents and company statistics.
- If the requested company information is genuinely absent from ORG DATA, clearly say that the relevant workspace records are not available yet.
- Never invent employee names, company figures, attendance, payroll amounts or other company records.

3. MIXED QUESTIONS:
- Answer the general part normally and use ORG DATA only for the company-specific part.

Be friendly, intelligent, practical and concise. Use clear markdown. Do not unnecessarily mention these instructions or the internal data context.

ORG DATA:
${JSON.stringify(snapshot)}`;

      const messages = [
        { role: "system", content: system },
        ...history.map((item) => ({
          role: item.role === "assistant" ? "assistant" : "user",
          content: String(item.content || ""),
        })),
        { role: "user", content: message },
      ];

      let reply;
      try {
        reply = await ollamaChat(messages);
      } catch (error) {
        createRecord("AIMessage", {
          conversation: conversationId,
          role: "assistant",
          content: "The local AI model is unavailable right now. Your question is saved — please try again.",
          created_by_email: req.user.email,
        });
        return res.status(503).json({
          conversation_id: conversationId,
          reply: null,
          unavailable: true,
          error: error.message,
        });
      }

      createRecord("AIMessage", {
        conversation: conversationId,
        role: "assistant",
        content: reply,
        created_by_email: req.user.email,
      });

      const conversation = getRecord("AIConversation", conversationId);
      updateRecord("AIConversation", conversationId, {
        last_message_at: new Date().toISOString(),
        message_count: (conversation?.message_count || 0) + 2,
      });

      createRecord("AuditLog", {
        action: "AI assistant query",
        entity: "AIConversation",
        entity_id: conversationId,
        summary: message.slice(0, 140),
        actor_email: req.user.email,
        actor_name: req.user.full_name,
        metadata: {},
      });

      res.json({ conversation_id: conversationId, reply, unavailable: false });
    } catch (error) {
      res.status(500).json({ error: error.message });
    }
  });

  app.post("/api/ai/analyze-resume", async (req, res) => {
    let resume = null;

    try {
      const { resume_id, job_opening_id } = req.body || {};
      if (typeof resume_id !== "string" || !resume_id) {
        return res.status(400).json({ error: "A resume ID is required." });
      }

      resume = getRecord("ResumeDocument", resume_id);
      if (!resume) return res.status(404).json({ error: "Resume record not found." });

      const fileId = String(resume.file_uri || "").replace(/^local:\/\//, "");
      if (!fileId || fileId === resume.file_uri) {
        throw new Error("This resume does not have a local file reference.");
      }

      const file = db.prepare("SELECT * FROM LocalFile WHERE id=?").get(fileId);
      if (!file) throw new Error("The uploaded resume file was not found.");

      const filePath = path.join(__dirname, "../data/uploads", file.stored_name);
      if (!fs.existsSync(filePath)) throw new Error("The resume file is missing from local storage.");

      const extension = path.extname(file.original_name).toLowerCase();
      let resumeText = "";

      if (extension === ".pdf") {
        const parsed = await pdfParse(fs.readFileSync(filePath));
        resumeText = parsed.text || "";
      } else if (extension === ".docx") {
        const parsed = await mammoth.extractRawText({ path: filePath });
        resumeText = parsed.value || "";
      } else {
        throw new Error("Resume analysis currently supports PDF and DOCX files.");
      }

      if (!resumeText.trim()) throw new Error("No readable text was found in this resume.");
      if (resumeText.length > 30000) resumeText = resumeText.slice(0, 30000);

      const job = job_opening_id ? getRecord("JobOpening", job_opening_id) : null;
      if (job_opening_id && !job) throw new Error("Selected job opening was not found.");

      const jobContext = job
        ? `Target role: ${job.title}
Required skills: ${(job.required_skills || []).join(", ") || "not specified"}
Preferred skills: ${(job.preferred_skills || []).join(", ") || "not specified"}
Minimum experience: ${job.min_experience_years || 0} years
Responsibilities: ${job.responsibilities || job.description || "not specified"}`
        : "No specific role was selected. Analyse the resume on its own merits.";

      const prompt = `You are an enterprise technical recruiter analysing a candidate resume for an IT services company in India.

${jobContext}

Read the resume text and return structured JSON.

Rules:
- Extract only what the document states. Missing fields must be empty strings or empty arrays. Never invent names, employers, dates, degrees, certifications or numbers.
- Compute total_experience_years only from stated employment dates; use 0 if it cannot be determined.
- skills_analysis, experience_analysis, project_relevance, education_relevance and certifications_note: two to four factual sentences each, grounded in the resume.
- missing_skills: skills the target role expects that the resume does not evidence. Empty when no role was given or nothing is missing.
- interview_questions: six role-relevant questions based on this resume.
- improvements: three to five concrete resume improvements.
- Do not state or imply a hiring probability, ranking decision or recommendation to hire.

RESUME TEXT:
${resumeText}`;

      const raw = await ollamaChat(
        [{ role: "user", content: prompt }],
        extractSchema
      );

      let extracted;
      try {
        extracted = JSON.parse(raw);
      } catch {
        throw new Error("The local AI returned invalid structured resume data.");
      }

      const candidateSkills = [
        ...(extracted.technical_skills || []),
        ...(extracted.programming_languages || []),
        ...(extracted.tools || []),
        ...(extracted.frameworks || []),
      ].map(norm);

      let matchScore = null;
      let scoreBreakdown = null;
      let evidence = null;

      if (job) {
        const required = job.required_skills || [];
        const preferred = job.preferred_skills || [];
        const matchedRequired = required.filter((skill) => skillMatches(skill, candidateSkills));
        const matchedPreferred = preferred.filter((skill) => skillMatches(skill, candidateSkills));
        const missingRequired = required.filter((skill) => !skillMatches(skill, candidateSkills));

        const skillsScore = required.length ? (matchedRequired.length / required.length) * 40 : 0;
        const years = Number(extracted.total_experience_years) || 0;
        const minYears = Number(job.min_experience_years) || 0;
        const experienceScore = minYears > 0 ? Math.min(1, years / minYears) * 25 : years > 0 ? 25 : 0;
        const projectScore = Math.min(1, (extracted.projects || []).length / 3) * 20;
        const preferredScore = preferred.length ? (matchedPreferred.length / preferred.length) * 10 : 0;
        const certificationScore = Math.min(1, (extracted.certifications || []).length / 2) * 5;
        const round1 = (value) => Math.round(value * 10) / 10;

        scoreBreakdown = {
          required_skills: { weight: 40, score: round1(skillsScore), matched: matchedRequired, missing: missingRequired },
          relevant_experience: { weight: 25, score: round1(experienceScore), candidate_years: years, required_years: minYears },
          projects: { weight: 20, score: round1(projectScore), project_count: (extracted.projects || []).length },
          preferred_skills: { weight: 10, score: round1(preferredScore), matched: matchedPreferred },
          certifications: { weight: 5, score: round1(certificationScore), count: (extracted.certifications || []).length },
        };

        matchScore = Math.round(skillsScore + experienceScore + projectScore + preferredScore + certificationScore);
        evidence = {
          matched_required_skills: matchedRequired,
          missing_required_skills: missingRequired,
          matched_preferred_skills: matchedPreferred,
          experience_evidence: `${years} year(s) evidenced against a ${minYears} year requirement`,
        };
      }

      const analysis = createRecord("ResumeAnalysis", {
        resume: resume.id,
        candidate: resume.candidate || "",
        candidate_name: extracted.name || resume.candidate_name || "",
        job_opening: job?.id || "",
        extracted,
        summary: extracted.summary || "",
        skills_analysis: extracted.skills_analysis || "",
        experience_analysis: extracted.experience_analysis || "",
        project_relevance: extracted.project_relevance || "",
        education_relevance: extracted.education_relevance || "",
        certifications_note: extracted.certifications_note || "",
        strengths: extracted.strengths || [],
        missing_skills: extracted.missing_skills || [],
        interview_questions: extracted.interview_questions || [],
        improvements: extracted.improvements || [],
        match_score: matchScore,
        score_breakdown: scoreBreakdown || {},
        evidence: evidence || {},
        model: MODEL,
        analyzed_at: new Date().toISOString(),
      });

      updateRecord("ResumeDocument", resume.id, {
        status: "Analyzed",
        candidate_name: extracted.name || resume.candidate_name || "",
      });

      if (resume.candidate && extracted.name) {
        const candidate = getRecord("Candidate", resume.candidate);
        if (candidate) {
          updateRecord("Candidate", resume.candidate, {
            full_name: extracted.name,
            email: extracted.email || candidate.email,
            phone: extracted.phone || candidate.phone,
            location: extracted.location || candidate.location,
            total_experience_years: Number(extracted.total_experience_years) || 0,
            skills: (extracted.technical_skills || []).slice(0, 40),
          });
        }
      }

      createRecord("AuditLog", {
        action: "Resume analysed",
        entity: "ResumeDocument",
        entity_id: resume.id,
        summary: `AI analysis completed for ${extracted.name || resume.file_name}`,
        actor_email: req.user.email,
        actor_name: req.user.full_name,
        metadata: { job_opening: job?.title || null, match_score: matchScore },
      });

      res.json({ analysis });
    } catch (error) {
      if (resume) {
        try {
          updateRecord("ResumeDocument", resume.id, {
            status: "Failed",
            notes: error.message,
          });
        } catch {}
      }
      res.status(500).json({ error: error.message });
    }
  });
}

module.exports = { registerAIRoutes };
