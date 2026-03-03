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

function json(data, status = 200) {
  return new Response(JSON.stringify(data), { status, headers: CORS_HEADERS });
}

async function getCollection(store, name) {
  try {
    const data = await store.get(name, { type: "json" });
    return data || [];
  } catch {
    return [];
  }
}

async function getCounters(store) {
  try {
    const data = await store.get("counters", { type: "json" });
    return data || { user_id: 0, wallet_id: 0, skill_id: 0, trade_id: 0, course_id: 0, review_id: 0, message_id: 0 };
  } catch {
    return { user_id: 0, wallet_id: 0, skill_id: 0, trade_id: 0, course_id: 0, review_id: 0, message_id: 0 };
  }
}

async function seedCourses(store) {
  let courses = await getCollection(store, "courses");
  if (courses.length === 0) {
    let counters = await getCounters(store);
    const seedData = [
      { course_name: "Web Development Masterclass", description: "Learn from scratch", coin_price: 50 },
      { course_name: "AI Fundamentals", description: "Basics of AI algorithms", coin_price: 100 },
      { course_name: "Graphic Design 101", description: "Intro to visual design", coin_price: 30 },
      { course_name: "Data Structures & Alg", description: "Deep dive into algos", coin_price: 150 },
    ];
    for (const c of seedData) {
      counters.course_id++;
      courses.push({ ...c, course_id: counters.course_id, created_at: new Date().toISOString() });
    }
    await store.setJSON("courses", courses);
    await store.setJSON("counters", counters);
  }
  return courses;
}

function verifyToken(req) {
  const authHeader = req.headers.get("authorization");
  const token = authHeader && authHeader.split(" ")[1];
  if (!token) return null;
  try {
    return jwt.verify(token, JWT_SECRET);
  } catch {
    return null;
  }
}

export default async (req, context) => {
  const url = new URL(req.url);
  const path = url.pathname.replace(/^\/api/, "");
  const method = req.method;

  if (method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  const store = getStore("data");

  let body = {};
  if (method === "POST" || method === "PUT") {
    try {
      body = await req.json();
    } catch {
      // empty body is fine for some routes
    }
  }

  try {
    // ==========================================
    // USER APIs
    // ==========================================

    // Register
    if (path === "/register" && method === "POST") {
      const { name, email, phone, password, role } = body;

      if (!name || !email || !password) {
        return json({ error: "Name, email, and password are required." }, 400);
      }

      let users = await getCollection(store, "users");

      if (users.some((u) => u.email === email)) {
        return json({ error: "Email already exists!" }, 400);
      }

      const hashedPassword = await bcrypt.hash(password, 10);
      let counters = await getCounters(store);

      counters.user_id++;
      const userId = counters.user_id;

      users.push({
        user_id: userId,
        name,
        email,
        phone: phone || "",
        password: hashedPassword,
        role: role || "user",
        created_at: new Date().toISOString(),
      });

      counters.wallet_id++;
      let wallets = await getCollection(store, "wallets");
      wallets.push({
        wallet_id: counters.wallet_id,
        user_id: userId,
        total_coins: 0,
        earned_coins: 0,
        used_coins: 0,
      });

      await store.setJSON("users", users);
      await store.setJSON("wallets", wallets);
      await store.setJSON("counters", counters);

      return json({ message: "User registered successfully!", userId }, 201);
    }

    // Login
    if (path === "/login" && method === "POST") {
      const { email, password } = body;
      const users = await getCollection(store, "users");
      const user = users.find((u) => u.email === email);

      if (!user) return json({ message: "User not found!" }, 404);

      const isMatch = await bcrypt.compare(password, user.password);
      if (!isMatch) return json({ message: "Invalid credentials!" }, 401);

      const token = jwt.sign({ userId: user.user_id, role: user.role }, JWT_SECRET, { expiresIn: "24h" });

      return json({
        message: "Login successful!",
        token,
        user: { id: user.user_id, name: user.name, role: user.role },
      });
    }

    // Profile
    if (path === "/profile" && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const users = await getCollection(store, "users");
      const skills = await getCollection(store, "skills");

      const user = users.find((u) => u.user_id === authUser.userId);
      if (!user) return json({ message: "User not found" }, 404);

      return json({
        user: { user_id: user.user_id, name: user.name, email: user.email, phone: user.phone, role: user.role },
        skills: skills.filter((s) => s.user_id === authUser.userId),
      });
    }

    // ==========================================
    // SKILL APIs
    // ==========================================

    if (path === "/skills" && method === "POST") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const { skill_name, skill_type, skill_grade } = body;
      let skills = await getCollection(store, "skills");
      let counters = await getCounters(store);

      counters.skill_id++;
      skills.push({
        skill_id: counters.skill_id,
        user_id: authUser.userId,
        skill_name,
        skill_type,
        skill_grade,
      });

      await store.setJSON("skills", skills);
      await store.setJSON("counters", counters);

      return json({ message: "Skill added successfully!" }, 201);
    }

    if (path === "/skills" && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const skills = await getCollection(store, "skills");
      return json(skills.filter((s) => s.user_id === authUser.userId));
    }

    // ==========================================
    // MATCHING API
    // ==========================================

    if (path === "/matches" && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const skills = await getCollection(store, "skills");
      const users = await getCollection(store, "users");

      const requiredSkills = skills.filter((s) => s.user_id === authUser.userId && s.skill_type === "required");

      if (requiredSkills.length === 0) {
        return json({ message: "Please add required skills to find matches.", matches: [] });
      }

      const allOffered = skills
        .filter((s) => s.skill_type === "offered" && s.user_id !== authUser.userId)
        .map((s) => {
          const user = users.find((u) => u.user_id === s.user_id);
          return { ...s, name: user ? user.name : "Unknown" };
        });

      const skillCategories = {
        development: ["web", "frontend", "backend", "fullstack", "programming", "coding", "js", "python", "react", "node"],
        design: ["ui", "ux", "graphic", "visual", "figma", "photoshop", "creative"],
        data: ["ai", "machine learning", "ml", "database", "sql", "analytics", "python"],
        marketing: ["seo", "social media", "ads", "content", "growth"],
        management: ["project", "scrum", "agile", "product"],
      };

      const calculateScore = (reqSkill, offSkill) => {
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
      };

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

      return json({ matches: matches.slice(0, 12) });
    }

    // ==========================================
    // TRADE APIs
    // ==========================================

    if (path === "/trades" && method === "POST") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const { receiver_id, skills_exchanged } = body;
      let trades = await getCollection(store, "trades");
      let counters = await getCounters(store);

      counters.trade_id++;
      trades.push({
        trade_id: counters.trade_id,
        requester_id: authUser.userId,
        receiver_id: parseInt(receiver_id),
        skills_exchanged,
        status: "pending",
        duration_days: null,
        satisfaction: null,
        created_at: new Date().toISOString(),
      });

      await store.setJSON("trades", trades);
      await store.setJSON("counters", counters);

      return json({ message: "Trade request sent!" }, 201);
    }

    if (path === "/trades" && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const trades = await getCollection(store, "trades");
      const users = await getCollection(store, "users");

      const userTrades = trades
        .filter((t) => t.requester_id === authUser.userId || t.receiver_id === authUser.userId)
        .map((t) => {
          const requester = users.find((u) => u.user_id === t.requester_id);
          const receiver = users.find((u) => u.user_id === t.receiver_id);
          return {
            ...t,
            _id: t.trade_id,
            requester_name: requester ? requester.name : "Unknown",
            receiver_name: receiver ? receiver.name : "Unknown",
          };
        })
        .sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

      return json(userTrades);
    }

    // Accept Trade
    const acceptMatch = path.match(/^\/trades\/(\d+)\/accept$/);
    if (acceptMatch && method === "PUT") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const tradeId = parseInt(acceptMatch[1]);
      let trades = await getCollection(store, "trades");
      const idx = trades.findIndex((t) => t.trade_id === tradeId && t.receiver_id === authUser.userId && t.status === "pending");

      if (idx === -1) return json({ error: "Trade not found or unauthorized" }, 404);

      trades[idx].status = "accepted";
      await store.setJSON("trades", trades);

      return json({ message: "Trade accepted!" });
    }

    // Reject Trade
    const rejectMatch = path.match(/^\/trades\/(\d+)\/reject$/);
    if (rejectMatch && method === "PUT") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const tradeId = parseInt(rejectMatch[1]);
      let trades = await getCollection(store, "trades");
      const idx = trades.findIndex((t) => t.trade_id === tradeId && t.receiver_id === authUser.userId && t.status === "pending");

      if (idx === -1) return json({ error: "Trade not found or unauthorized" }, 404);

      trades[idx].status = "rejected";
      await store.setJSON("trades", trades);

      return json({ message: "Trade rejected." });
    }

    // Complete Trade
    const completeMatch = path.match(/^\/trades\/(\d+)\/complete$/);
    if (completeMatch && method === "PUT") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const tradeId = parseInt(completeMatch[1]);
      const { satisfaction, duration_days, skill_grade } = body;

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

      let trades = await getCollection(store, "trades");
      const idx = trades.findIndex((t) => t.trade_id === tradeId && t.status === "accepted");

      if (idx === -1) {
        return json({ error: "Trade cannot be completed. It might not be accepted yet or already completed." }, 400);
      }

      trades[idx].status = "completed";
      trades[idx].duration_days = duration_days || 1;
      trades[idx].satisfaction = satisfaction || "Average";

      let wallets = await getCollection(store, "wallets");
      const trade = trades[idx];
      wallets.forEach((w) => {
        if (w.user_id === trade.requester_id || w.user_id === trade.receiver_id) {
          w.total_coins += totalAwarded;
          w.earned_coins += totalAwarded;
        }
      });

      await store.setJSON("trades", trades);
      await store.setJSON("wallets", wallets);

      return json({ message: "Trade completed and coins awarded!", coinsAwared: totalAwarded });
    }

    // ==========================================
    // REVIEW APIs
    // ==========================================

    if (path === "/reviews" && method === "POST") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const { trade_id, rating, comment } = body;
      const trades = await getCollection(store, "trades");
      const trade = trades.find((t) => t.trade_id === parseInt(trade_id));

      if (!trade || trade.status !== "completed") {
        return json({ error: "Trade must be completed before leaving a review." }, 400);
      }

      let reviews = await getCollection(store, "reviews");
      let counters = await getCounters(store);

      counters.review_id++;
      reviews.push({
        review_id: counters.review_id,
        trade_id: parseInt(trade_id),
        reviewer_id: authUser.userId,
        rating,
        comment,
        created_at: new Date().toISOString(),
      });

      await store.setJSON("reviews", reviews);
      await store.setJSON("counters", counters);

      return json({ message: "Review added successfully!" }, 201);
    }

    // ==========================================
    // CHAT MESSENGER APIs
    // ==========================================

    if (path === "/messages" && method === "POST") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const { trade_id, message_text } = body;
      const trades = await getCollection(store, "trades");
      const trade = trades.find((t) => t.trade_id === parseInt(trade_id));

      if (!trade) return json({ error: "Trade not found." }, 404);
      if (trade.requester_id !== authUser.userId && trade.receiver_id !== authUser.userId) {
        return json({ error: "Unauthorized to chat in this trade." }, 403);
      }

      let messages = await getCollection(store, "messages");
      let counters = await getCounters(store);

      counters.message_id++;
      messages.push({
        message_id: counters.message_id,
        trade_id: parseInt(trade_id),
        sender_id: authUser.userId,
        message_text,
        created_at: new Date().toISOString(),
      });

      await store.setJSON("messages", messages);
      await store.setJSON("counters", counters);

      return json({ message: "Message sent!" }, 201);
    }

    const messagesMatch = path.match(/^\/messages\/(\d+)$/);
    if (messagesMatch && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const tradeId = parseInt(messagesMatch[1]);
      const trades = await getCollection(store, "trades");
      const trade = trades.find((t) => t.trade_id === tradeId);

      if (!trade) return json({ error: "Trade not found." }, 404);
      if (trade.requester_id !== authUser.userId && trade.receiver_id !== authUser.userId) {
        return json({ error: "Unauthorized." }, 403);
      }

      const messages = await getCollection(store, "messages");
      const users = await getCollection(store, "users");

      const tradeMessages = messages
        .filter((m) => m.trade_id === tradeId)
        .map((m) => {
          const sender = users.find((u) => u.user_id === m.sender_id);
          return { ...m, sender_name: sender ? sender.name : "Unknown" };
        })
        .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));

      return json(tradeMessages);
    }

    // ==========================================
    // WALLET APIs
    // ==========================================

    if (path === "/wallet" && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const wallets = await getCollection(store, "wallets");
      const wallet = wallets.find((w) => w.user_id === authUser.userId);

      if (!wallet) return json({ message: "Wallet not found" }, 404);

      return json(wallet);
    }

    // ==========================================
    // COURSE APIs
    // ==========================================

    if (path === "/courses" && method === "GET") {
      const courses = await seedCourses(store);
      return json(
        courses.map((c) => ({
          _id: c.course_id,
          course_id: c.course_id,
          course_name: c.course_name,
          description: c.description,
          coin_price: c.coin_price,
        }))
      );
    }

    const buyCourseMatch = path.match(/^\/courses\/(\d+)\/buy$/);
    if (buyCourseMatch && method === "POST") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const courseId = parseInt(buyCourseMatch[1]);
      const courses = await getCollection(store, "courses");
      const course = courses.find((c) => c.course_id === courseId);

      if (!course) return json({ error: "Course not found" }, 404);

      let wallets = await getCollection(store, "wallets");
      const walletIdx = wallets.findIndex((w) => w.user_id === authUser.userId);

      if (walletIdx === -1) return json({ error: "Wallet not found" }, 404);
      if (wallets[walletIdx].total_coins < course.coin_price) {
        return json({ error: "Insufficient virtual coins to buy this course." }, 400);
      }

      wallets[walletIdx].total_coins -= course.coin_price;
      wallets[walletIdx].used_coins += course.coin_price;

      await store.setJSON("wallets", wallets);

      return json({ message: `Successfully purchased ${course.course_name}!` });
    }

    // ==========================================
    // DISCOVERY APIs
    // ==========================================

    if (path === "/users/discover" && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied: No Token Provided!" }, 401);

      const users = await getCollection(store, "users");
      const skills = await getCollection(store, "skills");

      const result = users
        .filter((u) => u.user_id !== authUser.userId)
        .slice(0, 20)
        .map((u) => {
          const userSkills = skills
            .filter((s) => s.user_id === u.user_id && s.skill_type === "offered")
            .map((s) => s.skill_name);
          return {
            user_id: u.user_id,
            name: u.name,
            role: u.role,
            skills: userSkills.length > 0 ? userSkills.join(",") : null,
          };
        });

      return json(result);
    }

    // ==========================================
    // ADMIN APIs
    // ==========================================

    if (path === "/admin/users" && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied" }, 401);
      if (authUser.role !== "admin") return json({ error: "Admin access required." }, 403);

      const users = await getCollection(store, "users");
      return json(
        users.map((u) => ({
          _id: u.user_id,
          name: u.name,
          email: u.email,
          role: u.role,
          created_at: u.created_at,
        }))
      );
    }

    if (path === "/admin/courses" && method === "POST") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied" }, 401);
      if (authUser.role !== "admin") return json({ error: "Admin access required." }, 403);

      const { course_name, description, coin_price } = body;
      let courses = await getCollection(store, "courses");
      let counters = await getCounters(store);

      counters.course_id++;
      courses.push({
        course_id: counters.course_id,
        course_name,
        description,
        coin_price: parseInt(coin_price),
        created_at: new Date().toISOString(),
      });

      await store.setJSON("courses", courses);
      await store.setJSON("counters", counters);

      return json({ message: "Course created successfully!" }, 201);
    }

    const validateSkillMatch = path.match(/^\/admin\/skills\/(\d+)\/validate$/);
    if (validateSkillMatch && method === "PUT") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied" }, 401);
      if (authUser.role !== "admin") return json({ error: "Admin access required." }, 403);

      const skillId = parseInt(validateSkillMatch[1]);
      const { new_grade } = body;

      let skills = await getCollection(store, "skills");
      const idx = skills.findIndex((s) => s.skill_id === skillId);

      if (idx === -1) return json({ error: "Skill not found" }, 404);

      skills[idx].skill_grade = new_grade;
      await store.setJSON("skills", skills);

      return json({ message: "Skill validated and grade updated." });
    }

    if (path === "/admin/trades" && method === "GET") {
      const authUser = verifyToken(req);
      if (!authUser) return json({ message: "Access Denied" }, 401);
      if (authUser.role !== "admin") return json({ error: "Admin access required." }, 403);

      const trades = await getCollection(store, "trades");
      return json(trades.sort((a, b) => new Date(b.created_at) - new Date(a.created_at)));
    }

    return json({ error: "Route not found" }, 404);
  } catch (err) {
    console.error("API Error:", err);
    return json({ error: "Internal server error" }, 500);
  }
};

export const config = {
  path: "/api/*",
};
