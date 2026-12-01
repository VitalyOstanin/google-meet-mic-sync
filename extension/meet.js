const microphoneLabel = /(?:microphone|микрофон)/iu;
const leaveLabel = /^(?:leave (?:call|meeting)|покинуть (?:вызов|звонок|встречу|видеовстречу|совещание)|выйти из (?:вызова|звонка|встречи|совещания)|завершить (?:вызов|звонок))(?:\s*\(|$)/iu;
const systemBanner = /^(?:микрофон выключен системой|(?:your )?microphone is muted (?:by (?:the system|your system settings)|by your system))[.!]?$/iu;
const systemBannerDetails = /^(?:включить микрофон и увеличить уровень громкости можно в настройках компьютера|(?:go to your computer.s settings to unmute your microphone and adjust its level|unmute your microphone and adjust its level in your computer.s settings))[.!]?$/iu;
const microphoneWarningLabel = /^(?:подробнее о проблеме с микрофоном|learn more about (?:your|the) microphone issue)$/iu;
const dismissLabel = /^(?:close(?: notification| tooltip)?|dismiss(?: notification| tooltip)?|закрыть(?: уведомление| подсказку)?|скрыть)(?:\s*\(|$)/iu;
const buttonSelector = 'button, [role="button"]';
let port;
let inCall = false;
let reconnectAfter = 0;
let currentMute = null;
let previousMute = null;
let allowUnmute = false;
let desiredMute = null;
let autoAction;
let waitingForSystem;
let nextRequest = 0;
let scheduled = false;
let diagnosticCount = 0;
let nextControlsDiagnostic = 0;
const lastDiagnostic = new Map();

function diagnostic(event, details) {
  if (diagnosticCount >= 60) return;
  const entry = JSON.stringify(details);
  if (lastDiagnostic.get(event) === entry) return;
  lastDiagnostic.set(event, entry);
  diagnosticCount++;
  console.info(`[Meet Mic Sync] ${event} ${entry}`);
}

function label(button) {
  return button.getAttribute("aria-label") || button.getAttribute("data-tooltip") || "";
}

function visible(button) {
  return button.getClientRects().length > 0 && !button.closest('[aria-hidden="true"]');
}

function microphoneButton() {
  const toolbar = [...document.querySelectorAll('button[aria-label], [role="button"][aria-label]')];
  const leave = toolbar.find((button) => leaveLabel.test(label(button)) && visible(button));
  const controls = [...document.querySelectorAll('[data-is-muted="true"], [data-is-muted="false"]')];
  const microphones = controls.filter(
    (button) => button.matches(buttonSelector) && microphoneLabel.test(label(button)) && visible(button)
  );
  const now = performance.now();
  if (diagnosticCount < 60 && now >= nextControlsDiagnostic) {
    nextControlsDiagnostic = now + 500;
    diagnostic("controls", {
      leave: leave ? label(leave) : null,
      muteControls: controls.filter(visible).length,
      microphoneLabels: toolbar.filter((button) => visible(button) && microphoneLabel.test(label(button)))
        .slice(0, 6).map((button) => ({
          label: label(button), muted: button.getAttribute("data-is-muted"),
          disabled: button.disabled || button.getAttribute("aria-disabled") === "true"
        })),
      matched: Boolean(leave && microphones.length === 1)
    });
  }
  return leave && microphones.length === 1 ? microphones[0] : null;
}

function systemBannerContainer(message) {
  const dialog = message.closest('[role="dialog"][jsname="sRORxc"]');
  if (dialog && [...dialog.querySelectorAll(buttonSelector)].some((button) => dismissLabel.test(label(button)))) {
    return dialog;
  }
  let parent = message.parentElement;
  for (let depth = 0; parent && parent !== document.body && depth < 8; depth++, parent = parent.parentElement) {
    const buttons = [...parent.querySelectorAll(buttonSelector)];
    if (buttons.length === 0) continue;
    if (buttons.length !== 1 || !dismissLabel.test(label(buttons[0]))) break;

    const details = parent.textContent.replace(message.textContent, "")
      .replace(buttons[0].textContent || "", "").replace(/\s+/gu, " ").trim();
    if (details === "" || systemBannerDetails.test(details)) return parent;
  }
  return message.closest('[role="alert"], [role="status"], [role="tooltip"], [aria-live]') ? message : null;
}

function hideSystemBanner() {
  const titleNodes = document.evaluate(
    '//text()[contains(., "выключен системой") or contains(., " is muted by ")]',
    document, null, XPathResult.ORDERED_NODE_SNAPSHOT_TYPE, null
  );
  const banners = new Set();
  let matchedTitles = 0;
  for (let index = 0; index < titleNodes.snapshotLength; index++) {
    const message = titleNodes.snapshotItem(index).parentElement;
    if (message && systemBanner.test(message.textContent.trim())) {
      matchedTitles++;
      const banner = systemBannerContainer(message);
      if (banner) banners.add(banner);
    }
  }
  diagnostic("banner", {
    titleNodes: titleNodes.snapshotLength, matchedTitles,
    containers: [...banners].map((banner) => ({
      tag: banner.tagName, role: banner.getAttribute("role"),
      hasDismissButton: [...banner.querySelectorAll(buttonSelector)].some((button) => dismissLabel.test(label(button)))
    }))
  });
  for (const hidden of document.querySelectorAll("[data-system-microphone-banner]")) {
    if (!banners.has(hidden)) hidden.removeAttribute("data-system-microphone-banner");
  }
  for (const banner of banners) {
    if (!banner.hasAttribute("data-system-microphone-banner")) {
      banner.setAttribute("data-system-microphone-banner", "");
    }
  }
  return banners;
}

function setDesiredMute(muted) {
  if (desiredMute === muted) return;
  desiredMute = muted;
  autoAction = undefined;
}

function systemWarningDismissButton(banners) {
  for (const banner of banners) {
    if (!banner.matches('[role="dialog"][jsname="sRORxc"]')) continue;
    const dismiss = [...banner.querySelectorAll(buttonSelector)].filter((element) => dismissLabel.test(label(element)));
    if (dismiss.length === 1) return dismiss[0];
  }
  return null;
}

function applySystemMuteWarning(button, dismiss) {
  if (autoAction === "dismissed") return;
  if (dismiss) {
    autoAction = "dismissed";
    diagnostic("dismiss-system-warning", {expected: true});
    dismiss.click();
  } else if (autoAction !== "requested-warning") {
    autoAction = "requested-warning";
    diagnostic("request-system-warning", {expected: true});
    button.click();
  }
}

function receiveState(message) {
  diagnostic("native-state", {
    muted: message.muted, requestId: message.requestId, error: message.error,
    allowUnmute: message.allowUnmute
  });
  currentMute = message.muted;
  allowUnmute = message.allowUnmute;
  const acknowledged = waitingForSystem !== undefined && message.requestId === waitingForSystem;
  if (currentMute === null) {
    setDesiredMute(null);
    waitingForSystem = undefined;
  } else if (acknowledged || waitingForSystem === undefined && currentMute !== previousMute) {
    if (currentMute || previousMute === true || acknowledged) setDesiredMute(currentMute);
    previousMute = currentMute;
    waitingForSystem = undefined;
  }
  scheduleRefresh();
}

function connect() {
  diagnostic("native-connect", {});
  const connection = chrome.runtime.connect({name: "meet-microphone"});
  port = connection;
  connection.onMessage.addListener(receiveState);
  connection.onDisconnect.addListener(() => {
    diagnostic("port-disconnected", {error: chrome.runtime.lastError?.message});
    if (port !== connection) return;
    port = undefined;
    currentMute = null;
    setDesiredMute(null);
    waitingForSystem = undefined;
    reconnectAfter = performance.now() + 1500;
    setTimeout(scheduleRefresh, 1500);
  });
}

function refresh() {
  scheduled = false;
  const banners = hideSystemBanner();
  const button = microphoneButton();
  if (!port && performance.now() >= reconnectAfter) {
    inCall = false;
    connect();
  }
  if (Boolean(button) !== inCall && port) {
    inCall = Boolean(button);
    port.postMessage({inCall});
    setDesiredMute(inCall && currentMute === true ? true : null);
    waitingForSystem = undefined;
  }
  if (!button) return;
  if (waitingForSystem !== undefined || desiredMute === null) return;
  if (desiredMute === false && !allowUnmute) {
    setDesiredMute(null);
    return;
  }
  if ((button.getAttribute("data-is-muted") === "true") === desiredMute) {
    setDesiredMute(null);
    return;
  }
  const warningMode = microphoneWarningLabel.test(label(button));
  if (desiredMute === true && currentMute === true) {
    const dismiss = systemWarningDismissButton(banners);
    if (dismiss || warningMode) {
      applySystemMuteWarning(button, dismiss);
      return;
    }
  }
  if (warningMode) {
    diagnostic("auto-click-blocked", {label: label(button), desiredMute});
    return;
  }
  if (button.disabled || button.getAttribute("aria-disabled") === "true") return;
  if (autoAction) return;
  const expected = desiredMute;
  autoAction = "clicked";
  diagnostic("auto-click", {expected, before: button.getAttribute("data-is-muted")});
  button.click();
  setTimeout(() => {
    const current = microphoneButton();
    diagnostic("auto-click-result", {expected, after: current?.getAttribute("data-is-muted") ?? null});
  }, 400);
}

function scheduleRefresh() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(refresh, 0);
}

document.addEventListener("click", (event) => {
  if (!event.isTrusted || !port || !inCall || currentMute === null) return;
  const button = microphoneButton();
  if (!button || !event.composedPath().includes(button) ||
      microphoneWarningLabel.test(label(button)) ||
      button.disabled || button.getAttribute("aria-disabled") === "true") return;
  event.preventDefault();
  event.stopImmediatePropagation();
  waitingForSystem = ++nextRequest;
  setDesiredMute(null);
  diagnostic("manual-click", {requestId: waitingForSystem, before: button.getAttribute("data-is-muted")});
  port.postMessage({
    setMuted: button.getAttribute("data-is-muted") !== "true",
    requestId: waitingForSystem
  });
}, true);

diagnostic("started", {});
connect();
new MutationObserver(scheduleRefresh).observe(document, {
  childList: true,
  subtree: true,
  characterData: true,
  attributes: true,
  attributeFilter: ["aria-label", "aria-disabled", "data-is-muted", "hidden", "disabled", "aria-hidden"]
});
scheduleRefresh();
