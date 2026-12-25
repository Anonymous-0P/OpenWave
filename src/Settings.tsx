import { useState, useEffect } from "react";
import { audio, save, gains, equalize, frequencies, fail } from "./player";
import { clearCache } from "./providers";
import { clearVideoCache } from "./videoSearch";
import { SegmentedControl } from "./ui";
import { fillStyle } from "./Playback";
let install: (Event & { prompt: () => Promise<void> }) | undefined,
  timer: number,
  minutes = 0;
window.addEventListener("beforeinstallprompt", (e) => {
  e.preventDefault();
  install = e as typeof install;
});
export function applyTheme(value: string) {
  const light =
    value === "light" ||
    (value === "system" && matchMedia("(prefers-color-scheme: light)").matches);
  document.documentElement.dataset.theme = light ? "light" : "dark";
  document
    .querySelector('meta[name="theme-color"]')
    ?.setAttribute(
      "content",
      getComputedStyle(document.documentElement)
        .getPropertyValue("--bg")
        .trim(),
    );
}
export function applyAccent(value: string) {
  const root = document.documentElement;
  root.style.removeProperty("--accent");
  root.dataset.accent = value;
  if (/^#[\da-f]{6}$/i.test(value)) root.style.setProperty("--accent", value);
}
function ToggleSwitch({
  checked,
  onChange,
  label,
}: {
  checked: boolean;
  onChange: (on: boolean) => void;
  label: string;
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      aria-label={label}
      className="switch"
      checked={checked}
      onChange={(e) => onChange(e.target.checked)}
    />
  );
}
export function SettingsView({
  theme,
  setTheme,
}: {
  theme: string;
  setTheme: (v: string) => void;
}) {
  const [eq, setEq] = useState(gains),
    [space, setSpace] = useState(""),
    [accent, color] = useState(localStorage.accent || "mono"),
    [privateMode, hide] = useState(!!localStorage.privateMode);
  const [sleep, setSleep] = useState(minutes);
  useEffect(() => {
    navigator.storage
      ?.estimate()
      .then((r) => setSpace(((r.usage || 0) / 1048576).toFixed(1) + " MB used"))
      .catch(() => setSpace("Usage unavailable"));
  }, []);

  const presets: Record<string, number[]> = {
    Flat: Array(10).fill(0),
    "Bass Boost": [6, 5, 4, 2, 0, 0, 0, 0, 0, 0],
    "Treble Boost": [0, 0, 0, 0, 0, 0, 2, 4, 5, 6],
    Rock: [4, 3, 1, -2, -1, 1, 3, 4, 4, 3],
    Pop: [-1, 0, 2, 3, 4, 3, 1, 0, -1, -1],
    Jazz: [3, 2, 1, 2, -1, -1, 0, 2, 3, 4],
    Classical: [3, 2, 2, 1, 0, 0, 0, 1, 2, 3],
    Electronic: [5, 4, 1, 0, -2, 1, 0, 2, 4, 5],
    Vocal: [-3, -2, -1, 0, 3, 4, 4, 2, 0, -1],
  };
  function change(v: number[]) {
    equalize(v);
    setEq(v);
  }

  const preset =
    Object.keys(presets).find((k) => presets[k].every((v, i) => v === eq[i])) ||
    "Custom";
  function accentChange(value: string) {
    applyAccent(value);
    color((localStorage.accent = value));
  }
  return (
    <div className="options">
      <section>
        <h2>Appearance</h2>
        <div className="settings-group">
          <div>
            Theme
            <SegmentedControl
              label="Theme"
              options={["Light", "Dark", "System"]}
              value={theme[0].toUpperCase() + theme.slice(1)}
              change={(v) => setTheme(v.toLowerCase())}
            />
          </div>
          <div>
            Accent
            <div className="inline">
              <SegmentedControl
                label="Accent"
                options={["Mono", "Blue"]}
                value={
                  accent === "mono" ? "Mono" : accent === "blue" ? "Blue" : ""
                }
                change={(v) => accentChange(v.toLowerCase())}
              />
              <input
                aria-label="Custom accent"
                type="color"
                value={accent.startsWith("#") ? accent : "#808080"}
                onChange={(e) => accentChange(e.target.value)}
              />
            </div>
          </div>
        </div>
      </section>
      <section>
        <h2>Playback</h2>
        <div className="settings-group">
          <div>
            <div>
              Audio quality
              <small>
                Streams use provider quality. Local files play in their original
                format.
              </small>
            </div>
            <small>Automatic</small>
          </div>
          <label>
            Sleep timer
            <select
              value={sleep}
              onChange={(e) => {
                clearTimeout(timer);
                minutes = +e.target.value;
                setSleep(minutes);
                if (minutes)
                  timer = window.setTimeout(() => {
                    audio.pause();
                    minutes = 0;
                    setSleep(0);
                  }, minutes * 60000);
              }}
            >
              {[0, 15, 30, 45, 60].map((x) => (
                <option key={x} value={x}>
                  {x ? x + " minutes" : "Off"}
                </option>
              ))}
            </select>
          </label>
        </div>
      </section>
      <section>
        <h2>Equalizer</h2>
        <div className="settings-group">
          <label>
            Local files
            <select
              value={preset}
              onChange={(e) => change(presets[e.target.value])}
            >
              <option disabled>Custom</option>
              {Object.keys(presets).map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <div className="bands">
            {frequencies.map((f, i) => (
              <label key={f}>
                {f} Hz
                <input
                  type="range"
                  min="-12"
                  max="12"
                  aria-label={f + " Hz"}
                  aria-valuetext={eq[i] + " dB"}
                  value={eq[i]}
                  style={fillStyle((100 * (eq[i] + 12)) / 24)}
                  onChange={(e) => change(eq.with(i, +e.target.value))}
                />
                <span>{eq[i]} dB</span>
              </label>
            ))}
          </div>
        </div>
      </section>
      <section>
        <h2>Music providers</h2>
        <div className="settings-group">
          <div>
            Audius, Archive and YouTube<small>Built in</small>
          </div>
          <label>
            <div>
              Jamendo public client ID
              <small>Never enter a client secret.</small>
            </div>
            <input
              className="field"
              type="password"
              autoComplete="off"
              defaultValue={localStorage.jamendo || ""}
              onChange={(e) => (localStorage.jamendo = e.target.value.trim())}
            />
          </label>
        </div>
      </section>
      <section>
        <h2>Storage</h2>
        <div className="settings-group">
          <div>
            <div>
              {space}
              <small>
                Browser data can be evicted. Keep originals backed up.
              </small>
            </div>
            <button
              className="chip"
              onClick={() => {
                clearCache();
                clearVideoCache();
                fail("Metadata cache cleared");
              }}
            >
              Clear cache
            </button>
          </div>
        </div>
      </section>
      <section>
        <h2>Privacy</h2>
        <div className="settings-group">
          <label>
            <div>
              Private listening
              <small>Pause listening history and recent searches.</small>
            </div>
            <ToggleSwitch
              label="Private listening"
              checked={privateMode}
              onChange={(v) => {
                hide(v);
                localStorage.privateMode = v ? "1" : "";
              }}
            />
          </label>
          <div>
            Listening history
            <button
              className="chip"
              onClick={() => {
                if (
                  confirm("Clear listening history? Your likes will be kept.")
                )
                  save("History", []);
              }}
            >
              Reset history
            </button>
          </div>
        </div>
      </section>
      <section>
        <h2>About</h2>
        <div className="settings-group">
          <div>
            <div>
              OpenWave · MIT
              <small>Audio remains subject to its original license.</small>
            </div>
            {install && (
              <button className="chip" onClick={() => install?.prompt()}>
                Install OpenWave
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
