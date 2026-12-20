const $ = (id) => document.getElementById(id);
const API = "/api";
const state = {
  room: null, players: [], playerId: null, playerToken: null, hostToken: null,
  isHost: false, selectedGame: "word", poller: null, game: null, round: 1,
  sound: false, lastRoomUpdated: null, timer: null, autoAdvanceTimer: null, autoAdvanceStartedAt: null, timeLeft: 5, rushAnswers: [], returnedToLobby: false, lastStartedAt: null
};
const games = {
  word: { title: "Crack the Word", kicker: "MINI GAME 01", instruction: "A clue, a mystery word, and your brilliant brain." },
  emoji: { title: "Decode the Emoji", kicker: "MINI GAME 02", instruction: "Can you translate the emoji language?" },
  mystery: { title: "What's That?!", kicker: "MINI GAME 03", instruction: "A mystery is hiding in plain sight." },
  rush: { title: "5-Second Rush", kicker: "MINI GAME 04", instruction: "Your brain has five seconds. Go!" }
};
const questions = {
  word: [
    ["A yellow fruit monkeys love", "BANANA", "It's long, sweet, and comes in a peel."],
    ["You wear these on your feet", "SHOES", "They come in pairs."],
    ["A place where you borrow books", "LIBRARY", "Shhh..."],
    ["A cold sweet treat on a stick", "ICEPOP", "It melts in the sun."],
    ["The bright star at the center of our solar system", "SUN", "Look up during the day."],
    ["The animal that says moo", "COW", "You might find it on a farm."],
    ["You open it to enter a room", "DOOR", "It has a handle and hinges."],
    ["A round fruit that keeps the doctor away", "APPLE", "It can be red or green."],
    ["The opposite of night", "DAY", "The sun is usually out."]
  ],
  emoji: [
    ["🦁👑", "THE LION KING", "A royal animated adventure."],
    ["🍕🎉", "PIZZA PARTY", "A cheesy celebration."],
    ["🐠🔎", "FINDING NEMO", "A little fish goes missing."],
    ["🌧️🎀", "RAINBOW", "Think about what appears after rain."],
    ["🕷️🧑", "SPIDERMAN", "A friendly neighborhood hero."],
    ["🧊👸", "FROZEN", "A chilly animated adventure."],
    ["🐼🥋", "KUNG FU PANDA", "A clumsy hero who loves noodles."],
    ["🦖🏝️", "JURASSIC PARK", "A dinosaur adventure."],
    ["🐀👨‍🍳", "RATATOUILLE", "A tiny chef with a huge dream."]
  ],
  mystery: [
    ["🕶️", "SUNGLASSES", "You wear them when it's bright."],
    ["🍍", "PINEAPPLE", "A tropical fruit with a spiky crown."],
    ["🎸", "GUITAR", "A musical instrument with strings."],
    ["🧲", "MAGNET", "It attracts certain metals."],
    ["🧁", "CUPCAKE", "A tiny cake, usually with frosting."],
    ["🛼", "ROLLER SKATES", "Wheels for your feet."],
    ["🧸", "TEDDY BEAR", "A cuddly stuffed friend."],
    ["🪁", "KITE", "It dances in the wind on a string."],
    ["🍿", "POPCORN", "A crunchy movie-night snack."]
  ],
  rush: [
    ["Name 3 fruits", "Say three fruits before the timer ends."],
    ["Name 3 kitchen items", "Think about things in a kitchen."],
    ["Name 3 animals", "Three animals. No overthinking!"],
    ["Name 3 red things", "Look around your imagination."],
    ["Name 3 things that fly", "They don't all need wings."]
  ]
};
const avatarSet = ["😎","🤩","🥳","😜","🦊","🐸","🧋","🍒","🦄","🐙"];
function show(screenId) {
  document.querySelectorAll(".screen").forEach(s => s.classList.toggle("active", s.id === screenId));
  window.scrollTo({ top: 0, behavior: "smooth" });
}
function playSfx(kind = "tap") {
  if (!state.sound) return;
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = kind === "win" ? [523,659,784,1046] : kind === "wrong" ? [180,140] : kind === "start" ? [440,660,880] : [620];
    notes.forEach((frequency,index) => {
      const oscillator = ctx.createOscillator();
      const gain = ctx.createGain();
      oscillator.type = kind === "wrong" ? "triangle" : "sine";
      oscillator.frequency.value = frequency;
      gain.gain.setValueAtTime(.0001,ctx.currentTime + index*.09);
      gain.gain.exponentialRampToValueAtTime(.075,ctx.currentTime + index*.09 + .015);
      gain.gain.exponentialRampToValueAtTime(.0001,ctx.currentTime + index*.09 + .13);
      oscillator.connect(gain); gain.connect(ctx.destination);
      oscillator.start(ctx.currentTime + index*.09); oscillator.stop(ctx.currentTime + index*.09 + .14);
    });
    setTimeout(()=>ctx.close(),700);
  } catch {}
}
function toast(message) {
  const el = $("toast"); el.textContent = message; el.classList.add("show");
  setTimeout(() => el.classList.remove("show"), 2300);
}
async function api(path, options = {}) {
  const response = await fetch(`${API}${path}`, {
    method: options.method || "GET",
    headers: { "Content-Type": "application/json" },
    body: options.body ? JSON.stringify(options.body) : undefined
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Request failed (${response.status})`);
  return data;
}
function persist() {
  const data = { room: state.room?.code, playerId: state.playerId, playerToken: state.playerToken, hostToken: state.hostToken, isHost: state.isHost };
  sessionStorage.setItem("jcp-session", JSON.stringify(data));
}
function restore() {
  try {
    const data = JSON.parse(sessionStorage.getItem("jcp-session") || "null");
    if (data?.room && data?.playerId && data?.playerToken) {
      state.room = { code: data.room }; state.playerId = data.playerId; state.playerToken = data.playerToken;
      state.hostToken = data.hostToken; state.isHost = !!data.isHost;
      return true;
    }
  } catch {}
  return false;
}
function stopPolling() { if (state.poller) clearInterval(state.poller); state.poller = null; }
function startPolling() {
  stopPolling(); refreshRoom();
  state.poller = setInterval(refreshRoom, 1500);
}
async function refreshRoom() {
  if (!state.room?.code) return;
  try {
    let snap;
    if (state.isHost) {
      snap = await api(`/rooms/${state.room.code}`);
    } else {
      snap = await api(`/rooms/${state.room.code}/heartbeat`, { method:"POST", body:{ player_id:state.playerId, player_token:state.playerToken } });
    }
    applySnapshot(snap);
  } catch (e) { console.warn(e); }
}
function applySnapshot(snap) {
  if (!snap?.room) return;
  state.room = snap.room; state.players = snap.players || [];
  renderPlayers();
  if (state.room.status === "lobby") {
    state.returnedToLobby = false;
    if (!$("lobbyScreen").classList.contains("active")) openLobby({ room: state.room, players: state.players });
  } else if (state.room.status === "playing" && (!state.returnedToLobby || state.room.game_state?.started_at !== state.lastStartedAt)) {
    if (!$("gameScreen").classList.contains("active") || state.room.game_state?.started_at !== state.lastStartedAt) loadGameFromRoom();
    else if (state.game && state.room.game_state?.winner && !state.game.winner) {
      playSfx("win");
      state.game.winner = state.room.game_state.winner;
      renderWinnerState();
    }
  } else if (state.room.status === "results" && !$("resultsScreen").classList.contains("active")) {
    state.returnedToLobby = false;
    renderResults(); show("resultsScreen"); launchConfetti();
  }
}
function renderPlayers() {
  $("playerCount").textContent = `${state.players.length} PLAYER${state.players.length === 1 ? "" : "S"}`;
  $("playerList").innerHTML = state.players.map((p,i) => `<div class="player-chip ${p.is_host ? "host" : ""}"><i>${avatarSet[i % avatarSet.length]}</i>${escapeHtml(p.name)}</div>`).join("");
}
function escapeHtml(value) { return String(value).replace(/[&<>"']/g, c => ({ "&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;" }[c])); }
function makeJoinUrl() { return `${location.origin}/?room=${encodeURIComponent(state.room.code)}`; }
function renderQR() {
  const target = $("qrCode"); const url = makeJoinUrl();
  target.innerHTML = `<img alt="QR code to join room ${state.room.code}" width="80" height="80" src="https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(url)}">`;
}
async function createRoom() {
  const name = prompt("What's your name, host?", "Host") || "Host";
  try {
    const data = await api("/rooms/create", { method:"POST", body:{ name } });
    setSession(data, true); openLobby(data);
  } catch (e) { toast(e.message); }
}
function setSession(data, isHost) {
  state.room = data.room; state.players = data.players || []; state.playerId = data.player_id;
  state.playerToken = data.player_token; state.hostToken = data.host_token || null; state.isHost = isHost; persist();
}
function openLobby(data) {
  state.room = data.room; state.players = data.players || [];
  $("roomCodeDisplay").textContent = state.room.code; renderPlayers(); renderQR();
  $("hostControls").classList.toggle("hidden", !state.isHost);
  $("guestWaiting").classList.toggle("hidden", state.isHost);
  show("lobbyScreen"); startPolling();
}
async function joinRoom(name, code) {
  try {
    const data = await api("/rooms/join", { method:"POST", body:{ name, code } });
    setSession(data, false); openLobby(data);
  } catch (e) { $("joinError").textContent = e.message; }
}
function selectedGame() {
  document.querySelectorAll(".game-select").forEach(b => b.classList.toggle("selected", b.dataset.game === state.selectedGame));
  const startButton = $("startGameBtn");
  if (startButton) startButton.innerHTML = `Start ${games[state.selectedGame].title} <span>↗</span>`;
}
function newQuestion(gameId, used = []) {
  const list = questions[gameId];
  const available = list.filter(item => !used.includes(item[0]));
  const pool = available.length ? available : list;
  const item = pool[Math.floor(Math.random() * pool.length)];
  return gameId === "rush" ? { prompt:item[0], hint:item[1] } : { clue:item[0], answer:item[1], hint:item[2] };
}
async function hostCommand(command, extra = {}) {
  const snap = await api(`/rooms/${state.room.code}/host`, { method:"POST", body:{ host_token:state.hostToken, command, ...extra } });
  applySnapshot(snap); return snap;
}
async function startGame() {
  if (!state.isHost) return;
  state.round = 1;
  await startRound(1);
}
async function startRound(round) {
  if (!state.isHost) return;
  const used = round === 1 ? [] : (state.room.game_state?.used_questions || []);
  const q = newQuestion(state.selectedGame, used);
  const questionKey = q.prompt || q.clue;
  try {
    await hostCommand("start", { game_id:state.selectedGame, game_state:{ question:q, round, used_questions:[...used, questionKey], started_at:Date.now(), winner:null } });
    loadGameFromRoom();
  } catch (e) { toast(e.message); }
}
async function nextRound() {
  if (!state.isHost || !state.game?.winner) return;
  if (state.game.round >= 3) {
    try { state.round = 1; await hostCommand("select"); openLobby({ room:state.room, players:state.players }); }
    catch (e) { toast(e.message); }
    return;
  }
  await startRound(state.game.round + 1);
}
function loadGameFromRoom() {
  stopGameTimer();
  if (state.autoAdvanceTimer) clearTimeout(state.autoAdvanceTimer);
  state.autoAdvanceTimer = null;
  state.autoAdvanceStartedAt = null;
  const id = state.room.game_id || "word"; const g = games[id]; const gs = state.room.game_state || {};
  state.lastStartedAt = gs.started_at || null;
  state.game = { id, question:gs.question || newQuestion(id), round:gs.round || state.round, guessed:[], hintShown:false, solved:!!gs.winner, winner:gs.winner || null };
  $("gameRoomCode").textContent = state.room.code; $("roundLabel").textContent = `ROUND ${String(state.game.round).padStart(2,"0")}`;
  $("gameKicker").textContent = g.kicker; $("gameTitle").innerHTML = g.title.replace("Word","<em>Word</em>").replace("Emoji","<em>Emoji</em>").replace("That?!","<em>That?!</em>").replace("Rush","<em>Rush</em>");
  $("gameInstruction").textContent = g.instruction;
  state.returnedToLobby = false;
  show("gameScreen"); renderGame(); renderGameNavigation();
  if (state.game.winner) renderWinnerState();
}
function renderGame() {
  const { id, question } = state.game;
  const content = $("gameContent"), actions = $("gameActions");
  content.className = `game-content game-content-${id}`;
  $("gameActions").innerHTML = "";
  if (id === "word") {
    const answer = question.answer;
    const slots = [...answer].map(ch => `<div class="word-slot">${ch === " " ? " " : (state.game.guessed.includes(ch) || state.game.solved ? ch : "")}</div>`).join("");
    content.innerHTML = `<div class="clue-label">YOUR CLUE</div><div class="clue-text">${escapeHtml(question.clue)}</div><div class="word-slots">${slots}</div><div class="keyboard">${"ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("").map(ch => `<button class="key" data-letter="${ch}" ${state.game.guessed.includes(ch) || state.game.solved ? "disabled":""}>${ch}</button>`).join("")}</div><div class="word-answer-row"><input class="answer-input" id="answerInput" placeholder="Or type the whole answer..." autocomplete="off"><button class="btn btn-primary" id="answerBtn">Submit ↗</button></div><div class="feedback" id="gameFeedback">${state.game.solved ? "Nailed it! 🎉" : `${state.game.guessed.length} letters tried`}</div>`;
    content.querySelectorAll("[data-letter]").forEach(b => b.addEventListener("click", () => guessLetter(b.dataset.letter)));
    $("answerBtn").onclick = checkTextAnswer;
    $("answerInput").addEventListener("keydown", e => { if (e.key === "Enter") checkTextAnswer(); });
    actions.innerHTML = `<button class="btn btn-ghost" id="hintBtn">💡 Reveal a hint</button>`;
    $("hintBtn").onclick = () => revealHint(question.hint);
  } else if (id === "emoji") {
    content.innerHTML = `<div class="clue-label">WHAT DO THESE EMOJIS MEAN?</div><div class="emoji-puzzle">${question.clue}</div><input class="answer-input" id="answerInput" placeholder="Type your answer..." autocomplete="off"><div class="feedback" id="gameFeedback"></div>`;
    actions.innerHTML = `<button class="btn btn-primary" id="answerBtn">Lock it in ↗</button><button class="btn btn-ghost" id="hintBtn">💡 Hint</button>`;
    $("answerBtn").onclick = () => checkTextAnswer(); $("hintBtn").onclick = () => revealHint(question.hint);
    $("answerInput").addEventListener("keydown", e => { if (e.key === "Enter") checkTextAnswer(); });
  } else if (id === "mystery") {
    content.innerHTML = `<div class="clue-label">CAN YOU IDENTIFY THIS?</div><div class="mystery-visual">${question.clue}</div><div class="clue-text">What are we looking at?</div><input class="answer-input" id="answerInput" placeholder="Your answer..." autocomplete="off"><div class="feedback" id="gameFeedback"></div>`;
    actions.innerHTML = `<button class="btn btn-primary" id="answerBtn">Submit answer ↗</button><button class="btn btn-ghost" id="hintBtn">💡 Reveal a clue</button>`;
    $("answerBtn").onclick = () => checkTextAnswer(); $("hintBtn").onclick = () => revealHint(question.hint);
    $("answerInput").addEventListener("keydown", e => { if (e.key === "Enter") checkTextAnswer(); });
  } else {
    content.innerHTML = `<div class="clue-label">YOU HAVE FIVE SECONDS</div><div class="rush-timer" id="rushTimer">5.0</div><div class="rush-prompt">${escapeHtml(question.prompt)}</div><p class="muted">${escapeHtml(question.hint)}</p><input class="answer-input rush-input" id="rushInput" placeholder="Type your answers, separated by commas..." autocomplete="off"><div class="feedback" id="gameFeedback"></div>`;
    actions.innerHTML = `<button class="btn btn-primary" id="rushStartBtn">Start countdown ⚡</button><button class="btn btn-ghost" id="rushSubmitBtn" disabled>Submit</button>`;
    $("rushStartBtn").onclick = startRush; $("rushSubmitBtn").onclick = finishRush;
  }
}
function revealHint(hint) {
  if (!state.game || state.game.hintShown) return;
  state.game.hintShown = true;
  let box = $("gameHint");
  if (!box) {
    box = document.createElement("div");
    box.id = "gameHint";
    box.className = "hint-box";
    $("gameContent").appendChild(box);
  }
  box.textContent = `💡 ${hint}`;
  toast("A little clue is on the way!");
}
function guessLetter(letter) {
  if (state.game.guessed.includes(letter) || state.game.solved) return;
  state.game.guessed.push(letter);
  playSfx("tap");
  if ([...state.game.question.answer].every(ch => ch === " " || state.game.guessed.includes(ch))) submitWin(state.game.question.answer);
  else renderGame();
}
async function checkTextAnswer() {
  const value = $("answerInput")?.value.trim().toLowerCase() || "";
  const answer = state.game.question.answer.toLowerCase();
  if (!value) return;
  if (value.replace(/[^a-z0-9]/g,"") === answer.replace(/[^a-z0-9]/g,"")) await submitWin(value);
  else { playSfx("wrong"); const fb = $("gameFeedback"); fb.textContent = "Not quite — give it another shot!"; fb.className = "feedback bad"; }
}
async function submitWin(answer) {
  if (!state.game || state.game.solved || state.game.submitting) return;
  state.game.submitting = true;
  const feedback = $("gameFeedback");
  if (feedback) { feedback.textContent = "Submitting your answer…"; feedback.className = "feedback"; }
  document.querySelectorAll("#gameActions button, #gameContent #answerBtn, #gameContent .key").forEach(el => { el.disabled = true; });
  try {
    const result = await api(`/rooms/${state.room.code}/score`, {
      method:"POST",
      body:{ player_id:state.playerId, player_token:state.playerToken, points:100, answer:state.game.id === "rush" ? (answer || state.game.validAnswers || []) : String(answer ?? "") }
    });
    if (result.room) applySnapshot(result);
    const snap = result.room ? result : await api(`/rooms/${state.room.code}`);
    if (snap.room?.game_state?.winner) {
      state.game.winner = snap.room.game_state.winner;
      state.game.solved = true;
      renderWinnerState();
      toast(state.game.winner.player_id === state.playerId ? "You got it first! +100 points 🎉" : "Another player got there first.");
    } else {
      state.game.submitting = false;
      if (feedback) { feedback.textContent = "Answer received, but the round has no winner yet. Try again."; feedback.className = "feedback bad"; }
      toast("The answer was not accepted. Please try again.");
    }
  } catch (e) {
    state.game.submitting = false;
    let message = e.message || "Could not submit your answer. Please try again.";
    if (/already|claimed|won/i.test(message)) {
      try {
        const snap = await api(`/rooms/${state.room.code}`);
        applySnapshot(snap);
        if (snap.room?.game_state?.winner) {
          if (feedback) { feedback.textContent = "This round has already been won."; feedback.className = "feedback bad"; }
          return;
        }
      } catch {}
      message = "This round is no longer accepting answers. Please wait for the host.";
    }
    document.querySelectorAll("#gameActions button, #gameContent #answerBtn, #gameContent .key").forEach(el => { el.disabled = false; });
    if (feedback) { feedback.textContent = message; feedback.className = "feedback bad"; }
    toast(message);
  }
}
function renderWinnerState() {
  if (!state.game?.winner) return;
  stopGameTimer();
  const winner = state.players.find(p => p.id === state.game.winner.player_id);
  const name = winner?.name || state.game.winner.name || "A player";
  document.querySelectorAll("#gameContent input, #gameContent button, #gameActions button").forEach(el => { el.disabled = true; });
  let panel = $("roundWinner");
  if (!panel) {
    panel = document.createElement("div");
    panel.id = "roundWinner";
    panel.className = "round-winner-panel";
    $("gameContent").appendChild(panel);
  }
  panel.innerHTML = `<div class="winner-crown">👑</div><div class="winner-eyebrow">ROUND ${state.game.round} WINNER</div><h3>${escapeHtml(name)} got it first!</h3><p>+100 points · Get ready — the next round starts automatically!</p><div class="winner-confetti-line">✦ ✧ 🍬 ✧ ✦</div>`;
  panel.classList.add("winner-celebrate");
  const nav = $("gameNavActions");
  if (state.isHost) {
    nav.innerHTML = `<div class="auto-next-note"><span class="auto-pulse"></span> ${state.game.round < 3 ? "Next round loading automatically…" : "Final scoreboard loading automatically…"} <small>Need to finish early?</small></div><button class="btn btn-ghost" id="gameEndPartyBtn">Show final scores now</button>`;
    $("gameEndPartyBtn").onclick = endParty;
    if (state.autoAdvanceStartedAt !== state.lastStartedAt) {
      if (state.autoAdvanceTimer) clearTimeout(state.autoAdvanceTimer);
      state.autoAdvanceStartedAt = state.lastStartedAt;
      const roundStartedAt = state.lastStartedAt;
      state.autoAdvanceTimer = setTimeout(async () => {
        if (!state.isHost || !state.game?.winner || state.lastStartedAt !== roundStartedAt) return;
        if (state.game.round < 3) await nextRound();
        else {
          try { await hostCommand("results"); renderResults(); show("resultsScreen"); }
          catch (e) { toast(e.message); }
        }
      }, 3600);
    }
  } else {
    nav.innerHTML = `<div class="round-waiting">🎉 ${state.game.round < 3 ? "Next round starts automatically in a moment…" : "The final scoreboard is coming up…"} </div>`;
  }
}
function stopGameTimer() { if (state.timer) clearInterval(state.timer); state.timer = null; }
function startRush() {
  state.game.rushFinished = false;
  playSfx("start");
  state.timeLeft = 5; $("rushStartBtn").disabled = true; $("rushSubmitBtn").disabled = false; $("rushInput").focus();
  state.timer = setInterval(() => {
    state.timeLeft -= .1; $("rushTimer").textContent = Math.max(0,state.timeLeft).toFixed(1);
    if (state.timeLeft <= 0) finishRush();
  },100);
}
const rushAnswerSets = {
  "Name 3 fruits": ["apple","banana","orange","mango","grape","grapes","strawberry","watermelon","pineapple","peach","pear","kiwi","lemon","cherry","papaya","guava"],
  "Name 3 kitchen items": ["spoon","fork","knife","plate","bowl","cup","pan","pot","oven","fridge","kettle","toaster","whisk","spatula","mug","blender"],
  "Name 3 animals": ["cat","dog","lion","tiger","elephant","giraffe","zebra","monkey","bear","rabbit","horse","cow","sheep","fox","wolf","panda"],
  "Name 3 red things": ["apple","tomato","rose","strawberry","fire truck","heart","cherry","ruby","stop sign","ladybug","pepper","lipstick"],
  "Name 3 things that fly": ["bird","plane","airplane","helicopter","butterfly","bee","mosquito","eagle","kite","drone","bat","parrot"]
};
async function finishRush() {
  if (!state.game || state.game.rushFinished || state.game.submitting) return;
  stopGameTimer();
  $("rushSubmitBtn").disabled = true;
  const answers = ($("rushInput")?.value || "").split(",").map(x => x.trim().toLowerCase()).filter(Boolean);
  const accepted = rushAnswerSets[state.game.question.prompt] || [];
  const valid = [...new Set(answers)].filter(answer => accepted.includes(answer));
  if (valid.length >= 3) {
    state.game.validAnswers = valid;
    state.game.rushFinished = true;
    $("gameFeedback").textContent = `Great job — ${valid.length} valid answers!`;
    $("gameFeedback").className = "feedback good";
    await submitWin(valid);
  } else {
    $("gameFeedback").textContent = `You got ${valid.length}/3 accepted answers. Edit your list and try the countdown again.`;
    $("gameFeedback").className = "feedback bad";
    $("rushStartBtn").disabled = false;
    $("rushSubmitBtn").disabled = true;
  }
}
async function backToSelect() {
  stopGameTimer();
  if (!state.isHost) {
    state.returnedToLobby = true;
    openLobby({ room: state.room, players: state.players });
    toast("You are back in the lobby. The host will start the next round.");
    return;
  }
  try { await hostCommand("select"); state.round++; openLobby({ room:state.room, players:state.players }); }
  catch (e) { toast(e.message); }
}
function renderGameNavigation() {
  const nav = $("gameNavActions");
  if (!nav) return;
  nav.innerHTML = state.isHost
    ? `<span class="round-progress">ROUND ${state.game?.round || 1} <i>/</i> 3</span><button class="btn btn-ghost" id="gameEndPartyBtn">End party &amp; show scores</button>`
    : `<span class="round-progress">ROUND ${state.game?.round || 1} <i>/</i> 3</span>`;
  if (state.isHost) $("gameEndPartyBtn").onclick = endParty;
}
function renderResults() {
  const sorted = [...state.players].sort((a,b)=>Number(b.score||0)-Number(a.score||0));
  const champion = sorted[0];
  const wrap = document.querySelector(".results-wrap");
  let championPanel = $("championPanel");
  if (!championPanel) { championPanel = document.createElement("div"); championPanel.id = "championPanel"; championPanel.className = "champion-panel"; $("leaderboard").before(championPanel); }
  championPanel.innerHTML = champion
    ? `<div class="champion-glow">👑</div><div class="champion-label">PARTY CHAMPION</div><h3>${escapeHtml(champion.name)}</h3><div class="champion-score">${Number(champion.score||0)} <small>POINTS</small></div><div class="champion-ribbon">🏆 THE JELLY COLA PARTY LEGEND 🏆</div>`
    : `<div class="champion-glow">🎉</div><div class="champion-label">PARTY COMPLETE</div><h3>You're all legends!</h3>`;
  $("leaderboard").innerHTML = sorted.map((p,i)=>`<div class="leader-row ${i===0?"leader-first":""}"><span class="leader-rank">${["🥇","🥈","🥉"][i] || String(i+1).padStart(2,"0")}</span><span class="leader-name">${escapeHtml(p.name)} ${p.is_host?"<small>HOST</small>":""}</span><span class="leader-score">${Number(p.score||0)} pts</span></div>`).join("");
  $("resultsHostActions").innerHTML = state.isHost ? `<button class="btn btn-primary" id="playAgainBtn">Play another game ↗</button><button class="btn btn-ghost" id="homeBtn">Finish party</button>` : `<p class="muted">Thanks for bringing the energy. The host can start another game.</p>`;
  if (state.isHost) { $("playAgainBtn").onclick = backToSelect; $("homeBtn").onclick = () => { stopPolling(); sessionStorage.removeItem("jcp-session"); show("homeScreen"); }; }
  if (wrap) wrap.classList.add("results-celebration");
}
function launchConfetti() {
  const layer = document.createElement("div");
  layer.className = "confetti-layer";
  layer.setAttribute("aria-hidden","true");
  const pieces = ["🍬","🍭","⭐","💖","✨","🎉","🟣","🩷"];
  for (let i=0;i<34;i++) {
    const bit = document.createElement("span");
    bit.textContent = pieces[i % pieces.length];
    bit.style.left = (Math.random()*100)+"%";
    bit.style.animationDelay = (Math.random()*1.8)+"s";
    bit.style.setProperty("--fall", (4+Math.random()*3)+"s");
    layer.appendChild(bit);
  }
  document.body.appendChild(layer);
  setTimeout(()=>layer.remove(),7600);
}
async function endParty() {
  if (!state.isHost) return;
  try { await hostCommand("results"); renderResults(); show("resultsScreen"); launchConfetti(); } catch (e) { toast(e.message); }
}
function bindEvents() {
  $("createRoomBtn").onclick = createRoom;
  $("joinOpenBtn").onclick = () => show("joinScreen");
  $("joinForm").onsubmit = e => { e.preventDefault(); joinRoom($("joinName").value, $("joinCode").value); };
  document.querySelectorAll("[data-go]").forEach(b => b.onclick = () => show(b.dataset.go));
  $("joinCode").addEventListener("input", e => e.target.value = e.target.value.toUpperCase().replace(/[^A-HJ-NP-Z2-9]/g,""));
  document.querySelectorAll(".game-select").forEach(b => b.onclick = () => { state.selectedGame = b.dataset.game; selectedGame(); });
  $("startGameBtn").onclick = startGame;
  $("copyCodeBtn").onclick = async () => { try { await navigator.clipboard.writeText(state.room.code); toast("Party code copied!"); } catch { toast(`Party code: ${state.room.code}`); } };
  $("gameBackBtn").onclick = backToSelect;
  $("soundToggle").onclick = () => { state.sound = !state.sound; $("soundToggle").style.background = state.sound ? "#f6d4a9" : "#fff8ed"; $("soundToggle").textContent = state.sound ? "♫" : "♪"; toast(state.sound ? "Arcade sounds on!" : "Sound off"); if (state.sound) playSfx("win"); };
}
selectedGame();
bindEvents();
const params = new URLSearchParams(location.search);
if (params.get("room")) { $("joinCode").value = params.get("room").toUpperCase(); show("joinScreen"); }
if (restore()) {
  (async () => {
    try {
      const snap = await api(`/rooms/${state.room.code}`);
      applySnapshot(snap);
      if (snap.room.status === "lobby") openLobby(snap);
      else if (snap.room.status === "playing") loadGameFromRoom();
      else { renderResults(); show("resultsScreen"); }
      startPolling();
    } catch { sessionStorage.removeItem("jcp-session"); }
  })();
}
