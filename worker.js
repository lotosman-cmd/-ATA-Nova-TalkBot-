const API = (token) => `https://api.telegram.org/bot${token}`;

export default {
  async fetch(request, env) {
    if (request.method === "GET") {
      return new Response("ATA Nova Talk Bot is running.", { status: 200 });
    }
    if (request.method !== "POST") return new Response("Method not allowed", { status: 405 });

    if (!env.BOT_TOKEN || !env.ADMIN_ID || !env.ATA_DATA || !env.WEBHOOK_SECRET) {
      return new Response("Worker configuration is incomplete", { status: 500 });
    }
    const expectedPath = `/webhook/${env.WEBHOOK_SECRET}`;
    if (new URL(request.url).pathname !== expectedPath) {
      return new Response("Not found", { status: 404 });
    }
    if (request.headers.get("X-Telegram-Bot-Api-Secret-Token") !== env.WEBHOOK_SECRET) {
      return new Response("Unauthorized", { status: 401 });
    }

    let update;
    try { update = await request.json(); }
    catch { return new Response("Bad request", { status: 400 }); }

    try {
      if (update.message) await handleMessage(update.message, env);
      else if (update.callback_query) await handleCallback(update.callback_query, env);
    } catch (err) {
      console.error("Update processing failed:", err);
      const failedMessage = update && update.message;
      const chatId = failedMessage && failedMessage.chat ? String(failedMessage.chat.id) : "";
      const adminId = String(env.ADMIN_ID);
      const detail = String(err && err.message ? err.message : err).slice(0, 700);
      try {
        await tg(env, "sendMessage", {
          chat_id: adminId,
          text: "خطا در پردازش پیام ربات\\nشناسه مخاطب: " + (chatId || "نامشخص") + "\\nشرح خطا: " + detail
        });
      } catch (notifyError) {
        console.error("Could not notify admin about processing error:", notifyError);
      }
      if (chatId && chatId !== adminId) {
        try {
          await tg(env, "sendMessage", {
            chat_id: chatId,
            text: "پیام شما به دلیل یک خطای فنی به مدیر نرسید. لطفاً کمی بعد دوباره تلاش کنید."
          });
        } catch (notifyUserError) {
          console.error("Could not notify sender about processing error:", notifyUserError);
        }
      }
    }
    return new Response("OK");
  }
};

async function tg(env, method, body) {
  const res = await fetch(`${API(env.BOT_TOKEN)}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await res.json();
  if (!data.ok) throw new Error(data.description || "Telegram API error");
  return data.result;
}

async function saveHistory(env, userId, entry) {
  const key = `history:${userId}`;
  const items = JSON.parse(await env.ATA_DATA.get(key) || "[]");
  items.push({ at: new Date().toISOString(), ...entry });
  await env.ATA_DATA.put(key, JSON.stringify(items.slice(-100)));
}

async function handleMessage(m, env) {
  const chatId = String(m.chat.id);
  const adminId = String(env.ADMIN_ID);
  const isAdmin = chatId === adminId;

  if (isAdmin) {
    const text = (m.text || m.caption || "").trim();

    if (text === "/start" || text === "/help") {
      await tg(env, "sendMessage", {
        chat_id: adminId,
        text: "پنل مدیریت ATA Nova Talk\nبرای پاسخ، روی پیام دریافتی از مخاطب Reply کنید.\n/users فهرست مخاطبان\n/history شناسه نمایش تاریخچه\n/block شناسه مسدودسازی\n/unblock شناسه رفع مسدودی"
      });
      return;
    }
    if (text === "/users") {
      const ids = await env.ATA_DATA.get("users:index", "json") || [];
      await tg(env, "sendMessage", {
        chat_id: adminId,
        text: ids.length ? "مخاطبان ثبت‌شده:\n" + ids.map(x => `• ${x.id} — ${x.name || "بدون نام"}`).join("\n") : "هنوز مخاطبی ثبت نشده است."
      });
      return;
    }
    if (/^\/(history|block|unblock)\s+\d+/.test(text)) {
      const [, cmd, id] = text.match(/^\/(history|block|unblock)\s+(\d+)/);
      if (cmd === "history") {
        const items = JSON.parse(await env.ATA_DATA.get(`history:${id}`) || "[]");
        await tg(env, "sendMessage", {
          chat_id: adminId,
          text: items.length ? items.slice(-30).map(x => `[${x.at}] ${x.from}: ${x.text || x.type || "پیام"}`).join("\n") : "تاریخچه‌ای برای این شناسه ثبت نشده است."
        });
      } else {
        await env.ATA_DATA.put(`blocked:${id}`, cmd === "block" ? "1" : "0");
        await tg(env, "sendMessage", { chat_id: adminId, text: cmd === "block" ? `مخاطب ${id} مسدود شد.` : `مسدودی مخاطب ${id} برداشته شد.` });
      }
      return;
    }

    if (m.reply_to_message) {
      const target = await env.ATA_DATA.get(`replymap:${m.reply_to_message.message_id}`);
      if (target) {
        await tg(env, "copyMessage", {
          chat_id: target,
          from_chat_id: adminId,
          message_id: m.message_id
        });
        await saveHistory(env, target, { from: "مدیر", text: text || "", type: m.photo ? "photo" : m.document ? "document" : m.voice ? "voice" : m.video ? "video" : "message" });
        await tg(env, "sendMessage", { chat_id: adminId, text: `پاسخ به مخاطب ${target} ارسال شد.` });
        return;
      }
    }
    return;
  }

  if (m.chat.type !== "private") return;
  if (m.text && m.text.startsWith("/start")) {
    await tg(env, "sendMessage", {
      chat_id: chatId,
      text: "به بخش ارتباط خصوصی ATA Nova Apps خوش آمدید. پیام خود را ارسال کنید؛ پس از بررسی، پاسخ مدیر همین‌جا برای شما فرستاده می‌شود."
    });
    await registerUser(m, env);
    return;
  }
  if (await env.ATA_DATA.get(`blocked:${chatId}`) === "1") {
    await tg(env, "sendMessage", { chat_id: chatId, text: "امکان دریافت پیام از این حساب در حال حاضر غیرفعال است." });
    return;
  }

  await registerUser(m, env);
  const copied = await tg(env, "copyMessage", {
    chat_id: adminId,
    from_chat_id: chatId,
    message_id: m.message_id
  });
  await env.ATA_DATA.put(`replymap:${copied.message_id}`, chatId, { expirationTtl: 60 * 60 * 24 * 90 });
  const who = [m.from.first_name, m.from.last_name].filter(Boolean).join(" ") || "بدون نام";
  await tg(env, "sendMessage", {
    chat_id: adminId,
    text: `پیام جدید از ${who}\nشناسه: ${chatId}\nبرای پاسخ، روی پیام بالایی Reply کنید.`
  });
  await saveHistory(env, chatId, { from: "مخاطب", text: m.text || m.caption || "", type: m.photo ? "photo" : m.document ? "document" : m.voice ? "voice" : m.video ? "video" : "message" });
  await tg(env, "sendMessage", { chat_id: chatId, text: "پیام شما به مدیر ارسال شد." });
}

async function registerUser(m, env) {
  const id = String(m.chat.id);
  const users = await env.ATA_DATA.get("users:index", "json") || [];
  if (!users.some(x => x.id === id)) {
    users.push({
      id,
      name: [m.from.first_name, m.from.last_name].filter(Boolean).join(" "),
      username: m.from.username || ""
    });
    await env.ATA_DATA.put("users:index", JSON.stringify(users));
  }
}

async function handleCallback(q, env) {
  await tg(env, "answerCallbackQuery", { callback_query_id: q.id });
}
