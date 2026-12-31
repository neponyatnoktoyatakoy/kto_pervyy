const socket = io();
const $ = id => document.getElementById(id);
let myId = null, isAdmin = false, currentState = null;

socket.on("connect", () => { myId = socket.id; });
socket.on("state", render);

function showError(id, message) { $(id).textContent = message || ""; }
function enter(result) {
  if (!result?.ok) return showError("entryError", result?.error || "Не удалось подключиться.");
  showError("entryError", "");
  $("entry").classList.add("hidden");
  $("game").classList.remove("hidden");
  render(result.state);
}
$("create").onclick = () => {
  socket.emit("createRoom", { name: $("name").value }, enter);
};
$("join").onclick = () => {
  socket.emit("joinRoom", { name: $("name").value, code: $("code").value }, enter);
};
$("code").addEventListener("input", e => e.target.value = e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ""));
$("press").onclick = () => {
  socket.emit("press", result => { if (!result?.ok) showError("gameError", result?.error); });
};
$("newRound").onclick = () => {
  socket.emit("newRound", result => { if (!result?.ok) showError("gameError", result?.error); });
};
$("copyCode").onclick = async () => {
  try {
    await navigator.clipboard.writeText($("roomCode").textContent);
    $("copyCode").textContent = "Скопировано ✓";
    setTimeout(() => $("copyCode").textContent = "Скопировать код", 1500);
  } catch { $("copyCode").textContent = "Код: " + $("roomCode").textContent; }
};

function render(state) {
  if (!state) return;
  currentState = state;
  if (!myId) myId = socket.id;
  const me = state.players.find(p => p.id === myId);
  isAdmin = !!me?.isAdmin;
  $("roomCode").textContent = state.code;
  $("round").textContent = state.round;
  $("playerCount").textContent = `${state.players.length} / 5`;
  $("adminPanel").classList.toggle("hidden", !isAdmin);

  const winner = state.players.find(p => p.id === state.winner);
  const press = $("press");
  const canPress = !!me && !me.isAdmin && state.active && !state.winner && !me.pressed;
  press.disabled = !canPress;
  press.classList.toggle("ready", canPress);
  $("winnerBanner").classList.toggle("hidden", !winner);
  if (winner) {
    $("statusTitle").textContent = "Есть победитель!";
    $("statusText").textContent = "Раунд завершён. Ждём, пока администратор откроет следующий.";
    $("statusPill").textContent = "РАУНД ЗАВЕРШЁН";
    $("statusPill").className = "pill won";
    $("winnerBanner").textContent = `🏆 ${winner.name} нажал первым и победил!`;
    $("hint").textContent = isAdmin ? "Нажми «Новый раунд», чтобы продолжить." : "Кнопка заблокирована до следующего раунда.";
  } else {
    $("statusTitle").textContent = "Все готовы?";
    $("statusText").textContent = isAdmin
      ? (state.active ? "Раунд открыт. Игроки могут нажимать!" : "Нажми «Новый раунд», чтобы открыть кнопку игрокам.")
      : (canPress ? "Раунд открыт! Нажимай как можно быстрее." : "Ожидай, пока администратор откроет раунд.");
    $("statusPill").textContent = "ИДЁТ ИГРА";
    $("statusPill").className = "pill waiting";
    $("winnerBanner").textContent = "";
    $("hint").textContent = isAdmin ? (state.active ? "Раунд открыт. Ты управляешь игрой и не участвуешь." : "Нажми «Новый раунд», чтобы открыть игру.") : (me?.pressed ? "Твоё нажатие принято." : "Только одно нажатие может стать победным.");
  }

  $("playerList").innerHTML = "";
  state.players.forEach(p => {
    const item = document.createElement("div");
    item.className = "player";
    const avatar = document.createElement("div");
    avatar.className = "avatar";
    avatar.textContent = p.name.slice(0,1).toUpperCase();
    const name = document.createElement("div");
    name.className = "player-name";
    name.textContent = p.name + (p.id === myId ? " (ты)" : "");
    const meta = document.createElement("div");
    meta.className = "player-meta";
    meta.textContent = p.isAdmin ? "Админ" : `${p.score} побед${p.score === 1 ? "а" : p.score > 1 && p.score < 5 ? "ы" : ""}`;
    item.append(avatar, name, meta);
    if (p.id === state.winner) {
      const medal = document.createElement("span");
      medal.textContent = "🏆";
      item.append(medal);
    }
    $("playerList").append(item);
  });
}
socket.on("disconnect", () => showError("gameError", "Соединение потеряно. Обнови страницу и подключись снова."));
