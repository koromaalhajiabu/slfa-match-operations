(() => {
  "use strict";
  const cfg = window.SLFA_CONFIG || {};
  const endpoint = String(cfg.url || "").replace(/\/$/, "") + "/functions/v1/nt-player-response-portal";
  const params = new URLSearchParams(window.location.search);
  const token = params.get("t") || "";
  try { window.history.replaceState({}, document.title, window.location.pathname); } catch (_) {}

  const el = (id) => document.getElementById(id);
  const note = (message, bad) => {
    const box = el("note");
    box.textContent = message || "";
    box.className = "note" + (bad ? " bad" : "");
    box.classList.toggle("hidden", !message);
  };
  const showDate = (value) => {
    if (!value) return "To be confirmed";
    const d = new Date(value + (String(value).length === 10 ? "T00:00:00" : ""));
    return Number.isNaN(d.getTime()) ? String(value) : d.toLocaleDateString(undefined, {year:"numeric",month:"long",day:"numeric"});
  };
  async function request(payload) {
    if (!cfg.url || !cfg.key || !endpoint.startsWith("https://")) {
      throw new Error("The secure portal is not configured. Contact the SLFA.");
    }
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { "apikey": cfg.key, "Content-Type": "application/json" },
      cache: "no-store",
      referrerPolicy: "no-referrer",
      body: JSON.stringify(payload)
    });
    let result = {};
    try { result = await response.json(); } catch (_) {}
    if (!response.ok || !result.ok) throw new Error(result.error || "The portal request could not be completed.");
    return result;
  }
  function lockButtons(locked) {
    el("accept").disabled = locked;
    el("decline").disabled = locked;
  }
  async function submit(response) {
    if (!token || !/^[0-9a-f]{64}$/.test(token)) {
      note("This invitation link is invalid. Contact the SLFA National Teams Department.", true);
      return;
    }
    if (!el("confirm").checked) {
      note("Please confirm your identity and decision before submitting.", true);
      return;
    }
    if (!window.confirm(response === "accepted"
      ? "Confirm that you accept this national-team call-up?"
      : "Confirm that you decline this national-team call-up?")) return;

    lockButtons(true);
    note("Submitting your response securely…", false);
    try {
      const result = await request({
        action: "respond",
        token,
        response,
        reason: String(el("reason").value || "").trim().slice(0, 500)
      });
      el("invitation").classList.add("hidden");
      el("intro").textContent = "Your response has been securely recorded.";
      el("intro").classList.remove("hidden");
      note(
        result.result && result.result.response === "accepted"
          ? "Thank you. Your acceptance has been recorded by the SLFA National Teams Department. The team manager will communicate the next instructions."
          : "Your decline has been recorded. The SLFA National Teams Department has been notified. Contact the team manager if you need to discuss your circumstances.",
        false
      );
    } catch (error) {
      lockButtons(false);
      note(error.message || "Your response could not be recorded. Contact the SLFA.", true);
    }
  }
  async function load() {
    if (!token || !/^[0-9a-f]{64}$/.test(token)) {
      el("intro").textContent = "A valid private invitation link is required.";
      note("This invitation link is missing or invalid. Contact the SLFA National Teams Department to request a new link.", true);
      return;
    }
    try {
      const result = await request({action:"inspect", token});
      const invitation = result.invitation || {};
      el("playerName").textContent = invitation.player_name || "—";
      el("teamName").textContent = invitation.team_name || "—";
      el("eventName").textContent = invitation.event_title || "—";
      el("eventDates").textContent = showDate(invitation.start_date) +
        (invitation.end_date ? " – " + showDate(invitation.end_date) : "");
      el("venue").textContent = [invitation.venue, invitation.city, invitation.country].filter(Boolean).join(", ") || "To be confirmed";
      el("expires").textContent = invitation.expires_at ? new Date(invitation.expires_at).toLocaleString() : "As stated in your invitation";
      el("invitation").classList.remove("hidden");
      el("intro").textContent = "Review your official invitation and submit your response below.";
      el("accept").addEventListener("click", () => submit("accepted"));
      el("decline").addEventListener("click", () => submit("declined"));
    } catch (error) {
      el("intro").textContent = "We could not open this invitation.";
      note(error.message || "This invitation link is invalid, expired or already used. Contact the SLFA National Teams Department.", true);
    }
  }
  load();
})();