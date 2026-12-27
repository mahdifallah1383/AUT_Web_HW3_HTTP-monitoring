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
const container = document.querySelector(".container");
const urlsList = document.querySelector("#url-list");
const urlsMessage = document.querySelector("#urls-message");
const urlsCount = document.querySelector("#urls-count");
const urlsRegion = document.querySelector("#urls-region");
const urlCardTemplate = document.querySelector("#url-card-template");
const refreshURLsButton = document.querySelector("#refresh-urls");
const createURLForm = document.querySelector("#create-url-form");
const createURLFields = document.querySelector("#create-url-fields");
const newURLInput = document.querySelector("#new-url");
const newIntervalInput = document.querySelector("#new-interval");
const newThresholdInput = document.querySelector("#new-threshold");
const createURLButton = document.querySelector("#create-url-button");
const createURLMessage = document.querySelector("#create-url-message");
const createdURLResult = document.querySelector("#created-url-result");
const createdURLsList = document.querySelector("#created-url-list");
let urlsController = null;
let createURLController = null;

const numberFormatter = new Intl.NumberFormat("fa-IR");
const dateFormatter = new Intl.DateTimeFormat("fa-IR", {
  dateStyle: "medium",
  timeStyle: "short",
});

function showView(view) {
  loginView.hidden = view !== "login";
  registerView.hidden = view !== "register";
  dashboardView.hidden = view !== "dashboard";
  container.classList.toggle("dashboard-mode", view === "dashboard");
}

function showMessage(element, text, state = "info") {
  element.textContent = text;
  element.dataset.state = state;
}

function clearURLs() {
  urlsController?.abort();
  urlsController = null;
  urlsList.replaceChildren();
  urlsCount.textContent = "";
  urlsCount.hidden = true;
  showMessage(urlsMessage, "");
  refreshURLsButton.disabled = false;
  refreshURLsButton.textContent = "دریافت مجدد فهرست";
  urlsRegion.setAttribute("aria-busy", "false");
}

function endSession(message) {
  clearURLs();
  clearCreateURL();
  sessionStorage.removeItem(tokenKey);
  loginForm.reset();
  registerForm.reset();
  showView("login");
  showMessage(loginMessage, message);
  usernameInput.focus();
}

function isURLRecord(item) {
  if (!item || typeof item !== "object") return false;
  const isDate = (value) => typeof value === "string" && !Number.isNaN(Date.parse(value));
  return Number.isInteger(item.id) && item.id > 0
    && typeof item.url === "string" && /^https?:\/\//.test(item.url)
    && ["pending", "up", "down"].includes(item.status)
    && Number.isInteger(item.interval_seconds) && item.interval_seconds >= 30 && item.interval_seconds <= 300
    && Number.isInteger(item.failure_threshold) && item.failure_threshold >= 0 && item.failure_threshold <= 100
    && Number.isInteger(item.consecutive_failures) && item.consecutive_failures >= 0
    && (item.last_checked_at === null || isDate(item.last_checked_at))
    && (item.last_status_code === null || (Number.isInteger(item.last_status_code)
      && item.last_status_code >= 100 && item.last_status_code <= 599))
    && isDate(item.created_at);
}

function setTime(element, value) {
  element.textContent = value === null ? "هنوز بررسی نشده" : dateFormatter.format(new Date(value));
  if (value !== null) element.dateTime = value;
}

function createURLCard(url) {
  const statusLabels = {
    pending: "در انتظار بررسی (pending)",
    up: "در دسترس (up)",
    down: "از دسترس خارج (down)",
  };
  const card = urlCardTemplate.content.cloneNode(true);
  card.querySelector(".url-address").textContent = url.url;
  const status = card.querySelector(".monitor-status");
  status.textContent = statusLabels[url.status];
  status.dataset.status = url.status;
  card.querySelector('[data-field="interval"]').textContent = `${numberFormatter.format(url.interval_seconds)} ثانیه`;
  card.querySelector('[data-field="threshold"]').textContent = numberFormatter.format(url.failure_threshold);
  card.querySelector('[data-field="failures"]').textContent = numberFormatter.format(url.consecutive_failures);
  card.querySelector('[data-field="status-code"]').textContent = url.last_status_code === null
    ? (url.last_checked_at === null ? "هنوز بررسی نشده" : "بدون پاسخ HTTP")
    : String(url.last_status_code);
  setTime(card.querySelector('[data-field="last-checked"]'), url.last_checked_at);
  setTime(card.querySelector('[data-field="created"]'), url.created_at);
  return card;
}

function renderURLs(urls) {
  const fragment = document.createDocumentFragment();
  for (const url of urls) {
    fragment.append(createURLCard(url));
  }

  urlsList.replaceChildren(fragment);
  urlsCount.textContent = `${numberFormatter.format(urls.length)} آدرس`;
  urlsCount.hidden = false;
}

async function loadURLs() {
  const token = sessionStorage.getItem(tokenKey);
  if (!token) {
    endSession("برای مشاهدهٔ آدرس‌ها وارد حساب شوید.");
    return;
  }

  clearURLs();
  const controller = new AbortController();
  urlsController = controller;
  refreshURLsButton.disabled = true;
  refreshURLsButton.textContent = "در حال دریافت…";
  urlsRegion.setAttribute("aria-busy", "true");
  showMessage(urlsMessage, "در حال دریافت فهرست آدرس‌ها…");

  try {
    const response = await fetch(`${API_BASE_URL}/urls`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: "no-store",
    });
    if (controller.signal.aborted) return;

    if (response.status === 401) {
      endSession("نشست شما معتبر نیست یا منقضی شده است. دوباره وارد شوید.");
      return;
    }

    const data = await response.json().catch(() => null);
    if (controller.signal.aborted) return;
    if (!response.ok) {
      throw new Error(response.status >= 500
        ? "سرور نتوانست فهرست را دریافت کند. دوباره تلاش کنید."
        : "دریافت فهرست آدرس‌ها ناموفق بود. دوباره تلاش کنید.");
    }
    if (!Array.isArray(data) || !data.every(isURLRecord)) {
      throw new Error("پاسخ فهرست آدرس‌ها ساختار معتبری ندارد.");
    }

    renderURLs(data);
    showMessage(urlsMessage, data.length === 0
      ? "هنوز آدرسی ثبت نکرده‌اید."
      : "فهرست آدرس‌ها به‌روز شد.", data.length === 0 ? "info" : "success");
  } catch (error) {
    if (controller.signal.aborted) return;
    const message = error instanceof TypeError
      ? "ارتباط با سرور برقرار نشد. اجرای سرور و آدرس API را بررسی کنید."
      : error.message;
    showMessage(urlsMessage, message, "error");
  } finally {
    if (urlsController === controller) {
      urlsController = null;
      refreshURLsButton.disabled = false;
      refreshURLsButton.textContent = "دریافت مجدد فهرست";
      urlsRegion.setAttribute("aria-busy", "false");
    }
  }
}

refreshURLsButton.addEventListener("click", loadURLs);

function setCreateURLBusy(isBusy) {
  createURLFields.disabled = isBusy;
  createURLForm.setAttribute("aria-busy", String(isBusy));
  createURLButton.textContent = isBusy ? "در حال ثبت…" : "ثبت آدرس";
}

function clearCreateURL() {
  createURLController?.abort();
  createURLController = null;
  setCreateURLBusy(false);
  createURLForm.reset();
  newURLInput.setCustomValidity("");
  createdURLsList.replaceChildren();
  createdURLResult.hidden = true;
  showMessage(createURLMessage, "");
}

newURLInput.addEventListener("input", () => newURLInput.setCustomValidity(""));

createURLForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (createURLController) return;

  const url = newURLInput.value.trim();
  if (url.length > 2048) {
    newURLInput.setCustomValidity("آدرس نباید بیشتر از ۲۰۴۸ کاراکتر باشد.");
    newURLInput.reportValidity();
    return;
  }
  try {
    const parsedURL = new URL(url);
    if (!["http:", "https:"].includes(parsedURL.protocol) || !parsedURL.hostname) {
      throw new Error("Invalid URL");
    }
  } catch {
    newURLInput.setCustomValidity("یک آدرس معتبر با http:// یا https:// وارد کنید.");
    newURLInput.reportValidity();
    return;
  }

  const payload = {
    url,
    interval_seconds: newIntervalInput.valueAsNumber,
    failure_threshold: newThresholdInput.valueAsNumber,
  };
  if (!Number.isInteger(payload.interval_seconds) || payload.interval_seconds < 30 || payload.interval_seconds > 300
    || !Number.isInteger(payload.failure_threshold) || payload.failure_threshold < 0 || payload.failure_threshold > 100) {
    showMessage(createURLMessage, "فاصلهٔ بررسی باید عدد صحیح ۳۰ تا ۳۰۰ و آستانهٔ خطا عدد صحیح ۰ تا ۱۰۰ باشد.", "error");
    return;
  }
  const token = sessionStorage.getItem(tokenKey);
  if (!token) {
    endSession("برای ثبت آدرس وارد حساب شوید.");
    return;
  }

  const controller = new AbortController();
  createURLController = controller;
  setCreateURLBusy(true);
  createdURLsList.replaceChildren();
  createdURLResult.hidden = true;
  showMessage(createURLMessage, "در حال ارسال آدرس به سرور…");

  try {
    const response = await fetch(`${API_BASE_URL}/urls`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    if (controller.signal.aborted) return;

    if (response.status === 401) {
      endSession("نشست شما معتبر نیست یا منقضی شده است. دوباره وارد شوید.");
      return;
    }

    const data = await response.json().catch(() => null);
    if (controller.signal.aborted) return;
    if (!response.ok) {
      const errorMessages = {
        400: "اطلاعات آدرس معتبر نیست. آدرس و تنظیمات پایش را بررسی کنید.",
        409: "به سقف مجاز رسیده‌اید؛ هر حساب حداکثر می‌تواند ۲۰ آدرس داشته باشد.",
        415: "سرور قالب اطلاعات ارسالی را نپذیرفت.",
        500: "خطایی در سرور رخ داد. کمی بعد دوباره تلاش کنید.",
      };
      throw new Error(errorMessages[response.status] || "ثبت آدرس ناموفق بود. دوباره تلاش کنید.");
    }
    if (response.status !== 201 || !isURLRecord(data)) {
      throw new Error("پاسخ ثبت آدرس سرور ساختار معتبری ندارد.");
    }

    createURLForm.reset();
    createdURLsList.replaceChildren(createURLCard(data));
    createdURLResult.hidden = false;
    showMessage(createURLMessage, "آدرس با موفقیت ثبت شد. نتیجهٔ دریافتی از سرور در پایین نمایش داده شده است.", "success");
    document.querySelector("#created-url-title").focus();
  } catch (error) {
    if (controller.signal.aborted) return;
    const message = error instanceof TypeError
      ? "ارتباط با سرور برقرار نشد. پیش از تلاش دوباره، فهرست را دریافت کنید تا از وضعیت ثبت مطلع شوید."
      : error.message;
    showMessage(createURLMessage, message, "error");
  } finally {
    if (createURLController === controller) {
      createURLController = null;
      setCreateURLBusy(false);
    }
  }
});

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
