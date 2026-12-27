const API_BASE_URL = "http://localhost:4010";

const tokenKey = "http-monitor.access-token";
const loginView = document.querySelector("#login-view");
const registerView = document.querySelector("#register-view");
const dashboardView = document.querySelector("#dashboard-view");
const loginForm = document.querySelector("#login-form");
const loginButton = document.querySelector("#login-button");
const loginMessage = document.querySelector("#login-message");
const usernameInput = document.querySelector("#username");
const passwordInput = document.querySelector("#password");
const logoutButton = document.querySelector("#logout-button");
const registerForm = document.querySelector("#register-form");
const registerButton = document.querySelector("#register-button");
const registerMessage = document.querySelector("#register-message");
const registerUsernameInput = document.querySelector("#register-username");
const registerPasswordInput = document.querySelector("#register-password");
const showRegisterButton = document.querySelector("#show-register");
const showLoginButton = document.querySelector("#show-login");


function showView(view) {
  loginView.hidden = view !== "login";
  registerView.hidden = view !== "register";
  dashboardView.hidden = view !== "dashboard";
}

function showMessage(text, state = "info") {
  loginMessage.textContent = text;
  loginMessage.dataset.state = state;
}

showRegisterButton.addEventListener("click", () => {
  passwordInput.value = "";
  showMessage(loginMessage, "");
  showMessage(registerMessage, "");
  showView("register");
  document.querySelector("#register-title").focus();
});

showLoginButton.addEventListener("click", () => {
  registerPasswordInput.value = "";
  showMessage(registerMessage, "");
  showView("login");
  document.querySelector("#login-title").focus();
});

loginForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  loginButton.disabled = true;
  showRegisterButton.disabled = true;
  loginButton.textContent = "در حال ورود…";
  loginForm.setAttribute("aria-busy", "true");
  showMessage(loginMessage, "در حال ارتباط با سرور…");

  try {
    const response = await fetch(`${API_BASE_URL}/login`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: usernameInput.value,
        password: passwordInput.value,
      }),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      if (response.status === 401) {
        throw new Error("نام کاربری یا رمز عبور صحیح نیست.");
      }
      throw new Error(data?.message || `درخواست ورود ناموفق بود (${response.status}).`);
    }

    if (typeof data?.access_token !== "string" || !data.access_token.trim()) {
      throw new Error("پاسخ سرور شامل توکن معتبر نیست.");
    }

    sessionStorage.setItem(tokenKey, data.access_token);
    loginForm.reset();
    showMessage(loginMessage, "");
    showView("dashboard");
    document.querySelector("#dashboard-title").focus();
    loadURLs();
  } catch (error) {
    const message = error instanceof TypeError
      ? "ارتباط با سرور برقرار نشد. اجرای سرور و آدرس API را بررسی کنید."
      : error.message;
    showMessage(loginMessage, message, "error");
  } finally {
    passwordInput.value = "";
    loginButton.disabled = false;
    showRegisterButton.disabled = false;
    loginButton.textContent = "ورود به داشبورد";
    loginForm.removeAttribute("aria-busy");
  }
});

registerForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  registerButton.disabled = true;
  showLoginButton.disabled = true;
  registerButton.textContent = "در حال ساخت حساب…";
  registerForm.setAttribute("aria-busy", "true");
  showMessage(registerMessage, "در حال ارتباط با سرور…");

  try {
    const response = await fetch(`${API_BASE_URL}/users`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        username: registerUsernameInput.value,
        password: registerPasswordInput.value,
      }),
    });
    const data = await response.json().catch(() => null);

    if (!response.ok) {
      const errorMessages = {
        400: "اطلاعات ثبت‌نام معتبر نیست. نام کاربری و رمز عبور را بررسی کنید.",
        409: "این نام کاربری قبلاً ثبت شده است. نام دیگری انتخاب کنید.",
        415: "سرور قالب اطلاعات ارسالی را نپذیرفت.",
        500: "خطایی در سرور رخ داد. کمی بعد دوباره تلاش کنید.",
      };
      throw new Error(errorMessages[response.status] || data?.message || "ثبت‌نام انجام نشد.");
    }

    if (!Number.isInteger(data?.id) || data.id < 1
      || typeof data?.username !== "string" || !/^[a-zA-Z0-9_]{3,32}$/.test(data.username)) {
      throw new Error("پاسخ ثبت‌نام سرور معتبر نیست.");
    }

    registerForm.reset();
    usernameInput.value = data.username;
    showMessage(registerMessage, "");
    showView("login");
    showMessage(loginMessage, `حساب «${data.username}» ساخته شد. برای ادامه وارد شوید.`, "success");
    passwordInput.focus();
  } catch (error) {
    const message = error instanceof TypeError
      ? "ارتباط با سرور برقرار نشد. اجرای سرور و آدرس API را بررسی کنید."
      : error.message;
    showMessage(registerMessage, message, "error");
  } finally {
    registerPasswordInput.value = "";
    registerButton.disabled = false;
    showLoginButton.disabled = false;
    registerButton.textContent = "ساخت حساب";
    registerForm.removeAttribute("aria-busy");
  }
});

logoutButton.addEventListener("click", () => {
  endSession("از حساب خارج شدید.");
});

if (sessionStorage.getItem(tokenKey)) {
  showView("dashboard");
  loadURLs();
} else {
  showView("login");
}
