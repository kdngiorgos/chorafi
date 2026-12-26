# Chorafi: a farm-day planner run by a small agent team

Chorafi ("field" in Greek) is an open agentic website: a grower picks a place and crop and asks, in plain words, whether the crop needs water, when the weather suits spraying, and whether disease weather is coming.

**Live:** https://chorafi.kdngiorgos.workers.dev (no sign-up, no API key)

## Try
- "Plan my next days for tomatoes in Pyrgos (water, spraying, disease), and add a task to check the drip lines."
- "Any mildew weather for vines in Nemea?"
- "What dose of copper should I use?" (it declines: it never names doses)

## Architecture
```mermaid
flowchart LR
  U[Grower] --> C[Coordinator agent]
  C --> W[Water agent]
  C --> S[Spray agent]
  C --> D[Disease agent]
  W & S & D --> A[Page functions: farm.js]
  A --> M[(Open-Meteo forecast)]
  C -.model calls.-> P[Cloudflare Worker proxy] -.-> L[gpt-oss-120b on Workers AI]
```
- **Agents** are described in `public/chorafi_assistant.hocon` (Neuro SAN network) and run in the browser.
- **Numbers come from code, not the model.** Agents call the same functions the page uses (`public/farm.js`).
- **Actions:** four reads and two reversible writes (change field, add task). Nothing is sent or bought.
- **Other agent sites** can call the three reads through `public/bridge/`.
- **Proxy** (`worker/index.js`): one fixed model, per-visitor rate limit, request size and token limits, no secrets in the site.

## Methods and limits
- Water: FAO-56 mid-season crop coefficient x reference evapotranspiration, minus forecast rain. No soil storage or growth stage.
- Spraying: a weather rule of thumb (wind, temperature, dry spell, daylight).
- Disease: Hutton criteria (late blight), 3-10 rule (grape downy mildew), a rough humidity screen (olive peacock spot). Not field-validated.
- Six Greek places and five crops. Estimates only, not agronomic advice. The small model can word things wrongly; the page's cards show the computed figures.

## Run and test
```sh
node --test "public/tests/*.test.mjs"   # Node 22+
npx wrangler deploy                      # your own Cloudflare account
```

## Credits
- Browser agent runtime and site templates: [cognizant-ai-labs/agentic-web](https://github.com/cognizant-ai-labs/agentic-web) (`public/runtime/`, `public/bridge/`, `public/site.js`, `public/assistant.css`), under their licences.
- Weather: [Open-Meteo](https://open-meteo.com/) (CC BY 4.0). Model: OpenAI gpt-oss-120b on Cloudflare Workers AI.
- Built by George Kandilas in December 2026, with AI coding tools.
