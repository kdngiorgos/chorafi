import assert from "node:assert/strict";
import test from "node:test";
import { waterBalance, sprayWindows, diseaseRisk } from "../farm.js";
import { ActionRegistry } from "../runtime/actions.js";
import { registerActions } from "../site-actions.js";
import { App } from "../app.js";

const days = ["2027-05-01", "2027-05-02"];
const hours = days.flatMap((d) => Array.from({ length: 24 }, (_, h) => `${d}T${String(h).padStart(2, "0")}:00`));
const fill = (v) => hours.map(() => v);
const forecast = {
  utc_offset_seconds: 0,
  daily: { time: days, temperature_2m_min: [12, 12], temperature_2m_max: [22, 22], precipitation_sum: [0, 12], et0_fao_evapotranspiration: [4, 4] },
  hourly: { time: hours, temperature_2m: fill(18), relative_humidity_2m: fill(95), precipitation: fill(0), wind_speed_10m: fill(8), is_day: hours.map((t) => (+t.slice(11, 13) >= 7 && +t.slice(11, 13) < 19 ? 1 : 0)) },
};

test("water balance is Kc x ET0 minus rain", () => {
  const w = waterBalance(forecast, "tomato", days[0]);
  assert.equal(w.crop_use_mm, 9.2);
  assert.equal(w.shortfall_mm, 0);
  assert.equal(waterBalance(forecast, "banana", days[0]).ok, false);
});
test("spray windows are daylight hours only", () => {
  const s = sprayWindows(forecast, `${days[0]}T00:00`);
  assert.deepEqual(s.windows[0], { from: "2027-05-01T07:00", hours: 12 });
});
test("strong wind closes every window", () => {
  const windy = { ...forecast, hourly: { ...forecast.hourly, wind_speed_10m: fill(30) } };
  assert.equal(sprayWindows(windy, `${days[0]}T00:00`).windows.length, 0);
});
test("late blight needs two humid warm days; mildew needs 10 mm", () => {
  assert.deepEqual(diseaseRisk(forecast, "potato", days[0]).flagged_dates, ["2027-05-02"]);
  assert.deepEqual(diseaseRisk(forecast, "winegrape", days[0]).flagged_dates, ["2027-05-02"]);
});
test("actions register and refuse bad input without changes", async () => {
  const registry = new ActionRegistry();
  await registerActions({ register: registry.register.bind(registry, { base: "http://localhost:8080", network: "chorafi_assistant" }) });
  assert.equal(App.page.setField({ place: "atlantis" }).ok, false);
  assert.equal(App.page.getState().field.place, "patras");
  assert.equal(App.page.addTask("  ").ok, false);
});
