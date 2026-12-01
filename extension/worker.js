const hostName = "local.meet_system_microphone";
const pages = new Set();
const meetings = new Set();
let host;
let muted = null;
let reconnect;
let nextRequest = 0;
const requests = new Map();

function broadcast(reply, error) {
  for (const meeting of pages) {
    meeting.postMessage({
      muted,
      error,
      allowUnmute: meetings.size === 1 && meetings.has(meeting),
      requestId: reply?.meeting === meeting ? reply.requestId : undefined
    });
  }
}

function connectHost() {
  if (host || pages.size === 0) return;
  const connection = chrome.runtime.connectNative(hostName);
  host = connection;
  connection.onMessage.addListener((message) => {
    if (host !== connection) return;
    muted = typeof message.muted === "boolean" ? message.muted : null;
    const reply = requests.get(message.requestId);
    requests.delete(message.requestId);
    broadcast(reply);
  });
  connection.onDisconnect.addListener(() => {
    const error = chrome.runtime.lastError;
    if (host !== connection) return;
    if (error) console.warn(error.message);
    host = undefined;
    requests.clear();
    muted = null;
    broadcast(undefined, error?.message ?? "Native Messaging disconnected");
    reconnect = setTimeout(connectHost, 3000);
  });
}

chrome.runtime.onConnect.addListener((meeting) => {
  if (meeting.name !== "meet-microphone" ||
      meeting.sender?.frameId !== 0 ||
      meeting.sender?.origin !== "https://meet.google.com") {
    meeting.disconnect();
    return;
  }
  pages.add(meeting);
  broadcast();
  connectHost();
  meeting.onMessage.addListener((message) => {
    if (!pages.has(meeting)) return;
    if (typeof message?.inCall === "boolean") {
      if (message.inCall === meetings.has(meeting)) return;
      if (message.inCall) meetings.add(meeting);
      else meetings.delete(meeting);
      broadcast();
      return;
    }
    if (!meetings.has(meeting) || typeof message?.setMuted !== "boolean" ||
        !Number.isSafeInteger(message.requestId)) return;
    if (!host || muted === null) {
      meeting.postMessage({muted: null, requestId: message.requestId});
      return;
    }
    const hostRequest = ++nextRequest;
    requests.set(hostRequest, {meeting, requestId: message.requestId});
    host.postMessage({setMuted: message.setMuted, requestId: hostRequest});
  });
  meeting.onDisconnect.addListener(() => {
    pages.delete(meeting);
    meetings.delete(meeting);
    if (pages.size > 0) {
      broadcast();
      return;
    }
    clearTimeout(reconnect);
    const connection = host;
    host = undefined;
    requests.clear();
    muted = null;
    connection?.disconnect();
  });
});
