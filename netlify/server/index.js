import { getStore } from "@netlify/blobs";
import { createDemoCircle } from "./demo.js";
import { computeDerangement } from "./draw.js";
import {
  buildLeaderboard,
  getQuestionById,
  initializeGameForCircle,
  sanitizePlayerGameView,
} from "./game.js";
import {
  generateJoinCode,
  getCircleByCode,
  getCircleByOrganiserToken,
  getMemberContextByToken,
  indexJoinCode,
  indexMemberToken,
  indexOrganiserToken,
  normalizeJoinCode,
  randomId,
  randomToken,
  saveCircle,
} from "./storage.js";

const startedAt = new Date().toISOString();

function json(data, status = 200) {
  return Response.json(data, { status });
}

function badRequest(message) {
  return json({ error: message }, 400);
}

async function readJson(req) {
  try {
    return await req.json();
  } catch {
    return null;
  }
}

function cleanText(value, maxLen) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, maxLen);
}

function sanitizeOrganiserView(circle) {
  return {
    circleId: circle.id,
    name: circle.name,
    budgetHint: circle.budgetHint,
    organiserName: circle.organiserName,
    joinCode: circle.joinCode,
    invitePath: `/?code=${encodeURIComponent(circle.joinCode)}`,
    status: circle.status,
    createdAt: circle.createdAt,
    drawnAt: circle.drawnAt,
    members: circle.members.map((m) => ({
      id: m.id,
      name: m.name,
      wishlist: m.wishlist,
      funFact: m.funFact,
      joinedAt: m.joinedAt,
    })),
    exclusions: circle.exclusions,
  };
}

export default async (req, context) => {
  const url = new URL(req.url);
  const { pathname } = url;

  if (pathname === "/api/health" && req.method === "GET") {
    return json({
      ok: true,
      service: "gift-circle-server",
      startedAt,
      now: new Date().toISOString(),
    });
  }

  if (pathname === "/api/storage-test" && (req.method === "GET" || req.method === "POST")) {
    try {
      const testStore = getStore("gift-circle-health");
      const key = "phase0-probe";
      const payload = {
        message: "Netlify Blobs persistence check",
        writtenAt: new Date().toISOString(),
        nonce: Math.random().toString(36).slice(2, 10),
      };
      await testStore.setJSON(key, payload);
      const readBack = await testStore.get(key, { type: "json" });
      const matched = Boolean(
        readBack &&
          readBack.nonce === payload.nonce &&
          readBack.writtenAt === payload.writtenAt
      );
      return json({
        ok: matched,
        storage: "netlify-blobs",
        wrote: payload,
        read: readBack,
      });
    } catch (error) {
      return json(
        { ok: false, storage: "netlify-blobs", error: error?.message || String(error) },
        500
      );
    }
  }

  // Phase 1: Create circle
  if (pathname === "/api/circles" && req.method === "POST") {
    const body = await readJson(req);
    if (!body) return badRequest("Invalid JSON body.");

    const circleName = cleanText(body.circleName, 80);
    const organiserName = cleanText(body.organiserName, 50);
    const budgetHint = cleanText(body.budgetHint, 60);

    if (!circleName) return badRequest("Please enter a circle name.");
    if (!organiserName) return badRequest("Please enter your name.");

    let joinCode = generateJoinCode();
    for (let i = 0; i < 5; i++) {
      const existing = await getCircleByCode(joinCode);
      if (!existing) break;
      joinCode = generateJoinCode();
    }

    const circleId = randomId("c");
    const organiserToken = randomToken("org");

    const circle = {
      id: circleId,
      name: circleName,
      organiserName,
      budgetHint,
      organiserToken,
      joinCode,
      status: "open",
      createdAt: new Date().toISOString(),
      drawnAt: null,
      isDemo: false,
      members: [],
      exclusions: [],
      draw: null,
      game: null,
    };

    await saveCircle(circle);
    await Promise.all([
      indexJoinCode(joinCode, circleId),
      indexOrganiserToken(organiserToken, circleId),
    ]);

    return json(
      {
        circleId,
        name: circle.name,
        organiserName: circle.organiserName,
        budgetHint: circle.budgetHint,
        joinCode,
        organiserToken,
        invitePath: `/?code=${encodeURIComponent(joinCode)}`,
        organiserPath: `/?org=${encodeURIComponent(organiserToken)}`,
      },
      201
    );
  }

  // Phase 1: Lookup circle by join code (public summary only)
  if (pathname === "/api/circles/lookup" && req.method === "GET") {
    const code = normalizeJoinCode(url.searchParams.get("code"));
    if (!code) return badRequest("Join code is required.");

    const circle = await getCircleByCode(code);
    if (!circle) return json({ error: "No circle found for that join code." }, 404);

    return json({
      circleId: circle.id,
      name: circle.name,
      budgetHint: circle.budgetHint,
      organiserName: circle.organiserName,
      joinCode: circle.joinCode,
      status: circle.status,
      memberCount: circle.members.length,
      members: circle.members.map((m) => ({ id: m.id, name: m.name })),
    });
  }

  // Phase 1: Join circle
  if (pathname === "/api/circles/join" && req.method === "POST") {
    const body = await readJson(req);
    if (!body) return badRequest("Invalid JSON body.");

    const code = normalizeJoinCode(body.code);
    const name = cleanText(body.name, 50);
    const funFact = cleanText(body.funFact, 160);
    const rawWishlist = Array.isArray(body.wishlist) ? body.wishlist : [];
    const wishlist = rawWishlist
      .map((item) => cleanText(item, 80))
      .filter(Boolean)
      .slice(0, 3);

    if (!code) return badRequest("Join code is required.");
    if (!name) return badRequest("Please enter your name.");
    if (wishlist.length === 0) return badRequest("Please add at least 1 gift idea.");
    if (!funFact) return badRequest("Please share 1 fun fact about yourself.");

    const circle = await getCircleByCode(code);
    if (!circle) return json({ error: "No circle found for that join code." }, 404);
    if (circle.status !== "open") {
      return badRequest("This circle is already closed and the draw has run.");
    }

    const duplicate = circle.members.some(
      (m) => m.name.toLowerCase() === name.toLowerCase()
    );
    if (duplicate) {
      return badRequest("Someone with that name is already in this circle. Try adding an initial.");
    }

    const memberId = randomId("m");
    const memberToken = randomToken("mem");
    const member = {
      id: memberId,
      name,
      wishlist,
      funFact,
      token: memberToken,
      joinedAt: new Date().toISOString(),
    };

    circle.members.push(member);
    await saveCircle(circle);
    await indexMemberToken(memberToken, circle.id, memberId);

    return json(
      {
        memberId,
        memberToken,
        memberPath: `/?token=${encodeURIComponent(memberToken)}`,
        circleId: circle.id,
        circleName: circle.name,
        name: member.name,
      },
      201
    );
  }

  // Phase 1: Organiser view
  if (pathname === "/api/organiser" && req.method === "GET") {
    const token = url.searchParams.get("token");
    if (!token) return badRequest("Organiser token is required.");

    const circle = await getCircleByOrganiserToken(token);
    if (!circle) return json({ error: "Invalid organiser link." }, 404);

    return json(sanitizeOrganiserView(circle));
  }

  // Phase 1: Organiser exclusions (POST add, DELETE remove)
  if (pathname === "/api/organiser/exclusions" && req.method === "POST") {
    const body = await readJson(req);
    if (!body) return badRequest("Invalid JSON body.");

    const circle = await getCircleByOrganiserToken(body.token);
    if (!circle) return json({ error: "Invalid organiser token." }, 404);
    if (circle.status !== "open") {
      return badRequest("Cannot change exclusions after the draw has run.");
    }

    const a = String(body.a || "");
    const b = String(body.b || "");
    if (!a || !b || a === b) {
      return badRequest("Choose two different members for an exclusion.");
    }

    const memberIds = new Set(circle.members.map((m) => m.id));
    if (!memberIds.has(a) || !memberIds.has(b)) {
      return badRequest("Selected members were not found in this circle.");
    }

    const exists = circle.exclusions.some(
      (ex) => (ex.a === a && ex.b === b) || (ex.a === b && ex.b === a)
    );
    if (exists) {
      return badRequest("That exclusion pair is already added.");
    }

    circle.exclusions.push({ id: randomId("ex"), a, b });
    await saveCircle(circle);
    return json(sanitizeOrganiserView(circle));
  }

  if (pathname === "/api/organiser/exclusions" && req.method === "DELETE") {
    const body = await readJson(req);
    if (!body) return badRequest("Invalid JSON body.");

    const circle = await getCircleByOrganiserToken(body.token);
    if (!circle) return json({ error: "Invalid organiser token." }, 404);
    if (circle.status !== "open") {
      return badRequest("Cannot change exclusions after the draw has run.");
    }

    circle.exclusions = circle.exclusions.filter((ex) => ex.id !== body.exclusionId);
    await saveCircle(circle);
    return json(sanitizeOrganiserView(circle));
  }

  // Phase 1: Organiser close circle & run server-side draw
  if (pathname === "/api/organiser/draw" && req.method === "POST") {
    const body = await readJson(req);
    if (!body) return badRequest("Invalid JSON body.");

    const circle = await getCircleByOrganiserToken(body.token);
    if (!circle) return json({ error: "Invalid organiser token." }, 404);
    if (circle.status === "drawn") {
      return badRequest("The draw has already been completed for this circle.");
    }
    if (circle.members.length < 2) {
      return badRequest("Need at least 2 members in the circle before running the draw.");
    }

    const draw = computeDerangement(
      circle.members.map((m) => m.id),
      circle.exclusions
    );
    if (!draw) {
      return badRequest("these exclusions make a draw impossible — remove one and try again");
    }

    circle.draw = draw;
    circle.status = "drawn";
    circle.drawnAt = new Date().toISOString();
    circle.game = initializeGameForCircle(circle);
    await saveCircle(circle);

    return json({
      ok: true,
      status: circle.status,
      drawnAt: circle.drawnAt,
      memberCount: circle.members.length,
    });
  }

  // Phase 1: Member view (strictly scoped to this member's own state)
  if (pathname === "/api/member" && req.method === "GET") {
    const token = url.searchParams.get("token");
    if (!token) return badRequest("Member token is required.");

    const ctx = await getMemberContextByToken(token);
    if (!ctx) return json({ error: "Invalid personal member link." }, 404);

    const { circle, member } = ctx;
    return json({
      circleId: circle.id,
      circleName: circle.name,
      budgetHint: circle.budgetHint,
      status: circle.status,
      isDemo: Boolean(circle.isDemo),
      member: {
        id: member.id,
        name: member.name,
        wishlist: member.wishlist,
        funFact: member.funFact,
      },
      members: circle.members.map((m) => ({
        id: m.id,
        name: m.name,
        ...(circle.isDemo ? { wishlist: m.wishlist } : {}),
      })),
      matchSealed: circle.status === "drawn",
      game: circle.status === "drawn" ? sanitizePlayerGameView(circle, member.id) : null,
    });
  }

  // Phase 4: Start or restart isolated Demo Mode
  if ((pathname === "/api/demo/start" || pathname === "/api/demo/reset") && req.method === "POST") {
    const demo = await createDemoCircle();
    return json(demo, 201);
  }

  // Phase 2: Answer a trivia question to unlock the next clue
  if (pathname === "/api/member/trivia" && req.method === "POST") {
    const body = await readJson(req);
    if (!body) return badRequest("Invalid JSON body.");

    const ctx = await getMemberContextByToken(body.token);
    if (!ctx) return json({ error: "Invalid personal member link." }, 404);

    const { circle, member } = ctx;
    if (circle.status !== "drawn" || !circle.game?.[member.id]) {
      return badRequest("The draw has not been run yet.");
    }

    const state = circle.game[member.id];
    if (state.revealed) {
      return badRequest("You have already revealed your match.");
    }

    const slot = Number(body.slot);
    const optionIndex = Number(body.optionIndex);
    if (!Number.isInteger(slot) || slot < 0 || slot > 2) {
      return badRequest("Invalid trivia question slot.");
    }
    if (state.questionSolved[slot]) {
      return badRequest("That trivia question is already solved.");
    }

    const q = getQuestionById(state.questionIds[slot]);
    if (!q || !Number.isInteger(optionIndex) || optionIndex < 0 || optionIndex >= q.options.length) {
      return badRequest("Invalid answer choice.");
    }

    if (optionIndex === q.answerIndex) {
      const firstTry = (state.questionAttempts[slot] || 0) === 0;
      if (firstTry) {
        state.firstTryCorrect = (state.firstTryCorrect || 0) + 1;
      }
      state.questionSolved[slot] = true;
      state.unlockedClues = Math.min(3, (state.unlockedClues || 0) + 1);
      await saveCircle(circle);

      return json({
        correct: true,
        firstTry,
        message: firstTry
          ? "Spot on! First-try bonus (+10) & clue unlocked!"
          : "Correct! Clue unlocked.",
        game: sanitizePlayerGameView(circle, member.id),
      });
    }

    state.questionAttempts[slot] = (state.questionAttempts[slot] || 0) + 1;
    await saveCircle(circle);

    return json({
      correct: false,
      message: "Not quite — give it another try!",
      game: sanitizePlayerGameView(circle, member.id),
    });
  }

  // Phase 2: Reveal match (requires at least 1 unlocked clue)
  if (pathname === "/api/member/reveal" && req.method === "POST") {
    const body = await readJson(req);
    if (!body) return badRequest("Invalid JSON body.");

    const ctx = await getMemberContextByToken(body.token);
    if (!ctx) return json({ error: "Invalid personal member link." }, 404);

    const { circle, member } = ctx;
    if (circle.status !== "drawn" || !circle.game?.[member.id]) {
      return badRequest("The draw has not been run yet.");
    }

    const state = circle.game[member.id];
    if ((state.unlockedClues || 0) < 1) {
      return badRequest("Unlock at least 1 clue before revealing your match.");
    }

    if (!state.revealed) {
      state.revealed = true;
      state.revealedAt = new Date().toISOString();
      await saveCircle(circle);
    }

    return json({
      ok: true,
      game: sanitizePlayerGameView(circle, member.id),
    });
  }

  // Phase 3: Guess Your Santa
  if (pathname === "/api/member/guess" && req.method === "POST") {
    const body = await readJson(req);
    if (!body) return badRequest("Invalid JSON body.");

    const ctx = await getMemberContextByToken(body.token);
    if (!ctx) return json({ error: "Invalid personal member link." }, 404);

    const { circle, member } = ctx;
    if (circle.status !== "drawn" || !circle.game?.[member.id]) {
      return badRequest("The draw has not been run yet.");
    }

    const state = circle.game[member.id];
    if (!state.revealed) {
      return badRequest("Reveal your match before guessing your Santa.");
    }
    if (state.santaGuessMemberId) {
      return badRequest("You have already submitted your Guess Your Santa pick.");
    }

    const suspectId = String(body.suspectMemberId || "");
    if (!suspectId || suspectId === member.id) {
      return badRequest("Pick another member from your circle.");
    }
    const suspect = circle.members.find((m) => m.id === suspectId);
    if (!suspect) {
      return badRequest("Selected member was not found in this circle.");
    }

    const trueSantaId = Object.keys(circle.draw || {}).find(
      (giverId) => circle.draw[giverId] === member.id
    );
    const correct = suspectId === trueSantaId;

    state.santaGuessMemberId = suspectId;
    state.santaGuessCorrect = correct;
    state.guessedAt = new Date().toISOString();
    await saveCircle(circle);

    return json({
      ok: true,
      correct,
      message: correct
        ? "Brilliant sleuthing! You guessed your Santa (+200 pts)!"
        : "Good try! Your Santa was someone else (+0 pts).",
      game: sanitizePlayerGameView(circle, member.id),
      leaderboard: buildLeaderboard(circle, member.id),
    });
  }

  // Phase 3: Circle Leaderboard (only after member has revealed & guessed, or in demo)
  if (pathname === "/api/member/leaderboard" && req.method === "GET") {
    const token = url.searchParams.get("token");
    if (!token) return badRequest("Member token is required.");

    const ctx = await getMemberContextByToken(token);
    if (!ctx) return json({ error: "Invalid personal member link." }, 404);

    const { circle, member } = ctx;
    if (circle.status !== "drawn" || !circle.game?.[member.id]) {
      return badRequest("The draw has not been run yet.");
    }

    return json({
      circleName: circle.name,
      leaderboard: buildLeaderboard(circle, member.id),
    });
  }

  return new Response("Not found", { status: 404 });
};
