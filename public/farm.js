// Pure farm rules and the weather read. No DOM, so the page, the bridge and tests share it.
export const PLACES = {
  patras: { name: "Patras", lat: 38.2466, lon: 21.7346 },
  pyrgos: { name: "Pyrgos (Ilia)", lat: 37.6753, lon: 21.4410 },
  kalamata: { name: "Kalamata", lat: 37.0389, lon: 22.1142 },
  nemea: { name: "Nemea", lat: 37.8206, lon: 22.6617 },
  larissa: { name: "Larissa", lat: 39.6390, lon: 22.4191 },
  heraklion: { name: "Heraklion", lat: 35.3387, lon: 25.1442 },
};

// Mid-season single crop coefficients, FAO Irrigation and Drainage Paper 56, table 12.
export const CROPS = {
  olive: { name: "Olive", kc: 0.70 },
  winegrape: { name: "Wine grape", kc: 0.70 },
  tomato: { name: "Tomato", kc: 1.15 },
  potato: { name: "Potato", kc: 1.15 },
  maize: { name: "Maize (grain)", kc: 1.20 },
};

// Rules of thumb. They are shown to the user with every answer, and are not label advice.
export const SPRAY_RULE = "Wind 2-15 km/h, air 8-25 °C, no rain in that hour or the 6 hours after, daylight only.";

const round = (n) => Math.round(n * 10) / 10;
const sum = (list) => list.reduce((a, b) => a + b, 0);

export async function loadForecast(lat, lon, fetchFn = fetch) {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.search = new URLSearchParams({
    latitude: String(lat), longitude: String(lon), timezone: "auto",
    past_days: "2", forecast_days: "5",
    daily: "temperature_2m_min,temperature_2m_max,precipitation_sum,et0_fao_evapotranspiration",
    hourly: "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m,is_day",
  }).toString();
  const response = await fetchFn(url);
  if (!response.ok) throw new Error(`Weather service answered ${response.status}.`);
  return response.json();
}

// The forecast's local "now" as YYYY-MM-DDTHH:00.
export function localNow(forecast, at = Date.now()) {
  return new Date(at + forecast.utc_offset_seconds * 1000).toISOString().slice(0, 13) + ":00";
}

export function waterBalance(forecast, cropId, today = localNow(forecast).slice(0, 10)) {
  const crop = CROPS[cropId];
  const d = forecast.daily;
  const start = d.time.indexOf(today);
  if (!crop || start < 0) return { ok: false, reason: "No forecast or unknown crop." };
  const days = d.time.slice(start).map((date, i) => {
    const et0 = d.et0_fao_evapotranspiration[start + i];
    const rain = d.precipitation_sum[start + i];
    return { date, et0_mm: et0, rain_mm: rain, crop_use_mm: round(et0 * crop.kc) };
  });
  const use = round(sum(days.map((x) => x.crop_use_mm)));
  const rain = round(sum(days.map((x) => x.rain_mm)));
  return {
    ok: true, crop: crop.name, kc: crop.kc, days, crop_use_mm: use, rain_mm: rain,
    shortfall_mm: round(Math.max(0, use - rain)),
    method: "Crop use = FAO-56 mid-season Kc x Open-Meteo reference ET0. Ignores soil storage, runoff and growth stage.",
  };
}

export function sprayWindows(forecast, now = localNow(forecast)) {
  const h = forecast.hourly;
  const good = (i) => {
    const wind = h.wind_speed_10m[i];
    const temp = h.temperature_2m[i];
    const rain = h.precipitation.slice(i, i + 7);
    return h.is_day[i] === 1 && wind >= 2 && wind <= 15 && temp >= 8 && temp <= 25 && rain.every((r) => r === 0);
  };
  const windows = [];
  let open = null;
  for (let i = 0; i < h.time.length; i++) {
    if (h.time[i] < now) continue;
    if (good(i)) {
      open ??= { from: h.time[i], hours: 0 };
      open.hours++;
    } else if (open) {
      windows.push(open);
      open = null;
    }
    if (windows.length >= 6) break;
  }
  if (open && windows.length < 6) windows.push(open);
  return { ok: true, windows, rule: SPRAY_RULE, from: now };
}

export function diseaseRisk(forecast, cropId, today = localNow(forecast).slice(0, 10)) {
  const d = forecast.daily;
  const h = forecast.hourly;
  const humidHours = (date) => h.time.filter((t, i) => t.startsWith(date) && h.relative_humidity_2m[i] >= 90).length;
  if (cropId === "tomato" || cropId === "potato") {
    const met = d.time.map((date, i) => d.temperature_2m_min[i] >= 10 && humidHours(date) >= 6);
    const dates = d.time.filter((date, i) => i > 0 && met[i] && met[i - 1] && date >= today);
    return { ok: true, disease: "Late blight", rule: "Hutton criteria: two days in a row with minimum 10 °C or more and at least 6 hours at 90% humidity or more.", flagged_dates: dates };
  }
  if (cropId === "winegrape") {
    const dates = d.time.filter((date, i) => date >= today && d.temperature_2m_min[i] >= 10 && d.precipitation_sum[i] + (d.precipitation_sum[i - 1] ?? 0) >= 10);
    return { ok: true, disease: "Downy mildew (primary infection)", rule: "3-10 rule: 10 °C or more, shoots of 10 cm or more, and 10 mm of rain in 48 hours. Check shoot length yourself.", flagged_dates: dates };
  }
  if (cropId === "olive") {
    const dates = d.time.filter((date) => date >= today && h.time.filter((t, i) => t.startsWith(date) && h.relative_humidity_2m[i] >= 90 && h.temperature_2m[i] >= 10 && h.temperature_2m[i] <= 22).length >= 12);
    return { ok: true, disease: "Olive peacock spot (favourable weather)", rule: "Simple screen: at least 12 hours in a day at 90% humidity or more and 10-22 °C. A rough indicator, not a validated model.", flagged_dates: dates };
  }
  return { ok: true, disease: null, rule: "No disease rule for this crop on this site.", flagged_dates: [] };
}
