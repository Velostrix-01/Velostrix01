/* ROZEL AI — Advanced Settings
 * This module is intentionally separate from the chat engine. It uses the
 * existing Supabase auth client, theme functions and local chat store.
 */
(() => {
  'use strict';

  const KEYS = {
    tone: 'rozel_pref_tone',
    length: 'rozel_pref_length',
    context: 'rozel_pref_context_mode',
    enterSend: 'rozel_pref_enter_send',
    voiceEnabled: 'rozel_pref_voice_enabled',
    voiceLanguage: 'rozel_pref_voice_language',
    reduceMotion: 'rozel_pref_reduce_motion'
  };

  const DEFAULTS = {
    tone: 'adaptive',
    length: 'balanced',
    context: 'all',
    enterSend: 'true',
    voiceEnabled: 'true',
    voiceLanguage: 'en-IN',
    reduceMotion: 'false'
  };

  const read = (key, fallback) => {
    try {
      const value = localStorage.getItem(key);
      return value === null ? fallback : value;
    } catch (error) {
      console.warn('ROZEL settings: could not read a preference.', error);
      return fallback;
    }
  };

  const write = (key, value) => {
    try {
      localStorage.setItem(key, String(value));
      return true;
    } catch (error) {
      console.warn('ROZEL settings: could not save a preference.', error);
      notify('Could not save this setting. Check browser storage permissions.');
      return false;
    }
  };

  let overlay;
  let dialog;
  let previouslyFocused = null;
  let activePage = 'account';

  function notify(message, isError = false) {
    const node = document.getElementById('rozelSettingsNotice');
    if (!node) return;
    node.textContent = message;
    node.dataset.state = isError ? 'error' : 'success';
    node.classList.add('is-visible');
    window.clearTimeout(notify.timer);
    notify.timer = window.setTimeout(() => node.classList.remove('is-visible'), 2600);
  }

  function settingsMarkup() {
    return `
      <div id="rozelSettingsOverlay" hidden aria-hidden="true">
        <section class="rozel-settings-shell" id="rozelSettingsDialog" role="dialog" aria-modal="true" aria-labelledby="rozelSettingsTitle" tabindex="-1">
          <aside class="rozel-settings-sidebar">
            <div class="rozel-settings-brand">ROZEL AI<span>CONTROL CENTRE</span></div>
            <nav class="rozel-settings-nav" aria-label="Settings sections">
              <button type="button" data-settings-tab="account" aria-selected="true"><span class="nav-icon">◉</span><span>Account</span></button>
              <button type="button" data-settings-tab="ai" aria-selected="false"><span class="nav-icon">✳</span><span>AI</span></button>
              <button type="button" data-settings-tab="appearance" aria-selected="false"><span class="nav-icon">◐</span><span>Appearance</span></button>
              <button type="button" data-settings-tab="voice" aria-selected="false"><span class="nav-icon">◖</span><span>Voice</span></button>
              <button type="button" data-settings-tab="privacy" aria-selected="false"><span class="nav-icon">⌑</span><span>Privacy</span></button>
              <button type="button" data-settings-tab="about" aria-selected="false"><span class="nav-icon">ⓘ</span><span>About</span></button>
            </nav>
            <div class="rozel-settings-sidebar-foot">Personalise your ROZEL workspace.<br>Changes are saved on this device.</div>
          </aside>

          <main class="rozel-settings-main">
            <header class="rozel-settings-header">
              <div>
                <div class="rozel-settings-eyebrow">ROZEL / SETTINGS</div>
                <h2 id="rozelSettingsTitle">Account</h2>
                <p id="rozelSettingsSubtitle">Manage your profile and account access.</p>
              </div>
              <button class="rozel-settings-close" id="rozelSettingsClose" type="button" aria-label="Close settings">×</button>
            </header>

            <div class="rozel-settings-content">
              <section class="rozel-settings-page is-active" data-settings-page="account">
                <h3 class="rozel-settings-section-title">Your profile</h3>
                <p class="rozel-settings-section-description">Your ROZEL identity and sign-in status.</p>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-profile">
                    <div class="rozel-settings-avatar" id="rozelSettingsAvatar">R</div>
                    <div style="min-width:0; flex:1;">
                      <strong id="rozelSettingsAccountName">Guest session</strong>
                      <span id="rozelSettingsAccountEmail">Not signed in</span>
                    </div>
                    <span class="rozel-settings-badge" id="rozelSettingsAccountStatus">GUEST</span>
                  </div>
                  <div class="rozel-settings-field">
                    <label for="rozelSettingsDisplayName">Display name</label>
                    <input id="rozelSettingsDisplayName" type="text" maxlength="60" autocomplete="name" placeholder="Enter your name">
                  </div>
                  <div class="rozel-settings-inline" style="margin-top:12px;">
                    <button class="rozel-settings-btn primary" id="rozelSettingsSaveProfile" type="button">Save profile</button>
                    <span id="rozelSettingsProfileHint" class="rozel-settings-note" style="margin:0 !important;">Account profile changes are saved to your ROZEL account.</span>
                  </div>
                </div>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-card-head"><h4>Account access</h4><span class="rozel-settings-badge" id="rozelSettingsAuthBadge">GUEST MODE</span></div>
                  <p id="rozelSettingsAuthDescription">You are exploring ROZEL as a guest. Sign in to access account-based features.</p>
                  <div class="rozel-settings-inline" style="margin-top:14px;">
                    <button class="rozel-settings-btn primary" id="rozelSettingsSignIn" type="button">Sign in / Create account</button>
                    <button class="rozel-settings-btn danger" id="rozelSettingsSignOut" type="button" hidden>Sign out</button>
                  </div>
                </div>
              </section>

              <section class="rozel-settings-page" data-settings-page="ai">
                <h3 class="rozel-settings-section-title">AI behaviour</h3>
                <p class="rozel-settings-section-description">Set the default response style ROZEL should follow for new messages.</p>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-field" style="margin-top:0;">
                    <label for="rozelSettingsTone">Conversation style</label>
                    <select id="rozelSettingsTone">
                      <option value="adaptive">Adaptive — match my tone</option>
                      <option value="professional">Professional</option>
                      <option value="casual">Casual and conversational</option>
                      <option value="technical">Technical and precise</option>
                      <option value="creative">Creative and expressive</option>
                    </select>
                  </div>
                  <div class="rozel-settings-field">
                    <label for="rozelSettingsLength">Response detail</label>
                    <select id="rozelSettingsLength">
                      <option value="balanced">Balanced</option>
                      <option value="concise">Concise</option>
                      <option value="detailed">Detailed</option>
                    </select>
                  </div>
                </div>
                <h3 class="rozel-settings-section-title" style="margin-top:22px;">Conversation context</h3>
                <p class="rozel-settings-section-description">Choose how much of the currently open chat is sent with each new request.</p>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-field" style="margin-top:0;">
                    <label for="rozelSettingsContext">Context included</label>
                    <select id="rozelSettingsContext">
                      <option value="all">Full current conversation</option>
                      <option value="last20">Most recent 20 messages</option>
                      <option value="none">Only the latest message</option>
                    </select>
                  </div>
                  <p class="rozel-settings-note">This controls context from the open conversation only. It does not create long-term personal memory or delete saved chat history.</p>
                </div>
              </section>

              <section class="rozel-settings-page" data-settings-page="appearance">
                <h3 class="rozel-settings-section-title">Appearance</h3>
                <p class="rozel-settings-section-description">Personalise the accent colour and motion effects in your ROZEL workspace.</p>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-card-head"><h4>Accent colour</h4><span class="rozel-settings-badge">LIVE PREVIEW</span></div>
                  <div class="rozel-settings-swatches" aria-label="Accent colour presets">
                    <button class="rozel-settings-swatch" type="button" data-accent="#8a1e49" style="background:#8a1e49" aria-label="Rose" aria-pressed="false"></button>
                    <button class="rozel-settings-swatch" type="button" data-accent="#2864d7" style="background:#2864d7" aria-label="Blue" aria-pressed="false"></button>
                    <button class="rozel-settings-swatch" type="button" data-accent="#7042c8" style="background:#7042c8" aria-label="Violet" aria-pressed="false"></button>
                    <button class="rozel-settings-swatch" type="button" data-accent="#16845b" style="background:#16845b" aria-label="Emerald" aria-pressed="false"></button>
                    <button class="rozel-settings-swatch" type="button" data-accent="#b36a19" style="background:#b36a19" aria-label="Amber" aria-pressed="false"></button>
                    <button class="rozel-settings-swatch" type="button" data-accent="#c13d63" style="background:#c13d63" aria-label="Crimson" aria-pressed="false"></button>
                  </div>
                  <div class="rozel-settings-inline" style="margin-top:17px;">
                    <label class="rozel-settings-label" for="rozelSettingsCustomAccent">Custom colour</label>
                    <input class="rozel-settings-color-input" id="rozelSettingsCustomAccent" type="color" value="#8a1e49" aria-label="Choose custom accent colour">
                    <button class="rozel-settings-btn" id="rozelSettingsResetTheme" type="button">Reset theme</button>
                  </div>
                </div>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-toggle-row">
                    <div class="rozel-settings-toggle-copy"><strong>Reduce motion</strong><small>Minimise interface animations and transitions.</small></div>
                    <label class="rozel-settings-switch"><input id="rozelSettingsReduceMotion" type="checkbox"><span></span></label>
                  </div>
                </div>
              </section>

              <section class="rozel-settings-page" data-settings-page="voice">
                <h3 class="rozel-settings-section-title">Voice & input</h3>
                <p class="rozel-settings-section-description">Configure the browser speech-recognition feature used by the microphone button.</p>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-toggle-row">
                    <div class="rozel-settings-toggle-copy"><strong>Enable voice input</strong><small>Show the microphone control when browser support is available.</small></div>
                    <label class="rozel-settings-switch"><input id="rozelSettingsVoiceEnabled" type="checkbox"><span></span></label>
                  </div>
                  <div class="rozel-settings-field">
                    <label for="rozelSettingsVoiceLanguage">Speech recognition language</label>
                    <select id="rozelSettingsVoiceLanguage">
                      <option value="en-IN">English (India)</option>
                      <option value="hi-IN">Hindi (India)</option>
                      <option value="ur-PK">Urdu</option>
                      <option value="en-US">English (United States)</option>
                    </select>
                  </div>
                  <p class="rozel-settings-note">Availability and language accuracy depend on the browser and device. This setting does not enable spoken AI replies; text-to-speech is not present in the uploaded code.</p>
                </div>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-toggle-row">
                    <div class="rozel-settings-toggle-copy"><strong>Press Enter to send</strong><small>Use Shift + Enter to add a new line.</small></div>
                    <label class="rozel-settings-switch"><input id="rozelSettingsEnterSend" type="checkbox"><span></span></label>
                  </div>
                </div>
              </section>

              <section class="rozel-settings-page" data-settings-page="privacy">
                <h3 class="rozel-settings-section-title">Privacy & data</h3>
                <p class="rozel-settings-section-description">Manage temporary conversations and the chat history stored by this browser.</p>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-card-head"><h4>Temporary chat</h4><span class="rozel-settings-badge">NO LOCAL HISTORY</span></div>
                  <p>Start a one-time conversation. ROZEL's existing Temporary Chat mode prevents that conversation from being added to the normal chat history.</p>
                  <button class="rozel-settings-btn primary" id="rozelSettingsStartTemporary" type="button" style="margin-top:14px;">Start temporary chat</button>
                </div>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-card-head"><h4>Local chat history</h4><span class="rozel-settings-badge" id="rozelSettingsChatCount">0 CHATS</span></div>
                  <p>Remove the chat list stored in this browser. This action does not send a deletion request for any server-side or account-synced copy.</p>
                  <button class="rozel-settings-btn danger" id="rozelSettingsClearHistory" type="button" style="margin-top:14px;">Clear this device's chat history</button>
                </div>
                <p class="rozel-settings-note">Account synchronisation is handled separately by your chat-sync integration. The uploaded files do not expose a server-side delete operation, so this panel only clears the local browser copy.</p>
              </section>

              <section class="rozel-settings-page" data-settings-page="about">
                <h3 class="rozel-settings-section-title">About ROZEL AI</h3>
                <p class="rozel-settings-section-description">Your AI space, configured around your workflow.</p>
                <div class="rozel-settings-card">
                  <div class="rozel-settings-profile">
                    <div class="rozel-settings-avatar">R</div>
                    <div><strong>ROZEL AI</strong><span>Advanced AI-powered assistant</span></div>
                  </div>
                  <p style="margin-top:15px;">ROZEL AI helps with learning, coding, creativity, research, business ideas and everyday problem-solving.</p>
                  <p class="rozel-settings-note">Settings and preferences are stored in this browser unless a feature explicitly saves data to your ROZEL account.</p>
                </div>
              </section>
              <div id="rozelSettingsNotice" role="status" aria-live="polite"></div>
            </div>
          </main>
        </section>
      </div>`;
  }

  function addPanel() {
    if (document.getElementById('rozelSettingsOverlay')) return;
    document.body.insertAdjacentHTML('beforeend', settingsMarkup());
    overlay = document.getElementById('rozelSettingsOverlay');
    dialog = document.getElementById('rozelSettingsDialog');
  }

  function mode() {
    return window.ROZEL_AUTH?.getMode?.() || window.ROZEL_MODE || 'none';
  }

  function user() {
    return window.ROZEL_AUTH?.getUser?.() || window.ROZEL_USER || null;
  }

  function refreshAccount() {
    const currentMode = mode();
    const currentUser = user();
    const isAccount = currentMode === 'account' && !!currentUser;
    const isGuest = currentMode === 'guest';
    const displayName = currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || (currentUser?.email ? currentUser.email.split('@')[0] : 'Guest session');
    const email = currentUser?.email || (isGuest ? 'This session is stored on this device.' : 'Not signed in');

    const nameEl = document.getElementById('rozelSettingsAccountName');
    const emailEl = document.getElementById('rozelSettingsAccountEmail');
    const statusEl = document.getElementById('rozelSettingsAccountStatus');
    const badgeEl = document.getElementById('rozelSettingsAuthBadge');
    const avatarEl = document.getElementById('rozelSettingsAvatar');
    const nameInput = document.getElementById('rozelSettingsDisplayName');
    const saveButton = document.getElementById('rozelSettingsSaveProfile');
    const hint = document.getElementById('rozelSettingsProfileHint');
    const signIn = document.getElementById('rozelSettingsSignIn');
    const signOut = document.getElementById('rozelSettingsSignOut');
    const description = document.getElementById('rozelSettingsAuthDescription');

    if (nameEl) nameEl.textContent = displayName;
    if (emailEl) emailEl.textContent = email;
    if (statusEl) statusEl.textContent = isAccount ? 'ACCOUNT' : isGuest ? 'GUEST' : 'OFFLINE';
    if (badgeEl) badgeEl.textContent = isAccount ? 'SIGNED IN' : isGuest ? 'GUEST MODE' : 'NOT SIGNED IN';
    if (avatarEl) avatarEl.textContent = (displayName || 'R').trim().charAt(0).toUpperCase();
    if (nameInput && document.activeElement !== nameInput) nameInput.value = currentUser?.user_metadata?.full_name || currentUser?.user_metadata?.name || '';
    if (nameInput) nameInput.disabled = !isAccount;
    if (saveButton) saveButton.disabled = !isAccount;
    if (hint) hint.textContent = isAccount ? 'Your name will be saved to your ROZEL account.' : 'Sign in to edit your account profile.';
    if (signIn) signIn.hidden = isAccount;
    if (signOut) signOut.hidden = !isAccount;
    if (description) description.textContent = isAccount
      ? 'You are signed in. Your account is connected to the ROZEL authentication service.'
      : isGuest
        ? 'You are exploring ROZEL as a guest. Sign in to use your account across devices.'
        : 'Sign in or continue as a guest to use ROZEL AI.';
  }

  const PAGE_COPY = {
    account: ['Account', 'Manage your profile and account access.'],
    ai: ['AI preferences', 'Tune how ROZEL responds and uses conversation context.'],
    appearance: ['Appearance', 'Adjust the look and motion of your workspace.'],
    voice: ['Voice & input', 'Configure microphone input and keyboard behaviour.'],
    privacy: ['Privacy & data', 'Manage temporary conversations and local chat records.'],
    about: ['About', 'Product information and settings details.']
  };

  function showPage(name) {
    if (!PAGE_COPY[name]) return;
    activePage = name;
    document.querySelectorAll('[data-settings-tab]').forEach(button => {
      button.setAttribute('aria-selected', button.dataset.settingsTab === name ? 'true' : 'false');
    });
    document.querySelectorAll('[data-settings-page]').forEach(page => {
      page.classList.toggle('is-active', page.dataset.settingsPage === name);
    });
    const [title, subtitle] = PAGE_COPY[name];
    document.getElementById('rozelSettingsTitle').textContent = title;
    document.getElementById('rozelSettingsSubtitle').textContent = subtitle;
  }

  function openSettings() {
    if (!overlay) return;
    previouslyFocused = document.activeElement;
    overlay.hidden = false;
    requestAnimationFrame(() => {
      overlay.classList.add('is-open');
      overlay.setAttribute('aria-hidden', 'false');
      dialog?.focus();
    });
    refreshAccount();
    refreshChatCount();
    showPage(activePage || 'account');
    syncControls();
  }

  function closeSettings() {
    if (!overlay) return;
    overlay.classList.remove('is-open');
    overlay.setAttribute('aria-hidden', 'true');
    window.setTimeout(() => {
      if (!overlay.classList.contains('is-open')) overlay.hidden = true;
    }, 230);
    if (previouslyFocused && typeof previouslyFocused.focus === 'function') previouslyFocused.focus();
  }

  function syncControls() {
    const get = (key, fallback) => read(key, fallback);
    document.getElementById('rozelSettingsTone').value = get(KEYS.tone, DEFAULTS.tone);
    document.getElementById('rozelSettingsLength').value = get(KEYS.length, DEFAULTS.length);
    document.getElementById('rozelSettingsContext').value = get(KEYS.context, DEFAULTS.context);
    document.getElementById('rozelSettingsEnterSend').checked = get(KEYS.enterSend, DEFAULTS.enterSend) === 'true';
    document.getElementById('rozelSettingsVoiceEnabled').checked = get(KEYS.voiceEnabled, DEFAULTS.voiceEnabled) === 'true';
    document.getElementById('rozelSettingsVoiceLanguage').value = get(KEYS.voiceLanguage, DEFAULTS.voiceLanguage);
    document.getElementById('rozelSettingsReduceMotion').checked = get(KEYS.reduceMotion, DEFAULTS.reduceMotion) === 'true';
    applyReduceMotion();
    applyVoiceSettings();
    refreshAccentUi();
  }

  function refreshAccentUi() {
    let current = '#8a1e49';
    try {
      const saved = localStorage.getItem('rozel_theme_color');
      if (saved) {
        const probe = document.createElement('div');
        probe.style.color = saved;
        document.body.appendChild(probe);
        const computed = getComputedStyle(probe).color;
        probe.remove();
        const rgb = computed.match(/\d+/g);
        if (rgb?.length >= 3) current = '#' + rgb.slice(0, 3).map(n => Number(n).toString(16).padStart(2, '0')).join('');
      }
    } catch (_) {}
    const picker = document.getElementById('rozelSettingsCustomAccent');
    if (picker) picker.value = current;
    document.querySelectorAll('[data-accent]').forEach(button => {
      button.setAttribute('aria-pressed', button.dataset.accent.toLowerCase() === current.toLowerCase() ? 'true' : 'false');
    });
  }

  function applyAccent(color) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) return;
    if (typeof window.applyThemeFromColor === 'function') {
      const applied = window.applyThemeFromColor(color);
      if (applied) {
        refreshAccentUi();
        notify('Accent colour updated.');
      } else notify('That colour could not be applied.', true);
    } else {
      notify('Theme controller was not found. Refresh ROZEL and try again.', true);
    }
  }

  function applyReduceMotion() {
    const enabled = read(KEYS.reduceMotion, DEFAULTS.reduceMotion) === 'true';
    document.documentElement.classList.toggle('rozel-reduce-motion', enabled);
  }

  function applyVoiceSettings() {
    const enabled = read(KEYS.voiceEnabled, DEFAULTS.voiceEnabled) === 'true';
    const language = read(KEYS.voiceLanguage, DEFAULTS.voiceLanguage);
    const mic = document.getElementById('micBtn');
    if (mic) mic.hidden = !enabled;
    try {
      if (typeof recognition !== 'undefined' && recognition) recognition.lang = language;
    } catch (error) {
      console.warn('ROZEL settings: voice language could not be applied.', error);
    }
  }

  async function saveProfile() {
    const auth = window.ROZEL_AUTH;
    const currentUser = user();
    if (mode() !== 'account' || !currentUser || !auth?.client?.auth?.updateUser) {
      notify('Sign in to update your profile.', true);
      return;
    }
    const input = document.getElementById('rozelSettingsDisplayName');
    const name = (input?.value || '').trim();
    if (!name) {
      notify('Enter a display name first.', true);
      input?.focus();
      return;
    }
    const button = document.getElementById('rozelSettingsSaveProfile');
    button.disabled = true;
    button.textContent = 'Saving…';
    try {
      const { data, error } = await auth.client.auth.updateUser({ data: { full_name: name } });
      if (error) throw error;
      const updatedUser = data?.user || { ...currentUser, user_metadata: { ...(currentUser.user_metadata || {}), full_name: name } };
      window.ROZEL_USER = updatedUser;
      refreshAccount();
      notify('Profile updated.');
      window.dispatchEvent(new CustomEvent('rozel:account-state-changed', { detail: { mode: mode(), user: updatedUser } }));
    } catch (error) {
      console.error('ROZEL profile update failed:', error);
      notify(error?.message || 'Could not update the profile.', true);
    } finally {
      button.disabled = false;
      button.textContent = 'Save profile';
    }
  }

  async function signOut() {
    const auth = window.ROZEL_AUTH;
    if (mode() !== 'account' || !auth?.client?.auth?.signOut) {
      notify('No signed-in account is available.', true);
      return;
    }
    const button = document.getElementById('rozelSettingsSignOut');
    button.disabled = true;
    button.textContent = 'Signing out…';
    try {
      const { error } = await auth.client.auth.signOut();
      if (error) throw error;
      closeSettings();
      // The existing auth.js SIGNED_OUT listener returns the app to its welcome gate.
    } catch (error) {
      console.error('ROZEL sign out failed:', error);
      notify(error?.message || 'Could not sign out.', true);
    } finally {
      button.disabled = false;
      button.textContent = 'Sign out';
    }
  }

  function refreshChatCount() {
    let count = 0;
    try {
      if (typeof chatHistory !== 'undefined' && Array.isArray(chatHistory)) count = chatHistory.length;
      else {
        const stored = JSON.parse(localStorage.getItem('rozel_chats') || '[]');
        count = Array.isArray(stored) ? stored.length : 0;
      }
    } catch (_) {}
    const badge = document.getElementById('rozelSettingsChatCount');
    if (badge) badge.textContent = `${count} ${count === 1 ? 'CHAT' : 'CHATS'}`;
  }

  function clearLocalHistory() {
    const confirmed = window.confirm('Clear the chat history stored on this device? This cannot be undone from this browser. Any server-side or account-synced copy is not deleted by this action.');
    if (!confirmed) return;
    try {
      if (typeof chatHistory !== 'undefined' && Array.isArray(chatHistory)) chatHistory.splice(0, chatHistory.length);
      if (typeof currentMessages !== 'undefined' && Array.isArray(currentMessages)) currentMessages.splice(0, currentMessages.length);
      if (typeof currentChatId !== 'undefined') currentChatId = null;
      localStorage.removeItem('rozel_chats');
      if (typeof renderHistoryList === 'function') renderHistoryList();
      if (typeof startNewChat === 'function') startNewChat(false);
      window.dispatchEvent(new CustomEvent('rozel:local-history-cleared'));
      refreshChatCount();
      notify('This device’s local chat history was cleared.');
    } catch (error) {
      console.error('ROZEL local history clear failed:', error);
      notify('Could not clear local history.', true);
    }
  }

  function bind() {
    const gear = document.getElementById('rozelSettingsOpen');
    gear?.addEventListener('click', openSettings);
    document.getElementById('rozelSettingsClose')?.addEventListener('click', closeSettings);
    overlay?.addEventListener('click', event => {
      if (event.target === overlay) closeSettings();
    });
    document.querySelectorAll('[data-settings-tab]').forEach(button => {
      button.addEventListener('click', () => showPage(button.dataset.settingsTab));
    });

    document.getElementById('rozelSettingsSignIn')?.addEventListener('click', () => {
      closeSettings();
      if (typeof window.ROZEL_OPEN_SIGN_IN === 'function') window.ROZEL_OPEN_SIGN_IN();
      else window.ROZEL_SHOW_WELCOME?.();
    });
    document.getElementById('rozelSettingsSignOut')?.addEventListener('click', signOut);
    document.getElementById('rozelSettingsSaveProfile')?.addEventListener('click', saveProfile);

    document.getElementById('rozelSettingsTone')?.addEventListener('change', event => write(KEYS.tone, event.target.value));
    document.getElementById('rozelSettingsLength')?.addEventListener('change', event => write(KEYS.length, event.target.value));
    document.getElementById('rozelSettingsContext')?.addEventListener('change', event => {
      write(KEYS.context, event.target.value);
      notify('Conversation context preference saved.');
    });
    document.getElementById('rozelSettingsEnterSend')?.addEventListener('change', event => write(KEYS.enterSend, event.target.checked));
    document.getElementById('rozelSettingsVoiceEnabled')?.addEventListener('change', event => {
      write(KEYS.voiceEnabled, event.target.checked);
      applyVoiceSettings();
    });
    document.getElementById('rozelSettingsVoiceLanguage')?.addEventListener('change', event => {
      write(KEYS.voiceLanguage, event.target.value);
      applyVoiceSettings();
      notify('Speech language updated.');
    });
    document.getElementById('rozelSettingsReduceMotion')?.addEventListener('change', event => {
      write(KEYS.reduceMotion, event.target.checked);
      applyReduceMotion();
    });

    document.querySelectorAll('[data-accent]').forEach(button => {
      button.addEventListener('click', () => applyAccent(button.dataset.accent));
    });
    document.getElementById('rozelSettingsCustomAccent')?.addEventListener('input', event => applyAccent(event.target.value));
    document.getElementById('rozelSettingsResetTheme')?.addEventListener('click', () => {
      if (typeof window.resetTheme === 'function') {
        window.resetTheme();
        refreshAccentUi();
        notify('Default theme restored.');
      } else notify('Theme reset function was not found.', true);
    });

    document.getElementById('rozelSettingsStartTemporary')?.addEventListener('click', () => {
      closeSettings();
      if (typeof window.startNewChat === 'function') window.startNewChat(true);
      else notify('Temporary Chat is not available right now.', true);
    });
    document.getElementById('rozelSettingsClearHistory')?.addEventListener('click', clearLocalHistory);

    document.addEventListener('keydown', event => {
      if (!overlay || overlay.hidden || !overlay.classList.contains('is-open')) return;
      if (event.key === 'Escape') {
        event.preventDefault();
        closeSettings();
      }
      if (event.key === 'Tab' && dialog) {
        const focusable = [...dialog.querySelectorAll('button:not([disabled]):not([hidden]), input:not([disabled]):not([hidden]), select:not([disabled]):not([hidden]), [tabindex="0"]')]
          .filter(element => element.offsetParent !== null);
        if (!focusable.length) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault(); last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault(); first.focus();
        }
      }
    });

    const input = document.getElementById('user-input');
    input?.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || event.shiftKey || event.isComposing) return;
      if (read(KEYS.enterSend, DEFAULTS.enterSend) !== 'true') return;
      event.preventDefault();
      if (typeof window.handleMainAction === 'function') window.handleMainAction();
    });

    window.addEventListener('rozel:account-state-changed', refreshAccount);
    window.addEventListener('rozel:mode-changed', refreshAccount);
  }

  function boot() {
    addPanel();
    bind();
    syncControls();
    refreshAccount();
    refreshChatCount();
  }

  window.ROZEL_SETTINGS = {
    open: openSettings,
    close: closeSettings,
    getContextMode: () => read(KEYS.context, DEFAULTS.context),
    getPromptInstruction: () => {
      const tone = read(KEYS.tone, DEFAULTS.tone);
      const length = read(KEYS.length, DEFAULTS.length);
      const toneRules = {
        adaptive: 'Match the user’s language, tone and level of formality naturally.',
        professional: 'Use a professional, composed and precise communication style.',
        casual: 'Use a relaxed, conversational and approachable communication style.',
        technical: 'Prioritise technical precision, explicit assumptions and domain-specific terminology.',
        creative: 'Use a creative, expressive and original communication style while remaining clear.'
      };
      const lengthRules = {
        balanced: 'Use a balanced level of detail. Be complete without unnecessary padding.',
        concise: 'Prefer concise answers. Keep only information that materially helps answer the request.',
        detailed: 'Provide detailed explanations, practical steps and relevant examples where useful.'
      };
      return `\n\n# User response preferences\n${toneRules[tone] || toneRules.adaptive}\n${lengthRules[length] || lengthRules.balanced}`;
    }
  };

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot, { once: true });
  else boot();
})();
