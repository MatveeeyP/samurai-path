import express, { type Express } from "express";
import { z } from "zod/v4";

const bank = "https://ege.fipi.ru/bank/";
const project = z.enum([
  "AC437B34557F88EA4115D2F374B0A07B",
  "AF0ED3F2557F8FFC4C06F80B6803FD26",
  "B9ACA5BBB2E19E434CD6BEC25284C67F",
]);
const taskSchema = z.object({ project, id: z.string().regex(/^[A-F0-9]{6}$/) });
const answerSchema = taskSchema.extend({ answer: z.string().trim().min(1).max(250) });

function bankSession() {
  const cookies = new Map<string, string>();
  const signal = AbortSignal.timeout(14000);
  return async (path: string, parameters: Record<string, string>, post = false) => {
    const url = new URL(path, bank);
    const values = new URLSearchParams(parameters);
    if (!post) url.search = values.toString();
    const response = await fetch(url, {
      method: post ? "POST" : "GET",
      body: post ? values : undefined,
      redirect: "error",
      signal,
      headers: {
        cookie: Array.from(cookies.values()).join("; "),
        ...(post && { origin: url.origin, referer: bank + "index.php?proj=" + parameters.proj }),
      },
    });
    if (!response.ok) throw new Error("FIPI returned " + response.status);
    for (const header of response.headers.getSetCookie()) {
      const pair = header.split(";", 1)[0];
      cookies.set(pair.split("=", 1)[0], pair);
    }
    const encoding = /charset\s*=\s*utf-8/i.test(response.headers.get("content-type") ?? "")
      ? "utf-8"
      : "windows-1251";
    return new TextDecoder(encoding).decode(await response.arrayBuffer());
  };
}

function extractGuid(html: string, id: string) {
  const start = html.search(new RegExp('<div\\b[^>]*\\bid\\s*=\\s*["\\\']?q' + id + '(?=[\\s"\\\'>])', "i"));
  if (start < 0) return undefined;
  const inputs = html.slice(start).match(/<input\b[^>]*>/gi) ?? [];
  const field = inputs.find(input => /\bname\s*=\s*["']?guid(?=[\s"'>])/i.test(input));
  const explicit = field?.match(/\bvalue\s*=\s*["']?([a-f0-9]{32})(?=[\s"'>])/i)?.[1];
  if (explicit) return explicit;
  // The current bank leaves the form's guid input blank and exposes the
  // same task identifier on the adjacent favorites control.
  const info = html.slice(start).match(new RegExp(
    '<div\\b[^>]*\\bid\\s*=\\s*["\\\']?i' + id + '(?=[\\s"\\\'>])[\\s\\S]*?changeFavour\\(this,\\s*(?:["\\\']|&#39;|&apos;|&quot;)([a-f0-9]{32})',
    "i",
  ));
  return info?.[1];
}

async function loadQuestion(query: z.infer<typeof taskSchema>, request = bankSession()) {
  await request("index.php", { proj: query.project, qid: query.id });
  const html = await request("questions.php", {
    proj: query.project, qid: query.id, init_filter_themes: "1", search: "1",
  });
  const guid = extractGuid(html, query.id);
  if (!guid) throw new Error("FIPI task did not resolve");
  return { guid, html, request };
}

export function registerSamuraiTasks(app: Express) {
  const cache = new Map<string, { html: string; expires: number }>();
  // Bound requests to the public bank even when clients request fresh IDs.
  let minute = 0;
  let requests = 0;
  const takeSlot = () => {
    const current = Math.floor(Date.now() / 60000);
    if (minute !== current) {
      minute = current;
      requests = 0;
    }
    return ++requests <= 120;
  };

  app.get("/api/samurai/task", async (req, res) => {
    const query = taskSchema.safeParse(req.query);
    if (!query.success) return res.sendStatus(400);
    const key = query.data.project + ":" + query.data.id;
    const saved = cache.get(key);
    if (saved && saved.expires > Date.now()) return res.json({ html: saved.html });
    if (!takeSlot()) return res.sendStatus(429);
    try {
      const { html } = await loadQuestion(query.data);
      if (cache.size >= 160) {
        const oldest = cache.keys().next().value;
        if (oldest) cache.delete(oldest);
      }
      cache.set(key, { html, expires: Date.now() + 3600000 });
      return res.json({ html });
    } catch {
      return res.sendStatus(503);
    }
  });

  app.post("/api/samurai/check", express.json({ limit: "4kb" }), async (req, res) => {
    if (req.get("sec-fetch-site") === "cross-site") return res.sendStatus(403);
    const query = answerSchema.safeParse(req.body);
    if (!query.success) return res.sendStatus(400);
    if (!takeSlot()) return res.sendStatus(429);
    try {
      const { guid, request } = await loadQuestion(query.data);
      const result = (await request("solve.php", {
        proj: query.data.project, guid, answer: query.data.answer,
        chkcode: "", ajax: "1",
      }, true)).trim();
      if (result === "2") return res.json({ correct: false });
      if (result === "3" || result === "1") return res.json({ correct: true });
      return res.sendStatus(503);
    } catch {
      return res.sendStatus(503);
    }
  });
}
