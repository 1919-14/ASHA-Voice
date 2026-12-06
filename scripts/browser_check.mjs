#!/usr/bin/env node
/**
 * Drives the running app in Chrome and reports what it actually did.
 *
 * No dependencies: Chrome exposes the DevTools protocol on a local port, and Node
 * has fetch and WebSocket built in. Used to verify the sample flows end to end
 * against the real backend, and to measure the 360px layout.
 *
 *   1. start Chrome with --remote-debugging-port=9222 (add
 *      --use-fake-ui-for-media-stream --use-fake-device-for-media-stream for `voice`)
 *   2. node scripts/browser_check.mjs [layout|samples|edit|hindi|voice|all]
 */

import { mkdir, writeFile } from "node:fs/promises";

const CDP = process.env.CDP_URL ?? "http://127.0.0.1:9222";
const APP = process.env.APP_URL ?? "http://localhost:8080/";

async function connect() {
  const targets = await (await fetch(`${CDP}/json`)).json();
  const page = targets.find((target) => target.type === "page");
  if (!page) throw new Error("no page target on the debugging port");

  const socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => {
    socket.onopen = resolve;
    socket.onerror = reject;
  });

  let nextId = 0;
  const pending = new Map();
  const listeners = new Map();

  const on = (method, handler) => listeners.set(method, handler);

  socket.onmessage = (event) => {
    const message = JSON.parse(event.data);
    if (message.id && pending.has(message.id)) {
      pending.get(message.id)(message);
      pending.delete(message.id);
      return;
    }
    if (message.method && listeners.has(message.method)) {
      listeners.get(message.method)(message.params, send);
      return;
    }
    if (message.method === "Runtime.consoleAPICalled" && message.params?.type === "error") {
      const text = (message.params.args ?? [])
        .map((arg) => arg.value ?? arg.description ?? arg.type)
        .join(" ");
      console.error("PAGE CONSOLE ERROR:", String(text).slice(0, 800));
    }
    if (message.method === "Runtime.exceptionThrown") {
      const detail = message.params?.exceptionDetails;
      console.error(
        "PAGE EXCEPTION:",
        detail?.exception?.description ?? detail?.text ?? JSON.stringify(detail).slice(0, 600),
      );
    }
  };

  const send = (method, params = {}) =>
    new Promise((resolve) => {
      const id = (nextId += 1);
      pending.set(id, resolve);
      socket.send(JSON.stringify({ id, method, params }));
    });

  return { send, on, close: () => socket.close() };
}

async function evaluate(send, expression) {
  const reply = await send("Runtime.evaluate", {
    expression,
    returnByValue: true,
    awaitPromise: true,
  });

  if (reply.result?.exceptionDetails) {
    throw new Error(`evaluate failed: ${JSON.stringify(reply.result.exceptionDetails)}`);
  }
  return reply.result?.result?.value;
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function bodyText(send) {
  return (await evaluate(send, "document.body.innerText")) ?? "";
}

/**
 * `innerText` returns rendered text, so CSS `text-transform: uppercase` makes a
 * heading read as "SAWAAL". Compare case-insensitively or every such check fails.
 */
async function bodyHas(send, text) {
  return (await bodyText(send)).toLowerCase().includes(text.toLowerCase());
}

async function waitForText(send, text, timeoutMs = 10000) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    if (await bodyHas(send, text)) return true;
    await sleep(120);
  }
  return false;
}

async function clickByText(send, text) {
  return evaluate(
    send,
    `(() => {
      const target = ${JSON.stringify(text)};
      const el = [...document.querySelectorAll("button")].find((b) => b.textContent.includes(target));
      if (!el) return false;
      el.click();
      return true;
    })()`,
  );
}

/** DS6: count elements that actually have a backdrop blur applied. */
async function blurCount(send) {
  return evaluate(
    send,
    `[...document.querySelectorAll("*")].filter((el) => {
      const value = getComputedStyle(el).backdropFilter;
      return value && value !== "none";
    }).length`,
  );
}

async function setViewport(send, width, height) {
  await send("Emulation.setDeviceMetricsOverride", {
    width,
    height,
    deviceScaleFactor: 1,
    mobile: false,
  });
  await send("Page.reload", { ignoreCache: true });
  await sleep(900);
}

async function measure(send, width, height) {
  await setViewport(send, width, height);

  const raw = await evaluate(
    send,
    `JSON.stringify({
      viewport: window.innerWidth,
      docScrollWidth: document.documentElement.scrollWidth,
      bodyScrollWidth: document.body.scrollWidth,
      hero: (() => { const r = document.querySelector(".hero")?.getBoundingClientRect(); return r ? { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width) } : null; })(),
      tagline: (() => { const r = document.querySelector(".hero__tagline")?.getBoundingClientRect(); return r ? { left: Math.round(r.left), right: Math.round(r.right), width: Math.round(r.width), scrollWidth: document.querySelector(".hero__tagline").scrollWidth } : null; })(),
      mic: (() => { const r = document.querySelector(".mic")?.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom), width: Math.round(r.width) } : null; })(),
      banner: (() => { const r = document.querySelector(".banner")?.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom) } : null; })(),
      headline: (() => { const r = document.querySelector(".hero__title")?.getBoundingClientRect(); return r ? { top: Math.round(r.top), bottom: Math.round(r.bottom) } : null; })(),
    })`,
  );

  return JSON.parse(raw);
}

async function runSample(send, label) {
  // Start from a clean home screen.
  await clickByText(send, "Nayi visit");
  await sleep(300);
  await clickByText(send, "Demo only");
  await setViewport(send, 390, 900);
  await clickByText(send, "Hinglish");
  await sleep(300);

  const clicked = await clickByText(send, label);
  if (!clicked) throw new Error(`sample button not found: ${label}`);

  if (!(await waitForText(send, "Aapne kya kaha"))) {
    throw new Error(`review screen never appeared for ${label}\n${await bodyText(send)}`);
  }

  const review = await evaluate(
    send,
    `JSON.stringify([...document.querySelectorAll(".fieldcard")].map((card) => ({
      label: card.querySelector(".fieldcard__label")?.textContent?.trim(),
      value: card.querySelector(".fieldcard__value")?.textContent?.trim(),
      status: card.querySelector(".badge__word")?.textContent?.trim(),
      bar: card.querySelector(".confidence__fill")?.style.width,
    })))`,
  );

  await clickByText(send, "Aage badhein");
  await sleep(400);

  const questions = [];
  for (let guard = 0; guard < 6; guard += 1) {
    if (!(await bodyHas(send, "Sawaal"))) break;

    const question = await evaluate(
      send,
      `document.querySelector(".verify__question")?.textContent?.trim() ?? ""`,
    );
    questions.push(question);
    await clickByText(send, "Haan");
    await sleep(500);
  }

  const afterVerify = await bodyText(send);
  const sawDanger = afterVerify.toLowerCase().includes("dhyan dein");
  const afterContinue = questions.length === 0 ? afterVerify.slice(0, 600) : null;
  let danger = null;

  if (sawDanger) {
    danger = await evaluate(
      send,
      `document.querySelector(".danger__message")?.textContent?.trim() ?? ""`,
    );
    await clickByText(send, "Aage badhein");
    await sleep(500);
  }

  const saved = await waitForText(send, "Record save ho gaya.");

  return {
    sample: label,
    review: JSON.parse(review ?? "[]"),
    questions,
    afterContinue,
    danger,
    saved,
  };
}

/**
 * Capture the current screen. Deliberately does not touch the viewport: resizing
 * reloads the page, which would throw away the flow we are trying to photograph.
 */
async function capture(send, file) {
  await send("Emulation.setScrollbarsHidden", { hidden: true });
  await sleep(250);
  const shot = await send("Page.captureScreenshot", { format: "png" });
  await mkdir("docs/screenshots", { recursive: true });
  await writeFile(file, Buffer.from(shot.result.data, "base64"));
  return file;
}

async function runOffline(send, on) {
  const report = {};
  await send("Page.navigate", { url: APP });
  await sleep(1200);
  await setViewport(send, 390, 900);
  await sleep(700);

  report.serverRecordsBefore = await evaluate(
    send,
    'fetch("/api/records").then((r) => r.json()).then((d) => d.count)',
  );

  // Break only the sync endpoint. Extraction still works, which is the honest
  // shape of "the server is unreachable when it is time to sync".
  await send("Fetch.enable", { patterns: [{ urlPattern: "*/api/records/sync*" }] });
  on("Fetch.requestPaused", (params, sendFn) => {
    void sendFn("Fetch.failRequest", {
      requestId: params.requestId,
      errorReason: "InternetDisconnected",
    });
  });

  await clickByText(send, "Sunita");
  await waitForText(send, "Aapne kya kaha");
  await clickByText(send, "Aage badhein");
  await waitForText(send, "Haan");
  await clickByText(send, "Haan");
  await waitForText(send, "Dhyan dein");
  await clickByText(send, "Aage badhein");
  await waitForText(send, "Record save ho gaya");
  await sleep(500);

  const savedText = await bodyText(send);
  report.pendingShown = savedText.toLowerCase().includes("will sync later");
  report.savedScreen = savedText.replace(/\s+/g, " ").slice(0, 220);
  report.serverRecordsWhileBlocked = await evaluate(
    send,
    'fetch("/api/records").then((r) => r.json()).then((d) => d.count)',
  );

  await send("Fetch.disable");
  // The button relabels itself after a failure, so match the part that is always there.
  report.syncButtonClicked = await clickByText(send, "Sync");
  report.syncedShown = await waitForText(send, "Server par pahunch gaya", 8000);

  report.serverRecordsAfterSync = await evaluate(
    send,
    'fetch("/api/records").then((r) => r.json()).then((d) => d.count)',
  );

  report.recordsTabShowsIt = await (async () => {
    await clickByText(send, "Records");
    await sleep(600);
    const text = await bodyText(send);
    return text.toLowerCase().includes("sunita") && text.toLowerCase().includes("synced");
  })();

  return report;
}


/**
 * Correct a name on the review screen.
 *
 * This is the bug the owner hit with a real microphone: the only editor was a
 * numeric keypad, so a wrong name could not be fixed. The check types a new name
 * into the field's own input and reads the card back.
 */
async function runEdit(send) {
  await send("Page.navigate", { url: APP });
  await sleep(1200);
  await setViewport(send, 390, 900);
  await sleep(500);

  await clickByText(send, "Sunita");
  await waitForText(send, "Aapne kya kaha");

  const editOpened = await evaluate(
    send,
    `(() => {
      const buttons = [...document.querySelectorAll("button")]
        .filter((b) => b.textContent.trim() === "Badlein");
      if (!buttons.length) return false;
      buttons[0].click();
      return true;
    })()`,
  );
  await sleep(300);

  const typed = await evaluate(
    send,
    `(() => {
      const input = document.querySelector(".fieldcard input");
      if (!input) return false;
      const setter = Object.getOwnPropertyDescriptor(
        window.HTMLInputElement.prototype,
        "value",
      ).set;
      setter.call(input, "Ram");
      input.dispatchEvent(new Event("input", { bubbles: true }));
      return true;
    })()`,
  );
  if (typed) {
    await clickByText(send, "Save karein");
    await sleep(400);
  }

  const text = await bodyText(send);
  const card = await evaluate(
    send,
    `document.querySelector(".fieldcard__value")?.textContent?.trim() ?? ""`,
  );
  return {
    editOpened,
    typed,
    card,
    excerpt: text.replace(/\s+/g, " ").slice(0, 240),
    showsRam: card === "Ram",
    stillShowsOldName: text.includes("Sunita"),
  };
}

/**
 * Answer a read-back by voice with no speech, and check the visit survives.
 *
 * Owner's bug: tapping "Bolkar batao", saying nothing, and being sent back to the
 * first microphone with the draft gone. The screen must stay on the question, keep
 * the values, and say what happened. Run Chrome with a fake microphone so this is
 * deterministic (silence, then the 4 s no-speech timer).
 */
async function runVoiceFailure(send) {
  await send("Page.navigate", { url: APP });
  await sleep(1200);
  await setViewport(send, 390, 900);
  await sleep(400);

  await clickByText(send, "Sunita");
  await waitForText(send, "Aapne kya kaha");
  await clickByText(send, "Aage badhein");
  await waitForText(send, "Haan");

  const before = await bodyText(send);
  await clickByText(send, "Bolkar batao");
  await sleep(7000);

  const after = await bodyText(send);
  const has = (text) => after.replace(/\s+/g, " ").includes(text);
  return {
    stayedOnVerify: has("Haan") && has("Sawaal"),
    keptQuestion: has("BP 150"),
    noteShown: has("Awaaz nahi aayi"),
    backAtStart: has("Sunita") === false && has("Haan") === false,
    excerpt: after.replace(/\s+/g, " ").slice(0, 240),
    beforeExcerpt: before.replace(/\s+/g, " ").slice(0, 120),
  };
}

async function runTransparency(send) {
  await send("Page.navigate", { url: APP });
  await sleep(1200);
  await setViewport(send, 1280, 900);
  await sleep(500);

  const openedMetrics = await clickByText(send, "Metrics");
  await waitForText(send, "System khula karein");
  await sleep(400);
  const desktop = [await capture(send, "docs/screenshots/metrics-1280.png")];

  const openedModal = await clickByText(send, "System khula karein");
  await waitForText(send, "Poora system khula");
  await sleep(300);
  const dialog = JSON.parse(
    await evaluate(
      send,
      `JSON.stringify((() => {
        const el = document.querySelector('[role="dialog"]');
        if (!el) return null;
        const r = el.getBoundingClientRect();
        return {
          labelled: el.getAttribute("aria-labelledby"),
          modal: el.getAttribute("aria-modal"),
          width: Math.round(r.width),
          height: Math.round(r.height),
          scrollWidth: document.documentElement.scrollWidth,
          viewport: window.innerWidth,
        };
      })())`,
    ),
  );
  desktop.push(await capture(send, "docs/screenshots/transparency-1280.png"));

  await send("Input.dispatchKeyEvent", { type: "keyDown", key: "Escape", code: "Escape" });
  await send("Input.dispatchKeyEvent", { type: "keyUp", key: "Escape", code: "Escape" });
  await sleep(300);
  const closed = await evaluate(send, 'document.querySelector(\'[role="dialog"]\') === null');

  await setViewport(send, 390, 900);
  await sleep(600);
  await clickByText(send, "Metrics");
  await waitForText(send, "System khula karein");
  await sleep(300);
  const mobile = [await capture(send, "docs/screenshots/metrics-390.png")];
  await clickByText(send, "System khula karein");
  await waitForText(send, "Poora system khula");
  await sleep(300);
  mobile.push(await capture(send, "docs/screenshots/transparency-390.png"));

  const mobileFit = JSON.parse(
    await evaluate(
      send,
      `JSON.stringify({
        viewport: window.innerWidth,
        docScrollWidth: document.documentElement.scrollWidth,
        panelWidth: Math.round(document.querySelector('[role="dialog"]')?.getBoundingClientRect().width ?? 0)
      })`,
    ),
  );

  if (!openedMetrics || !openedModal || !closed || !dialog || mobileFit.docScrollWidth > mobileFit.viewport) {
    process.exitCode = 1;
  }

  return { openedMetrics, openedModal, closed, dialog, mobileFit, screens: [...desktop, ...mobile] };
}

async function main() {
  const mode = process.argv[2] ?? "all";
  const { send, on, close } = await connect();
  await send("Page.enable");
  await send("Runtime.enable");
  await send("Page.navigate", { url: APP });
  await sleep(1200);

  const report = {};

  if (mode === "layout" || mode === "all") {
    report.layout360 = await measure(send, 360, 800);
    report.layout1280 = await measure(send, 1280, 900);
    await setViewport(send, 390, 900);
  }

  if (mode === "edit") {
    report.edit = await runEdit(send);
  }

  if (mode === "voice") {
    report.voice = await runVoiceFailure(send);
  }

  if (mode === "screens") {
    await setViewport(send, 390, 900);
    await clickByText(send, "Sunita");
    await waitForText(send, "Aapne kya kaha");
    await sleep(400);
    await send("Emulation.setScrollbarsHidden", { hidden: true });
    report.screens = [await capture(send, "docs/screenshots/review-390.png")];
    report.blur = { review: await blurCount(send) };

    // DS3: status must still read with no colour at all.
    await evaluate(send, 'document.documentElement.style.filter = "grayscale(1)"');
    await sleep(300);
    report.screens.push(await capture(send, "docs/screenshots/review-greyscale.png"));
    await evaluate(send, 'document.documentElement.style.filter = ""');

    await clickByText(send, "Aage badhein");
    await waitForText(send, "Haan");
    await sleep(400);
    report.screens.push(await capture(send, "docs/screenshots/verify-390.png"));
    report.blur.verify = await blurCount(send);

    await clickByText(send, "Haan");
    await waitForText(send, "Dhyan dein");
    await sleep(400);
    report.screens.push(await capture(send, "docs/screenshots/danger-390.png"));
    report.blur.danger = await blurCount(send);

    await clickByText(send, "Aage badhein");
    await waitForText(send, "Record save ho gaya");
    await sleep(400);
    report.screens.push(await capture(send, "docs/screenshots/saved-390.png"));
    report.blur.saved = await blurCount(send);
  }

  if (mode === "shot") {
    await setViewport(send, 360, 800);
    const small = await capture(send, "docs/screenshots/home-360.png");
    await setViewport(send, 1280, 900);
    const wide = await capture(send, "docs/screenshots/home-1280.png");
    report.shots = [small, wide];
  }

  if (mode === "listening") {
    await setViewport(send, 390, 900);
    const started = await clickByText(send, "Bolo / Speak");
    await sleep(900);
    const text = (await bodyText(send)).replace(/\s+/g, " ");
    report.listening = {
      started,
      doneButton: await bodyHas(send, "Ho gaya"),
      pauseHint: await bodyHas(send, "ruk kar soch"),
      stillListening: await bodyHas(send, "Sun raha hoon"),
      excerpt: text.slice(0, 220),
    };
    report.screens = [await capture(send, ".chrome-check/listening-390.png")];
    await clickByText(send, "Rukein");
    if (!started || !report.listening.doneButton || !report.listening.pauseHint) {
      process.exitCode = 1;
    }
  }

  if (mode === "help") {
    // The Space can take longer than the fixed settle time on a cold start.
    for (let attempt = 0; attempt < 50; attempt += 1) {
      if (await evaluate(send, 'document.querySelectorAll(".nav__tab").length')) break;
      await sleep(300);
    }

    // The tab label is translated, so find it by its three known words.
    const clicked = await evaluate(
      send,
      `(() => {
        const tab = [...document.querySelectorAll(".nav__tab")].find((el) =>
          /^(madad|help|मदद)$/i.test(el.textContent.trim()),
        );
        if (!tab) return false;
        tab.click();
        return true;
      })()`,
    );
    await sleep(800);

    const audit = JSON.parse(
      await evaluate(
        send,
        `JSON.stringify({
          steps: document.querySelectorAll(".helpstep").length,
          markers: document.querySelectorAll(".helpstep__marker").length,
          images: [...document.querySelectorAll(".helpstep__shot img")].map((img) => ({
            src: img.getAttribute("src"),
            loaded: img.complete && img.naturalWidth > 0,
            width: img.naturalWidth,
          })),
        })`,
      ),
    );

    report.help = {
      clicked,
      tabs: await evaluate(send, '[...document.querySelectorAll(".nav__tab")].map((el) => el.textContent.trim())'),
      ...audit,
    };
    report.screens = [await capture(send, "docs/screenshots/help-1280.png")];

    // Verification shots of the lower steps stay in the ignored scratch folder.
    for (const index of [1, 2, 3, 4]) {
      await evaluate(
        send,
        `document.querySelectorAll(".helpstep")[${index}]?.scrollIntoView({ block: "center" })`,
      );
      await sleep(300);
      report.screens.push(await capture(send, `.chrome-check/help-step${index + 1}.png`));
    }

    // A phone view of the same page: the cards stack, screenshots go full width.
    await setViewport(send, 390, 900);
    await evaluate(
      send,
      `(() => {
        const tab = [...document.querySelectorAll(".nav__tab")].find((el) =>
          /^(madad|help|मदद)$/i.test(el.textContent.trim()),
        );
        if (!tab) return false;
        tab.click();
        return true;
      })()`,
    );
    await sleep(600);
    report.screens.push(await capture(send, ".chrome-check/help-390.png"));

    if (!clicked || audit.steps !== 5 || audit.images.some((image) => !image.loaded)) {
      process.exitCode = 1;
    }
  }

  if (mode === "samples" || mode === "all") {
    report.samples = [];
    for (const label of ["Sunita", "Meena", "Kavita"]) {
      report.samples.push(await runSample(send, label));
    }
  }

  if (mode === "transparency") {
    report.transparency = await runTransparency(send);
  }

  if (mode === "library") {
    await setViewport(send, 390, 900);
    await sleep(600);
    await clickByText(send, "Records");
    await sleep(900);
    report.library = [await capture(send, "docs/screenshots/records-390.png")];
    await clickByText(send, "Metrics");
    await sleep(1200);
    report.library.push(await capture(send, "docs/screenshots/metrics-390.png"));
  }

  if (mode === "hindi") {
    // Hindi mode used to inherit English strings from the English copy object.
    // Read what the page actually shows after switching, not the source.
    await setViewport(send, 1280, 900);
    await clickByText(send, "हिंदी");
    await sleep(600);
    const text = await bodyText(send);
    const leaked = ["Language", "Sound", "Samples", "Visit", "Records", "Metrics", "Online", "Offline", "Demo only"].filter(
      (word) => new RegExp(`(^|\s)${word}($|\s|·)`).test(text),
    );
    report.hindi = { leaks: leaked, devanagari: /[ऀ-ॿ]/.test(text) };
    if (leaked.length > 0 || !report.hindi.devanagari) {
      process.exitCode = 1;
    }
  }

  if (mode === "offline") {
    report.offline = await runOffline(send, on);
  }

  if (mode === "screens") {
    await clickByText(send, "Nayi visit");
  }

  console.log(JSON.stringify(report, null, 2));
  close();
}

main().catch((error) => {
  console.error("BROWSER_CHECK_FAILED:", error.message);
  process.exit(1);
});
