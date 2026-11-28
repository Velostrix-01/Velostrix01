/* ROZEL AI — Phase 6 chat persistence
   Account chats -> Supabase (chats/messages + private Storage)
   Guest chats   -> localStorage only
   Temporary chats are excluded by the existing saveCurrentChat() guard.
*/
(() => {
  "use strict";

  const BUCKET = "rozel-chat-images";
  const GUEST_KEY = "rozel_guest_chats";
  const LEGACY_KEY = "rozel_chats";
  const originalSetItem = Storage.prototype.setItem;

  let activeMode = "none";
  let activeUser = null;
  let syncTimer = null;
  let syncQueue = Promise.resolve();
  let activationPromise = Promise.resolve();
  let accountHistoryReady = false;
  let authSubscription = null;

  function getClient() {
    return window.ROZEL_AUTH?.client || null;
  }

  function parseChatList(raw) {
    if (!raw) return [];
    try {
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? parsed : [];
    } catch (error) {
      console.warn("ROZEL: stored chat history could not be parsed.", error);
      return [];
    }
  }

  function makeUuid() {
    if (window.crypto?.randomUUID) return window.crypto.randomUUID();
    return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, c => {
      const r = Math.random() * 16 | 0;
      return (c === "x" ? r : (r & 0x3 | 0x8)).toString(16);
    });
  }

  function toIso(value) {
    const date = value ? new Date(value) : new Date();
    return Number.isNaN(date.getTime()) ? new Date().toISOString() : date.toISOString();
  }

  function showSyncNotice(message, isError = false) {
    let toast = document.getElementById("rozelSyncNotice");
    if (!toast) {
      toast = document.createElement("div");
      toast.id = "rozelSyncNotice";
      toast.setAttribute("role", "status");
      toast.style.cssText = [
        "position:fixed", "left:50%", "bottom:24px", "transform:translate(-50%,12px)",
        "z-index:10000010", "max-width:min(92vw,520px)", "padding:11px 16px",
        "border:1px solid rgba(222,76,137,.5)", "border-radius:12px",
        "background:rgba(14,10,13,.94)", "color:#f8edf2", "font:500 13px/1.45 Inter,system-ui,sans-serif",
        "box-shadow:0 12px 38px rgba(0,0,0,.42)", "opacity:0",
        "transition:opacity .2s ease, transform .2s ease", "pointer-events:none", "text-align:center"
      ].join(";");
      document.body.appendChild(toast);
    }
    toast.textContent = message;
    toast.style.borderColor = isError ? "rgba(255,105,105,.58)" : "rgba(222,76,137,.5)";
    toast.style.opacity = "1";
    toast.style.transform = "translate(-50%,0)";
    clearTimeout(toast._hideTimer);
    toast._hideTimer = setTimeout(() => {
      toast.style.opacity = "0";
      toast.style.transform = "translate(-50%,12px)";
    }, isError ? 6500 : 2600);
  }

  function resetCurrentChatView() {
    try {
      currentChatId = null;
      currentMessages = [];
      if (typeof startNewChat === "function") {
        startNewChat(false);
      } else {
        const container = document.getElementById("chat-messages");
        if (container) container.innerHTML = "";
        if (typeof renderHistoryList === "function") renderHistoryList();
      }
    } catch (error) {
      console.warn("ROZEL: could not reset the current chat view.", error);
    }
  }

  function activateGuestMode() {
    activeMode = "guest";
    activeUser = null;
    accountHistoryReady = false;
    clearTimeout(syncTimer);

    // Read both stores. An earlier build could leave an empty guest key behind;
    // checking only for null would then hide valid chats still present in the
    // original rozel_chats key. Merge by chat id, preferring the guest copy.
    // Native Storage methods must be called with the Storage instance as `this`.
    // Calling originalGetItem(key) directly can throw "Illegal invocation" and
    // abort guest activation before chatHistory is populated.
    const guestChats = parseChatList(originalGetItem.call(window.localStorage, GUEST_KEY));
    const legacyChats = parseChatList(originalGetItem.call(window.localStorage, LEGACY_KEY));
    const merged = [...guestChats];
    const knownIds = new Set(guestChats.map(chat => String(chat?.id)));

    for (const chat of legacyChats) {
      const key = chat?.id == null ? null : String(chat.id);
      if (key === null || !knownIds.has(key)) {
        merged.push(chat);
        if (key !== null) knownIds.add(key);
      }
    }

    chatHistory = merged;
    try {
      // Persist the recovered/merged list so the next guest visit uses one source.
      originalSetItem.call(localStorage, GUEST_KEY, JSON.stringify(chatHistory));
    } catch (error) {
      console.warn("ROZEL: could not persist guest chat history.", error);
    }
    resetCurrentChatView();
    if (typeof renderHistoryList === "function") renderHistoryList();
    window.ROZEL_CHAT_SYNC_READY = Promise.resolve();
    console.info("ROZEL: guest mode active; chat history remains local.");
  }

  function attachAuthStateListener() {
    const client = getClient();
    if (!client?.auth?.onAuthStateChange || authSubscription) return;

    const result = client.auth.onAuthStateChange(event => {
      if (event !== "SIGNED_OUT") return;
      // A Supabase sign-out must not clear a guest's device-local history.
      if (activeMode !== "account" && window.ROZEL_MODE !== "account") return;
      activeMode = "none";
      activeUser = null;
      accountHistoryReady = false;
      clearTimeout(syncTimer);
      chatHistory = [];
      currentChatId = null;
      currentMessages = [];
      window.ROZEL_CHAT_SYNC_READY = Promise.resolve();
    });
    authSubscription = result?.data?.subscription || true;
  }

  async function loadAccountHistory(user) {
    const client = getClient();
    if (!client || !user?.id) throw new Error("Supabase session is unavailable.");

    const { data: chatRows, error: chatsError } = await client
      .from("chats")
      .select("id,user_id,title,title_generated,created_at,updated_at")
      .eq("user_id", user.id)
      .order("updated_at", { ascending: false });

    if (chatsError) throw chatsError;

    const ids = (chatRows || []).map(row => row.id);
    let messageRows = [];

    if (ids.length) {
      const { data, error } = await client
        .from("messages")
        .select("id,chat_id,role,content,image_path,image_name,image_mime_type,created_at")
        .in("chat_id", ids)
        .order("created_at", { ascending: true });
      if (error) throw error;
      messageRows = data || [];
    }

    const grouped = new Map();
    for (const row of messageRows) {
      if (!grouped.has(row.chat_id)) grouped.set(row.chat_id, []);
      grouped.get(row.chat_id).push(row);
    }

    const mappedChats = await Promise.all((chatRows || []).map(async row => {
      const messages = await Promise.all((grouped.get(row.id) || []).map(async msg => {
        let content = msg.content || "";
        if (msg.image_path) {
          try {
            const { data: signed, error } = await client.storage
              .from(BUCKET)
              .createSignedUrl(msg.image_path, 60 * 60);
            if (error) throw error;

            let text = content;
            try {
              const parsed = JSON.parse(content);
              if (parsed && typeof parsed === "object" && typeof parsed.text === "string") text = parsed.text;
            } catch (_) {}
            content = JSON.stringify({ text, image: signed?.signedUrl || null });
          } catch (error) {
            console.warn("ROZEL: could not create an image preview URL.", error);
          }
        }

        return {
          _dbId: msg.id,
          _dbImagePath: msg.image_path || null,
          _dbCreatedAt: msg.created_at,
          imageName: msg.image_name || "",
          imageMimeType: msg.image_mime_type || "",
          role: msg.role === "assistant" ? "assistant" : "user",
          content
        };
      }));

      return {
        id: row.id,
        backendId: row.id,
        title: row.title || "New Chat",
        titleGenerated: !!row.title_generated,
        createdAt: Date.parse(row.created_at) || Date.now(),
        updatedAt: Date.parse(row.updated_at) || Date.now(),
        messages
      };
    }));

    chatHistory = mappedChats;
    resetCurrentChatView();
    if (typeof renderHistoryList === "function") renderHistoryList();
    console.info(`ROZEL: loaded ${mappedChats.length} cloud chat(s).`);
  }

  async function uploadMessageImage(chat, message, parsed) {
    const client = getClient();
    const dataUrl = parsed?.image;
    if (message._dbImagePath) return message._dbImagePath;
    if (!client || !activeUser || typeof dataUrl !== "string" || !dataUrl.startsWith("data:")) {
      return null;
    }

    const response = await fetch(dataUrl);
    if (!response.ok) throw new Error("Could not read the attached image.");
    const blob = await response.blob();
    const mime = blob.type || "application/octet-stream";
    const extension = mime === "image/jpeg" ? "jpg"
      : mime === "image/png" ? "png"
      : mime === "image/webp" ? "webp"
      : mime === "image/gif" ? "gif"
      : "bin";

    const chatId = chat.backendId || chat.id;
    const messageId = message._dbId || (message._dbId = makeUuid());
    const path = `${activeUser.id}/${chatId}/${messageId}.${extension}`;

    const { error } = await client.storage.from(BUCKET).upload(path, blob, {
      upsert: true,
      contentType: mime,
      cacheControl: "3600"
    });
    if (error) throw error;

    message._dbImagePath = path;
    message.imageMimeType = mime;
    message.imageName = message.imageName || `attachment.${extension}`;
    return path;
  }

  async function messageToRow(chat, message) {
    const role = message.role === "bot" ? "assistant" : message.role;
    if (role !== "user" && role !== "assistant") return null;

    if (!message._dbId) message._dbId = makeUuid();
    if (!message._dbCreatedAt) message._dbCreatedAt = new Date().toISOString();

    let content = String(message.content ?? "");
    let imagePath = message._dbImagePath || null;
    let imageName = message.imageName || null;
    let imageMimeType = message.imageMimeType || null;
    let parsed = null;

    try {
      parsed = JSON.parse(content);
    } catch (_) {
      parsed = null; // Ordinary message text, not a serialized image message.
    }

    if (parsed && typeof parsed === "object") {
      if (typeof parsed.image === "string" && parsed.image.startsWith("data:")) {
        // Upload before writing the message row. A Storage/RLS failure must not
        // silently put a large base64 image into the database content column.
        imagePath = await uploadMessageImage(chat, message, parsed);
        imageMimeType = message.imageMimeType || imageMimeType;
        imageName = message.imageName || imageName;
        content = JSON.stringify({ text: typeof parsed.text === "string" ? parsed.text : "" });
      } else if (imagePath) {
        // Signed URLs are temporary; persist the text and the private object path.
        content = JSON.stringify({ text: typeof parsed.text === "string" ? parsed.text : "" });
      }
    }

    return {
      id: message._dbId,
      chat_id: chat.backendId,
      role,
      content,
      image_path: imagePath,
      image_name: imageName,
      image_mime_type: imageMimeType,
      created_at: toIso(message._dbCreatedAt)
    };
  }

  async function removeRemoteChat(client, chatId) {
    const { data: messages, error: readError } = await client
      .from("messages")
      .select("id,image_path")
      .eq("chat_id", chatId);
    if (readError) throw readError;

    const paths = (messages || []).map(m => m.image_path).filter(Boolean);
    if (paths.length) {
      const { error } = await client.storage.from(BUCKET).remove(paths);
      if (error) console.warn("ROZEL: image cleanup warning:", error.message);
    }

    const { error: messageDeleteError } = await client.from("messages").delete().eq("chat_id", chatId);
    if (messageDeleteError) throw messageDeleteError;

    const { error: chatDeleteError } = await client.from("chats").delete().eq("id", chatId).eq("user_id", activeUser.id);
    if (chatDeleteError) throw chatDeleteError;
  }

  async function persistAccountHistory() {
    if (activeMode !== "account" || !activeUser) return;
    if (!accountHistoryReady) throw new Error("Cloud chat history has not finished loading. No changes were synced.");
    const client = getClient();
    if (!client) throw new Error("Supabase client is unavailable.");

    const keepIds = new Set();

    for (const chat of chatHistory) {
      if (!chat.backendId) {
        chat.backendId = /^[0-9a-f]{8}-[0-9a-f-]{27}$/i.test(String(chat.id))
          ? String(chat.id)
          : makeUuid();
      }

      keepIds.add(chat.backendId);

      const chatRow = {
        id: chat.backendId,
        user_id: activeUser.id,
        title: chat.title || "New Chat",
        title_generated: !!chat.titleGenerated,
        created_at: toIso(chat.createdAt || chat.id),
        updated_at: toIso(chat.updatedAt || Date.now())
      };

      const { error: chatError } = await client
        .from("chats")
        .upsert(chatRow, { onConflict: "id" });
      if (chatError) throw chatError;

      const messageRows = [];
      for (const message of (chat.messages || [])) {
        const row = await messageToRow(chat, message);
        if (row) messageRows.push(row);
      }

      if (messageRows.length) {
        const { error: messagesError } = await client
          .from("messages")
          .upsert(messageRows, { onConflict: "id" });
        if (messagesError) throw messagesError;
      }

      // Reconcile rows that were removed locally (for example, Clear Chat).
      const { data: existingMessages, error: existingMessagesError } = await client
        .from("messages")
        .select("id,image_path")
        .eq("chat_id", chat.backendId);
      if (existingMessagesError) throw existingMessagesError;

      const keepMessageIds = new Set(messageRows.map(row => row.id));
      const removedMessages = (existingMessages || []).filter(row => !keepMessageIds.has(row.id));
      if (removedMessages.length) {
        const removedIds = removedMessages.map(row => row.id);
        const { error: deleteMessagesError } = await client
          .from("messages")
          .delete()
          .eq("chat_id", chat.backendId)
          .in("id", removedIds);
        if (deleteMessagesError) throw deleteMessagesError;

        const removedImagePaths = removedMessages.map(row => row.image_path).filter(Boolean);
        if (removedImagePaths.length) {
          const { error: removeImagesError } = await client.storage.from(BUCKET).remove(removedImagePaths);
          if (removeImagesError) console.warn("ROZEL: removed-message image cleanup warning:", removeImagesError.message);
        }
      }
    }

    // Remove cloud chats deleted from the user's history list.
    const { data: remoteRows, error: remoteError } = await client
      .from("chats")
      .select("id")
      .eq("user_id", activeUser.id);
    if (remoteError) throw remoteError;

    for (const remote of (remoteRows || [])) {
      if (!keepIds.has(remote.id)) await removeRemoteChat(client, remote.id);
    }
  }

  function queueAccountSync() {
    if (activeMode !== "account" || !activeUser || !accountHistoryReady) return;
    clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
      syncQueue = syncQueue
        .then(() => persistAccountHistory())
        .catch(error => {
          console.error("ROZEL cloud history sync failed:", error);
          showSyncNotice(error?.message || "Chat sync failed. Check your connection and Storage setup.", true);
        });
    }, 450);
  }

  function activateAccountMode(user) {
    activeMode = "account";
    activeUser = user || window.ROZEL_USER || null;
    accountHistoryReady = false;
    attachAuthStateListener();

    if (!activeUser?.id) {
      showSyncNotice("Account session was not available. Please sign in again.", true);
      return Promise.reject(new Error("Account session is unavailable."));
    }

    clearTimeout(syncTimer);
    syncQueue = Promise.resolve();
    chatHistory = [];
    resetCurrentChatView();
    if (typeof renderHistoryList === "function") renderHistoryList();

    const promise = loadAccountHistory(activeUser)
      .then(() => {
        if (activeMode === "account") {
          accountHistoryReady = true;
          showSyncNotice("Your conversations are synced.");
        }
      })
      .catch(error => {
        accountHistoryReady = false;
        console.error("ROZEL cloud history load failed:", error);
        showSyncNotice(error?.message || "Could not load cloud conversations. Your existing cloud history was not changed.", true);
        throw error;
      });

    window.ROZEL_CHAT_SYNC_READY = promise;
    return promise;
  }

  function onModeChanged(event) {
    const detail = event.detail || {};
    if (detail.mode === "guest") {
      try {
        activateGuestMode();
        activationPromise = Promise.resolve();
      } catch (error) {
        activationPromise = Promise.reject(error);
      }
      window.ROZEL_CHAT_SYNC_READY = activationPromise;
    } else if (detail.mode === "account") {
      activationPromise = activateAccountMode(detail.user);
      window.ROZEL_CHAT_SYNC_READY = activationPromise;
    }
  }

  // Intercept only the app's chat-history key. Guest writes stay local;
  // authenticated writes schedule Supabase persistence without storing account
  // conversations in the browser's shared guest key.
  Storage.prototype.setItem = function(key, value) {
    if (this === window.localStorage && key === LEGACY_KEY) {
      if (activeMode === "guest" || window.ROZEL_MODE === "guest") {
        return originalSetItem.call(this, GUEST_KEY, value);
      }
      if (activeMode === "account" && window.ROZEL_MODE === "account") {
        queueAccountSync();
        return;
      }
    }
    return originalSetItem.call(this, key, value);
  };

  const originalGetItem = Storage.prototype.getItem;

  window.addEventListener("rozel:mode-changed", onModeChanged);

  // Wait for cloud history hydration before sends or chat opens. If loading fails,
  // block account writes rather than risking a sync from an empty local history.
  if (typeof window.sendMessage === "function") {
    const originalSendMessage = window.sendMessage;
    window.sendMessage = async function(...args) {
      // Guest conversations are device-local: never wait for Supabase or cloud hydration.
      if (activeMode === "guest" || window.ROZEL_MODE === "guest") {
        return originalSendMessage.apply(this, args);
      }

      // Only authenticated account mode requires cloud history to finish loading.
      if (activeMode === "account" || window.ROZEL_MODE === "account") {
        try {
          await (window.ROZEL_CHAT_SYNC_READY || Promise.resolve());
        } catch (_) {
          showSyncNotice("Cloud history could not be loaded. No message was sent; refresh and try again.", true);
          return;
        }
        if (activeMode === "account" && !accountHistoryReady) {
          showSyncNotice("Cloud history is not ready. Please refresh and try again.", true);
          return;
        }
      }

      // 'none' is also left unblocked here; the auth gate controls access to the app.
      return originalSendMessage.apply(this, args);
    };
  }

  if (typeof window.loadChat === "function") {
    const originalLoadChat = window.loadChat;
    window.loadChat = function(id, ...args) {
      if (activeMode !== "account") return originalLoadChat.call(this, id, ...args);
      const ready = window.ROZEL_CHAT_SYNC_READY || Promise.resolve();
      return ready
        .then(() => {
          if (accountHistoryReady) return originalLoadChat.call(this, id, ...args);
          showSyncNotice("Cloud history is not ready. Please refresh and try again.", true);
        })
        .catch(() => showSyncNotice("Could not load cloud history. Please refresh and try again.", true));
    };
  }

  window.ROZEL_CHAT_SYNC = {
    getMode: () => activeMode,
    syncNow: () => {
      if (activeMode !== "account") return Promise.resolve();
      if (!accountHistoryReady) return Promise.reject(new Error("Cloud history is not ready."));
      return syncQueue = syncQueue.then(() => persistAccountHistory());
    }
  };

  console.info("ROZEL: Phase 6 chat sync adapter loaded.");
})();