"use strict";

const prefix = "test-git:checkin:v1:";
const pad = value => String(value).padStart(2, "0");

function localDay(date) {
  return [date.getFullYear(), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
}

// 每个本地自然日共用一个键，多个标签页也只会产生一条记录。
function checkIn(storage, now) {
  const key = prefix + localDay(now);
  if (storage.getItem(key) !== null) return false;
  storage.setItem(key, pad(now.getHours()) + ":" + pad(now.getMinutes()));
  return true;
}

function readRecords(storage) {
  const records = new Map();
  for (let i = 0; i < storage.length; i++) {
    const key = storage.key(i);
    if (!key?.startsWith(prefix)) continue;
    const day = key.slice(prefix.length);
    const time = storage.getItem(key);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day) ||
        localDay(new Date(day + "T12:00:00")) !== day ||
        !/^([01]\d|2[0-3]):[0-5]\d$/.test(time)) {
      throw new SyntaxError("签到记录格式异常");
    }
    records.set(day, time);
  }
  return records;
}

function streak(records, now) {
  const cursor = new Date(now);
  cursor.setHours(12, 0, 0, 0);
  // 今天还未结束时，保留截至昨天的连续天数。
  if (!records.has(localDay(cursor))) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (records.has(localDay(cursor))) {
    count++;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

function start() {
  const byId = id => document.getElementById(id);
  const button = byId("checkin");
  const error = byId("error");
  const list = byId("list");
  const details = document.querySelector(".details");
  const historyLink = document.querySelector('a[href="#history"]');
  let month;
  let lastDay;
  let timer;

  function renderMonth(now, records) {
    const year = month.getFullYear();
    const index = month.getMonth();
    const last = new Date(year, index + 1, 0).getDate();
    const days = byId("days");
    const current = localDay(month).slice(0, 7) === localDay(now).slice(0, 7);
    byId("month").textContent = year + "年" + (index + 1) + "月";
    byId("next").disabled = byId("current").disabled = current;
    days.replaceChildren();
    for (let i = 1; i <= last; i++) {
      const day = localDay(new Date(year, index, i));
      const cell = document.createElement("span");
      cell.textContent = i;
      if (i === 1) cell.style.gridColumnStart = (month.getDay() + 6) % 7 + 1;
      if (day > lastDay) cell.classList.add("future");
      if (day === lastDay) {
        cell.classList.add("today");
        cell.setAttribute("aria-current", "date");
      }
      if (records.has(day)) {
        cell.classList.add("signed");
        cell.setAttribute("aria-label", i + "日，已签到");
      }
      days.append(cell);
    }
  }

  function renderHistory(records) {
    list.replaceChildren();
    byId("empty").hidden = records.size !== 0;
    for (const day of [...records.keys()].sort().reverse()) {
      const entry = document.createElement("li");
      const time = document.createElement("time");
      time.dateTime = day + "T" + records.get(day);
      time.textContent = records.get(day);
      entry.append(day === lastDay ? "今天" : day, time);
      list.append(entry);
    }
  }

  function refresh(sign = false) {
    const now = new Date();
    const day = localDay(now);
    if (day !== lastDay || sign) month = new Date(now.getFullYear(), now.getMonth(), 1);
    lastDay = day;
    byId("date").dateTime = day;
    byId("date").textContent = now.toLocaleDateString("zh-CN", { dateStyle: "long" })
      + " · " + now.toLocaleDateString("zh-CN", { weekday: "long" });
    clearTimeout(timer);
    const midnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    timer = setTimeout(() => refresh(), midnight - now + 50);

    let records;
    try {
      records = readRecords(localStorage);
      if (sign && !records.has(day)) {
        checkIn(localStorage, now);
        records = readRecords(localStorage);
        if (!records.has(day)) throw new Error("签到记录未保存");
      }
    } catch (cause) {
      byId("status").textContent = sign ? "签到未确认" : "记录读取失败";
      button.disabled = false;
      button.querySelector("span").textContent = "重新读取";
      error.hidden = false;
      details.hidden = historyLink.hidden = true;
      error.textContent = cause instanceof SyntaxError
        ? "本地签到记录格式异常，未覆盖已有数据。"
        : "无法读写签到记录，请检查浏览器的存储权限和可用空间。";
      return;
    }

    const signed = records.has(day);
    byId("status").textContent = signed ? "今日已签到" : "今日未签到";
    button.disabled = signed;
    button.querySelector("span").textContent = signed ? "明天再来" : "立即签到";
    byId("total").textContent = records.size;
    byId("streak").textContent = streak(records, now);
    error.hidden = true;
    details.hidden = historyLink.hidden = false;
    renderHistory(records);
    renderMonth(now, records);
  }

  button.onclick = () => refresh(error.hidden);
  byId("prev").onclick = () => { month.setMonth(month.getMonth() - 1); refresh(); };
  byId("next").onclick = () => { month.setMonth(month.getMonth() + 1); refresh(); };
  byId("current").onclick = () => { lastDay = null; refresh(); };
  window.addEventListener("storage", event => {
    if (!event.key || event.key.startsWith(prefix)) refresh();
  });
  window.addEventListener("pageshow", () => refresh());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) refresh();
  });
  refresh();
}

if (typeof document !== "undefined") start();
if (typeof module !== "undefined") module.exports = { localDay, checkIn, readRecords, streak };
