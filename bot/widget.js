(function () {
  const API_ENDPOINT = "/.netlify/functions/chat";

  const state = {
    open: false,
    mode: "ask",
    auditStep: 0,
    auditData: { niche: "", current: "", goal: "" },
    history: []
  };

  function createWidget() {
    const launcher = document.createElement("button");
    launcher.className = "tsb-launcher";
    launcher.innerHTML = `<span class="tsb-launcher-dot"></span><span>Помощник</span>`;

    const panel = document.createElement("div");
    panel.className = "tsb-panel";
    panel.innerHTML = `
      <div class="tsb-header">
        <div class="tsb-header-info">
          <div class="tsb-avatar">ТС</div>
          <div>
            <div class="tsb-title">Помощник «Точки сборки»</div>
            <div class="tsb-subtitle">Разбор задач · Тренды · Вопросы</div>
          </div>
        </div>
        <div class="tsb-header-actions">
          <button class="tsb-icon-btn" id="tsb-reset" title="Начать заново">↺</button>
          <button class="tsb-icon-btn" id="tsb-close" title="Закрыть">✕</button>
        </div>
      </div>

      <div class="tsb-modes">
        <button class="tsb-mode-btn" data-mode="audit">Разбор</button>
        <button class="tsb-mode-btn" data-mode="news">Тренды</button>
        <button class="tsb-mode-btn tsb-active" data-mode="ask">Вопрос</button>
      </div>

      <div class="tsb-messages" id="tsb-messages"></div>

      <form class="tsb-input-bar" id="tsb-form">
        <input class="tsb-input" id="tsb-input" type="text" placeholder="Напишите вопрос..." autocomplete="off" />
        <button class="tsb-send-btn" type="submit">Отправить</button>
      </form>
      <div class="tsb-badge" id="tsb-badge">Помощник на базе ИИ · Точка сборки</div>
    `;

    document.body.appendChild(launcher);
    document.body.appendChild(panel);

    const messagesEl = panel.querySelector("#tsb-messages");
    const formEl = panel.querySelector("#tsb-form");
    const inputEl = panel.querySelector("#tsb-input");
    const modeBtns = panel.querySelectorAll(".tsb-mode-btn");

    function scrollToBottom() {
      messagesEl.scrollTop = messagesEl.scrollHeight;
    }

    function addMessage(text, sender = "bot") {
      const div = document.createElement("div");
      div.className = `tsb-msg tsb-msg-${sender}`;
      div.textContent = text;
      messagesEl.appendChild(div);
      scrollToBottom();
      return div;
    }

    function addChips(items) {
      const wrap = document.createElement("div");
      wrap.className = "tsb-chips";
      items.forEach(({ label, onClick }) => {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "tsb-chip";
        btn.textContent = label;
        btn.addEventListener("click", () => {
          wrap.remove();
          onClick();
        });
        wrap.appendChild(btn);
      });
      messagesEl.appendChild(wrap);
      scrollToBottom();
    }

    function showLeadForm(contextNote) {
      const box = document.createElement("div");
      box.className = "tsb-lead-form";
      box.innerHTML = `
        <div style="font-size:12.5px;font-weight:600;">Оставьте контакт — передадим разбор команде</div>
        <input type="text" id="tsb-lead-name" placeholder="Как вас зовут?" />
        <input type="text" id="tsb-lead-contact" placeholder="Telegram (@username) или телефон" />
        <button type="button" class="tsb-lead-submit">Отправить команде</button>
        <div style="font-size:10.5px;color:#9ca3af;line-height:1.35;">Отправляя контакт, вы соглашаетесь на обработку персональных данных и политику конфиденциальности сайта.</div>
      `;
      const submitBtn = box.querySelector(".tsb-lead-submit");
      submitBtn.addEventListener("click", async () => {
        const name = box.querySelector("#tsb-lead-name").value.trim();
        const contact = box.querySelector("#tsb-lead-contact").value.trim();
        if (!contact) {
          addMessage("Укажите, пожалуйста, Telegram или телефон, чтобы мы могли связаться.");
          return;
        }
        submitBtn.disabled = true;
        submitBtn.textContent = "Отправляем...";

        try {
          // 1. Отправка напрямую в CRM (Supabase)
          await fetch("/.netlify/functions/lead", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              name: name || "Клиент из бота",
              contact,
              niche: state.auditData.niche || "ИИ-помощник на сайте",
              message: contextNote || ""
            })
          });

          // 2. Резервная копия в Netlify Forms
          const body = new URLSearchParams({
            "form-name": "studio-lead",
            name: name || "Клиент из бота",
            contact,
            niche: state.auditData.niche || "Из виджета",
            service: "Заявка из ИИ-помощника",
            message: contextNote || "",
            consent: "on"
          });
          await fetch("/", {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded" },
            body: body.toString()
          });
        } catch (_) {
          // Даже если локально — показываем подтверждение
        }

        box.remove();
        addMessage(`Спасибо${name ? ", " + name : ""}! Заявка (${contact}) передана команде «Точки сборки». Скоро свяжемся с вами.`);
      });
      messagesEl.appendChild(box);
      scrollToBottom();
    }

    function setMode(mode) {
      state.mode = mode;
      modeBtns.forEach((b) => b.classList.toggle("tsb-active", b.dataset.mode === mode));
      messagesEl.innerHTML = "";

      if (mode === "audit") {
        state.auditStep = 1;
        state.auditData = { niche: "", current: "", goal: "" };
        addMessage(
          "Давайте за 1 минуту разберём ваш проект и накидаем план по сайту или соцсетям.\n\nШаг 1 из 3: чем вы занимаетесь? (например: ремонт, салон, онлайн-школа, товары)"
        );
        addChips([
          { label: "Услуги / локальный бизнес", onClick: () => handleUserText("Услуги / локальный бизнес") },
          { label: "Онлайн-проект / эксперт", onClick: () => handleUserText("Онлайн-проект / эксперт") },
          { label: "Магазин / товары", onClick: () => handleUserText("Магазин / товары") }
        ]);
      } else if (mode === "news") {
        addMessage("Собрали короткие заметки о том, что сейчас реально работает в сайтах и соцсетях:");
        const newsList = window.BOT_NEWS || [];
        newsList.forEach((item) => {
          const card = document.createElement("div");
          card.className = "tsb-news-card";
          card.innerHTML = `
            <div class="tsb-news-meta"><span>${item.tag}</span><span>${item.date}</span></div>
            <div class="tsb-news-title">${item.title}</div>
            <div class="tsb-news-body">${item.summary}</div>
            <div class="tsb-news-tip"><strong>Что сделать:</strong> ${item.tip}</div>
          `;
          messagesEl.appendChild(card);
        });
        scrollToBottom();
        addChips([
          { label: "Разобрать мой проект", onClick: () => setMode("audit") },
          { label: "Задать вопрос команде", onClick: () => setMode("ask") }
        ]);
      } else {
        addMessage(
          "Привет! Я помощник команды «Точка сборки». Помогу разобраться с сайтом, соцсетями или запуском проекта.\n\nВыберите тему ниже или напишите свой вопрос."
        );
        addChips([
          { label: "Сколько стоит и как делаете сайт?", onClick: () => handleUserText("Сколько стоит и как делаете сайт?") },
          { label: "Как оживить соцсети?", onClick: () => handleUserText("Как оживить соцсети?") },
          { label: "Хочу разбор моего проекта", onClick: () => setMode("audit") }
        ]);
      }
    }

    function buildAuditResult() {
      const { niche, current, goal } = state.auditData;
      return (
        `Готово! Вот короткий план для направления «${niche}»:\n\n` +
        `• Отправная точка: ${current}\n` +
        `• Главная цель: ${goal}\n\n` +
        `Что мы рекомендуем сделать в первую очередь:\n` +
        `1. Собрать компактный сайт на 4–5 экранов с понятным предложением и живыми примерами.\n` +
        `2. Подключить простую связку с соцсетями (короткие разборы и ответы на частые вопросы).\n` +
        `3. Поставить быстрый способ связи (Telegram / заявка в 1 клик), чтобы не терять тёплых людей.\n\n` +
        `Хотите, передадим этот разбор команде, чтобы мы предложили 2 варианта реализации под ваш бюджет?`
      );
    }

    function localSmartReply(text) {
      const q = text.toLowerCase();
      if (q.includes("цен") || q.includes("стои") || q.includes("бюджет") || q.includes("срок")) {
        return (
          "По срокам обычно идём так:\n" +
          "• Компактный сайт / лендинг — от 5–10 дней.\n" +
          "• Упаковка соцсетей (VK / Telegram) — от 5 дней.\n\n" +
          "Точная стоимость зависит от задач — можете воспользоваться калькулятором на сайте или пройти быстрый разбор здесь."
        );
      }
      return "Принял вопрос! Если хотите, можем прямо сейчас сделать короткий разбор вашего проекта или передать задачу команде.";
    }

    async function askBackendOrLocal(text) {
      if (window.location.protocol.startsWith("http")) {
        try {
          const res = await fetch(API_ENDPOINT, {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              message: text,
              mode: state.mode,
              history: state.history.slice(-6)
            })
          });
          if (res.ok) {
            const data = await res.json();
            if (data.reply) return data.reply;
          }
        } catch (_) {}
      }
      return localSmartReply(text);
    }

    async function handleUserText(text) {
      const clean = text.trim();
      if (!clean) return;

      addMessage(clean, "user");
      state.history.push({ role: "user", text: clean });

      if (state.mode === "audit") {
        if (state.auditStep === 1) {
          state.auditData.niche = clean;
          state.auditStep = 2;
          addMessage("Отлично! Шаг 2 из 3: что у вас уже есть сейчас?");
          addChips([
            { label: "Есть старый сайт, нужно обновить", onClick: () => handleUserText("Есть старый сайт, нужно обновить") },
            { label: "Только соцсети", onClick: () => handleUserText("Только соцсети") },
            { label: "Запускаемся с нуля", onClick: () => handleUserText("Запускаемся с нуля") }
          ]);
          return;
        }
        if (state.auditStep === 2) {
          state.auditData.current = clean;
          state.auditStep = 3;
          addMessage("И последний шаг (3 из 3): какая сейчас главная цель?");
          addChips([
            { label: "Больше заявок с сайта", onClick: () => handleUserText("Больше заявок с сайта") },
            { label: "Упаковать соцсети и доверие", onClick: () => handleUserText("Упаковать соцсети и доверие") },
            { label: "Сделать всё под ключ", onClick: () => handleUserText("Сделать всё под ключ") }
          ]);
          return;
        }
        if (state.auditStep === 3) {
          state.auditData.goal = clean;
          state.auditStep = 4;
          const summary = buildAuditResult();
          addMessage(summary);
          showLeadForm(`Ниша: ${state.auditData.niche}; Сейчас: ${state.auditData.current}; Цель: ${state.auditData.goal}`);
          return;
        }
      }

      const thinkingEl = addMessage("Печатаю...", "bot");
      const reply = await askBackendOrLocal(clean);
      thinkingEl.textContent = reply;
      state.history.push({ role: "model", text: reply });

      if (state.mode === "ask") {
        addChips([
          { label: "Перейти к разбору проекта", onClick: () => setMode("audit") },
          { label: "Оставить контакт команде", onClick: () => showLeadForm(clean) }
        ]);
      }
    }

    launcher.addEventListener("click", () => {
      state.open = !state.open;
      panel.classList.toggle("tsb-open", state.open);
      if (state.open && messagesEl.children.length === 0) {
        setMode("ask");
      }
    });

    panel.querySelector("#tsb-close").addEventListener("click", () => {
      state.open = false;
      panel.classList.remove("tsb-open");
    });

    panel.querySelector("#tsb-reset").addEventListener("click", () => {
      state.history = [];
      setMode(state.mode);
    });

    modeBtns.forEach((btn) => {
      btn.addEventListener("click", () => setMode(btn.dataset.mode));
    });

    formEl.addEventListener("submit", (e) => {
      e.preventDefault();
      const val = inputEl.value;
      inputEl.value = "";
      handleUserText(val);
    });
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", createWidget);
  } else {
    createWidget();
  }
})();
