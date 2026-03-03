import { getStore } from "@netlify/blobs";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";

const JWT_SECRET = process.env.JWT_SECRET || "ananta_super_secret_key_v1";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "GET, POST, PUT, DELETE, OPTIONS",
  "Content-Type": "application/json",
};

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS_HEADERS });
}

// ── Blob helpers ──────────────────────────────────────────────────────────────

async function getTable(store, name) {
  try {
    const raw = await store.get(name);
    if (!raw) return [];
    return JSON.parse(raw);
  } catch {
    return [];
  }
}

async function setTable(store, name, data) {
  await store.set(name, JSON.stringify(data));
}

async function getCounters(store) {
  try {
    const raw = await store.get("_counters");
    if (!raw) return {};
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

async function nextId(store, table) {
  const counters = await getCounters(store);
  counters[table] = (counters[table] || 0) + 1;
  await store.set("_counters", JSON.stringify(counters));
  return counters[table];
}

// ── Seed data ─────────────────────────────────────────────────────────────────

async function ensureSeeded(store) {
  const flag = await store.get("_seeded");
  if (flag === "true") return;

  const existingUsers = await getTable(store, "users");
  if (existingUsers.length > 0) {
    await store.set("_seeded", "true");
    return;
  }

  const password = await bcrypt.hash("password123", 10);
  const now = new Date().toISOString();

  const users = [
    { user_id: 1, name: "Alice Turing", email: "alice@matrix.com", phone: "111222333", password, role: "user", created_at: now },
    { user_id: 2, name: "Bob Neuroni", email: "bob@neural.io", phone: "444555666", password, role: "user", created_at: now },
    { user_id: 3, name: "Charlie Coder", email: "charlie@dev.net", phone: "777888999", password, role: "user", created_at: now },
    { user_id: 4, name: "Diana Designer", email: "diana@pixels.org", phone: "000111222", password, role: "user", created_at: now },
    { user_id: 5, name: "Ethan Admin", email: "ethan@nexus.com", phone: "333444555", password, role: "admin", created_at: now },
    { user_id: 6, name: "Fiona Falcon", email: "fiona@wings.io", phone: "666777888", password, role: "user", created_at: now },
    { user_id: 7, name: "George Data", email: "george@stat.ai", phone: "999000111", password, role: "user", created_at: now },
  ];

  const wallets = users.map((u) => ({
    wallet_id: u.user_id,
    user_id: u.user_id,
    total_coins: 100,
    earned_coins: 0,
    used_coins: 0,
  }));

  const skills = [
    { skill_id: 1, user_id: 1, skill_name: "AI Algorithms", skill_type: "offered", skill_grade: "A" },
    { skill_id: 2, user_id: 1, skill_name: "Web Development", skill_type: "required", skill_grade: "B" },
    { skill_id: 3, user_id: 2, skill_name: "Machine Learning", skill_type: "offered", skill_grade: "B" },
    { skill_id: 4, user_id: 2, skill_name: "UI Design", skill_type: "required", skill_grade: "C" },
    { skill_id: 5, user_id: 3, skill_name: "Web Development", skill_type: "offered", skill_grade: "A" },
    { skill_id: 6, user_id: 3, skill_name: "Database Management", skill_type: "required", skill_grade: "B" },
    { skill_id: 7, user_id: 4, skill_name: "UI Design", skill_type: "offered", skill_grade: "A" },
    { skill_id: 8, user_id: 4, skill_name: "Frontend Development", skill_type: "required", skill_grade: "C" },
    { skill_id: 9, user_id: 6, skill_name: "Project Management", skill_type: "offered", skill_grade: "B" },
    { skill_id: 10, user_id: 6, skill_name: "AI Fundamentals", skill_type: "required", skill_grade: "D" },
    { skill_id: 11, user_id: 7, skill_name: "Python Scripting", skill_type: "offered", skill_grade: "A" },
    { skill_id: 12, user_id: 7, skill_name: "React JS", skill_type: "required", skill_grade: "B" },
  ];

  const courses = [
    { course_id: 1, course_name: "Web Development Masterclass", description: "Learn from scratch", coin_price: 50, created_at: now },
    { course_id: 2, course_name: "AI Fundamentals", description: "Basics of AI algorithms", coin_price: 100, created_at: now },
    { course_id: 3, course_name: "Graphic Design 101", description: "Intro to visual design", coin_price: 30, created_at: now },
    { course_id: 4, course_name: "Data Structures & Alg", description: "Deep dive into algos", coin_price: 150, created_at: now },
  ];

  await setTable(store, "users", users);
  await setTable(store, "wallets", wallets);
  await setTable(store, "skills", skills);
  await setTable(store, "courses", courses);
  await setTable(store, "trades", []);
  await setTable(store, "reviews", []);
  await setTable(store, "messages", []);
  await store.set(
    "_counters",
    JSON.stringify({ users: 7, wallets: 7, skills: 12, trades: 0, courses: 4, reviews: 0, messages: 0 })
  );
  await store.set("_seeded", "true");
}

// ── Auth helper ───────────────────────────────────────────────────────────────

function verifyToken(authHeader) {
  if (!authHeader) return null;
  const token = authHeader.split(" ")[1];
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

// ── Matching logic (same as original backend) ─────────────────────────────────

const skillCategories = {
  development: ["web", "frontend", "backend", "fullstack", "programming", "coding", "js", "python", "react", "node"],
  design: ["ui", "ux", "graphic", "visual", "figma", "photoshop", "creative"],
  data: ["ai", "machine learning", "ml", "database", "sql", "analytics", "python"],
  marketing: ["seo", "social media", "ads", "content", "growth"],
  management: ["project", "scrum", "agile", "product"],
};

function calculateScore(reqSkill, offSkill) {
  const rName = reqSkill.skill_name.toLowerCase();
  const oName = offSkill.skill_name.toLowerCase();

  if (rName === oName) return 100;

  let score = 0;
  for (const cat in skillCategories) {
    const keywords = skillCategories[cat];
    const rInCat = keywords.some((k) => rName.includes(k));
    const oInCat = keywords.some((k) => oName.includes(k));
    if (rInCat && oInCat) {
      score = 70;
      break;
    }
  }

  if (score === 0) {
    const rWords = rName.split(" ");
    const oWords = oName.split(" ");
    const overlap = rWords.filter((w) => w.length > 2 && oWords.includes(w));
    if (overlap.length > 0) score = 40;
  }

  const grades = { A: 5, B: 4, C: 3, D: 2, E: 1 };
  if (score > 0) {
    const rG = grades[reqSkill.skill_grade] || 0;
    const oG = grades[offSkill.skill_grade] || 0;
    if (oG >= rG) score += 10;
    else score -= (rG - oG) * 5;
  }

  return Math.min(100, Math.max(0, score));
}

// ── Main handler ──────────────────────────────────────────────────────────────

export default async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "");
  const method = req.method;

  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const store = getStore("ananta-db");
  await ensureSeeded(store);

  const authHeader = req.headers.get("authorization");

  try {
    // ── POST /register ──────────────────────────────────────────────────────
    if (path === "/register" && method === "POST") {
      const { name, email, phone, password, role } = await req.json();
      const users = await getTable(store, "users");

      if (users.some((u) => u.email === email)) {
        return jsonResponse({ error: "Email already exists!" }, 400);
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      const userId = await nextId(store, "users");
      const walletId = await nextId(store, "wallets");
      const now = new Date().toISOString();

      users.push({
        user_id: userId,
        name,
        email,
        phone,
        password: hashedPassword,
        role: role || "user",
        created_at: now,
      });
      await setTable(store, "users", users);

      const wallets = await getTable(store, "wallets");
      wallets.push({ wallet_id: walletId, user_id: userId, total_coins: 0, earned_coins: 0, used_coins: 0 });
      await setTable(store, "wallets", wallets);

      return jsonResponse({ message: "User registered successfully!", userId }, 201);
    }

    // ── POST /login ─────────────────────────────────────────────────────────
    if (path === "/login" && method === "POST") {
      const { email, password } = await req.json();
      const users = await getTable(store, "users");
      const user = users.find((u) => u.email === email);

      if (!user) return jsonResponse({ message: "User not found!" }, 404);

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) return jsonResponse({ message: "Invalid credentials!" }, 401);

      const token = jwt.sign({ userId: user.user_id, role: user.role }, JWT_SECRET, { expiresIn: "24h" });
      return jsonResponse({
        message: "Login successful!",
        token,
        user: { id: user.user_id, name: user.name, role: user.role },
      });
    }

    // ── GET /profile ────────────────────────────────────────────────────────
    if (path === "/profile" && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const users = await getTable(store, "users");
      const user = users.find((u) => u.user_id === decoded.userId);
      if (!user) return jsonResponse({ message: "User not found" }, 404);

      const skills = await getTable(store, "skills");
      const userSkills = skills.filter((s) => s.user_id === decoded.userId);

      return jsonResponse({
        user: { user_id: user.user_id, name: user.name, email: user.email, phone: user.phone, role: user.role },
        skills: userSkills,
      });
    }

    // ── POST /skills ────────────────────────────────────────────────────────
    if (path === "/skills" && method === "POST") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const { skill_name, skill_type, skill_grade } = await req.json();
      const skills = await getTable(store, "skills");
      const skillId = await nextId(store, "skills");

      skills.push({ skill_id: skillId, user_id: decoded.userId, skill_name, skill_type, skill_grade });
      await setTable(store, "skills", skills);

      return jsonResponse({ message: "Skill added successfully!" }, 201);
    }

    // ── GET /skills ─────────────────────────────────────────────────────────
    if (path === "/skills" && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const skills = await getTable(store, "skills");
      return jsonResponse(skills.filter((s) => s.user_id === decoded.userId));
    }

    // ── GET /matches ────────────────────────────────────────────────────────
    if (path === "/matches" && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const skills = await getTable(store, "skills");
      const users = await getTable(store, "users");

      const requiredSkills = skills.filter((s) => s.user_id === decoded.userId && s.skill_type === "required");
      if (requiredSkills.length === 0) {
        return jsonResponse({ message: "Please add required skills to find matches.", matches: [] });
      }

      const allOffered = skills
        .filter((s) => s.skill_type === "offered" && s.user_id !== decoded.userId)
        .map((s) => {
          const u = users.find((u) => u.user_id === s.user_id);
          return { ...s, name: u ? u.name : "Unknown" };
        });

      const matches = [];
      allOffered.forEach((offered) => {
        let bestScore = 0;
        let matchedOn = "";
        requiredSkills.forEach((reqSkill) => {
          const score = calculateScore(reqSkill, offered);
          if (score > bestScore) {
            bestScore = score;
            matchedOn = reqSkill.skill_name;
          }
        });
        if (bestScore >= 30) {
          matches.push({
            user_id: offered.user_id,
            name: offered.name,
            skill_name: offered.skill_name,
            skill_grade: offered.skill_grade,
            matched_on: matchedOn,
            score: bestScore,
            match_type: bestScore >= 85 ? "Neural Sync (High)" : bestScore >= 60 ? "Optimal Match" : "Approx Match",
          });
        }
      });
      matches.sort((a, b) => b.score - a.score);
      return jsonResponse({ matches: matches.slice(0, 12) });
    }

    // ── POST /trades ────────────────────────────────────────────────────────
    if (path === "/trades" && method === "POST") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const { receiver_id, skills_exchanged } = await req.json();
      const trades = await getTable(store, "trades");
      const tradeId = await nextId(store, "trades");

      trades.push({
        trade_id: tradeId,
        requester_id: decoded.userId,
        receiver_id: Number(receiver_id),
        skills_exchanged,
        status: "pending",
        duration_days: null,
        satisfaction: null,
        created_at: new Date().toISOString(),
      });
      await setTable(store, "trades", trades);

      return jsonResponse({ message: "Trade request sent!" }, 201);
    }

    // ── GET /trades ─────────────────────────────────────────────────────────
    if (path === "/trades" && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const trades = await getTable(store, "trades");
      const users = await getTable(store, "users");

      const userTrades = trades
        .filter((t) => t.requester_id === decoded.userId || t.receiver_id === decoded.userId)
        .map((t) => {
          const requester = users.find((u) => u.user_id === t.requester_id);
          const receiver = users.find((u) => u.user_id === t.receiver_id);
          return {
            _id: t.trade_id,
            trade_id: t.trade_id,
            requester_id: t.requester_id,
            receiver_id: t.receiver_id,
            skills_exchanged: t.skills_exchanged,
            status: t.status,
            duration_days: t.duration_days,
            satisfaction: t.satisfaction,
            requester_name: requester ? requester.name : "Unknown",
            receiver_name: receiver ? receiver.name : "Unknown",
          };
        })
        .sort((a, b) => b.trade_id - a.trade_id);

      return jsonResponse(userTrades);
    }

    // ── PUT /trades/:id/accept ──────────────────────────────────────────────
    const tradeAcceptMatch = path.match(/^\/trades\/(\d+)\/accept$/);
    if (tradeAcceptMatch && method === "PUT") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const tradeId = Number(tradeAcceptMatch[1]);
      const trades = await getTable(store, "trades");
      const idx = trades.findIndex(
        (t) => t.trade_id === tradeId && t.receiver_id === decoded.userId && t.status === "pending"
      );

      if (idx === -1) return jsonResponse({ error: "Trade not found or unauthorized" }, 404);

      trades[idx].status = "accepted";
      await setTable(store, "trades", trades);
      return jsonResponse({ message: "Trade accepted!" });
    }

    // ── PUT /trades/:id/reject ──────────────────────────────────────────────
    const tradeRejectMatch = path.match(/^\/trades\/(\d+)\/reject$/);
    if (tradeRejectMatch && method === "PUT") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const tradeId = Number(tradeRejectMatch[1]);
      const trades = await getTable(store, "trades");
      const idx = trades.findIndex(
        (t) => t.trade_id === tradeId && t.receiver_id === decoded.userId && t.status === "pending"
      );

      if (idx === -1) return jsonResponse({ error: "Trade not found or unauthorized" }, 404);

      trades[idx].status = "rejected";
      await setTable(store, "trades", trades);
      return jsonResponse({ message: "Trade rejected." });
    }

    // ── PUT /trades/:id/complete ────────────────────────────────────────────
    const tradeCompleteMatch = path.match(/^\/trades\/(\d+)\/complete$/);
    if (tradeCompleteMatch && method === "PUT") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const tradeId = Number(tradeCompleteMatch[1]);
      const { satisfaction, duration_days, skill_grade } = await req.json();

      const trades = await getTable(store, "trades");
      const idx = trades.findIndex((t) => t.trade_id === tradeId && t.status === "accepted");

      if (idx === -1) {
        return jsonResponse(
          { error: "Trade cannot be completed. It might not be accepted yet or already completed." },
          400
        );
      }

      let durationCoins = (duration_days || 1) * 5;
      let gradeCoins = 0;
      if (skill_grade === "A") gradeCoins = 20;
      else if (skill_grade === "B") gradeCoins = 15;
      else if (skill_grade === "C") gradeCoins = 10;
      else if (skill_grade === "D") gradeCoins = 5;
      else gradeCoins = 2;

      let satisfactionCoins = 0;
      if (satisfaction === "Excellent") satisfactionCoins = 10;
      else if (satisfaction === "Good") satisfactionCoins = 5;
      else if (satisfaction === "Average") satisfactionCoins = 2;

      const totalAwarded = durationCoins + gradeCoins + satisfactionCoins;

      trades[idx].status = "completed";
      trades[idx].duration_days = duration_days || 1;
      trades[idx].satisfaction = satisfaction || "Average";
      await setTable(store, "trades", trades);

      const wallets = await getTable(store, "wallets");
      const t = trades[idx];
      wallets.forEach((w) => {
        if (w.user_id === t.requester_id || w.user_id === t.receiver_id) {
          w.total_coins += totalAwarded;
          w.earned_coins += totalAwarded;
        }
      });
      await setTable(store, "wallets", wallets);

      return jsonResponse({ message: "Trade completed and coins awarded!", coinsAwared: totalAwarded });
    }

    // ── POST /reviews ───────────────────────────────────────────────────────
    if (path === "/reviews" && method === "POST") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const { trade_id, rating, comment } = await req.json();
      const trades = await getTable(store, "trades");
      const trade = trades.find((t) => t.trade_id === Number(trade_id));

      if (!trade || trade.status !== "completed") {
        return jsonResponse({ error: "Trade must be completed before leaving a review." }, 400);
      }

      const reviews = await getTable(store, "reviews");
      const reviewId = await nextId(store, "reviews");
      reviews.push({
        review_id: reviewId,
        trade_id: Number(trade_id),
        reviewer_id: decoded.userId,
        rating,
        comment,
        created_at: new Date().toISOString(),
      });
      await setTable(store, "reviews", reviews);

      return jsonResponse({ message: "Review added successfully!" }, 201);
    }

    // ── POST /messages ──────────────────────────────────────────────────────
    if (path === "/messages" && method === "POST") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const { trade_id, message_text } = await req.json();
      const trades = await getTable(store, "trades");
      const trade = trades.find((t) => t.trade_id === Number(trade_id));

      if (!trade) return jsonResponse({ error: "Trade not found." }, 404);
      if (trade.requester_id !== decoded.userId && trade.receiver_id !== decoded.userId) {
        return jsonResponse({ error: "Unauthorized to chat in this trade." }, 403);
      }

      const messages = await getTable(store, "messages");
      const msgId = await nextId(store, "messages");
      messages.push({
        message_id: msgId,
        trade_id: Number(trade_id),
        sender_id: decoded.userId,
        message_text,
        created_at: new Date().toISOString(),
      });
      await setTable(store, "messages", messages);

      return jsonResponse({ message: "Message sent!" }, 201);
    }

    // ── GET /messages/:tradeId ──────────────────────────────────────────────
    const messagesMatch = path.match(/^\/messages\/(\d+)$/);
    if (messagesMatch && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const tradeId = Number(messagesMatch[1]);
      const trades = await getTable(store, "trades");
      const trade = trades.find((t) => t.trade_id === tradeId);

      if (!trade) return jsonResponse({ error: "Trade not found." }, 404);
      if (trade.requester_id !== decoded.userId && trade.receiver_id !== decoded.userId) {
        return jsonResponse({ error: "Unauthorized." }, 403);
      }

      const allMessages = await getTable(store, "messages");
      const users = await getTable(store, "users");
      const tradeMessages = allMessages
        .filter((m) => m.trade_id === tradeId)
        .map((m) => {
          const sender = users.find((u) => u.user_id === m.sender_id);
          return { ...m, sender_name: sender ? sender.name : "Unknown" };
        })
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

      return jsonResponse(tradeMessages);
    }

    // ── GET /wallet ─────────────────────────────────────────────────────────
    if (path === "/wallet" && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const wallets = await getTable(store, "wallets");
      const wallet = wallets.find((w) => w.user_id === decoded.userId);
      if (!wallet) return jsonResponse({ message: "Wallet not found" }, 404);

      return jsonResponse(wallet);
    }

    // ── GET /courses ────────────────────────────────────────────────────────
    if (path === "/courses" && method === "GET") {
      const courses = await getTable(store, "courses");
      return jsonResponse(
        courses.map((c) => ({
          _id: c.course_id,
          course_id: c.course_id,
          course_name: c.course_name,
          description: c.description,
          coin_price: c.coin_price,
        }))
      );
    }

    // ── POST /courses/:id/buy ───────────────────────────────────────────────
    const courseBuyMatch = path.match(/^\/courses\/(\d+)\/buy$/);
    if (courseBuyMatch && method === "POST") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const courseId = Number(courseBuyMatch[1]);
      const courses = await getTable(store, "courses");
      const course = courses.find((c) => c.course_id === courseId);
      if (!course) return jsonResponse({ error: "Course not found" }, 404);

      const wallets = await getTable(store, "wallets");
      const walletIdx = wallets.findIndex((w) => w.user_id === decoded.userId);
      if (walletIdx === -1) return jsonResponse({ error: "Wallet not found" }, 404);

      if (wallets[walletIdx].total_coins < course.coin_price) {
        return jsonResponse({ error: "Insufficient virtual coins to buy this course." }, 400);
      }

      wallets[walletIdx].total_coins -= course.coin_price;
      wallets[walletIdx].used_coins += course.coin_price;
      await setTable(store, "wallets", wallets);

      return jsonResponse({ message: `Successfully purchased ${course.course_name}!` });
    }

    // ── GET /users/discover ─────────────────────────────────────────────────
    if (path === "/users/discover" && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);

      const users = await getTable(store, "users");
      const skills = await getTable(store, "skills");

      const result = users
        .filter((u) => u.user_id !== decoded.userId)
        .slice(0, 20)
        .map((u) => {
          const offeredSkills = skills
            .filter((s) => s.user_id === u.user_id && s.skill_type === "offered")
            .map((s) => s.skill_name);
          return {
            user_id: u.user_id,
            name: u.name,
            role: u.role,
            skills: offeredSkills.length > 0 ? offeredSkills.join(",") : null,
          };
        });

      return jsonResponse(result);
    }

    // ── GET /admin/users ────────────────────────────────────────────────────
    if (path === "/admin/users" && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);
      if (decoded.role !== "admin") return jsonResponse({ error: "Admin access required." }, 403);

      const users = await getTable(store, "users");
      return jsonResponse(
        users.map((u) => ({ _id: u.user_id, name: u.name, email: u.email, role: u.role, created_at: u.created_at }))
      );
    }

    // ── POST /admin/courses ─────────────────────────────────────────────────
    if (path === "/admin/courses" && method === "POST") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);
      if (decoded.role !== "admin") return jsonResponse({ error: "Admin access required." }, 403);

      const { course_name, description, coin_price } = await req.json();
      const courses = await getTable(store, "courses");
      const courseId = await nextId(store, "courses");

      courses.push({
        course_id: courseId,
        course_name,
        description,
        coin_price: Number(coin_price),
        created_at: new Date().toISOString(),
      });
      await setTable(store, "courses", courses);

      return jsonResponse({ message: "Course created successfully!" }, 201);
    }

    // ── PUT /admin/skills/:id/validate ──────────────────────────────────────
    const skillValidateMatch = path.match(/^\/admin\/skills\/(\d+)\/validate$/);
    if (skillValidateMatch && method === "PUT") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);
      if (decoded.role !== "admin") return jsonResponse({ error: "Admin access required." }, 403);

      const skillId = Number(skillValidateMatch[1]);
      const { new_grade } = await req.json();

      const skills = await getTable(store, "skills");
      const idx = skills.findIndex((s) => s.skill_id === skillId);
      if (idx === -1) return jsonResponse({ error: "Skill not found" }, 404);

      skills[idx].skill_grade = new_grade;
      await setTable(store, "skills", skills);

      return jsonResponse({ message: "Skill validated and grade updated." });
    }

    // ── GET /admin/trades ───────────────────────────────────────────────────
    if (path === "/admin/trades" && method === "GET") {
      const decoded = verifyToken(authHeader);
      if (!decoded) return jsonResponse({ message: "Access Denied: No Token Provided!" }, 401);
      if (decoded.role !== "admin") return jsonResponse({ error: "Admin access required." }, 403);

      const trades = await getTable(store, "trades");
      return jsonResponse(trades.sort((a, b) => b.trade_id - a.trade_id));
    }

    // ── 404 ─────────────────────────────────────────────────────────────────
    return jsonResponse({ error: "Not found" }, 404);
  } catch (err) {
    console.error("API error:", err);
    return jsonResponse({ error: "Internal server error" }, 500);
  }
};

export const config = {
  path: "/api/*",
};
