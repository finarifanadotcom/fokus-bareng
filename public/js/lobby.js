(function () {
  const socket = io();
  const grid = document.getElementById("room-grid");
  const nicknameLabel = document.getElementById("nickname-label");
  const nicknameBtn = document.getElementById("nickname-btn");

  const PLANT_STAGE_SVG = (stage) => `/assets/svg/plant-stage-${stage}.svg`;
  const WILTED_SVG = "/assets/svg/plant-wilted.svg";

  const PHASE_WORDING = {
    idle: "waiting for someone to start",
    focus: "focus round in progress",
    break: "on a break",
  };

  socket.on("your-nickname", (name) => {
    nicknameLabel.textContent = name;
  });

  nicknameBtn.addEventListener("click", () => {
    const next = window.prompt(
      "How should the room see you? (2-20 characters)",
      nicknameLabel.textContent
    );
    if (next && next.trim().length >= 2) {
      socket.emit("set-nickname", next.trim());
      nicknameLabel.textContent = next.trim();
    }
  });

  function renderRooms(rooms) {
    grid.innerHTML = "";
    rooms.forEach((room) => {
      const card = document.createElement("a");
      card.href = `/room.html?room=${room.id}`;
      card.className = "room-card";
      card.style.setProperty("--accent", room.accent);

      const plantSrc = room.wilted ? WILTED_SVG : PLANT_STAGE_SVG(room.plantStage || 0);

      card.innerHTML = `
        <div class="room-card-top">
          <div>
            <p class="room-name-lg">${room.name}</p>
            <p class="room-tag">${room.tagline}</p>
          </div>
          <img class="room-plant" src="${plantSrc}" alt="" />
        </div>
        <div class="room-meta">
          <span><span class="room-count-dot"></span>${room.count} ${room.count === 1 ? "person" : "people"} in the room</span>
          <span>${PHASE_WORDING[room.phase] || room.phase}</span>
        </div>
        <button class="room-enter-btn" type="button">Step in</button>
      `;
      grid.appendChild(card);
    });
  }

  socket.on("lobby-rooms", renderRooms);
  socket.on("lobby-update", renderRooms);
})();
