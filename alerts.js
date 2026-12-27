const API_BASE_URL = "http://localhost:4010";

const refreshButton = document.querySelector("#refresh-alerts");
const context = document.querySelector("#alerts-context");
const selectedURLText = document.querySelector("#alerts-selected-url");
const message = document.querySelector("#alerts-message");
const count = document.querySelector("#alerts-count");
const region = document.querySelector("#alerts-region");
const list = document.querySelector("#alerts-list");
const template = document.querySelector("#alert-card-template");
const numberFormatter = new Intl.NumberFormat("fa-IR");
const dateFormatter = new Intl.DateTimeFormat("fa-IR", { dateStyle: "medium", timeStyle: "short" });
let selectedURL = null;
let alertsController = null;
let onUnauthorized = () => {};

function showMessage(text, state = "info") {
  message.textContent = text;
  message.dataset.state = state;
}

function syncControls() {
  refreshButton.disabled = !selectedURL || Boolean(alertsController);
  refreshButton.textContent = alertsController ? "در حال دریافت هشدارها…" : "دریافت مجدد هشدارها";
  region.setAttribute("aria-busy", String(Boolean(alertsController)));
}

function clearList() {
  list.replaceChildren();
  count.textContent = "";
  count.hidden = true;
}

export function clearAlerts() {
  alertsController?.abort();
  alertsController = null;
  selectedURL = null;
  selectedURLText.textContent = "";
  context.hidden = true;
  clearList();
  showMessage("برای مشاهدهٔ هشدارها، یک آدرس انتخاب کنید.");
  syncControls();
}

export function setAlertsURL(url) {
  if (!url) {
    clearAlerts();
    return;
  }
  if (selectedURL?.id === url.id && selectedURL.url === url.url) return;
  clearAlerts();
  selectedURL = { id: url.id, url: url.url };
  selectedURLText.textContent = `${url.url} (#${url.id})`;
  context.hidden = false;
  loadAlerts();
}

function isAlert(data, urlID) {
  return data && typeof data === "object"
    && Number.isSafeInteger(data.id) && data.id > 0
    && data.url_id === urlID
    && Number.isSafeInteger(data.failure_count) && data.failure_count >= 1
    && Number.isInteger(data.failure_threshold) && data.failure_threshold >= 0 && data.failure_threshold <= 100
    && typeof data.created_at === "string"
    && /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/i.test(data.created_at)
    && !Number.isNaN(Date.parse(data.created_at));
}

function renderAlerts(alerts) {
  const sorted = [...alerts].sort((a, b) =>
    Date.parse(b.created_at) - Date.parse(a.created_at) || b.id - a.id);
  const fragment = document.createDocumentFragment();
  for (const alert of sorted) {
    const card = template.content.cloneNode(true);
    card.querySelector(".alert-card").dataset.alertId = String(alert.id);
    card.querySelector(".alert-title").textContent = `هشدار شمارهٔ ${numberFormatter.format(alert.id)}`;
    const time = card.querySelector('[data-field="alert-created"]');
    time.textContent = dateFormatter.format(new Date(alert.created_at));
    time.dateTime = alert.created_at;
    card.querySelector('[data-field="alert-failures"]').textContent = numberFormatter.format(alert.failure_count);
    card.querySelector('[data-field="alert-threshold"]').textContent = numberFormatter.format(alert.failure_threshold);
    fragment.append(card);
  }
  list.replaceChildren(fragment);
  count.textContent = `${numberFormatter.format(alerts.length)} هشدار`;
  count.hidden = false;
}

async function loadAlerts() {
  if (!selectedURL || alertsController) return;
  const token = sessionStorage.getItem("http-monitor.access-token");
  if (!token) {
    onUnauthorized("برای مشاهدهٔ هشدارها وارد حساب شوید.");
    return;
  }
  const url = selectedURL;
  const controller = new AbortController();
  alertsController = controller;
  clearList();
  syncControls();
  showMessage("در حال دریافت هشدارهای آدرس انتخاب‌شده…");

  try {
    const response = await fetch(`${API_BASE_URL}/urls/${url.id}/alerts`, {
      method: "GET",
      headers: { Authorization: `Bearer ${token}` },
      signal: controller.signal,
      cache: "no-store",
    });
    if (controller.signal.aborted) return;
    if (response.status === 401) {
      onUnauthorized("نشست شما معتبر نیست یا منقضی شده است. دوباره وارد شوید.");
      return;
    }

    const data = await response.json().catch(() => null);
    if (controller.signal.aborted) return;
    if (!response.ok) {
      const errors = {
        404: "آدرس پیدا نشد. فهرست آدرس‌ها را دوباره دریافت کنید.",
        500: "خطایی در سرور رخ داد. کمی بعد دوباره تلاش کنید.",
      };
      throw new Error(errors[response.status] || "دریافت هشدارها ناموفق بود. دوباره تلاش کنید.");
    }
    if (response.status !== 200 || !Array.isArray(data) || !data.every((alert) => isAlert(alert, url.id))) {
      throw new Error("پاسخ هشدارها معتبر نیست یا به آدرس انتخاب‌شده تعلق ندارد.");
    }

    renderAlerts(data);
    showMessage(data.length === 0
      ? "برای این آدرس هیچ هشداری ثبت نشده است."
      : "هشدارها دریافت شدند.", data.length === 0 ? "info" : "success");
  } catch (error) {
    if (controller.signal.aborted) return;
    showMessage(error instanceof TypeError
      ? "ارتباط با سرور برقرار نشد. اجرای سرور و آدرس API را بررسی کنید."
      : error.message, "error");
  } finally {
    if (alertsController === controller) {
      alertsController = null;
      syncControls();
    }
  }
}

export function setupAlerts(unauthorizedHandler) {
  onUnauthorized = unauthorizedHandler;
  clearAlerts();
  refreshButton.addEventListener("click", loadAlerts);
}
