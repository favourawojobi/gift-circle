import crypto from "node:crypto";

/**
 * Holiday trivia bank (12 questions).
 * Correct answer index (`answerIndex`) NEVER leaves the server.
 */
const TRIVIA_BANK = [
  {
    id: "q1",
    prompt: "Which holiday plant is traditionally hung in doorways for a festive kiss?",
    options: ["Holly", "Mistletoe", "Poinsettia", "Rosemary"],
    answerIndex: 1,
  },
  {
    id: "q2",
    prompt: "In 'The Twelve Days of Christmas', how many total gifts are given across all 12 days?",
    options: ["78", "144", "364", "120"],
    answerIndex: 2,
  },
  {
    id: "q3",
    prompt: "Which country is credited with starting the tradition of putting up a Christmas tree?",
    options: ["Germany", "Norway", "Austria", "England"],
    answerIndex: 0,
  },
  {
    id: "q4",
    prompt: "What spice gives traditional gingerbread cookies their signature warm kick?",
    options: ["Cardamom", "Ginger", "Saffron", "Turmeric"],
    answerIndex: 1,
  },
  {
    id: "q5",
    prompt: "Which reindeer's name starts with the letter 'C' and shares a name with a Roman god of love?",
    options: ["Comet", "Cupid", "Cracker", "Dasher"],
    answerIndex: 1,
  },
  {
    id: "q6",
    prompt: "In West African holiday gatherings, which chilled hibiscus drink is a festive favourite?",
    options: ["Zobo / Sobolo", "Horchata", "Mulled Cider", "Eggnog"],
    answerIndex: 0,
  },
  {
    id: "q7",
    prompt: "What colour were Santa's suits often depicted as before red became universal?",
    options: ["Green", "Purple", "Yellow", "Orange"],
    answerIndex: 0,
  },
  {
    id: "q8",
    prompt: "Which holiday ballet features the Sugar Plum Fairy?",
    options: ["Swan Lake", "The Nutcracker", "Sleeping Beauty", "Coppélia"],
    answerIndex: 1,
  },
  {
    id: "q9",
    prompt: "What do people traditionally leave out for Santa's reindeer on Christmas Eve?",
    options: ["Carrots", "Apples", "Pumpkin pie", "Pretzels"],
    answerIndex: 0,
  },
  {
    id: "q10",
    prompt: "Which winter holiday is known as the Festival of Lights?",
    options: ["Kwanzaa", "Hanukkah", "Boxing Day", "Epiphany"],
    answerIndex: 1,
  },
  {
    id: "q11",
    prompt: "How many points does a classic natural snowflake usually have?",
    options: ["4", "5", "6", "8"],
    answerIndex: 2,
  },
  {
    id: "q12",
    prompt: "In 'A Christmas Carol', what is the first name of Scrooge?",
    options: ["Ebenezer", "Barnaby", "Frederick", "Arthur"],
    answerIndex: 0,
  },
];

function shuffle(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function teaseWishlistItem(item) {
  const words = String(item || "").trim().split(/\s+/).filter(Boolean);
  if (words.length <= 1) {
    const word = words[0] || "surprise";
    const first = word[0] || "?";
    return `a ${word.length}-letter treat starting with "${first.toUpperCase()}"`;
  }
  const lastWord = words[words.length - 1];
  const hint = words
    .slice(0, -1)
    .map((w) => (w.length > 3 ? `${w[0]}${"•".repeat(Math.min(w.length - 1, 4))}` : w))
    .join(" ");
  return `something like "${hint} ${lastWord}"`;
}

function inferGiftVibe(wishlist) {
  const text = wishlist.join(" ").toLowerCase();
  if (/(candle|mug|sock|blanket|tea|coffee|pajama|slipper)/.test(text)) {
    return "cozy home & comfort";
  }
  if (/(book|journal|pen|vinyl|record|game|puzzle|chess)/.test(text)) {
    return "creative & thoughtful picks";
  }
  if (/(headphone|speaker|tech|charger|lamp|watch|gadget)/.test(text)) {
    return "tech & everyday gear";
  }
  if (/(chocolate|cookie|snack|wine|bake|spice|food)/.test(text)) {
    return "tasty treats & kitchen delights";
  }
  return "personal & practical favourites";
}

export function buildCluesForMatch(matchMember, budgetHint) {
  const wishlist = matchMember.wishlist || [];
  const firstItem = wishlist[0] || "a thoughtful surprise";
  const teased = teaseWishlistItem(firstItem);
  const vibe = inferGiftVibe(wishlist);

  return [
    {
      index: 0,
      title: "Clue 1 · Wishlist Tease",
      text: `Your match is quietly hoping for ${teased} (one of ${wishlist.length} ${
        wishlist.length === 1 ? "wish" : "wishes"
      } on their list).`,
    },
    {
      index: 1,
      title: "Clue 2 · Fun Fact Riddle",
      text: `Riddle from the sleigh: Who in this circle matches this secret? "${matchMember.funFact}"`,
    },
    {
      index: 2,
      title: "Clue 3 · Category & Budget Hint",
      text: budgetHint
        ? `Gift vibe: ${vibe} — keep the circle's ${budgetHint} guide in mind.`
        : `Gift vibe: ${vibe} (${wishlist.length} ${
            wishlist.length === 1 ? "item" : "items"
          } waiting on their list).`,
    },
  ];
}

export function computeScore(playerState) {
  const base = 300;
  const clueCost = (playerState.unlockedClues || 0) * 50;
  const triviaBonus = (playerState.firstTryCorrect || 0) * 10;
  let guessBonus = 0;
  if (playerState.santaGuessCorrect === true) {
    guessBonus = 200;
  }
  return Math.max(0, base - clueCost + triviaBonus + guessBonus);
}

export function initializeGameForCircle(circle) {
  const memberById = new Map(circle.members.map((m) => [m.id, m]));
  const game = {};

  for (const member of circle.members) {
    const matchId = circle.draw[member.id];
    const matchMember = memberById.get(matchId);
    const pickedQuestions = shuffle(TRIVIA_BANK).slice(0, 3);

    game[member.id] = {
      clues: buildCluesForMatch(matchMember, circle.budgetHint),
      questionIds: pickedQuestions.map((q) => q.id),
      unlockedClues: 0,
      questionSolved: [false, false, false],
      questionAttempts: [0, 0, 0],
      firstTryCorrect: 0,
      revealed: false,
      revealedAt: null,
      santaGuessMemberId: null,
      santaGuessCorrect: null,
      guessedAt: null,
    };
  }

  return game;
}

export function getQuestionById(id) {
  return TRIVIA_BANK.find((q) => q.id === id) || null;
}

export function sanitizePlayerGameView(circle, memberId) {
  const state = circle.game?.[memberId];
  if (!state) return null;

  const unlockedClues = state.unlockedClues || 0;
  const earnedClues = state.clues.slice(0, unlockedClues);

  const trivia = state.questionIds.map((qId, idx) => {
    const q = getQuestionById(qId);
    return {
      slot: idx,
      prompt: q ? q.prompt : "",
      options: q ? q.options : [],
      solved: Boolean(state.questionSolved[idx]),
      attempts: state.questionAttempts[idx] || 0,
    };
  });

  let revealedMatch = null;
  if (state.revealed) {
    const matchId = circle.draw[memberId];
    const matchMember = circle.members.find((m) => m.id === matchId);
    if (matchMember) {
      revealedMatch = {
        id: matchMember.id,
        name: matchMember.name,
        wishlist: matchMember.wishlist,
        funFact: matchMember.funFact,
      };
    }
  }

  let trueSantaName = null;
  if (state.santaGuessMemberId) {
    const trueSantaId = Object.keys(circle.draw || {}).find(
      (giverId) => circle.draw[giverId] === memberId
    );
    const santaMember = circle.members.find((m) => m.id === trueSantaId);
    trueSantaName = santaMember ? santaMember.name : null;
  }

  return {
    unlockedClues,
    totalClues: 3,
    earnedClues,
    trivia,
    firstTryCorrect: state.firstTryCorrect || 0,
    revealed: Boolean(state.revealed),
    revealedMatch,
    canReveal: unlockedClues >= 1 && !state.revealed,
    score: computeScore(state),
    santaGuessMemberId: state.santaGuessMemberId || null,
    santaGuessCorrect: state.santaGuessCorrect,
    trueSantaName,
  };
}

export function buildLeaderboard(circle, viewerMemberId) {
  const rows = circle.members.map((m) => {
    const st = circle.game?.[m.id] || {};
    const guessed = Boolean(st.santaGuessMemberId);
    return {
      id: m.id,
      name: m.name,
      score: computeScore(st),
      unlockedClues: st.unlockedClues || 0,
      revealed: Boolean(st.revealed),
      guessed,
      santaGuessCorrect: st.santaGuessCorrect === true,
      isYou: m.id === viewerMemberId,
      isSuperSleuth: false,
    };
  });

  const correctGuessers = rows.filter((r) => r.santaGuessCorrect);
  if (correctGuessers.length > 0) {
    const minClues = Math.min(...correctGuessers.map((r) => r.unlockedClues));
    const sleuthCandidates = correctGuessers.filter((r) => r.unlockedClues === minClues);
    const maxScore = Math.max(...sleuthCandidates.map((r) => r.score));
    for (const r of rows) {
      if (r.santaGuessCorrect && r.unlockedClues === minClues && r.score === maxScore) {
        r.isSuperSleuth = true;
      }
    }
  }

  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.unlockedClues !== b.unlockedClues) return a.unlockedClues - b.unlockedClues;
    return a.name.localeCompare(b.name);
  });

  return rows;
}
