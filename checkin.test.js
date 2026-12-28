const test = require("node:test");
const assert = require("node:assert/strict");
const { checkIn, readRecords, localDay, streak } = require("./checkin.js");

function memoryStorage() {
  const data = new Map();
  return {
    get length() { return data.size; },
    key: index => [...data.keys()][index],
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value)
  };
}

test("首次签到后重新加载，重复签到保留首次时间，不影响其他键", () => {
  const storage = memoryStorage();
  storage.setItem("other", "original");
  assert.equal(readRecords(storage).size, 0);
  assert.equal(checkIn(storage, new Date(2026, 11, 28, 0, 1)), true);
  assert.equal(checkIn(storage, new Date(2026, 11, 28, 23, 59)), false);
  assert.deepEqual([...readRecords(storage)], [["2026-12-28", "00:01"]]);
  assert.equal(storage.getItem("other"), "original");
});

test("本地零点跨年后能再次签到，间隔一天后连续天数重新计算", () => {
  const storage = memoryStorage();
  const before = new Date(2026, 11, 31, 23, 59, 59);
  const after = new Date(2027, 0, 1, 0, 0, 0);
  checkIn(storage, before);
  assert.equal(localDay(after), "2027-01-01");
  assert.equal(streak(readRecords(storage), after), 1);
  assert.equal(checkIn(storage, after), true);
  assert.equal(streak(readRecords(storage), after), 2);
  const later = new Date(2027, 0, 3);
  assert.equal(streak(readRecords(storage), later), 0);
  checkIn(storage, later);
  assert.equal(streak(readRecords(storage), later), 1);
  assert.equal(readRecords(storage).size, 3);
});

test("闰日跨月保留三天连续记录", () => {
  const storage = memoryStorage();
  for (let day = 28; day <= 30; day++) checkIn(storage, new Date(2028, 1, day));
  assert.equal(streak(readRecords(storage), new Date(2028, 2, 1)), 3);
  assert.ok(readRecords(storage).has("2028-02-29"));
});

test("存储不可写时不产生虚假签到", () => {
  const storage = memoryStorage();
  storage.setItem = () => { throw new Error("QuotaExceededError"); };
  assert.throws(() => checkIn(storage, new Date()), /QuotaExceededError/);
  assert.equal(readRecords(storage).size, 0);
});

test("已损坏的记录不覆盖、不计入统计", () => {
  const storage = memoryStorage();
  const now = new Date(2026, 5, 5);
  checkIn(storage, now);
  storage.setItem(storage.key(0), "invalid");
  assert.throws(() => readRecords(storage), /格式异常/);
  assert.equal(checkIn(storage, now), false);
  assert.equal(storage.getItem(storage.key(0)), "invalid");
});
