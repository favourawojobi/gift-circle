const appEl = document.getElementById("app");
const homeLink = document.getElementById("home-link");

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function judgesStripHtml() {
  return `
    <div class="judges-strip">
      <strong>For judges:</strong> Netlify Server runs the draw and keeps every match, clue,
      trivia answer and guess on the server — nothing secret ever reaches the browser until you've earned it.
    </div>
  `;
}

async function api(path, options = {}) {
  const res = await fetch(path, {
    headers: { "Content-Type": "application/json", ...(options.headers || {}) },
    ...options,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || `Request failed (${res.status})`);
  }
  return data;
}

function fullUrl(path) {
  return `${window.location.origin}${path}`;
}

async function copyText(text, btn) {
  try {
    await navigator.clipboard.writeText(text);
    const prev = btn.textContent;
    btn.textContent = "Copied!";
    setTimeout(() => {
      btn.textContent = prev;
    }, 1500);
  } catch {
    btn.textContent = "Copy manually";
  }
}

function setQuery(params) {
  const url = new URL(window.location.href);
  url.search = "";
  for (const [k, v] of Object.entries(params)) {
    if (v) url.searchParams.set(k, v);
  }
  window.history.pushState({}, "", url);
}

function renderLanding(notice = "") {
  appEl.innerHTML = `
    ${notice ? `<div class="alert alert--success">${escapeHtml(notice)}</div>` : ""}
    <section class="card hero">
      <svg class="hero-icon" viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <circle cx="32" cy="32" r="30" fill="#f7ecd5" stroke="#c99738" stroke-width="2" />
        <rect x="16" y="27" width="32" height="22" rx="4" fill="#173528" />
        <rect x="14" y="21" width="36" height="8" rx="3" fill="#a62639" />
        <rect x="29" y="21" width="6" height="28" fill="#c99738" />
        <path d="M32 21C26 21 22 17 24 13.5C25.8 10.5 30 12.5 32 21ZM32 21C38 21 42 17 40 13.5C38.2 10.5 34 12.5 32 21Z" fill="#c99738" />
      </svg>
      <span class="pill pill--red">Gifting + Holiday Game</span>
      <h1>Gift Circle: The Unwrap Game</h1>
      <p class="tagline">Secret Santa, turned into a game.</p>
      <p>
        Create a circle, collect wishlists and fun facts, and let our server seal every match
        behind a 3-clue holiday trivia hunt — then guess who your Santa was.
      </p>

      <h3 style="margin-top:1.1rem;margin-bottom:0.5rem;">How it works</h3>
      <div class="steps-grid" style="margin-top:0;">
        <div class="step-box">
          <span class="step-num">1</span>
          <strong>Create a circle</strong>
          <span>Invite friends with a link or code, collect wishlists &amp; set exclusions.</span>
        </div>
        <div class="step-box">
          <span class="step-num">2</span>
          <strong>Unlock clues</strong>
          <span>Answer holiday trivia to reveal clues, or reveal early for bonus points.</span>
        </div>
        <div class="step-box">
          <span class="step-num">3</span>
          <strong>Guess your Santa</strong>
          <span>Pick who drew you and climb the Super Sleuth leaderboard.</span>
        </div>
      </div>

      <div class="btn-row">
        <button class="btn btn--primary" id="demo-btn" type="button">
          Try the 2-minute demo
        </button>
        <button class="btn btn--secondary" id="create-nav-btn" type="button">
          Create your own circle
        </button>
      </div>
    </section>

    <section class="card card--tinted">
      <h3>Joining an existing circle?</h3>
      <p class="meta-text">Enter the short join code shared by your organiser.</p>
      <form id="code-form" class="inline-form">
        <input
          type="text"
          id="join-code-input"
          placeholder="e.g. GIFT-7X2M"
          autocomplete="off"
          required
        />
        <button class="btn btn--ghost" type="submit">Join</button>
      </form>
      <div id="code-error" class="alert alert--error hidden" style="margin-top:0.75rem;margin-bottom:0;"></div>
    </section>

    ${judgesStripHtml()}
  `;

  document.getElementById("demo-btn").addEventListener("click", async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true;
    btn.textContent = "Preparing demo circle...";
    try {
      const demo = await api("/api/demo/start", { method: "POST" });
      setQuery({ token: demo.memberToken, demo: "1" });
      renderMemberView(demo.memberToken, { demoIntro: true });
    } catch (err) {
      btn.disabled = false;
      btn.textContent = "Try the 2-minute demo";
      renderLanding(err.message);
    }
  });

  document.getElementById("create-nav-btn").addEventListener("click", () => {
    setQuery({ view: "create" });
    renderCreateCircle();
  });

  document.getElementById("code-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = document.getElementById("join-code-input").value.trim();
    const errEl = document.getElementById("code-error");
    errEl.classList.add("hidden");
    try {
      const info = await api(`/api/circles/lookup?code=${encodeURIComponent(code)}`);
      setQuery({ code: info.joinCode });
      renderJoinCircle(info.joinCode, info);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
    }
  });
}

function renderCreateCircle() {
  appEl.innerHTML = `
    <section class="card">
      <span class="pill pill--green">Act 1 · Organiser</span>
      <h2>Create your Gift Circle</h2>
      <p>Set up your group in 20 seconds. You'll get an invite link to share and an organiser link to manage exclusions and run the draw.</p>
      <div id="create-err" class="alert alert--error hidden"></div>
      <form id="create-form">
        <div class="field">
          <label for="circle-name">Circle name</label>
          <input type="text" id="circle-name" placeholder="e.g. Awojobi Family Secret Santa" maxlength="80" required />
        </div>
        <div class="field">
          <label for="organiser-name">Your name (organiser)</label>
          <input type="text" id="organiser-name" placeholder="e.g. Favour" maxlength="50" required />
        </div>
        <div class="field">
          <label for="budget-hint">Budget hint (optional)</label>
          <input type="text" id="budget-hint" placeholder="e.g. ₦10,000 / $25 guide" maxlength="60" />
        </div>
        <div class="btn-row btn-row--left">
          <button class="btn btn--primary" type="submit" id="create-submit">Create Circle</button>
          <button class="btn btn--ghost" type="button" id="back-home">Back</button>
        </div>
      </form>
    </section>
  `;

  document.getElementById("back-home").addEventListener("click", () => {
    setQuery({});
    renderLanding();
  });

  document.getElementById("create-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("create-submit");
    const errEl = document.getElementById("create-err");
    errEl.classList.add("hidden");
    btn.disabled = true;
    btn.textContent = "Creating...";

    try {
      const data = await api("/api/circles", {
        method: "POST",
        body: JSON.stringify({
          circleName: document.getElementById("circle-name").value,
          organiserName: document.getElementById("organiser-name").value,
          budgetHint: document.getElementById("budget-hint").value,
        }),
      });
      renderCreateSuccess(data);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
      btn.disabled = false;
      btn.textContent = "Create Circle";
    }
  });
}

function renderCreateSuccess(data) {
  const inviteUrl = fullUrl(data.invitePath);
  const organiserUrl = fullUrl(data.organiserPath);

  appEl.innerHTML = `
    <section class="card">
      <span class="pill pill--green">Circle Ready</span>
      <h2>${escapeHtml(data.name)} is live!</h2>
      <p>Share the invite link or join code with everyone joining the circle. Bookmark your organiser link so you can add exclusions and run the draw.</p>

      <label>Join code</label>
      <div class="code-box">
        <span class="code-value">${escapeHtml(data.joinCode)}</span>
        <button class="btn btn--ghost btn--sm" type="button" id="copy-code">Copy code</button>
      </div>

      <label>Shareable invite link</label>
      <div class="code-box">
        <span class="code-value" style="font-size:0.86rem;">${escapeHtml(inviteUrl)}</span>
        <button class="btn btn--ghost btn--sm" type="button" id="copy-invite">Copy link</button>
      </div>

      <label>Your private organiser link (save this!)</label>
      <div class="code-box">
        <span class="code-value" style="font-size:0.86rem;">${escapeHtml(organiserUrl)}</span>
        <button class="btn btn--ghost btn--sm" type="button" id="copy-org">Copy</button>
      </div>

      <div class="btn-row btn-row--left" style="margin-top:1.25rem;">
        <button class="btn btn--secondary" type="button" id="open-org">Open Organiser Lobby</button>
        <button class="btn btn--ghost" type="button" id="join-self">Join as a player too</button>
      </div>
    </section>
  `;

  document.getElementById("copy-code").addEventListener("click", (e) => copyText(data.joinCode, e.target));
  document.getElementById("copy-invite").addEventListener("click", (e) => copyText(inviteUrl, e.target));
  document.getElementById("copy-org").addEventListener("click", (e) => copyText(organiserUrl, e.target));
  document.getElementById("open-org").addEventListener("click", () => {
    setQuery({ org: data.organiserToken });
    renderOrganiserLobby(data.organiserToken);
  });
  document.getElementById("join-self").addEventListener("click", () => {
    setQuery({ code: data.joinCode });
    renderJoinCircle(data.joinCode);
  });
}

async function renderJoinCircle(code, preloadedInfo = null) {
  appEl.innerHTML = `<section class="card"><p>Looking up circle ${escapeHtml(code)}...</p></section>`;
  let info = preloadedInfo;
  try {
    if (!info) {
      info = await api(`/api/circles/lookup?code=${encodeURIComponent(code)}`);
    }
  } catch (err) {
    appEl.innerHTML = `
      <section class="card">
        <div class="alert alert--error">${escapeHtml(err.message)}</div>
        <button class="btn btn--ghost" type="button" id="go-home">Back to Home</button>
      </section>
    `;
    document.getElementById("go-home").addEventListener("click", () => {
      setQuery({});
      renderLanding();
    });
    return;
  }

  if (info.status !== "open") {
    appEl.innerHTML = `
      <section class="card">
        <span class="pill pill--red">Closed</span>
        <h2>${escapeHtml(info.name)}</h2>
        <p>This circle is already closed and the Secret Santa draw has been run.</p>
        <button class="btn btn--ghost" type="button" id="go-home">Back to Home</button>
      </section>
    `;
    document.getElementById("go-home").addEventListener("click", () => {
      setQuery({});
      renderLanding();
    });
    return;
  }

  appEl.innerHTML = `
    <section class="card">
      <span class="pill pill--green">Join Circle · ${escapeHtml(info.joinCode)}</span>
      <h2>${escapeHtml(info.name)}</h2>
      <p>
        Organised by <strong>${escapeHtml(info.organiserName)}</strong>
        ${info.budgetHint ? ` · Budget hint: <strong>${escapeHtml(info.budgetHint)}</strong>` : ""}
        · ${info.memberCount} joined so far
      </p>
      <div id="join-err" class="alert alert--error hidden"></div>
      <form id="join-form">
        <div class="field">
          <label for="member-name">Your name</label>
          <input type="text" id="member-name" placeholder="e.g. Amara" maxlength="50" required />
        </div>
        <div class="field">
          <label>Your wishlist (up to 3 gift ideas)</label>
          <div class="stack">
            <input type="text" id="wish-1" placeholder="Gift idea 1 (required)" maxlength="80" required />
            <input type="text" id="wish-2" placeholder="Gift idea 2 (optional)" maxlength="80" />
            <input type="text" id="wish-3" placeholder="Gift idea 3 (optional)" maxlength="80" />
          </div>
        </div>
        <div class="field">
          <label for="fun-fact">One fun fact about you</label>
          <input type="text" id="fun-fact" placeholder="e.g. I once baked 400 cookies in one weekend" maxlength="160" required />
          <span class="hint">This becomes a riddle clue for whoever draws you!</span>
        </div>
        <button class="btn btn--primary" type="submit" id="join-submit">Join Circle</button>
      </form>
    </section>
  `;

  document.getElementById("join-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = document.getElementById("join-submit");
    const errEl = document.getElementById("join-err");
    errEl.classList.add("hidden");
    btn.disabled = true;
    btn.textContent = "Joining...";

    try {
      const result = await api("/api/circles/join", {
        method: "POST",
        body: JSON.stringify({
          code: info.joinCode,
          name: document.getElementById("member-name").value,
          wishlist: [
            document.getElementById("wish-1").value,
            document.getElementById("wish-2").value,
            document.getElementById("wish-3").value,
          ],
          funFact: document.getElementById("fun-fact").value,
        }),
      });
      renderJoinSuccess(result);
    } catch (err) {
      errEl.textContent = err.message;
      errEl.classList.remove("hidden");
      btn.disabled = false;
      btn.textContent = "Join Circle";
    }
  });
}

function renderJoinSuccess(result) {
  const memberUrl = fullUrl(result.memberPath);
  appEl.innerHTML = `
    <section class="card">
      <span class="pill pill--green">You're in!</span>
      <h2>Welcome to ${escapeHtml(result.circleName)}, ${escapeHtml(result.name)}</h2>
      <p>Save your personal link below. It's your private key to check the lobby, unlock your clues, and guess your Santa later.</p>

      <label>Your personal link</label>
      <div class="code-box">
        <span class="code-value" style="font-size:0.86rem;">${escapeHtml(memberUrl)}</span>
        <button class="btn btn--ghost btn--sm" type="button" id="copy-member">Copy link</button>
      </div>

      <div class="btn-row btn-row--left" style="margin-top:1rem;">
        <button class="btn btn--primary" type="button" id="open-member">Open My Circle Lobby</button>
      </div>
    </section>
  `;

  document.getElementById("copy-member").addEventListener("click", (e) => copyText(memberUrl, e.target));
  document.getElementById("open-member").addEventListener("click", () => {
    setQuery({ token: result.memberToken });
    renderMemberView(result.memberToken);
  });
}

async function renderOrganiserLobby(token) {
  appEl.innerHTML = `<section class="card"><p>Loading organiser lobby...</p></section>`;
  let data;
  try {
    data = await api(`/api/organiser?token=${encodeURIComponent(token)}`);
  } catch (err) {
    appEl.innerHTML = `
      <section class="card">
        <div class="alert alert--error">${escapeHtml(err.message)}</div>
        <button class="btn btn--ghost" type="button" id="go-home">Back to Home</button>
      </section>
    `;
    document.getElementById("go-home").addEventListener("click", () => {
      setQuery({});
      renderLanding();
    });
    return;
  }

  const inviteUrl = fullUrl(data.invitePath);
  const memberById = new Map(data.members.map((m) => [m.id, m.name]));
  const isOpen = data.status === "open";

  appEl.innerHTML = `
    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        <span class="pill ${isOpen ? "pill--green" : "pill--red"}">
          Organiser Lobby · ${isOpen ? "Open for joining" : "Draw completed"}
        </span>
        <button class="btn btn--ghost btn--sm" type="button" id="org-refresh">Refresh</button>
      </div>
      <h2 style="margin-top:0.65rem;">${escapeHtml(data.name)}</h2>
      <p>
        Join code: <strong>${escapeHtml(data.joinCode)}</strong>
        ${data.budgetHint ? ` · Budget: <strong>${escapeHtml(data.budgetHint)}</strong>` : ""}
      </p>

      <div class="code-box">
        <span class="code-value" style="font-size:0.85rem;">${escapeHtml(inviteUrl)}</span>
        <button class="btn btn--ghost btn--sm" type="button" id="copy-invite">Copy invite</button>
      </div>
    </section>

    <section class="card">
      <h3>Members (${data.members.length})</h3>
      ${
        data.members.length === 0
          ? `<p class="meta-text">No one has joined yet. Share the invite link or join code above.</p>`
          : `<div class="stack">
              ${data.members
                .map(
                  (m) => `
                <div class="list-item">
                  <div>
                    <strong>${escapeHtml(m.name)}</strong>
                    <span class="meta-text">Wishlist: ${escapeHtml(m.wishlist.join(", "))}</span>
                  </div>
                </div>
              `
                )
                .join("")}
            </div>`
      }
    </section>

    <section class="card">
      <h3>Exclusions</h3>
      <p class="meta-text">Pairs who must not draw each other (e.g. partners). Nobody can ever draw themselves.</p>
      <div id="org-err" class="alert alert--error hidden"></div>

      ${
        isOpen && data.members.length >= 2
          ? `<form id="ex-form" class="inline-form" style="margin-bottom:0.85rem;flex-wrap:wrap;">
              <select id="ex-a" style="flex:1;min-width:130px;">
                ${data.members.map((m) => `<option value="${escapeHtml(m.id)}">${escapeHtml(m.name)}</option>`).join("")}
              </select>
              <select id="ex-b" style="flex:1;min-width:130px;">
                ${data.members.map((m, idx) => `<option value="${escapeHtml(m.id)}" ${idx === 1 ? "selected" : ""}>${escapeHtml(m.name)}</option>`).join("")}
              </select>
              <button class="btn btn--ghost btn--sm" type="submit">Add exclusion</button>
            </form>`
          : ""
      }

      ${
        data.exclusions.length === 0
          ? `<p class="meta-text">No exclusions added.</p>`
          : `<div class="stack">
              ${data.exclusions
                .map(
                  (ex) => `
                <div class="list-item" style="align-items:center;">
                  <span><strong>${escapeHtml(memberById.get(ex.a) || "?")}</strong> ↔ <strong>${escapeHtml(memberById.get(ex.b) || "?")}</strong></span>
                  ${
                    isOpen
                      ? `<button class="btn btn--ghost btn--sm remove-ex" data-id="${escapeHtml(ex.id)}" type="button">Remove</button>`
                      : ""
                  }
                </div>
              `
                )
                .join("")}
            </div>`
      }
    </section>

    <section class="card">
      ${
        isOpen
          ? `<h3>Ready to draw?</h3>
             <p>Closing the circle locks new joins and runs the Secret Santa draw on the server. Even you as organiser will not see who drew whom.</p>
             <button class="btn btn--primary" type="button" id="run-draw" ${data.members.length < 2 ? "disabled" : ""}>
               Close Circle &amp; Run the Draw
             </button>`
          : `<div class="seal-box">
               <h3>The Draw is Sealed</h3>
               <p>Matches are safely stored on Netlify Server. Everyone can now open their personal link to play the clue hunt!</p>
             </div>`
      }
    </section>
  `;

  document.getElementById("org-refresh").addEventListener("click", () => renderOrganiserLobby(token));
  document.getElementById("copy-invite").addEventListener("click", (e) => copyText(inviteUrl, e.target));

  const exForm = document.getElementById("ex-form");
  if (exForm) {
    exForm.addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = document.getElementById("org-err");
      errEl.classList.add("hidden");
      try {
        await api("/api/organiser/exclusions", {
          method: "POST",
          body: JSON.stringify({
            token,
            a: document.getElementById("ex-a").value,
            b: document.getElementById("ex-b").value,
          }),
        });
        renderOrganiserLobby(token);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });
  }

  document.querySelectorAll(".remove-ex").forEach((btn) => {
    btn.addEventListener("click", async () => {
      const errEl = document.getElementById("org-err");
      errEl.classList.add("hidden");
      try {
        await api("/api/organiser/exclusions", {
          method: "DELETE",
          body: JSON.stringify({ token, exclusionId: btn.dataset.id }),
        });
        renderOrganiserLobby(token);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
      }
    });
  });

  const drawBtn = document.getElementById("run-draw");
  if (drawBtn) {
    drawBtn.addEventListener("click", async () => {
      const errEl = document.getElementById("org-err");
      errEl.classList.add("hidden");
      drawBtn.disabled = true;
      drawBtn.textContent = "Running draw on server...";
      try {
        await api("/api/organiser/draw", {
          method: "POST",
          body: JSON.stringify({ token }),
        });
        renderOrganiserLobby(token);
      } catch (err) {
        errEl.textContent = err.message;
        errEl.classList.remove("hidden");
        drawBtn.disabled = false;
        drawBtn.textContent = "Close Circle & Run the Draw";
      }
    });
  }
}

function demoBarHtml(stepNum, stepTitle) {
  return `
    <div class="demo-bar">
      <span class="demo-step-label">Step ${stepNum} of 5 — ${escapeHtml(stepTitle)}</span>
      <button class="btn btn--ghost btn--sm" type="button" id="restart-demo-btn">Restart demo</button>
    </div>
  `;
}

function wireDemoRestart(isDemo) {
  if (!isDemo) return;
  const btn = document.getElementById("restart-demo-btn");
  if (!btn) return;
  btn.addEventListener("click", async () => {
    btn.disabled = true;
    btn.textContent = "Restarting...";
    try {
      const demo = await api("/api/demo/reset", { method: "POST" });
      setQuery({ token: demo.memberToken, demo: "1" });
      renderMemberView(demo.memberToken, { demoIntro: true });
    } catch {
      btn.disabled = false;
      btn.textContent = "Restart demo";
    }
  });
}

async function renderMemberView(token, feedback = null) {
  appEl.innerHTML = `<section class="card"><p>Loading your circle...</p></section>`;
  let data;
  try {
    data = await api(`/api/member?token=${encodeURIComponent(token)}`);
  } catch (err) {
    appEl.innerHTML = `
      <section class="card">
        <div class="alert alert--error">${escapeHtml(err.message)}</div>
        <button class="btn btn--ghost" type="button" id="go-home">Back to Home</button>
      </section>
    `;
    document.getElementById("go-home").addEventListener("click", () => {
      setQuery({});
      renderLanding();
    });
    return;
  }

  if (data.status !== "drawn" || !data.game) {
    appEl.innerHTML = `
      <section class="card">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
          <span class="pill pill--green">Playing as ${escapeHtml(data.member.name)}</span>
          <button class="btn btn--ghost btn--sm" type="button" id="mem-refresh">Refresh</button>
        </div>
        <h2 style="margin-top:0.65rem;">${escapeHtml(data.circleName)}</h2>
        ${data.budgetHint ? `<p>Budget hint: <strong>${escapeHtml(data.budgetHint)}</strong></p>` : ""}
        <div class="alert alert--success" style="margin-top:1rem;margin-bottom:0;">
          Waiting for the organiser to close the circle and run the draw.
        </div>
      </section>

      <section class="card">
        <h3>Circle Members (${data.members.length})</h3>
        <div class="stack">
          ${data.members
            .map(
              (m) => `
            <div class="list-item">
              <strong>${escapeHtml(m.name)}${m.id === data.member.id ? " (You)" : ""}</strong>
            </div>
          `
            )
            .join("")}
        </div>
      </section>
    `;
    document.getElementById("mem-refresh").addEventListener("click", () => renderMemberView(token));
    return;
  }

  const game = data.game;
  const isDemo = Boolean(data.isDemo);

  // Demo Step 1: Meet the circle (when starting fresh with 0 clues and demoIntro not skipped)
  const params = new URLSearchParams(window.location.search);
  const showDemoIntro =
    isDemo &&
    !game.revealed &&
    game.unlockedClues === 0 &&
    !feedback?.skipDemoIntro &&
    (feedback?.demoIntro || params.get("demo") === "1");

  if (showDemoIntro) {
    appEl.innerHTML = `
      ${demoBarHtml(1, "Meet the circle")}
      <section class="card">
        <span class="pill pill--green">Demo Circle · 5 Players</span>
        <h2 style="margin-top:0.55rem;">${escapeHtml(data.circleName)}</h2>
        <p>
          You're playing as <strong>You</strong>. Here is everyone in the circle and their wishlists.
          The server has already run the Secret Santa draw and sealed your match!
        </p>
        ${data.budgetHint ? `<p class="meta-text">Budget guide: <strong>${escapeHtml(data.budgetHint)}</strong></p>` : ""}

        <div class="stack" style="margin:1rem 0 1.25rem;">
          ${data.members
            .map(
              (m) => `
            <div class="list-item">
              <div>
                <strong>${escapeHtml(m.name)}${m.id === data.member.id && m.name !== "You" ? " (You)" : ""}</strong>
                <span class="meta-text">Wishlist: ${escapeHtml((m.wishlist || []).join(", "))}</span>
              </div>
            </div>
          `
            )
            .join("")}
        </div>

        <button class="btn btn--primary" type="button" id="start-clue-hunt">
          Start Clue Hunt →
        </button>
      </section>
      ${judgesStripHtml()}
    `;

    wireDemoRestart(true);
    document.getElementById("start-clue-hunt").addEventListener("click", () => {
      setQuery({ token });
      renderMemberView(token, { skipDemoIntro: true });
    });
    return;
  }

  if (game.revealed && game.revealedMatch) {
    if (game.santaGuessMemberId && !feedback?.stayOnMatch) {
      await renderLeaderboardView(token, data, feedback);
      return;
    }

    if (feedback?.showGuess) {
      renderGuessSantaView(token, data);
      return;
    }

    const match = game.revealedMatch;
    appEl.innerHTML = `
      ${isDemo ? demoBarHtml(3, "Unwrap your match") : ""}
      <div class="score-bar">
        <div>
          <div style="font-size:0.8rem;opacity:0.85;text-transform:uppercase;letter-spacing:0.05em;">Your Score</div>
          <div class="score-num">${game.score} pts</div>
        </div>
        <div style="text-align:right;font-size:0.85rem;opacity:0.9;">
          <div>Clues unlocked: ${game.unlockedClues}/3</div>
          <div>First-try trivia: +${game.firstTryCorrect * 10} pts</div>
        </div>
      </div>

      <section class="card">
        <div class="reveal-hero">
          <svg width="56" height="56" viewBox="0 0 64 64" fill="none" aria-hidden="true">
            <rect x="14" y="28" width="36" height="24" rx="4" fill="#fbf7f0" />
            <rect x="29" y="28" width="6" height="24" fill="#a62639" />
            <rect x="10" y="16" width="36" height="8" rx="3" transform="rotate(-10 10 16)" fill="#c99738" />
          </svg>
          <div style="font-size:0.85rem;text-transform:uppercase;letter-spacing:0.08em;opacity:0.9;">
            You are Secret Santa for
          </div>
          <div class="reveal-name">${escapeHtml(match.name)}</div>
          ${data.budgetHint ? `<p style="color:#e6dfd1;margin-bottom:1rem;">Budget guide: <strong>${escapeHtml(data.budgetHint)}</strong></p>` : ""}

          <div class="stack" style="max-width:440px;margin:0 auto;">
            ${match.wishlist
              .map(
                (item, i) => `
              <div class="wishlist-pill">
                <strong>Wish ${i + 1}:</strong> ${escapeHtml(item)}
              </div>
            `
              )
              .join("")}
          </div>
          <p style="color:#e6dfd1;font-size:0.88rem;margin-top:1rem;margin-bottom:0;">
            Fun fact: "${escapeHtml(match.funFact)}"
          </p>
        </div>

        <div class="btn-row btn-row--left" style="margin-top:1.15rem;">
          ${
            game.santaGuessMemberId
              ? `<button class="btn btn--secondary" type="button" id="to-board">Back to Leaderboard</button>`
              : `<button class="btn btn--primary" type="button" id="to-guess">Next: Guess Your Santa (+200 pts) →</button>`
          }
        </div>
      </section>
      ${isDemo ? judgesStripHtml() : ""}
    `;

    wireDemoRestart(isDemo);
    const toGuess = document.getElementById("to-guess");
    if (toGuess) {
      toGuess.addEventListener("click", () => renderGuessSantaView(token, data));
    }
    const toBoard = document.getElementById("to-board");
    if (toBoard) {
      toBoard.addEventListener("click", () => renderLeaderboardView(token, data));
    }
    return;
  }

  const nextQuestion = game.trivia.find((q) => !q.solved);

  appEl.innerHTML = `
    ${isDemo ? demoBarHtml(2, "Unlock your clues") : ""}
    <div class="score-bar">
      <div>
        <div style="font-size:0.8rem;opacity:0.85;text-transform:uppercase;letter-spacing:0.05em;">Running Score</div>
        <div class="score-num">${game.score} pts</div>
      </div>
      <div style="text-align:right;font-size:0.83rem;opacity:0.9;">
        <div>Start 300 · Clue -50 · First-try +10</div>
        <div>Clues unlocked: <strong>${game.unlockedClues}/3</strong></div>
      </div>
    </div>

    ${
      feedback?.text && feedback.ok
        ? `<div class="alert alert--success">${escapeHtml(feedback.text)}</div>`
        : ""
    }

    <section class="card">
      <div class="seal-box" style="margin-bottom:1rem;">
        <svg width="46" height="46" viewBox="0 0 24 24" fill="none" aria-hidden="true" style="margin-bottom:0.35rem;">
          <rect x="4" y="10" width="16" height="11" rx="2" fill="#fbf7f0" />
          <rect x="3" y="7" width="18" height="4" rx="1.5" fill="#a62639" />
          <rect x="10.5" y="7" width="3" height="14" fill="#c99738" />
        </svg>
        <h2 style="color:#fbf7f0;margin-bottom:0.25rem;">Your Match is Sealed</h2>
        <p style="margin-bottom:0;">
          Answer holiday trivia to unlock clues (-50 pts each), or reveal early after 1+ clue to keep more points!
        </p>
      </div>

      <h3>Clues (${game.unlockedClues}/3)</h3>
      <div class="stack" style="margin-bottom:1rem;">
        ${[0, 1, 2]
          .map((idx) => {
            const clue = game.earnedClues[idx];
            if (clue) {
              return `
                <div class="clue-slot clue-slot--unlocked">
                  <span class="pill" style="margin-bottom:0.35rem;">${escapeHtml(clue.title)}</span>
                  <p style="margin:0;color:var(--ink);font-weight:600;">${escapeHtml(clue.text)}</p>
                </div>
              `;
            }
            return `
              <div class="clue-slot clue-slot--locked">
                <strong>Clue ${idx + 1} · Locked</strong>
                <span class="meta-text">Answer a holiday trivia question below to unlock (-50 pts).</span>
              </div>
            `;
          })
          .join("")}
      </div>

      <div class="btn-row btn-row--left">
        <button class="btn btn--primary" type="button" id="reveal-btn" ${game.canReveal ? "" : "disabled"}>
          ${game.canReveal ? "Reveal My Match Now" : "Unlock at least 1 clue to reveal"}
        </button>
      </div>
    </section>

    ${
      nextQuestion
        ? `<section class="card">
             <span class="pill pill--red">Holiday Trivia · Question ${nextQuestion.slot + 1} of 3</span>
             <h3 style="margin-top:0.6rem;">${escapeHtml(nextQuestion.prompt)}</h3>
             <p class="meta-text">First-try correct earns +10 pts. Wrong answers just let you try again!</p>
             ${
               feedback?.text && !feedback.ok
                 ? `<div class="alert alert--error" style="margin-bottom:0.75rem;">${escapeHtml(feedback.text)}</div>`
                 : ""
             }
             <div class="trivia-options">
               ${nextQuestion.options
                 .map(
                   (opt, idx) => `
                 <button class="trivia-option" type="button" data-slot="${nextQuestion.slot}" data-opt="${idx}">
                   ${escapeHtml(opt)}
                 </button>
               `
                 )
                 .join("")}
             </div>
           </section>`
        : ""
    }
    ${isDemo ? judgesStripHtml() : ""}
  `;

  wireDemoRestart(isDemo);
  document.querySelectorAll(".trivia-option").forEach((btn) => {
    btn.addEventListener("click", async () => {
      document.querySelectorAll(".trivia-option").forEach((b) => (b.disabled = true));
      try {
        const res = await api("/api/member/trivia", {
          method: "POST",
          body: JSON.stringify({
            token,
            slot: Number(btn.dataset.slot),
            optionIndex: Number(btn.dataset.opt),
          }),
        });
        renderMemberView(token, { ok: res.correct, text: res.message });
      } catch (err) {
        renderMemberView(token, { ok: false, text: err.message });
      }
    });
  });

  const revealBtn = document.getElementById("reveal-btn");
  if (revealBtn && game.canReveal) {
    revealBtn.addEventListener("click", async () => {
      revealBtn.disabled = true;
      revealBtn.textContent = "Unwrapping...";
      try {
        await api("/api/member/reveal", {
          method: "POST",
          body: JSON.stringify({ token }),
        });
        renderMemberView(token);
      } catch (err) {
        renderMemberView(token, { ok: false, text: err.message });
      }
    });
  }
}

function renderGuessSantaView(token, data, errMsg = "") {
  const isDemo = Boolean(data.isDemo);
  const suspects = data.members.filter((m) => m.id !== data.member.id);
  appEl.innerHTML = `
    ${isDemo ? demoBarHtml(4, "Guess Your Santa") : ""}
    <div class="score-bar">
      <div>
        <div style="font-size:0.8rem;opacity:0.85;text-transform:uppercase;letter-spacing:0.05em;">Current Score</div>
        <div class="score-num">${data.game.score} pts</div>
      </div>
      <div style="text-align:right;font-size:0.85rem;opacity:0.9;">
        <div>Correct Santa guess: <strong>+200 pts</strong></div>
      </div>
    </div>

    ${errMsg ? `<div class="alert alert--error">${escapeHtml(errMsg)}</div>` : ""}

    <section class="card">
      <span class="pill pill--red">Act 3 · Guess Your Santa</span>
      <h2 style="margin-top:0.55rem;">${
        data.member.name === "You"
          ? "Who drew YOU?"
          : `Who drew YOU, ${escapeHtml(data.member.name)}?`
      }</h2>
      <p>Pick the circle member you think is your Secret Santa. You get one guess — the server checks it against the true draw!</p>

      <div class="trivia-options">
        ${suspects
          .map(
            (m) => `
          <button class="trivia-option suspect-btn" type="button" data-id="${escapeHtml(m.id)}">
            ${escapeHtml(m.name)}
          </button>
        `
          )
          .join("")}
      </div>

      <div class="btn-row btn-row--left" style="margin-top:1rem;">
        <button class="btn btn--ghost btn--sm" type="button" id="back-to-match">← Back to my match</button>
      </div>
    </section>
    ${isDemo ? judgesStripHtml() : ""}
  `;

  wireDemoRestart(isDemo);
  document.getElementById("back-to-match").addEventListener("click", () => {
    renderMemberView(token, { stayOnMatch: true });
  });

  document.querySelectorAll(".suspect-btn").forEach((btn) => {
    btn.addEventListener("click", async () => {
      document.querySelectorAll(".suspect-btn").forEach((b) => (b.disabled = true));
      try {
        const res = await api("/api/member/guess", {
          method: "POST",
          body: JSON.stringify({ token, suspectMemberId: btn.dataset.id }),
        });
        renderMemberView(token, { ok: res.correct, text: res.message });
      } catch (err) {
        renderGuessSantaView(token, data, err.message);
      }
    });
  });
}

async function renderLeaderboardView(token, data, feedback = null) {
  let board;
  try {
    const res = await api(`/api/member/leaderboard?token=${encodeURIComponent(token)}`);
    board = res.leaderboard;
  } catch (err) {
    appEl.innerHTML = `<section class="card"><div class="alert alert--error">${escapeHtml(err.message)}</div></section>`;
    return;
  }

  const game = data.game;
  const isDemo = Boolean(data.isDemo);
  const guessText = game.santaGuessCorrect
    ? `You guessed right! ${game.trueSantaName ? `${game.trueSantaName} was your Secret Santa` : ""} (+200 pts).`
    : `Not quite — your Secret Santa was ${game.trueSantaName || "another member"} (+0 pts).`;

  appEl.innerHTML = `
    ${isDemo ? demoBarHtml(5, "Super Sleuth Leaderboard") : ""}
    <div class="score-bar">
      <div>
        <div style="font-size:0.8rem;opacity:0.85;text-transform:uppercase;letter-spacing:0.05em;">Final Score</div>
        <div class="score-num">${game.score} pts</div>
      </div>
      <div style="text-align:right;font-size:0.85rem;opacity:0.9;">
        <div>Clues used: ${game.unlockedClues}/3</div>
        <div>Santa guess: ${game.santaGuessCorrect ? "+200 pts" : "+0 pts"}</div>
      </div>
    </div>

    <div class="alert ${game.santaGuessCorrect ? "alert--success" : "alert--error"}">
      ${escapeHtml(feedback?.text || guessText)}
    </div>

    <section class="card">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;flex-wrap:wrap;">
        <span class="pill">Act 3 · Leaderboard</span>
        <button class="btn btn--ghost btn--sm" type="button" id="lb-refresh">Refresh scores</button>
      </div>
      <h2 style="margin-top:0.55rem;">${escapeHtml(data.circleName)}</h2>
      <p class="meta-text">Super Sleuth is crowned for guessing their Santa correctly using the fewest clues.</p>

      <div class="stack">
        ${board
          .map(
            (row, idx) => `
          <div class="leader-row ${row.isSuperSleuth ? "leader-row--sleuth" : row.isYou ? "leader-row--you" : ""}">
            <div>
              <strong>
                #${idx + 1} ${escapeHtml(row.name)}${row.isYou && row.name !== "You" ? " (You)" : ""}
                ${
                  row.isSuperSleuth
                    ? `<span class="sleuth-badge" style="margin-left:0.35rem;">
                         <svg width="13" height="13" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                           <path d="M3 18h18v2H3v-2zm0-2l2-9 4.5 4L12 5l2.5 6L19 7l2 9H3z"/>
                         </svg>
                         Super Sleuth
                       </span>`
                    : ""
                }
              </strong>
              <span class="meta-text">
                Clues: ${row.unlockedClues}/3 ·
                ${row.guessed ? (row.santaGuessCorrect ? "Guessed Santa ✓" : "Missed Santa") : "Still playing"}
              </span>
            </div>
            <div style="font-weight:800;font-size:1.05rem;">${row.score} pts</div>
          </div>
        `
          )
          .join("")}
      </div>

      <p style="margin-top:1rem;margin-bottom:0.85rem;">
        Happy gifting! Check your match's wishlist anytime using the button below.
      </p>
      <div class="btn-row btn-row--left">
        <button class="btn btn--secondary" type="button" id="view-wishlist">View My Gift Match &amp; Wishlist</button>
      </div>
    </section>
    ${isDemo ? judgesStripHtml() : ""}
  `;

  wireDemoRestart(isDemo);
  document.getElementById("lb-refresh").addEventListener("click", () => renderMemberView(token));
  document.getElementById("view-wishlist").addEventListener("click", () => {
    renderMemberView(token, { stayOnMatch: true });
  });
}

function route() {
  const params = new URLSearchParams(window.location.search);
  const org = params.get("org");
  const token = params.get("token");
  const code = params.get("code");
  const view = params.get("view");

  if (org) {
    renderOrganiserLobby(org);
  } else if (token) {
    renderMemberView(token);
  } else if (code) {
    renderJoinCircle(code);
  } else if (view === "create") {
    renderCreateCircle();
  } else {
    renderLanding();
  }
}

homeLink.addEventListener("click", (e) => {
  e.preventDefault();
  setQuery({});
  renderLanding();
});

window.addEventListener("popstate", route);
route();
