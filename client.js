document.addEventListener("DOMContentLoaded", () => {
  // --- DOM ELEMENTS ---
  const loginBtn = document.getElementById("loginBtn");
  const usernameInput = document.getElementById("usernameInput");
  const authScreen = document.getElementById("auth-screen");
  const app = document.getElementById("app");
  const statusEl = document.getElementById("status");
  const currentUserEl = document.getElementById("currentUser");

  const messagesEl = document.getElementById("messages");
  const messageForm = document.getElementById("messageForm");
  const messageInput = document.getElementById("messageInput");

  const userListEl = document.getElementById("userList");

  const pollQuestionInput = document.getElementById("pollQuestionInput");
  const createPollBtn = document.getElementById("createPollBtn");
  const pollsEl = document.getElementById("polls");

  const bottleInput = document.getElementById("bottleInput");
  const sendBottleBtn = document.getElementById("sendBottleBtn");
  const bottlesEl = document.getElementById("bottles");

  const adminPasswordInput = document.getElementById("adminPasswordInput");
  const adminLoginBtn = document.getElementById("adminLoginBtn");
  const adminError = document.getElementById("adminError");
  const adminPanel = document.getElementById("adminPanel");
  const clearChatBtn = document.getElementById("clearChatBtn");
  const clearPollsBtn = document.getElementById("clearPollsBtn");
  const clearBottlesBtn = document.getElementById("clearBottlesBtn");
  const kickAllBtn = document.getElementById("kickAllBtn");

  // --- STATE ---
  let username;
  let socket;
  const strikeCount = {}; // Track user strikes
  const bannedWords = ["ass","bitch","fuck","shit"]; // Extend if needed
  const leetMap = { '4':'a','@':'a','3':'e','1':'i','!':'i','0':'o','$':'s','+':'t' };
  let lastBottleSent = 0;
  let lastBottleReceived = 0;

  // --- UTILITIES ---
  function normalize(msg) {
    return msg.replace(/./g, c => leetMap[c.toLowerCase()] || c.toLowerCase());
  }

  function censorMessage(msg) {
    let norm = normalize(msg);
    bannedWords.forEach(word => {
      const regex = new RegExp(`\\b${word}\\b`, "gi");
      if(regex.test(norm)){
        strikeCount[username] = (strikeCount[username] || 0) + 1;
      }
      norm = norm.replace(regex, "***");
    });
    if(strikeCount[username] >= 3) {
      alert("You have been banned for repeated cursing!");
      if(socket && socket.readyState === WebSocket.OPEN) socket.close();
      authScreen.classList.remove("hidden");
      app.classList.add("hidden");
      return "***BANNED***";
    }
    return norm;
  }

  // --- LOGIN ---
  loginBtn.onclick = () => {
    username = usernameInput.value.trim();
    if(!username) return;
    authScreen.classList.add("hidden");
    app.classList.remove("hidden");
    currentUserEl.textContent = username;
    connectSocket();
  };

  // --- SOCKET ---
  function connectSocket() {
    socket = new WebSocket(`wss://low-tide.lowtide.workers.dev/ws?user=${username}`);
    socket.addEventListener("open", () => { statusEl.textContent = "online"; });
    socket.addEventListener("close", () => { statusEl.textContent = "offline"; });
    socket.addEventListener("message", e => {
      const data = JSON.parse(e.data);
      if(data.type === "message") appendMessage(data.user, data.text);
      if(data.type === "users") renderUsers(data.users);
      if(data.type === "polls") renderPolls(data.polls);
      if(data.type === "bottles") renderBottles(data.bottles);
    });
  }

  // --- CHAT ---
  messageForm.onsubmit = e => {
    e.preventDefault();
    let text = messageInput.value.trim();
    if(!text || socket.readyState !== WebSocket.OPEN) return;
    text = censorMessage(text);
    if(text === "***BANNED***") return;
    socket.send(JSON.stringify({ type: "message", text }));
    messageInput.value = "";
  };

  function appendMessage(user, text) {
    const div = document.createElement("div");
    div.className = "message";
    div.innerHTML = `<span class="user">${user}:</span> ${text}`;
    messagesEl.appendChild(div);
    messagesEl.scrollTop = messagesEl.scrollHeight;
  }

  function renderUsers(users) {
    userListEl.innerHTML = "";
    users.forEach(u => {
      const li = document.createElement("li");
      li.textContent = u;
      userListEl.appendChild(li);
    });
  }

  // --- POLLS ---
  createPollBtn.onclick = () => {
    const question = pollQuestionInput.value.trim();
    if(!question || socket.readyState !== WebSocket.OPEN) return;
    const options = prompt("Enter poll options separated by commas").split(",").map(o => o.trim()).filter(Boolean);
    if(options.length < 2) return alert("At least 2 options required");
    socket.send(JSON.stringify({ type: "createPoll", question, options }));
    pollQuestionInput.value = "";
  };

  function renderPolls(polls) {
    pollsEl.innerHTML = "";
    polls.forEach(poll => {
      const div = document.createElement("div");
      div.className = "poll";
      div.innerHTML = `<strong>${poll.question}</strong>`;
      poll.options.forEach(opt => {
        const btn = document.createElement("button");
        btn.className = "pollOption";
        btn.textContent = `${opt.text} (${opt.votes})`;
        btn.disabled = opt.creator === username;
        btn.onclick = () => votePoll(poll.id, opt.id);
        div.appendChild(btn);
      });
      const exp = new Date(poll.expiration).toLocaleString();
      const expDiv = document.createElement("div");
      expDiv.style.fontSize = "0.75rem";
      expDiv.style.opacity = "0.6";
      expDiv.textContent = `Expires: ${exp}`;
      div.appendChild(expDiv);
      pollsEl.appendChild(div);
    });
  }

  function votePoll(pollId, optionId) {
    socket.send(JSON.stringify({ type: "vote", pollId, optionId }));
  }

  // --- BOTTLES ---
  sendBottleBtn.onclick = () => {
    const text = bottleInput.value.trim();
    if(!text || socket.readyState !== WebSocket.OPEN) return;
    const now = Date.now();
    if(now - lastBottleSent < 24*60*60*1000) return alert("You can send only 1 bottle every 24 hours");
    socket.send(JSON.stringify({ type: "bottle", text }));
    bottleInput.value = "";
    lastBottleSent = now;
  };

  function renderBottles(bottles) {
    bottlesEl.innerHTML = "";
    bottles.forEach(b => {
      if(b.sender === username) return; // skip your own bottles
      const now = Date.now();
      if(now - lastBottleReceived < 24*60*60*1000) return;
      const div = document.createElement("div");
      div.className = "bottle";
      div.textContent = b.text + ` — from ${b.sender}`;
      bottlesEl.appendChild(div);
      lastBottleReceived = now;
    });
  }

  // --- ADMIN PANEL ---
  const ADMIN_PASSWORD = "tidalwave123"; // your admin password
  adminLoginBtn.onclick = () => {
    const pass = adminPasswordInput.value;
    if(pass === ADMIN_PASSWORD) {
      adminPanel.classList.remove("hidden");
      adminError.textContent = "";
    } else {
      adminError.textContent = "Incorrect password";
    }
  };

  clearChatBtn.onclick = () => socket.send(JSON.stringify({ type: "clearChat" }));
  clearPollsBtn.onclick = () => socket.send(JSON.stringify({ type: "clearPolls" }));
  clearBottlesBtn.onclick = () => socket.send(JSON.stringify({ type: "clearBottles" }));
  kickAllBtn.onclick = () => socket.send(JSON.stringify({ type: "kickAll" }));
});
