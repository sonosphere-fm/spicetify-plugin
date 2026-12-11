type PlayingItem = {
  uri: string;
  name?: string;
  duration?: { milliseconds?: number };
  metadata?: Record<string, string | undefined>;
};

type PlaybackState = { item?: PlayingItem | null; isPaused?: boolean; duration?: number } | null;
type SongChangeEvent = Event & { data?: PlaybackState };

declare const Spicetify: {
  Platform?: {
    version?: string;
    History?: { location?: { pathname?: string }; listen(callback: () => void): void };
    PlayerAPI?: { getState?(): PlaybackState };
  };
  Player?: {
    data?: PlaybackState;
    origin?: { _state?: PlaybackState };
    getProgress?(): number;
    getDuration?(): number;
    isPlaying?(): boolean;
    addEventListener(event: "songchange" | "onplaypause", listener: (event: SongChangeEvent) => void): void;
  };
  showNotification?(message: string): void;
} | undefined;

type SonosphereGlobal = typeof globalThis & { __sonosphere?: string };

const endpoint = "https://sonosphere.fm/1/submit-listens";
const tokenKey = "sonosphere.listenbrainzToken";
const queueKey = "sonosphere.pendingListens";
const maxQueued = 1000;

// Bump this for every release: installed copies update only to a higher version.
const sonosphereVersion = "1.1.0";
const updateUrl = "https://raw.githubusercontent.com/sonosphere-fm/spicetify-plugin/main/dist/index.js";
const updateKey = "sonosphere.update";
const updateCheckedKey = "sonosphere.updateCheckedAt";
const updateInterval = 6 * 60 * 60 * 1000;

function mountSettings(): void {
  const existing = document.getElementById("sonosphere-settings");
  const settingsPage = document.querySelector<HTMLElement>(
    ".main-settings-container, [data-testid='settings-page']",
  );
  const route = typeof Spicetify === "undefined" ? undefined : Spicetify.Platform?.History?.location?.pathname;
  const routes = [route, window.location.hash.slice(1), window.location.pathname];
  if (!settingsPage && !routes.some((path) => /^\/(?:preferences|settings)(?:[/?]|$)/.test(path ?? ""))) {
    existing?.remove();
    return;
  }
  const settings = settingsPage ?? document.querySelector<HTMLElement>(
    "main, [role='main'], .Root__main-view",
  );
  if (!settings) return;
  const section = existing ?? createSettings();
  const firstSection = settings.querySelector(
    ".main-settings-section:not(#sonosphere-settings), .main-settings-sectionTitle:not(#sonosphere-settings-title)",
  );
  const firstGroup = firstSection?.closest(".main-settings-section") ?? firstSection?.parentElement;
  if (firstGroup && firstGroup !== settings && settings.contains(firstGroup)) {
    if (firstGroup.previousElementSibling !== section) firstGroup.before(section);
    return;
  }

  const heading = settings.querySelector(".main-settings-title, h1, [role='heading'][aria-level='1']");
  let headerRow = heading;
  while (headerRow?.parentElement && headerRow.parentElement !== settings) {
    headerRow = headerRow.parentElement;
  }
  if (headerRow && headerRow.nextElementSibling !== section) headerRow.after(section);
  else if (!headerRow && !existing) settings.prepend(section);
}

function createSettings(): HTMLElement {
  const section = document.createElement("section");
  section.id = "sonosphere-settings";
  section.className = "main-settings-section";
  section.setAttribute("aria-labelledby", "sonosphere-settings-title");
  section.innerHTML = `
    <style>
      #sonosphere-settings {
        --sono-muted: var(--text-subdued, var(--spice-subtext, #b3b3b3));
      }
      #sonosphere-settings .sono-state {
        color: var(--sono-muted);
        font-size: 14px;
        margin: 4px 0 0;
      }
      #sonosphere-settings .sono-check {
        color: var(--text-positive, #1ed760);
        margin-inline-end: 4px;
      }
      #sonosphere-settings form {
        display: flex;
        flex-wrap: wrap;
        justify-content: space-between;
        align-items: baseline;
        gap: 8px;
      }
      #sonosphere-settings .sono-field {
        display: grid;
        gap: 8px;
        flex: 0 1 320px;
        min-inline-size: 0;
      }
      #sonosphere-settings label { font-size: 14px; }
      #sonosphere-settings input {
        box-sizing: border-box;
        inline-size: 100%;
        min-block-size: 40px;
        padding-inline: 10px;
        background: var(--background-highlight, var(--spice-player, #242424));
        color: inherit;
        border: 1px solid var(--essential-subdued, #727272);
        border-radius: 4px;
        font: inherit;
      }
      #sonosphere-settings .sono-actions {
        display: flex;
        flex-wrap: wrap;
        align-items: center;
        gap: 6px 16px;
      }
      #sonosphere-settings button {
        min-block-size: 32px;
        background: transparent;
        color: inherit;
        border: 1px solid var(--essential-subdued, #727272);
        border-radius: 999px;
        padding-inline: 16px;
        font: inherit;
        font-size: 13px;
        cursor: pointer;
      }
      #sonosphere-settings button:hover { border-color: currentColor; }
      #sonosphere-settings .sono-disconnect { border: 0; padding-inline: 0; }
      #sonosphere-settings .sono-disconnect[hidden] { display: none; }
      #sonosphere-settings a, #sonosphere-settings [role='status'] {
        color: var(--sono-muted);
        font-size: 13px;
        margin: 0;
      }
      #sonosphere-settings [role='status']:empty { display: none; }
      #sonosphere-settings :is(input, button, a):focus-visible {
        outline: 2px solid currentColor;
        outline-offset: 3px;
      }
    </style>
    <h2 id="sonosphere-settings-title" class="main-settings-sectionTitle">Sonosphere</h2>
    <form class="main-settings-row">
      <div>
        <label for="sonosphere-token" class="main-settings-text">ListenBrainz token</label>
        <p id="sonosphere-token-state" class="sono-state">
          <span class="sono-check" aria-hidden="true" hidden>✓</span><span class="sono-state-label"></span>
        </p>
      </div>
      <div class="sono-field">
        <input id="sonosphere-token" type="password" autocomplete="off" spellcheck="false"
          aria-describedby="sonosphere-token-state sonosphere-token-status">
        <div class="sono-actions">
          <button type="submit">Save token</button>
          <button class="sono-disconnect" type="button">Disconnect</button>
          <a href="https://sonosphere.fm/settings/applications" target="_blank" rel="noopener noreferrer">
            Get a token
          </a>
        </div>
        <p id="sonosphere-token-status" role="status"></p>
      </div>
    </form>
  `;

  const form = section.querySelector("form")!;
  const input = section.querySelector("input")!;
  const disconnect = section.querySelector<HTMLButtonElement>("button[type='button']")!;
  const status = section.querySelector("[role='status']")!;
  const state = section.querySelector<HTMLElement>(".sono-state-label")!;
  const check = section.querySelector<HTMLElement>(".sono-check")!;

  function showTokenState(configured: boolean): void {
    state.textContent = configured ? "Token saved" : "No token saved";
    check.hidden = !configured;
    input.placeholder = configured ? "Replace saved token" : "Paste your token";
    disconnect.hidden = !configured;
  }

  showTokenState(Boolean(localStorage.getItem(tokenKey)));

  form.addEventListener("submit", (event) => {
    event.preventDefault();
    const token = input.value.trim();
    if (!token) {
      status.textContent = "Enter a token before saving.";
      return;
    }
    try {
      localStorage.setItem(tokenKey, token);
    } catch {
      status.textContent = "Could not save the token. Spotify’s local storage may be full.";
      return;
    }
    input.value = "";
    showTokenState(true);
    status.textContent = "Token saved on this device.";
  });

  disconnect.addEventListener("click", () => {
    localStorage.removeItem(tokenKey);
    input.value = "";
    showTokenState(false);
    status.textContent = "Token removed. Scrobbling is disconnected.";
    input.focus();
  });

  return section;
}

function positiveNumber(value: unknown): number | undefined {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : undefined;
}

function trackMetadata(item: PlayingItem, duration: number | undefined, playerVersion?: string) {
  const meta = item.metadata ?? {};
  const spotifyId = /^spotify:track:([a-zA-Z0-9]+)$/.exec(item.uri)?.[1];
  if (!spotifyId && !item.uri.startsWith("spotify:local:")) return;

  const artist = Object.keys(meta)
    .filter((key) => /^artist_name(?::\d+)?$/.test(key) && meta[key])
    .sort((a, b) => Number(a.split(":")[1] ?? 0) - Number(b.split(":")[1] ?? 0))
    .map((key) => meta[key]);
  const primaryArtist = meta.artist_name || artist[0];

  const track = meta.title || item.name;
  if (!track || !primaryArtist) return;

  const url = spotifyId ? `https://open.spotify.com/track/${spotifyId}` : undefined;
  return {
    track_name: track,
    artist_name: primaryArtist,
    release_name: meta.album_title || meta.album_name || undefined,
    additional_info: {
      spotify_id: url,
      origin_url: url,
      spotify_uri: spotifyId ? item.uri : undefined,
      spotify_album_uri: spotifyId ? meta.album_uri : undefined,
      spotify_artist_names: spotifyId ? [...new Set(artist)] : undefined,
      spotify_artist_uris: spotifyId ? Object.keys(meta)
        .filter((key) => /^artist_uri(?::\d+)?$/.test(key) && meta[key])
        .map((key) => meta[key]).filter(Boolean) : undefined,
      duration_ms: duration,
      tracknumber: meta.track_number || meta.tracknumber || undefined,
      discnumber: meta.disc_number || meta.discnumber || undefined,
      isrc: meta.isrc || undefined,
      label: meta.label || meta.record_label || undefined,
      release_date: meta.album_release_date || meta.release_date || undefined,
      recording_mbid: meta.recording_mbid || undefined,
      release_mbid: meta.release_mbid || undefined,
      release_group_mbid: meta.release_group_mbid || undefined,
      track_mbid: meta.track_mbid || undefined,
      media_player: "Spotify",
      media_player_version: playerVersion,
      music_service: spotifyId ? "spotify.com" : undefined,
      submission_client: "Sonosphere Spicetify",
    },
  };
}

type TrackMetadata = NonNullable<ReturnType<typeof trackMetadata>>;

type Listen = {
  listened_at?: number;
  track_metadata: TrackMetadata & { additional_info: { duration_played_ms?: number } };
};
type SubmitResult = "ok" | "retry" | "drop";

async function post(token: string, type: "playing_now" | "single", listen: Listen): Promise<SubmitResult> {
  try {
    const response = await fetch(endpoint, {
      method: "POST",
      headers: { Authorization: `Token ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ listen_type: type, payload: [listen] }),
    });
    if (response.ok) return "ok";
    console.warn(`[Sonosphere] ${type} rejected (HTTP ${response.status})`);
    // Keep listens the server may take later: timeouts, rate limits, outages and token problems.
    return [401, 403, 408, 429].includes(response.status) || response.status >= 500 ? "retry" : "drop";
  } catch (error) {
    console.warn(`[Sonosphere] Could not submit ${type}`, error);
    return "retry";
  }
}

function readQueue(): Listen[] {
  try {
    const queue = JSON.parse(localStorage.getItem(queueKey) ?? "[]");
    return Array.isArray(queue) ? queue : [];
  } catch {
    return [];
  }
}

function writeQueue(queue: Listen[]): void {
  try {
    if (queue.length) localStorage.setItem(queueKey, JSON.stringify(queue.slice(-maxQueued)));
    else localStorage.removeItem(queueKey);
  } catch (error) {
    console.warn("[Sonosphere] Could not save pending listens", error);
  }
}

function sameListen(a: Listen, b: Listen): boolean {
  return a.listened_at === b.listened_at && a.track_metadata.track_name === b.track_metadata.track_name;
}

let flushing = false;

async function flushQueue(): Promise<void> {
  const token = localStorage.getItem(tokenKey);
  if (flushing || !token || !readQueue().length) return;
  flushing = true;
  try {
    // Oldest first, a few at a time, to stay well inside the API's rate limit.
    for (let sent = 0; sent < 20; sent++) {
      const [listen] = readQueue();
      if (!listen) break;
      const result = await post(token, "single", listen);
      if (result === "retry") break;
      // Listens queued while this one was in flight go to the end, so the head is still this one.
      const queue = readQueue();
      if (queue[0] && sameListen(queue[0], listen)) queue.shift();
      writeQueue(queue);
      if (result === "ok") {
        console.info("[Sonosphere] Scrobbled:", listen.track_metadata.track_name, "—",
          listen.track_metadata.artist_name);
      }
    }
  } finally {
    flushing = false;
  }
}

async function scrobble(token: string, track: TrackMetadata, startedAt: number, played: number): Promise<void> {
  const listen: Listen = {
    listened_at: startedAt,
    track_metadata: { ...track, additional_info: { ...track.additional_info, duration_played_ms: played } },
  };
  if (readQueue().length) {
    // Older listens are still pending: send this one after them to keep the order.
    writeQueue([...readQueue(), listen]);
    return flushQueue();
  }
  const result = await post(token, "single", listen);
  if (result === "ok") console.info("[Sonosphere] Scrobbled:", track.track_name, "—", track.artist_name);
  else if (result === "retry") writeQueue([...readQueue(), listen]);
}

function threshold(duration: number | undefined): number {
  return duration === undefined ? 240_000 : Math.min(duration / 2, 240_000);
}

function watchSongs(): void {
  const api = typeof Spicetify === "undefined" ? undefined : Spicetify;
  const player = api?.Player;
  if (!player?.addEventListener) {
    setTimeout(watchSongs, 100);
    return;
  }
  api?.Platform?.History?.listen?.(mountSettings);

  let current: {
    uri: string;
    startedAt: number;
    played: number;
    duration?: number;
    track?: TrackMetadata;
    announced: boolean;
    scrobbled: boolean;
  } | undefined;
  let previousTime = performance.now();
  let previousPosition: number | undefined;
  let wasPlaying = false;

  // Save the listen as soon as it counts, so closing Spotify or skipping later can't lose it.
  function maybeScrobble(): void {
    if (!current?.track || current.scrobbled) return;
    const played = Math.round(Math.min(current.played, current.duration ?? Infinity));
    if (played < threshold(current.duration)) return;
    const token = localStorage.getItem(tokenKey);
    if (!token) return;
    current.scrobbled = true;
    void scrobble(token, current.track, current.startedAt, played);
  }

  function finish(elapsed: number): void {
    if (!current) return;
    if (wasPlaying) {
      // Credit playback since the last update, up to the end of the track.
      const remaining = current.duration !== undefined && previousPosition !== undefined
        ? current.duration - previousPosition : 2000;
      current.played += Math.max(0, Math.min(elapsed, remaining));
    }
    maybeScrobble();
  }

  function update(state: PlaybackState | undefined): void {
    const now = performance.now();
    const elapsed = now - previousTime;
    previousTime = now;
    const item = state?.item;
    if (!item) {
      if (state === undefined) return;
      finish(elapsed);
      current = undefined;
      previousPosition = undefined;
      wasPlaying = false;
      return;
    }

    const position = player?.getProgress?.();
    const advanced = position === undefined || previousPosition === undefined
      ? undefined : position - previousPosition;
    const duration = positiveNumber(state?.duration) ?? positiveNumber(player?.getDuration?.())
      ?? positiveNumber(item.duration?.milliseconds) ?? positiveNumber(item.metadata?.duration);
    const playing = state?.isPaused === undefined ? player?.isPlaying?.() === true : !state.isPaused;

    const changed = current?.uri !== item.uri;
    // A repeat: the position jumped from near the end back to the start, or wrapped around
    // by about as much time as has passed (updates can be a minute apart in the background).
    const replayed = !changed && duration !== undefined && duration > 3000
      && position !== undefined && advanced !== undefined && advanced < 0
      && ((position < 2000 && advanced < 3000 - duration)
        || Math.abs(duration - previousPosition! + position - elapsed) <= 2500);

    if (changed || replayed || !current) {
      finish(elapsed);
      // The new track may already have been playing for a while if this update came late.
      const alreadyPlayed = playing && position !== undefined && position > 0 && position <= elapsed + 1500
        ? position : 0;
      current = {
        uri: item.uri,
        startedAt: Math.floor((Date.now() - alreadyPlayed) / 1000),
        played: alreadyPlayed,
        announced: false,
        scrobbled: false,
      };
      console.log("[Sonosphere] Now playing:", item.metadata?.title ?? item.name, item.uri);
    } else if (wasPlaying || playing) {
      // Spotify's position keeps time even when Chromium throttles this timer in a hidden window,
      // so prefer it. Jumps it couldn't have played (seeks) fall back to capped wall-clock time.
      current.played += advanced !== undefined && advanced >= 0 && advanced <= elapsed + 1500
        ? advanced
        : wasPlaying && playing ? Math.min(elapsed, 2000) : 0;
    }
    previousPosition = position;
    wasPlaying = playing;

    current.duration = duration ?? current.duration;
    current.track ??= trackMetadata(item, current.duration, api?.Platform?.version);
    maybeScrobble();
    if (current.announced || !playing) return;

    const token = localStorage.getItem(tokenKey);
    const track = current.track;
    if (!token || !track) return;

    current.announced = true;
    void post(token, "playing_now", { track_metadata: track });
  }

  function poll(): void {
    const state = player?.origin?._state ?? api?.Platform?.PlayerAPI?.getState?.() ?? player?.data;
    update(state);
  }

  function onPlaybackChange(event: SongChangeEvent): void {
    if (event.data === undefined) poll();
    else update(event.data);
  }

  player.addEventListener("songchange", onPlaybackChange);
  player.addEventListener("onplaypause", onPlaybackChange);
  setInterval(poll, 1000);
  poll();

  window.addEventListener("online", () => void flushQueue());
  setInterval(() => void flushQueue(), 60_000);
  void flushQueue();
}

// Updates: fetch the latest bundle in the background, keep it in local storage,
// and run it instead of this one the next time Spotify loads.
function bundleVersion(code: string): string | undefined {
  return /\bsonosphereVersion = "(\d+(?:\.\d+)*)"/.exec(code)?.[1];
}

function isNewer(a: string, b: string): boolean {
  const left = a.split(".").map(Number);
  const right = b.split(".").map(Number);
  for (let i = 0; i < Math.max(left.length, right.length); i++) {
    const difference = (left[i] ?? 0) - (right[i] ?? 0);
    if (difference) return difference > 0;
  }
  return false;
}

function runDownloadedUpdate(): boolean {
  const code = localStorage.getItem(updateKey);
  const downloaded = code ? bundleVersion(code) : undefined;
  if (!code || downloaded === sonosphereVersion) return false;
  if (!downloaded || !isNewer(downloaded, sonosphereVersion)) {
    // The installed copy has caught up (or the download is unusable): drop it.
    localStorage.removeItem(updateKey);
    return false;
  }
  const script = document.createElement("script");
  script.textContent = code;
  (document.head ?? document.documentElement).append(script);
  if ((globalThis as SonosphereGlobal).__sonosphere === downloaded) return true;
  console.warn(`[Sonosphere] Could not start downloaded version ${downloaded}; using ${sonosphereVersion}`);
  localStorage.removeItem(updateKey);
  return false;
}

async function checkForUpdate(): Promise<void> {
  try {
    if (Date.now() - Number(localStorage.getItem(updateCheckedKey)) < updateInterval) return;
    localStorage.setItem(updateCheckedKey, String(Date.now()));
    const response = await fetch(updateUrl, { cache: "no-store" });
    if (!response.ok) return;
    const code = await response.text();
    const latest = bundleVersion(code);
    if (!latest || !isNewer(latest, sonosphereVersion) || !code.includes(tokenKey)) return;
    const saved = localStorage.getItem(updateKey);
    if (saved && bundleVersion(saved) === latest) return;
    localStorage.setItem(updateKey, code);
    console.info(`[Sonosphere] Downloaded version ${latest}; it starts when Spotify reloads`);
    if (typeof Spicetify !== "undefined") {
      Spicetify.showNotification?.(`Sonosphere ${latest} is ready. Reload Spotify to finish updating.`);
    }
  } catch (error) {
    console.warn("[Sonosphere] Update check failed", error);
  }
}

function main(): void {
  new MutationObserver(mountSettings).observe(document.documentElement, {
    childList: true,
    subtree: true,
  });
  mountSettings();
  watchSongs();
  setTimeout(() => void checkForUpdate(), 10_000);
  setInterval(() => void checkForUpdate(), 60 * 60 * 1000);
}

const running = (globalThis as SonosphereGlobal).__sonosphere;
if (running) {
  console.info(`[Sonosphere] Version ${running} is already running; skipping ${sonosphereVersion}`);
} else if (!runDownloadedUpdate()) {
  (globalThis as SonosphereGlobal).__sonosphere = sonosphereVersion;
  main();
}
