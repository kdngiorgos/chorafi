// The page's operations as actions the agents can call. Rules live in farm.js and app.js.
import { App } from "./app.js";
import { CROPS, PLACES } from "./farm.js";

const none = { type: "object", properties: {}, additionalProperties: false };
const read = (name, description, execute) => ({ name, description, effect: "read", inputSchema: none, execute });

export function registerActions(actions) {
  actions.register(read("get_field", "Read the field on this page: selected place and crop, the places and crops the site supports, and the visitor's task list.", () => App.page.getState()));
  actions.register({
    name: "set_field",
    description: "Change the page's selected place and/or crop. Call it when the visitor names a supported place or crop that differs from the current one. Returns the new state.",
    effect: "write",
    inputSchema: {
      type: "object", additionalProperties: false,
      properties: { place: { type: "string", enum: Object.keys(PLACES) }, crop: { type: "string", enum: Object.keys(CROPS) } },
    },
    execute: (args) => App.page.setField(args),
  });
  actions.register(read("get_water_balance", "Water need of the selected crop at the selected place for the coming days: daily ET0, rain, crop use and shortfall in mm, with the method.", () => App.page.water()));
  actions.register(read("get_spray_windows", "Coming daylight hours at the selected place when weather suits spraying, with the rule used.", () => App.page.spray()));
  actions.register(read("get_disease_risk", "Weather flags for the selected crop's main disease in the coming days, with the rule used.", () => App.page.disease()));
  actions.register({
    name: "add_task",
    description: "Add one short task to the visitor's on-page task list. Call it only when the visitor asks. Does not remind or send anything.",
    effect: "write",
    inputSchema: { type: "object", additionalProperties: false, required: ["text"], properties: { text: { type: "string", minLength: 1, maxLength: 140 } } },
    execute: (args) => App.page.addTask(args.text),
  });
}
