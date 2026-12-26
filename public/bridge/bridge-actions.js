// Reads shared with other agentic websites. They use only public weather data.
import { CROPS, PLACES, loadForecast, waterBalance, sprayWindows, diseaseRisk } from "../farm.js";

const input = {
  type: "object", additionalProperties: false,
  properties: { place: { type: "string", enum: Object.keys(PLACES) }, crop: { type: "string", enum: Object.keys(CROPS) } },
};
const share = (name, description, fn) => ({
  name, description: `${description} Pass place and crop.`, effect: "read", availability: "bridge", callerOrigins: ["*"], inputSchema: input,
  execute: async ({ place = "patras", crop = "olive" }) => ({ place, crop, ...fn(await loadForecast(PLACES[place].lat, PLACES[place].lon), crop) }),
});

export function registerActions(actions) {
  actions.register(share("get_water_balance", "Crop water need, rain and shortfall in mm.", (f, c) => waterBalance(f, c)));
  actions.register(share("get_spray_windows", "Hours whose weather suits spraying.", (f) => sprayWindows(f)));
  actions.register(share("get_disease_risk", "Weather flags for the crop's main disease.", (f, c) => diseaseRisk(f, c)));
}
