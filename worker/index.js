// Serves the static site (assets binding) and the site-funded model proxy on Workers AI.
const MODEL = "@cf/openai/gpt-oss-120b";
const text = (status, body) => new Response(body, { status, headers: { "content-type": "text/plain", "access-control-allow-origin": "*" } });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname !== "/v1/chat/completions") return env.ASSETS.fetch(request);
    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: { "access-control-allow-origin": "*", "access-control-allow-methods": "POST", "access-control-allow-headers": "content-type" } });
    }
    if (request.method !== "POST") return text(405, "POST only.");
    const origin = request.headers.get("origin");
    // Partner sites call this network from their own pages with their own key, not this proxy.
    if (origin && origin !== url.origin) return text(403, "This model proxy serves only its own site.");
    const { success } = await env.LIMIT.limit({ key: request.headers.get("cf-connecting-ip") ?? "unknown" });
    if (!success) return text(429, "Too many requests. Wait a minute and try again.");
    const raw = await request.text();
    if (raw.length > 60000) return text(413, "That conversation is too long. Start a new chat.");
    let body;
    try { body = JSON.parse(raw); } catch { return text(400, "Bad request."); }
    if (!Array.isArray(body.messages)) return text(400, "Bad request.");
    // Workers AI rejects a null content, which OpenAI allows on tool-call turns.
    const messages = body.messages.map((m) => (m.content == null ? { ...m, content: "" } : m));
    const input = { messages, stream: body.stream === true, max_tokens: 1500, reasoning_effort: "low" };
    if (Array.isArray(body.tools) && body.tools.length) input.tools = body.tools;
    if (body.tool_choice) input.tool_choice = body.tool_choice;
    try {
      const out = await env.AI.run(MODEL, input);
      if (input.stream) return new Response(out, { headers: { "content-type": "text/event-stream", "cache-control": "no-store" } });
      return Response.json(out);
    } catch (error) {
      console.error(error);
      return text(429, "Today's free allowance on this site may be used up. Add your own key in AI model settings, or try tomorrow.");
    }
  },
};
