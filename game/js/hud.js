// All DOM: title screen, end card, HUD readout and the block hotbar.
import { PLACEABLE, blockCss, blockName } from "./blocks.js";

export class Hud {
  constructor(handlers) {
    this.title = document.getElementById("title");
    this.end = document.getElementById("end");
    this.hud = document.getElementById("hud");
    this.faceEl = document.getElementById("face-label");
    this.faceCountEl = document.getElementById("face-count");
    this.shardCountEl = document.getElementById("shard-count");
    this.pipsEl = document.getElementById("shard-pips");
    this.oxygenFill = document.getElementById("oxygen-fill");
    this.oxygenPct = document.getElementById("oxygen-pct");
    this.oxygenEl = document.getElementById("oxygen");
    this.countEl = document.getElementById("block-label");
    this.barEl = document.getElementById("hotbar");
    this.summaryEl = document.getElementById("end-summary");
    this.endTitle = document.getElementById("end-title");
    this.endKicker = document.getElementById("end-kicker");
    this.endButton = document.getElementById("end-button");
    this.seedEl = document.getElementById("seed-line");
    this.selection = 0;
    this.slots = [];
    this.pips = [];

    for (let i = 0; i < 6; i++) {
      const pip = document.createElement("span");
      pip.className = "pip";
      this.pipsEl.appendChild(pip);
      this.pips.push(pip);
    }

    for (let i = 0; i < PLACEABLE.length; i++) {
      const id = PLACEABLE[i];
      const slot = document.createElement("div");
      slot.className = "slot";
      slot.style.setProperty("--swatch", blockCss(id));
      slot.title = blockName(id);
      const num = document.createElement("span");
      num.className = "num";
      num.textContent = String(i + 1);
      slot.appendChild(num);
      this.barEl.appendChild(slot);
      this.slots.push(slot);
    }
    this.setSelection(0);

    const toast = document.createElement("div");
    toast.className = "toast";
    this.hud.appendChild(toast);
    this.toastEl = toast;
    this.toastTimer = 0;

    document.getElementById("play-button").addEventListener("click", () => handlers.onPlay?.());
    this.endButton.addEventListener("click", () => handlers.onAgain?.());
  }

  setSelection(index) {
    this.selection = index;
    this.slots.forEach((s, i) => s.classList.toggle("on", i === index));
  }

  cycleSelection(dir) {
    const n = this.slots.length;
    this.setSelection((this.selection + dir + n) % n);
    return this.selection;
  }

  setFace(name) {
    this.faceEl.textContent = name.toUpperCase();
  }

  setFaces(count) {
    this.faceCountEl.textContent = `${count}/6`;
  }

  setShards(count) {
    this.shardCountEl.textContent = `${count}/6`;
    this.pips.forEach((pip, i) => pip.classList.toggle("on", i < count));
  }

  setOxygen(frac) {
    const pct = Math.max(0, Math.min(1, frac));
    this.oxygenFill.style.width = `${(pct * 100).toFixed(1)}%`;
    this.oxygenPct.textContent = `${Math.round(pct * 100)}%`;
    this.oxygenEl.classList.toggle("low", pct < 0.3);
    this.oxygenEl.classList.toggle("critical", pct < 0.14);
  }

  setCounts(mined, placed) {
    this.countEl.textContent = `mined ${mined} · placed ${placed}`;
  }

  setSeed(seed) {
    this.seedEl.textContent = `seed ${seed} · six faces · one sky`;
  }

  toast(text) {
    this.toastEl.textContent = text;
    this.toastEl.classList.add("show");
    clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => this.toastEl.classList.remove("show"), 1400);
  }

  showTitle() {
    this.title.hidden = false;
    this.end.hidden = true;
    this.hud.hidden = true;
  }

  showGame() {
    this.title.hidden = true;
    this.end.hidden = true;
    this.hud.hidden = false;
  }

  showEnd({ won, summary, button }) {
    this.endTitle.textContent = won ? "BEACON LIT" : "OUT OF AIR";
    this.endTitle.classList.toggle("win", won);
    this.endKicker.textContent = won ? "all six shards, one little world" : "the little planet keeps turning";
    this.summaryEl.textContent = summary;
    this.endButton.textContent = button;
    this.end.hidden = false;
    this.hud.hidden = true;
  }
}
