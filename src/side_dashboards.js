import { LEAGUES, buildBrandLogoSVG, buildLeagueCrestSVG } from "./league_ads_data.js";

/**
 * SideDashboardsController:
 * Manages the Left & Right broadcast side dashboards (running seasonal league ads,
 * bespoke SVG logos, live ticker marquee, 4D Chrono-Focus gauge, Shot Arsenal,
 * Season League switcher, and real-time 4D Hawk-Eye mini-radar).
 */
export class SideDashboardsController {
  constructor(callbacks = {}) {
    this.callbacks = callbacks;
    this.leagueId = "summer";
    this.fourDEnabled = true;
    this.selectedShot = "TOPSPIN";
    this.sideboardsVisible = true;

    this.leftAdIndex = 0;
    this.rightAdIndex = 2;
    this.adTimer = 0;
    this.adIntervalSec = 4.6;

    // Cache DOM refs
    this.elLeftDash = document.getElementById("left-side-dashboard");
    this.elRightDash = document.getElementById("right-side-dashboard");
    this.elLeagueLogoWrap = document.getElementById("dash-league-logo");
    this.elLeagueName = document.getElementById("dash-league-name");
    this.elLeagueVenue = document.getElementById("dash-league-venue");
    this.elTitleLeagueLogo = document.getElementById("title-league-crest");
    this.elTitleLeagueSub = document.getElementById("title-league-subtitle");

    this.elLeftAdSlot = document.getElementById("left-ad-card");
    this.elLeftAdProgress = document.getElementById("left-ad-progress");
    this.elRightAdSlot = document.getElementById("right-ad-card");
    this.elRightAdProgress = document.getElementById("right-ad-progress");
    this.elTickerTrack = document.getElementById("left-ad-ticker-track");

    this.elStatRally = document.getElementById("stat-rally-val");
    this.elStatPeak = document.getElementById("stat-peak-val");
    this.elStatBest = document.getElementById("stat-best-val");
    this.elStatAces = document.getElementById("stat-aces-val");

    this.elChronoBar = document.getElementById("chrono-charge-fill");
    this.elChronoPct = document.getElementById("chrono-charge-pct");
    this.elBtnChrono = document.getElementById("btn-chrono-focus");
    this.elBtn4DToggle = document.getElementById("btn-fourd-toggle");
    this.elBtnSideboardsToggle = document.getElementById("btn-sideboards-toggle");

    this.radarCanvas = document.getElementById("hawkeye-radar-canvas");
    this.radarCtx = this.radarCanvas ? this.radarCanvas.getContext("2d") : null;

    this._bindEvents();
    this.setLeague("summer", { notify: false });
    this.setSelectedShot("TOPSPIN");
  }

  _bindEvents() {
    // Prevent clicks/drags inside side dashboards from triggering mouse swings
    [this.elLeftDash, this.elRightDash].forEach((panel) => {
      if (!panel) return;
      panel.addEventListener("pointerdown", (e) => e.stopPropagation());
    });

    // Season / League switcher buttons (both side dashboard & title modal)
    document.querySelectorAll("[data-league-choice]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const id = btn.dataset.leagueChoice || "summer";
        this.setLeague(id, { notify: true });
      });
    });

    // Shot Arsenal buttons
    document.querySelectorAll("[data-shot-choice]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        const shot = btn.dataset.shotChoice || "TOPSPIN";
        this.setSelectedShot(shot);
        if (this.callbacks.onSelectShot) this.callbacks.onSelectShot(shot);
      });
    });

    // 4D Chrono-Focus trigger
    if (this.elBtnChrono) {
      this.elBtnChrono.addEventListener("click", (e) => {
        e.stopPropagation();
        if (this.callbacks.onTriggerChrono) this.callbacks.onTriggerChrono();
      });
    }

    // 4D Hyper Mode toggle
    if (this.elBtn4DToggle) {
      this.elBtn4DToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        this.fourDEnabled = !this.fourDEnabled;
        this._sync4DToggleLabel();
        if (this.callbacks.onToggleFourD) this.callbacks.onToggleFourD(this.fourDEnabled);
      });
    }

    // Side dashboards visibility toggle (Cinema / Broadcast view)
    if (this.elBtnSideboardsToggle) {
      this.elBtnSideboardsToggle.addEventListener("click", (e) => {
        e.stopPropagation();
        this.toggleSideboards();
      });
    }

    // Click on either ad card to cycle to next sponsor immediately
    if (this.elLeftAdSlot) {
      this.elLeftAdSlot.addEventListener("click", (e) => {
        e.stopPropagation();
        this._advanceAds();
      });
    }
    if (this.elRightAdSlot) {
      this.elRightAdSlot.addEventListener("click", (e) => {
        e.stopPropagation();
        this._advanceAds();
      });
    }
  }

  toggleSideboards(forceState = null) {
    this.sideboardsVisible = typeof forceState === "boolean" ? forceState : !this.sideboardsVisible;
    document.body.classList.toggle("sideboards-hidden", !this.sideboardsVisible);
    if (this.elBtnSideboardsToggle) {
      const label = this.elBtnSideboardsToggle.querySelector("strong");
      if (label) label.textContent = this.sideboardsVisible ? "On" : "Off";
    }
  }

  _sync4DToggleLabel() {
    if (!this.elBtn4DToggle) return;
    this.elBtn4DToggle.classList.toggle("active", this.fourDEnabled);
    this.elBtn4DToggle.textContent = this.fourDEnabled ? "4D Depth: On" : "4D Depth: Off";
  }

  setLeague(leagueId = "summer", { notify = true } = {}) {
    const id = LEAGUES[leagueId] ? leagueId : "summer";
    this.leagueId = id;
    const cfg = LEAGUES[id];

    document.documentElement.setAttribute("data-league", id);
    document.documentElement.style.setProperty("--league-accent", cfg.accentHex);
    document.documentElement.style.setProperty("--league-secondary", cfg.secondaryHex);

    // Sync active buttons across side dashboard & title modal
    document.querySelectorAll("[data-league-choice]").forEach((btn) => {
      btn.classList.toggle("selected", btn.dataset.leagueChoice === id);
      btn.classList.toggle("active", btn.dataset.leagueChoice === id);
    });

    // Update league logos & headers
    if (this.elLeagueLogoWrap) {
      this.elLeagueLogoWrap.innerHTML = buildLeagueCrestSVG(id, 40);
    }
    if (this.elLeagueName) this.elLeagueName.textContent = cfg.name;
    if (this.elLeagueVenue) this.elLeagueVenue.textContent = `${cfg.seasonBadge} · ${cfg.venue}`;

    if (this.elTitleLeagueLogo) {
      this.elTitleLeagueLogo.innerHTML = buildLeagueCrestSVG(id, 36);
    }
    if (this.elTitleLeagueSub) {
      this.elTitleLeagueSub.textContent = `${cfg.name} · ${cfg.venue}`;
    }

    // Update broadcast ticker text (duplicated for seamless loop)
    if (this.elTickerTrack) {
      const joined = cfg.tickerItems.join("   •   ");
      this.elTickerTrack.textContent = `${joined}   •   ${joined}   •   `;
    }

    this.leftAdIndex = 0;
    this.rightAdIndex = Math.min(2, cfg.ads.length - 1);
    this.adTimer = 0;
    this._renderAdCards();

    if (notify && this.callbacks.onSelectLeague) {
      this.callbacks.onSelectLeague(id);
    }
  }

  setSelectedShot(shotType = "TOPSPIN") {
    const norm = String(shotType || "TOPSPIN").toUpperCase();
    this.selectedShot = norm;
    document.querySelectorAll("[data-shot-choice]").forEach((btn) => {
      btn.classList.toggle("active", btn.dataset.shotChoice === norm);
    });
  }

  _advanceAds() {
    const cfg = LEAGUES[this.leagueId] || LEAGUES.summer;
    const len = cfg.ads.length;
    this.leftAdIndex = (this.leftAdIndex + 1) % len;
    this.rightAdIndex = (this.rightAdIndex + 1) % len;
    this.adTimer = 0;
    this._renderAdCards();
  }

  _renderSingleAdMarkup(ad, index, total) {
    const [primary, secondary, darkBg] = ad.palette;
    const svg = buildBrandLogoSVG(ad.logoType, primary, "#ffffff", 36);
    return `
      <div class="ad-card-inner" style="background: linear-gradient(145deg, ${darkBg} 0%, #0b1220 100%); border-color: ${primary}66;">
        <div class="ad-card-top">
          <div class="ad-logo-box">${svg}</div>
          <div class="ad-brand-col">
            <div class="ad-brand-name">${ad.brand}</div>
            <div class="ad-brand-tagline" style="color:${primary}">${ad.tagline}</div>
          </div>
        </div>
        <div class="ad-card-detail">${ad.detail}</div>
        <div class="ad-card-footer">
          <span class="ad-cta-text" style="color:${secondary}">${ad.cta}</span>
          <span class="ad-slide-count">${index + 1} / ${total}</span>
        </div>
      </div>
    `;
  }

  _renderAdCards() {
    const cfg = LEAGUES[this.leagueId] || LEAGUES.summer;
    const ads = cfg.ads;
    if (this.elLeftAdSlot && ads[this.leftAdIndex]) {
      this.elLeftAdSlot.innerHTML = this._renderSingleAdMarkup(
        ads[this.leftAdIndex],
        this.leftAdIndex,
        ads.length,
      );
    }
    if (this.elRightAdSlot && ads[this.rightAdIndex]) {
      this.elRightAdSlot.innerHTML = this._renderSingleAdMarkup(
        ads[this.rightAdIndex],
        this.rightAdIndex,
        ads.length,
      );
    }
  }

  update(dt, fourDArena, engine) {
    // 1. Advance ad rotation progress bar
    this.adTimer += dt;
    if (this.adTimer >= this.adIntervalSec) {
      this._advanceAds();
    }
    const pct = Math.min(100, (this.adTimer / this.adIntervalSec) * 100);
    if (this.elLeftAdProgress) this.elLeftAdProgress.style.width = `${pct.toFixed(1)}%`;
    if (this.elRightAdProgress) this.elRightAdProgress.style.width = `${pct.toFixed(1)}%`;

    if (!fourDArena) return;

    // 2. Sync live telemetry stats
    const s = fourDArena.stats;
    if (this.elStatRally) this.elStatRally.textContent = String(s.rallyCurrent);
    if (this.elStatBest) this.elStatBest.textContent = String(s.rallyBest);
    if (this.elStatPeak) this.elStatPeak.textContent = s.peakSpeedKmh > 0 ? `${s.peakSpeedKmh}` : "--";
    if (this.elStatAces) this.elStatAces.textContent = String(s.aces);

    // 3. Sync 4D Chrono-Focus charge meter
    const chargePct = Math.round(
      fourDArena.chronoActive
        ? (fourDArena.chronoRemaining / fourDArena.chronoMaxDuration) * 100
        : fourDArena.chronoCharge * 100,
    );
    if (this.elChronoBar) {
      this.elChronoBar.style.width = `${Math.max(0, Math.min(100, chargePct))}%`;
      this.elChronoBar.classList.toggle("active-warp", fourDArena.chronoActive);
    }
    if (this.elChronoPct) {
      this.elChronoPct.textContent = fourDArena.chronoActive ? "WARP" : `${chargePct}%`;
    }
    if (this.elBtnChrono) {
      const ready = fourDArena.chronoActive || fourDArena.chronoCharge >= 0.35;
      this.elBtnChrono.classList.toggle("ready", ready);
      this.elBtnChrono.classList.toggle("warping", fourDArena.chronoActive);
      this.elBtnChrono.textContent = fourDArena.chronoActive
        ? "4D Warp Active"
        : ready
          ? "Chrono-Focus (F)"
          : "Charging 4D...";
    }

    // 4. Draw live Hawk-Eye 4D Mini-Court Radar
    if (this.radarCtx && engine && this.sideboardsVisible) {
      this._drawHawkEyeRadar(engine, fourDArena);
    }
  }

  _drawHawkEyeRadar(engine, fourDArena) {
    const ctx = this.radarCtx;
    const w = this.radarCanvas.width;
    const h = this.radarCanvas.height;
    const cfg = LEAGUES[this.leagueId] || LEAGUES.summer;

    ctx.clearRect(0, 0, w, h);

    // Turf surface color per league
    ctx.fillStyle =
      this.leagueId === "winter"
        ? "#103252"
        : this.leagueId === "hyper4d"
          ? "#151a3a"
          : "#1b4d2b";
    ctx.fillRect(0, 0, w, h);

    // Court outline
    const padX = 22;
    const padY = 12;
    const cw = w - padX * 2;
    const ch = h - padY * 2;

    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 1.4;
    ctx.strokeRect(padX, padY, cw, ch);

    // Singles sidelines
    const singlesInset = cw * 0.14;
    ctx.beginPath();
    ctx.moveTo(padX + singlesInset, padY);
    ctx.lineTo(padX + singlesInset, padY + ch);
    ctx.moveTo(padX + cw - singlesInset, padY);
    ctx.lineTo(padX + cw - singlesInset, padY + ch);
    // Service lines
    const srvOffset = ch * 0.24;
    ctx.moveTo(padX + singlesInset, padY + srvOffset);
    ctx.lineTo(padX + cw - singlesInset, padY + srvOffset);
    ctx.moveTo(padX + singlesInset, padY + ch - srvOffset);
    ctx.lineTo(padX + cw - singlesInset, padY + ch - srvOffset);
    // Center service line
    ctx.moveTo(w * 0.5, padY + srvOffset);
    ctx.lineTo(w * 0.5, padY + ch - srvOffset);
    ctx.stroke();

    // Net line
    ctx.strokeStyle = cfg.accentHex;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padX - 4, h * 0.5);
    ctx.lineTo(padX + cw + 4, h * 0.5);
    ctx.stroke();

    const mapX = (wx) => w * 0.5 + (wx / 6.2) * (cw * 0.5);
    const mapZ = (wz) => h * 0.5 + (wz / 13.5) * (ch * 0.5);

    const drawDot = (wx, wz, r, fill, stroke = "#ffffff") => {
      const px = Math.max(6, Math.min(w - 6, mapX(wx)));
      const py = Math.max(6, Math.min(h - 6, mapZ(wz)));
      ctx.beginPath();
      ctx.arc(px, py, r, 0, Math.PI * 2);
      ctx.fillStyle = fill;
      ctx.fill();
      if (stroke) {
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
    };

    // Actors
    if (engine.opponent) drawDot(engine.opponent.pos.x, engine.opponent.pos.z, 4, "#60a5fa");
    if (engine.opponentPartner) drawDot(engine.opponentPartner.pos.x, engine.opponentPartner.pos.z, 3.2, "#93c5fd");
    if (engine.player) drawDot(engine.player.pos.x, engine.player.pos.z, 4.4, "#ff5c47");
    if (engine.playerPartner) drawDot(engine.playerPartner.pos.x, engine.playerPartner.pos.z, 3.2, "#fb923c");

    // 4D Predicted landing reticle
    if (engine.ball && engine.ball.inPlay && engine.ball.targetLanding && fourDArena.fourDEnabled) {
      const lx = Math.max(8, Math.min(w - 8, mapX(engine.ball.targetLanding.x)));
      const ly = Math.max(8, Math.min(h - 8, mapZ(engine.ball.targetLanding.z)));
      ctx.strokeStyle = fourDArena.chronoActive ? "#22d3ee" : "#facc15";
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(lx, ly, 5.5, 0, Math.PI * 2);
      ctx.stroke();
    }

    // Live ball position
    if (engine.ball) {
      const bx = mapX(engine.ball.pos.x);
      const by = mapZ(engine.ball.pos.z);
      const radius = 3.2 + Math.min(2.2, engine.ball.pos.y * 0.55);
      drawDot(engine.ball.pos.x, engine.ball.pos.z, radius, "#eaff00", "#111827");
      if (fourDArena.chronoActive) {
        ctx.strokeStyle = "#22d3ee";
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, radius + 3.5, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
  }
}
