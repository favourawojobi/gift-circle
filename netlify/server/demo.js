import { computeDerangement } from "./draw.js";
import { initializeGameForCircle } from "./game.js";
import { indexMemberToken, randomId, randomToken, saveCircle } from "./storage.js";

const SAMPLE_MEMBERS = [
  {
    name: "Amara",
    wishlist: ["Cedarwood scented candle", "Matcha whisk set", "Cozy wool socks"],
    funFact: "I once baked 400 cookies in one weekend.",
  },
  {
    name: "Tomás",
    wishlist: ["Pour-over coffee dripper", "Ethiopia coffee beans", "Insulated travel mug"],
    funFact: "I've run three half-marathons in the rain.",
  },
  {
    name: "Priya",
    wishlist: ["Hardcover mystery novel", "Brass bookmark", "Cardamom chai blend"],
    funFact: "I name every sourdough starter after a 90s pop star.",
  },
  {
    name: "Kofi",
    wishlist: ["Portable Bluetooth speaker", "Foldable chess set", "USB-C desk lamp"],
    funFact: "I built my first wooden bookshelf using only YouTube tutorials.",
  },
  {
    name: "You",
    wishlist: ["Handmade ceramic mug", "Cozy knit beanie", "Artisanal dark chocolate"],
    funFact: "I always unwrap gifts by peeling the tape carefully.",
  },
];

export async function createDemoCircle() {
  const circleId = randomId("demo");
  const members = SAMPLE_MEMBERS.map((m) => ({
    id: randomId("m"),
    name: m.name,
    wishlist: m.wishlist,
    funFact: m.funFact,
    token: randomToken("demo_mem"),
    joinedAt: new Date().toISOString(),
  }));

  const draw = computeDerangement(
    members.map((m) => m.id),
    []
  );

  const circle = {
    id: circleId,
    name: "Holiday Demo Circle",
    organiserName: "Amara",
    budgetHint: "₦10,000 / $25 guide",
    organiserToken: randomToken("demo_org"),
    joinCode: "DEMO",
    status: "drawn",
    createdAt: new Date().toISOString(),
    drawnAt: new Date().toISOString(),
    isDemo: true,
    members,
    exclusions: [],
    draw,
    game: null,
  };

  circle.game = initializeGameForCircle(circle);

  // Pre-fill realistic scores for the 4 sample NPCs so the leaderboard looks alive
  const npcPresets = [
    { unlockedClues: 2, firstTryCorrect: 2, correctGuess: true },  // 300 - 100 + 20 + 200 = 420
    { unlockedClues: 2, firstTryCorrect: 1, correctGuess: false }, // 300 - 100 + 10 + 0 = 210
    { unlockedClues: 3, firstTryCorrect: 2, correctGuess: true },  // 300 - 150 + 20 + 200 = 370
    { unlockedClues: 1, firstTryCorrect: 1, correctGuess: true },  // 300 - 50 + 10 + 200 = 460
  ];

  const youMember = members.find((m) => m.name === "You");
  const npcs = members.filter((m) => m.id !== youMember.id);

  npcs.forEach((npc, idx) => {
    const preset = npcPresets[idx % npcPresets.length];
    const st = circle.game[npc.id];
    const trueSantaId = Object.keys(draw).find((g) => draw[g] === npc.id);
    const wrongCandidate = members.find((m) => m.id !== npc.id && m.id !== trueSantaId);

    st.unlockedClues = preset.unlockedClues;
    st.firstTryCorrect = preset.firstTryCorrect;
    st.revealed = true;
    st.revealedAt = new Date().toISOString();
    st.santaGuessCorrect = preset.correctGuess;
    st.santaGuessMemberId = preset.correctGuess ? trueSantaId : wrongCandidate.id;
    st.guessedAt = new Date().toISOString();
  });

  await saveCircle(circle);
  await indexMemberToken(youMember.token, circle.id, youMember.id);

  return {
    circleId: circle.id,
    memberToken: youMember.token,
    memberPath: `/?token=${encodeURIComponent(youMember.token)}&demo=1`,
  };
}
