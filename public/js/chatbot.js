// Sprout is a plain keyword-matching helper. It is not an AI model —
// just a small lookup table. That's on purpose: fast, predictable, honest.
(function () {
  const FAQ = [
    {
      keywords: ["wilt", "wither", "die", "dying", "kill"],
      answer:
        "If anyone in the room switches tabs or closes the window during a focus round, the shared plant starts wilting after a short grace period. It affects everyone's plant, not just that person's — that's the whole accountability part.",
    },
    {
      keywords: ["leave", "close tab", "quit", "exit", "switch tab"],
      answer:
        "You can leave anytime, no penalty to your account — there is no account. But the room's plant will wilt when you go, so the room notices. Nothing is saved about you afterward.",
    },
    {
      keywords: ["account", "sign up", "signup", "register", "login", "log in", "password"],
      answer:
        "There's no sign-up. You get a random nickname the moment you arrive, and you can change it any time. If a Google one-click login is enabled on this deployment, it's optional — just a faster way to keep the same nickname next time.",
    },
    {
      keywords: ["privacy", "data", "track", "cookie", "save my", "store"],
      answer:
        "Rooms live in server memory only. Chat messages, nicknames, and room state disappear when the process restarts. Nothing is written to a database or shared elsewhere.",
    },
    {
      keywords: ["timer", "how long", "minutes", "25", "duration", "pomodoro"],
      answer:
        "Standard pomodoro shape: 25 minutes of focus, then 5 minutes of break. The room loops automatically after the first round starts.",
    },
    {
      keywords: ["plant", "grow", "stage", "bloom", "flower"],
      answer:
        "The plant moves through five stages across one 25-minute round — soil, sprout, leaves, bud, bloom — as long as nobody wilts it. A fresh round always starts back at soil.",
    },
    {
      keywords: ["chat", "talk", "message", "break"],
      answer:
        "Chat only opens during the 5-minute break. During focus rounds it's quiet on purpose — that's the point of the room.",
    },
    {
      keywords: ["emote", "sticker", "react", "icon"],
      answer:
        "There's a small row of illustrated reactions (sprout, coffee, spark, and a few others) you can drop in the break chat instead of typing.",
    },
    {
      keywords: ["room", "cafe", "forest", "library", "theme"],
      answer:
        "Three rooms right now: Warm Cafe, Rain on the Greenhouse, and Midnight Library. They behave identically — the difference is just mood and who else happens to be in there.",
    },
    {
      keywords: ["music", "sound", "ambience", "audio"],
      answer:
        "There's an ambience toggle in the room — a soft generated tone bed, nothing licensed. Turn it off any time if it's not your thing.",
    },
    {
      keywords: ["notification", "popup", "10 minute", "reminder"],
      answer:
        "Every 10 focused minutes, a small message pops up from me to say the room is still going. It's just encouragement, not an alarm.",
    },
    {
      keywords: ["hi", "hello", "hey", "halo", "hai"],
      answer: "Hey. Ask me about rooms, wilting, privacy, or the timer — I keep it short.",
    },
    {
      keywords: ["who are you", "what are you", "bot", "ai", "sprout"],
      answer:
        "I'm Sprout — a small rule-based helper built into this page. I match keywords to a fixed list of answers. No model, no external calls.",
    },
  ];

  const FALLBACK =
    "Not sure about that one. Try asking about rooms, the timer, wilting, privacy, or chat.";

  function findAnswer(text) {
    const lower = text.toLowerCase();
    for (const entry of FAQ) {
      if (entry.keywords.some((k) => lower.includes(k))) {
        return entry.answer;
      }
    }
    return FALLBACK;
  }

  function initHelperWidget() {
    const toggle = document.getElementById("helper-toggle");
    const panel = document.getElementById("helper-panel");
    const close = document.getElementById("helper-close");
    const form = document.getElementById("helper-form");
    const input = document.getElementById("helper-input");
    const log = document.getElementById("helper-log");

    if (!toggle || !panel || !form) return;

    function appendMsg(text, who) {
      const div = document.createElement("div");
      div.className = "helper-msg " + who;
      div.textContent = text;
      log.appendChild(div);
      log.scrollTop = log.scrollHeight;
    }

    let greeted = false;
    toggle.addEventListener("click", () => {
      const isHidden = panel.hasAttribute("hidden");
      if (isHidden) {
        panel.removeAttribute("hidden");
        if (!greeted) {
          appendMsg(
            "Hey, I'm Sprout. Ask me anything about how this room works — I only know the basics, and I'll say so if I don't know something.",
            "bot"
          );
          greeted = true;
        }
        input && input.focus();
      } else {
        panel.setAttribute("hidden", "");
      }
    });

    close &&
      close.addEventListener("click", () => panel.setAttribute("hidden", ""));

    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      appendMsg(text, "user");
      input.value = "";
      setTimeout(() => appendMsg(findAnswer(text), "bot"), 260);
    });
  }

  document.addEventListener("DOMContentLoaded", initHelperWidget);
})();
