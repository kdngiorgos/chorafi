// The page: the visitor's buttons and the assistant call the same App.page methods.
import { CROPS, PLACES, loadForecast, waterBalance, sprayWindows, diseaseRisk } from "./farm.js";

const $ = (s) => document.querySelector(s);

class Page {
  constructor() {
    this.field = { place: "patras", crop: "olive" };
    this.tasks = [];
    this.cache = new Map();
  }

  getState() {
    return {
      field: { ...this.field, place_name: PLACES[this.field.place].name, crop_name: CROPS[this.field.crop].name },
      places: Object.keys(PLACES), crops: Object.keys(CROPS), tasks: [...this.tasks],
    };
  }

  setField({ place = this.field.place, crop = this.field.crop }) {
    if (!Object.hasOwn(PLACES, place)) return { ok: false, reason: "Unknown place.", field: "place" };
    if (!Object.hasOwn(CROPS, crop)) return { ok: false, reason: "Unknown crop.", field: "crop" };
    this.field = { place, crop };
    this.render();
    return this.getState();
  }

  forecast() {
    const { lat, lon } = PLACES[this.field.place];
    const key = this.field.place;
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < 600000) return hit.data;
    const data = loadForecast(lat, lon);
    this.cache.set(key, { at: Date.now(), data });
    data.catch(() => this.cache.delete(key));
    return data;
  }

  async answer(fn) {
    const field = this.getState().field;
    return { field, ...fn(await this.forecast()) };
  }

  water() { return this.answer((f) => waterBalance(f, this.field.crop)); }
  spray() { return this.answer((f) => sprayWindows(f)); }
  disease() { return this.answer((f) => diseaseRisk(f, this.field.crop)); }

  addTask(text) {
    const clean = String(text).trim();
    if (!clean || clean.length > 140) return { ok: false, reason: "A task needs 1 to 140 characters.", field: "text" };
    this.tasks.push(clean);
    this.render();
    return this.getState();
  }

  async render() {
    const list = $("#tasks");
    if (!list) return;
    $("#place").value = this.field.place;
    $("#crop").value = this.field.crop;
    list.replaceChildren(...this.tasks.map((t) => Object.assign(document.createElement("li"), { textContent: t })));
    const wanted = `${this.field.place}/${this.field.crop}`;
    try {
      const [w, s, d] = await Promise.all([this.water(), this.spray(), this.disease()]);
      if (wanted !== `${this.field.place}/${this.field.crop}`) return;
      $("#water").textContent = `Next ${w.days.length} days: the crop uses about ${w.crop_use_mm} mm, rain brings ${w.rain_mm} mm, shortfall ${w.shortfall_mm} mm.`;
      $("#spray").textContent = s.windows.length ? s.windows.slice(0, 3).map((x) => `${x.from.replace("T", " ")} for ${x.hours} h`).join(" · ") : "No good spraying hour in the forecast.";
      $("#disease").textContent = !d.disease ? d.rule : `${d.disease}: ${d.flagged_dates.length ? "weather flag on " + d.flagged_dates.join(", ") : "no weather flag in the forecast"}.`;
      $("#spray-rule").textContent = s.rule;
      $("#disease-rule").textContent = d.rule;
      $("#water-rule").textContent = w.method;
    } catch (error) {
      $("#water").textContent = "The weather service could not be reached. Try again in a minute.";
      console.error(error);
    }
  }

  start() {
    const fill = (select, items) => {
      $(select).replaceChildren(...Object.entries(items).map(([id, x]) => Object.assign(document.createElement("option"), { value: id, textContent: x.name })));
    };
    fill("#place", PLACES);
    fill("#crop", CROPS);
    $("#place").addEventListener("change", (e) => this.setField({ place: e.target.value }));
    $("#crop").addEventListener("change", (e) => this.setField({ crop: e.target.value }));
    $("#task-form").addEventListener("submit", (e) => {
      e.preventDefault();
      if (this.addTask($("#task").value).ok !== false) $("#task").value = "";
    });
    this.render();
  }
}

export class App { static page = new Page(); }
if (typeof window !== "undefined") App.page.start();
