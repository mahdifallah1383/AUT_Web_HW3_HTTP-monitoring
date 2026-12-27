const API_BASE_URL = "http://localhost:4010";

const form = document.querySelector("#statistics-form");
const fields = document.querySelector("#statistics-fields");
const urlInput = document.querySelector("#statistics-url");
const dateInput = document.querySelector("#statistics-date");
const button = document.querySelector("#statistics-button");
const message = document.querySelector("#statistics-message");
const result = document.querySelector("#statistics-result");
const resultURL = document.querySelector("#statistics-result-url");
const resultDate = document.querySelector("#statistics-result-date");
const totalCount = document.querySelector("#statistics-total");
const successfulCount = document.querySelector("#statistics-successful");
const failedCount = document.querySelector("#statistics-failed");
const noData = document.querySelector("#statistics-no-data");
const chart = document.querySelector("#statistics-chart");
const successBar = document.querySelector("#statistics-success-bar");
const failureBar = document.querySelector("#statistics-failure-bar");
const successRate = document.querySelector("#statistics-success-rate");
const failureRate = document.querySelector("#statistics-failure-rate");
const numberFormatter = new Intl.NumberFormat("fa-IR");
const percentFormatter = new Intl.NumberFormat("fa-IR", { style: "percent", maximumFractionDigits: 1 });
let availableURLs = new Map();
let statisticsController = null;
let onSelectedURLChange = () => {};

function showMessage(text, state = "info") {
  message.textContent = text;
  message.dataset.state = state;
}

function syncControls() {
  fields.disabled = availableURLs.size === 0;
  button.disabled = availableURLs.size === 0 || Boolean(statisticsController);
  button.textContent = statisticsController ? "در حال دریافت آمار…" : "نمایش آمار";
  form.setAttribute("aria-busy", String(Boolean(statisticsController)));
}

function clearResult() {
  statisticsController?.abort();
  statisticsController = null;
  result.hidden = true;
  resultURL.textContent = "";
  resultDate.textContent = "";
  resultDate.removeAttribute("datetime");
  totalCount.textContent = "";
  successfulCount.textContent = "";
  failedCount.textContent = "";
  successBar.style.width = "0%";
  failureBar.style.width = "0%";
  successRate.textContent = "";
  failureRate.textContent = "";
  showMessage("");
  syncControls();
}

export function setStatisticsURLs(urls) {
  const previousID = urlInput.value;
  const previousURL = availableURLs.get(Number(previousID))?.url;
  availableURLs = new Map(urls.map((url) => [url.id, url]));
  const fragment = document.createDocumentFragment();
  const placeholder = document.createElement("option");
  placeholder.value = "";
  placeholder.textContent = availableURLs.size ? "یک آدرس را انتخاب کنید" : "آدرسی برای انتخاب وجود ندارد";
  fragment.append(placeholder);
  for (const url of availableURLs.values()) {
    const option = document.createElement("option");
    option.value = String(url.id);
    option.textContent = `${url.url} (#${url.id})`;
    fragment.append(option);
  }
  urlInput.replaceChildren(fragment);
  if (availableURLs.has(Number(previousID))) urlInput.value = previousID;

  if (!previousID || previousURL !== availableURLs.get(Number(urlInput.value))?.url) {
    clearResult();
    showMessage(availableURLs.size
      ? "برای مشاهدهٔ آمار، یک آدرس و تاریخ انتخاب کنید."
      : "هنوز آدرسی برای دریافت آمار وجود ندارد.");
  }
  syncControls();
  onSelectedURLChange(availableURLs.get(Number(urlInput.value)) || null);
}

export function clearStatistics() {
  clearResult();
  availableURLs.clear();
  setStatisticsURLs([]);
  form.reset();
  dateInput.value = new Date().toISOString().slice(0, 10);
  showMessage("");
}

function isValidDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

function isDailyStatistics(data) {
  if (!data || typeof data !== "object") return false;
  const counts = [data.total_checks, data.successful_checks, data.failed_checks];
  return Number.isSafeInteger(data.url_id) && data.url_id > 0
    && typeof data.date === "string" && isValidDate(data.date)
    && counts.every((count) => Number.isSafeInteger(count) && count >= 0)
    && data.successful_checks + data.failed_checks === data.total_checks;
}

function renderStatistics(data, url) {
  resultURL.textContent = url.url;
  resultDate.textContent = data.date;
  resultDate.dateTime = data.date;
  totalCount.textContent = numberFormatter.format(data.total_checks);
  successfulCount.textContent = numberFormatter.format(data.successful_checks);
  failedCount.textContent = numberFormatter.format(data.failed_checks);
  const successRatio = data.total_checks === 0 ? 0 : data.successful_checks / data.total_checks;
  const failureRatio = data.total_checks === 0 ? 0 : data.failed_checks / data.total_checks;
  successBar.style.width = `${successRatio * 100}%`;
  failureBar.style.width = `${failureRatio * 100}%`;
  successRate.textContent = percentFormatter.format(successRatio);
  failureRate.textContent = percentFormatter.format(failureRatio);
  chart.hidden = data.total_checks === 0;
  noData.hidden = data.total_checks !== 0;
  result.hidden = false;
}

export function setupStatistics(onUnauthorized, onURLChange = () => {}) {
  onSelectedURLChange = onURLChange;
  clearStatistics();
  const onFilterChange = () => {
    clearResult();
    showMessage("برای دریافت آمار انتخاب جدید، «نمایش آمار» را بزنید.");
  };
  urlInput.addEventListener("change", () => {
    onFilterChange();
    onSelectedURLChange(availableURLs.get(Number(urlInput.value)) || null);
  });
  dateInput.addEventListener("input", onFilterChange);

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (statisticsController) return;
    const urlID = Number(urlInput.value);
    const date = dateInput.value;
    const url = availableURLs.get(urlID);
    if (!url || !isValidDate(date)) {
      showMessage("یک آدرس و تاریخ معتبر با قالب YYYY-MM-DD انتخاب کنید.", "error");
      return;
    }
    const token = sessionStorage.getItem("http-monitor.access-token");
    if (!token) {
      onUnauthorized("برای مشاهدهٔ آمار وارد حساب شوید.");
      return;
    }

    clearResult();
    const controller = new AbortController();
    statisticsController = controller;
    syncControls();
    showMessage("در حال دریافت آمار روزانه…");
    const query = new URLSearchParams({ date });

    try {
      const response = await fetch(`${API_BASE_URL}/urls/${urlID}/statistics?${query}`, {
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
          400: "تاریخ یا اطلاعات درخواست معتبر نیست. انتخاب خود را بررسی کنید.",
          404: "آدرس پیدا نشد. فهرست آدرس‌ها را دوباره دریافت کنید.",
          500: "خطایی در سرور رخ داد. کمی بعد دوباره تلاش کنید.",
        };
        throw new Error(errors[response.status] || "دریافت آمار ناموفق بود. دوباره تلاش کنید.");
      }
      if (!isDailyStatistics(data)) {
        throw new Error("پاسخ آمار سرور ساختار معتبری ندارد.");
      }
      if (data.url_id !== urlID || data.date !== date) {
        throw new Error("پاسخ آمار با آدرس یا تاریخ انتخاب‌شده مطابقت ندارد.");
      }

      renderStatistics(data, url);
      showMessage("آمار روزانه دریافت شد.", "success");
      document.querySelector("#statistics-result-title").focus();
    } catch (error) {
      if (controller.signal.aborted) return;
      showMessage(error instanceof TypeError
        ? "ارتباط با سرور برقرار نشد. اجرای سرور و آدرس API را بررسی کنید."
        : error.message, "error");
    } finally {
      if (statisticsController === controller) {
        statisticsController = null;
        syncControls();
      }
    }
  });
}
