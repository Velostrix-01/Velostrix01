/* ROZEL AI — Entry choice + guest confirmation + Supabase email/password auth.
   Guest mode does not create an anonymous Supabase user. */
(() => {
  'use strict';

  const CONFIG = window.ROZEL_SUPABASE_CONFIG || {};
  const GUEST_SESSION_KEY = 'rozel_guest_session';
  const sdk = window.supabase;
  const hasSupabaseConfig = !!(CONFIG.url && CONFIG.publishableKey && sdk?.createClient);
  let client = null;
  let screen = 'welcome';
  let mode = 'login';
  let currentUser = null;
  let recoveryMode = false;
  let returnToGuestAfterAuth = false;

  if (hasSupabaseConfig) {
    client = sdk.createClient(CONFIG.url, CONFIG.publishableKey, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
    });
  }

  function buildGate() {
    const gate = document.createElement('div');
    gate.id = 'rozelEntryGate';
    gate.setAttribute('aria-hidden', 'false');
    gate.innerHTML = `
      <section class="rozel-desktop-intro" id="rozelDesktopIntro" aria-label="Rozel introduction">
        <div class="rozel-desktop-hero">
          <img src="./rozel-welcome-bg.jpg" alt="ROZEL — Your AI, Your Space" fetchpriority="high">
        </div>
        <div class="rozel-desktop-intro-action">
          <button class="rozel-desktop-continue" id="rozelDesktopContinue" type="button">Continue</button>
        </div>
      </section>

      <main class="rozel-entry-card" id="rozelEntryCard">
        <section id="rozelWelcomeView">
          <h2 class="rozel-entry-heading">Welcome to <span class="rozel-brand-gradient">Rozel AI</span></h2>
          <p class="rozel-entry-subheading">Your AI space starts here. Choose how you’d like to continue.</p>
          <button class="rozel-entry-choice rozel-entry-choice-primary" id="rozelChooseLogin" type="button">
            <span class="rozel-entry-choice-title">Sign in / Create account</span>
            <span class="rozel-entry-choice-description">Save your conversations and access them across devices</span>
          </button>
          <button class="rozel-entry-choice rozel-entry-choice-secondary" id="rozelChooseGuest" type="button">
            <span class="rozel-entry-choice-title">Explore as Guest</span>
            <span class="rozel-entry-choice-description">Start chatting instantly — no account needed</span>
          </button>
          <p class="rozel-entry-footnote">Guest conversations are saved on this device only.</p>
        </section>

        <section id="rozelAuthView" hidden>
          
          <h2 class="rozel-entry-heading" id="rozelAuthTitle">Welcome back</h2>
          <p class="rozel-entry-subheading" id="rozelAuthDescription">Pick up where you left off in your personal AI space.</p>
          <p class="rozel-auth-loading" id="rozelAuthLoading" hidden></p>
          <div class="rozel-auth-message" id="rozelAuthMessage" role="status" aria-live="polite"></div>
          <form class="rozel-auth-form" id="rozelAuthForm">
            <label class="rozel-auth-field" id="rozelAuthNameField" hidden><span>Full name</span><input id="rozelAuthName" type="text" autocomplete="name" placeholder="Your name"></label>
            <label class="rozel-auth-field" id="rozelAuthEmailField"><span>Email address</span><input id="rozelAuthEmail" type="email" autocomplete="email" required placeholder="you@example.com"></label>
            <label class="rozel-auth-field" id="rozelAuthPasswordField"><span>Password</span><input id="rozelAuthPassword" type="password" minlength="8" autocomplete="current-password" required placeholder="At least 8 characters"></label>
            <label class="rozel-auth-field" id="rozelAuthConfirmField" hidden><span>Confirm password</span><input id="rozelAuthConfirm" type="password" minlength="8" autocomplete="new-password" placeholder="Re-enter your password"></label>
            <button class="rozel-auth-submit" id="rozelAuthSubmit" type="submit">Sign in</button>
          </form>
          <div class="rozel-auth-links">
            <button class="rozel-auth-link" id="rozelAuthToggleMode" type="button">New to Rozel? Create an account</button>
            <button class="rozel-auth-link" id="rozelAuthForgot" type="button">Forgot password?</button>
          </div>
    <button class="rozel-auth-back" id="rozelAuthBack" type="button">← Back</button>
        </section>
      </main>
    `;
    document.body.appendChild(gate);

    const confirm = document.createElement('div');
    confirm.id = 'rozelGuestConfirm';
    confirm.setAttribute('aria-hidden', 'true');
    confirm.innerHTML = `
      <section class="rozel-guest-confirm-card" role="dialog" aria-modal="true" aria-labelledby="rozelGuestConfirmTitle">
        <h2 id="rozelGuestConfirmTitle">Continue as Guest?</h2>
        <p>Your conversations will be saved only on this device. They won't be stored in your Rozel account or synced across devices.</p>
        <div class="rozel-guest-confirm-actions">
          <button id="rozelGuestBack" type="button">Go Back</button>
          <button id="rozelGuestContinue" type="button">Continue</button>
        </div>
      </section>`;
    document.body.appendChild(confirm);
  }

  function byId(id) { return document.getElementById(id); }
  function hasRememberedGuestSession() {
    try { return localStorage.getItem(GUEST_SESSION_KEY) === '1'; }
    catch (error) { console.warn('ROZEL: could not read guest-session preference.', error); return false; }
  }
  function rememberGuestSession(remember) {
    try {
      if (remember) localStorage.setItem(GUEST_SESSION_KEY, '1');
      else localStorage.removeItem(GUEST_SESSION_KEY);
    } catch (error) {
      console.warn('ROZEL: could not update guest-session preference.', error);
    }
  }
  function setMessage(text, type = '') {
    const node = byId('rozelAuthMessage');
    if (!node) return;
    node.textContent = text || '';
    node.className = text ? `rozel-auth-message show ${type}` : 'rozel-auth-message';
  }
  function showGate() {
    const gate = byId('rozelEntryGate');
    gate?.classList.remove('rozel-entry-hidden');
    gate?.setAttribute('aria-hidden', 'false');
    document.body.classList.add('rozel-entry-lock');
  }
  function hideGate() {
    const gate = byId('rozelEntryGate');
    gate?.classList.add('rozel-entry-hidden');
    gate?.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('rozel-entry-lock');
    byId('rozelGuestConfirm')?.classList.remove('show');
    byId('rozelGuestConfirm')?.setAttribute('aria-hidden', 'true');
  }
  function showIntro() {
    screen = 'intro';
    byId('rozelDesktopIntro').hidden = false;
    byId('rozelEntryCard').hidden = true;
    byId('rozelEntryGate').classList.remove('rozel-desktop-welcome-active', 'rozel-auth-active');
    showGate();
  }
  function showWelcome() {
    screen = 'welcome';
    byId('rozelDesktopIntro').hidden = true;
    byId('rozelEntryCard').hidden = false;
    byId('rozelEntryGate').classList.add('rozel-desktop-welcome-active');
    byId('rozelEntryGate').classList.remove('rozel-auth-active');
    byId('rozelWelcomeView').hidden = false;
    byId('rozelAuthView').hidden = true;
    setMessage('');
    showGate();
  }
  window.ROZEL_SHOW_WELCOME = showWelcome;
  function showInitialScreen() {
    if (window.matchMedia && window.matchMedia('(min-width: 900px)').matches) showIntro();
    else showWelcome();
  }
  function showAuth(nextMode = 'login', options = {}) {
    if (!options.preserveGuest) rememberGuestSession(false);
    screen = 'auth';
    mode = nextMode;
    byId('rozelDesktopIntro').hidden = true;
    byId('rozelEntryCard').hidden = false;
    byId('rozelEntryGate').classList.add('rozel-desktop-welcome-active', 'rozel-auth-active');
    byId('rozelWelcomeView').hidden = true;
    byId('rozelAuthView').hidden = false;
    byId('rozelAuthForm').reset();
    setMessage('');
    renderAuthMode();
    showGate();
  }

  function renderAuthMode() {
    const title = byId('rozelAuthTitle');
    const desc = byId('rozelAuthDescription');
    const nameField = byId('rozelAuthNameField');
    const emailField = byId('rozelAuthEmailField');
    const passField = byId('rozelAuthPasswordField');
    const confirmField = byId('rozelAuthConfirmField');
    const submit = byId('rozelAuthSubmit');
    const toggle = byId('rozelAuthToggleMode');
    const forgot = byId('rozelAuthForgot');
    const isSignup = mode === 'signup';
    const isForgot = mode === 'forgot';
    const isUpdate = mode === 'update';

    title.textContent = isSignup ? 'Create your account' : isForgot ? 'Reset your password' : isUpdate ? 'Choose a new password' : 'Welcome back';
    desc.textContent = isSignup ? 'Create your Rozel account and sync future conversations across your devices.' : isForgot ? 'We will email you a password reset link.' : isUpdate ? 'Enter a new password for your account.' : 'Pick up where you left off in your personal AI space.';
    nameField.hidden = !isSignup;
    emailField.hidden = isUpdate;
    passField.hidden = isForgot;
    confirmField.hidden = !isSignup;
    byId('rozelAuthName').required = isSignup;
    byId('rozelAuthEmail').required = !isUpdate;
    byId('rozelAuthPassword').required = !isForgot;
    byId('rozelAuthConfirm').required = isSignup;
    byId('rozelAuthPassword').autocomplete = isSignup || isUpdate ? 'new-password' : 'current-password';
    byId('rozelAuthPassword').placeholder = isSignup || isUpdate ? 'At least 8 characters' : 'Enter your password';
    submit.textContent = isSignup ? 'Create account' : isForgot ? 'Send reset link' : isUpdate ? 'Update password' : 'Sign in';
    toggle.hidden = isForgot || isUpdate;
    toggle.textContent = isSignup ? 'Already registered? Sign in' : 'New to Rozel? Create an account';
    forgot.hidden = mode !== 'login';
  }
  function setBusy(busy) {
    const btn = byId('rozelAuthSubmit');
    btn.disabled = !!busy;
    if (busy) btn.textContent = 'Please wait…';
    else renderAuthMode();
  }
  function setModeState(nextMode, user = null) {
    currentUser = user;
    window.ROZEL_MODE = nextMode;
    window.ROZEL_USER = user;
    window.ROZEL_AUTH = {
      client,
      getMode: () => window.ROZEL_MODE || 'none',
      getUser: () => window.ROZEL_USER || null,
      isGuest: () => window.ROZEL_MODE === 'guest'
    };
    const guestCta = byId('guestAccountCta');
    if (guestCta) guestCta.hidden = nextMode !== 'guest';
    const bar = byId('rozelAccountBar');
    if (bar) bar.hidden = nextMode !== 'account';
    const email = byId('rozelAccountEmail');
    if (email) email.textContent = user?.email || '';
  }
  function enterGuest() {
    returnToGuestAfterAuth = false;
    rememberGuestSession(true);
    setModeState('guest', null);
    hideGate();
    // Guest conversations stay in the local-only chat store; this flag only restores the guest choice after reload.
    window.dispatchEvent(new CustomEvent('rozel:mode-changed', { detail: { mode: 'guest' } }));
  }
  function enterAccount(user) {
    returnToGuestAfterAuth = false;
    rememberGuestSession(false);
    setModeState('account', user || null);
    hideGate();
    window.dispatchEvent(new CustomEvent('rozel:mode-changed', { detail: { mode: 'account', user } }));
  }

  function openSignInFromGuest() {
    returnToGuestAfterAuth = true;
    // Keep the guest preference until authentication succeeds, so backing out
    // or reloading during sign-in returns to the existing guest workspace.
    rememberGuestSession(true);
    showAuth('login', { preserveGuest: true });
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!client) {
      setMessage('Login is not configured yet. Check supabase-config.js and the Supabase SDK script.', 'error');
      return;
    }
    const email = (byId('rozelAuthEmail').value || '').trim().toLowerCase();
    const password = byId('rozelAuthPassword').value || '';
    const fullName = (byId('rozelAuthName').value || '').trim();
    const confirmPassword = byId('rozelAuthConfirm').value || '';
    if (mode === 'signup' && !fullName) return setMessage('Enter your name.', 'error');
    if (mode !== 'update' && mode !== 'forgot' && !email) return setMessage('Enter your email address.', 'error');
    if ((mode === 'signup' || mode === 'update') && password.length < 8) return setMessage('Use a password with at least 8 characters.', 'error');
    if (mode === 'signup' && password !== confirmPassword) return setMessage('Passwords do not match.', 'error');

    setBusy(true); setMessage('');
    try {
      if (mode === 'signup') {
        const { data, error } = await client.auth.signUp({ email, password, options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin + window.location.pathname } });
        if (error) throw error;
        if (data.session?.user) enterAccount(data.session.user);
        else {
          mode = 'login'; renderAuthMode(); byId('rozelAuthEmail').value = email;
          setMessage('Account created request received. Check your inbox, confirm your email, then sign in.', 'success');
        }
      } else if (mode === 'login') {
        const { data, error } = await client.auth.signInWithPassword({ email, password });
        if (error) throw error;
        enterAccount(data.user || data.session?.user);
      } else if (mode === 'forgot') {
        const { error } = await client.auth.resetPasswordForEmail(email, { redirectTo: window.location.origin + window.location.pathname });
        if (error) throw error;
        setMessage('If an account exists for this email, a password reset link has been sent.', 'success');
      } else if (mode === 'update') {
        const { error } = await client.auth.updateUser({ password });
        if (error) throw error;
        await client.auth.signOut();
        mode = 'login'; renderAuthMode();
        setMessage('Password updated. Sign in with your new password.', 'success');
      }
    } catch (error) {
      console.error('Rozel authentication error:', error);
      setMessage(error?.message || 'Something went wrong. Please try again.', 'error');
    } finally {
      if (byId('rozelEntryGate') && !byId('rozelEntryGate').classList.contains('rozel-entry-hidden')) setBusy(false);
    }
  }

  function addAccountControls() {
    if (byId('rozelAccountBar')) return;
    const bar = document.createElement('div');
    bar.id = 'rozelAccountBar';
    bar.hidden = true;
    bar.innerHTML = '<span id="rozelAccountEmail"></span><button id="rozelSignOutBtn" type="button">Sign out</button>';
    document.body.appendChild(bar);
    byId('rozelSignOutBtn').addEventListener('click', async () => {
      if (!client) return;
      const button = byId('rozelSignOutBtn'); button.disabled = true;
      const { error } = await client.auth.signOut();
      button.disabled = false;
      if (error) alert(error.message);
    });
  }

  async function init() {
    buildGate();
    addAccountControls();
    setModeState('none', null);
    byId('rozelDesktopContinue').addEventListener('click', showWelcome);

    byId('rozelChooseLogin').addEventListener('click', () => {
      if (!client) {
        showAuth('login');
        setMessage('Supabase authentication is not configured. Verify the project URL and publishable key in supabase-config.js.', 'error');
        return;
      }
      showAuth('login');
    });
    byId('rozelChooseGuest').addEventListener('click', () => {
      const dialog = byId('rozelGuestConfirm'); dialog.classList.add('show'); dialog.setAttribute('aria-hidden', 'false');
    });
    byId('rozelGuestBack').addEventListener('click', () => {
      byId('rozelGuestConfirm').classList.remove('show'); byId('rozelGuestConfirm').setAttribute('aria-hidden', 'true');
    });
    byId('rozelGuestContinue').addEventListener('click', enterGuest);
    byId('guestAccountCta')?.addEventListener('click', openSignInFromGuest);
    byId('rozelAuthBack').addEventListener('click', () => {
      if (returnToGuestAfterAuth) {
        returnToGuestAfterAuth = false;
        rememberGuestSession(true);
        hideGate();
      } else {
        showWelcome();
      }
    });
    byId('rozelAuthForm').addEventListener('submit', handleSubmit);
    byId('rozelAuthToggleMode').addEventListener('click', () =>
      showAuth(mode === 'signup' ? 'login' : 'signup', { preserveGuest: returnToGuestAfterAuth })
    );
    byId('rozelAuthForgot').addEventListener('click', () =>
      showAuth('forgot', { preserveGuest: returnToGuestAfterAuth })
    );

    // Existing, valid Supabase sessions go straight to the chatbot. New visitors see the welcome choice.
    if (client) {
      client.auth.onAuthStateChange((event, session) => {
        if (event === 'PASSWORD_RECOVERY') {
          recoveryMode = true; showAuth('update');
        } else if (event === 'SIGNED_OUT') {
          recoveryMode = false; rememberGuestSession(false); setModeState('none', null); showWelcome();
        } else if (session?.user && !recoveryMode) {
          enterAccount(session.user);
        }
      });
      try {
        const { data, error } = await client.auth.getSession();
        if (error) throw error;
        if (data.session?.user) enterAccount(data.session.user);
        else if (hasRememberedGuestSession()) enterGuest();
        else showInitialScreen();
      } catch (error) {
        console.error('Rozel session restore error:', error);
        showInitialScreen();
        setMessage('Could not verify your account session. Check your internet connection, then try logging in again.', 'error');
      }
    } else {
      if (hasRememberedGuestSession()) enterGuest();
      else showInitialScreen();
    }
  }

  window.addEventListener('resize', () => {
    if (screen === 'intro' && window.matchMedia && !window.matchMedia('(min-width: 900px)').matches) showWelcome();
  });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
