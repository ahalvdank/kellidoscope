import type { APIRoute } from "astro";
import { buildLlmsTxt } from "../lib/llms";
import { loadLlmsInputs } from "../lib/llmsInputs";

export const GET: APIRoute = async ({ site }) =>
  new Response(buildLlmsTxt(await loadLlmsInputs(site!)), { headers: { "Content-Type": "text/plain; charset=utf-8" } });
