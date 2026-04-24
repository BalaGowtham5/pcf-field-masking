import { IInputs, IOutputs } from "./generated/ManifestTypes";

// ─────────────────────────────────────────────
//  Mask-type presets
// ─────────────────────────────────────────────
type MaskPreset = "SSN" | "PHONE" | "CUSTOM";

interface MaskOptions {
  preset: MaskPreset;
  maskChar: string;
  revealLast: number;
}

/**
 * Converts a raw value into a display-friendly masked string.
 * SSN:   123-45-6789  →  ***-**-6789  (reveal last 4 digits)
 * PHONE: 1234567890   →  (***) ***-7890
 * CUSTOM: masks all but the last N chars with the chosen character
 */
function applyMask(raw: string, opts: MaskOptions): string {
  if (!raw) return "";

  const mc = opts.maskChar || "*";
  const reveal = Math.max(0, opts.revealLast ?? 0);

  if (opts.preset === "SSN") {
    // Strip non-digits and format as SSN
    const digits = raw.replace(/\D/g, "").padEnd(9, "0").slice(0, 9);
    const last4 = digits.slice(5);
    return `${mc.repeat(3)}-${mc.repeat(2)}-${last4}`;
  }

  if (opts.preset === "PHONE") {
    const digits = raw.replace(/\D/g, "").padEnd(10, "0").slice(0, 10);
    const last4 = digits.slice(6);
    return `(${mc.repeat(3)}) ${mc.repeat(3)}-${last4}`;
  }

  // CUSTOM – mask everything except the last `reveal` characters
  if (reveal === 0 || reveal >= raw.length) {
    return mc.repeat(raw.length);
  }
  return mc.repeat(raw.length - reveal) + raw.slice(raw.length - reveal);
}

/**
 * Formats a raw string for display without masking (pretty-prints SSN / PHONE).
 */
function formatDisplay(raw: string, preset: MaskPreset): string {
  if (!raw) return "";
  if (preset === "SSN") {
    const d = raw.replace(/\D/g, "").slice(0, 9);
    if (d.length >= 5) return `${d.slice(0, 3)}-${d.slice(3, 5)}-${d.slice(5)}`;
    if (d.length >= 3) return `${d.slice(0, 3)}-${d.slice(3)}`;
    return d;
  }
  if (preset === "PHONE") {
    const d = raw.replace(/\D/g, "").slice(0, 10);
    if (d.length === 10) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
    if (d.length > 6) return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
    if (d.length > 3) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
    return d;
  }
  return raw;
}

// ─────────────────────────────────────────────
//  PCF Control class
// ─────────────────────────────────────────────
export class FieldMasking implements ComponentFramework.StandardControl<IInputs, IOutputs> {

  private _container!: HTMLDivElement;
  private _notifyOutputChanged!: () => void;
  private _currentValue = "";
  private _isRevealed = false;
  private _isEditMode = false;
  private _maskOptions: MaskOptions = { preset: "CUSTOM", maskChar: "*", revealLast: 4 };

  // DOM refs
  private _wrapper!: HTMLDivElement;
  private _displaySpan!: HTMLSpanElement;
  private _editInput!: HTMLInputElement;
  private _toggleBtn!: HTMLButtonElement;
  private _copyBtn!: HTMLButtonElement;
  private _editBtn!: HTMLButtonElement;

  constructor() { /* empty */ }

  // ── init ──────────────────────────────────
  public init(
    context: ComponentFramework.Context<IInputs>,
    notifyOutputChanged: () => void,
    _state: ComponentFramework.Dictionary,
    container: HTMLDivElement
  ): void {
    this._container = container;
    this._notifyOutputChanged = notifyOutputChanged;

    this._buildDOM();
    this._syncOptions(context);
    this._syncValue(context);
    this._render();
  }

  // ── updateView ────────────────────────────
  public updateView(context: ComponentFramework.Context<IInputs>): void {
    this._syncOptions(context);
    this._syncValue(context);
    this._render();
  }

  // ── getOutputs ────────────────────────────
  public getOutputs(): IOutputs {
    return { fieldValue: this._currentValue };
  }

  // ── destroy ───────────────────────────────
  public destroy(): void {
    this._toggleBtn?.removeEventListener("click", this._onToggle);
    this._copyBtn?.removeEventListener("click", this._onCopy);
    this._editBtn?.removeEventListener("click", this._onEdit);
    this._editInput?.removeEventListener("blur", this._onBlur);
    this._editInput?.removeEventListener("keydown", this._onKeyDown);
  }

  // ─── Private helpers ──────────────────────

  private _syncOptions(context: ComponentFramework.Context<IInputs>): void {
    const rawPreset = (context.parameters.maskType?.raw ?? "CUSTOM").toString().toUpperCase();
    const preset: MaskPreset = ["SSN", "PHONE", "CUSTOM"].includes(rawPreset)
      ? (rawPreset as MaskPreset)
      : "CUSTOM";

    const mc = (context.parameters.maskChar?.raw ?? "*").toString().slice(0, 1) || "*";
    const reveal = Number(context.parameters.revealLast?.raw ?? 4);

    this._maskOptions = { preset, maskChar: mc, revealLast: isNaN(reveal) ? 4 : reveal };
  }

  private _syncValue(context: ComponentFramework.Context<IInputs>): void {
    const raw = context.parameters.fieldValue?.raw;
    if (raw !== null && raw !== undefined) {
      this._currentValue = String(raw);
    }
  }

  // ── DOM construction ──────────────────────
  private _buildDOM(): void {
    // Wrapper
    this._wrapper = document.createElement("div");
    this._wrapper.className = "fm-wrapper";

    // Display span
    this._displaySpan = document.createElement("span");
    this._displaySpan.className = "fm-display";
    this._displaySpan.setAttribute("aria-live", "polite");

    // Edit input (hidden by default)
    this._editInput = document.createElement("input");
    this._editInput.type = "text";
    this._editInput.className = "fm-input";
    this._editInput.setAttribute("aria-label", "Edit field value");

    // Button bar
    const btnBar = document.createElement("div");
    btnBar.className = "fm-btn-bar";

    // Toggle (show/hide) button
    this._toggleBtn = document.createElement("button");
    this._toggleBtn.className = "fm-btn fm-btn--toggle";
    this._toggleBtn.setAttribute("aria-label", "Toggle visibility");
    this._toggleBtn.title = "Show / Hide";
    this._toggleBtn.innerHTML = this._eyeIcon(false);

    // Copy button
    this._copyBtn = document.createElement("button");
    this._copyBtn.className = "fm-btn fm-btn--copy";
    this._copyBtn.setAttribute("aria-label", "Copy value");
    this._copyBtn.title = "Copy to clipboard";
    this._copyBtn.innerHTML = this._copyIcon();

    // Edit button
    this._editBtn = document.createElement("button");
    this._editBtn.className = "fm-btn fm-btn--edit";
    this._editBtn.setAttribute("aria-label", "Edit value");
    this._editBtn.title = "Edit";
    this._editBtn.innerHTML = this._pencilIcon();

    btnBar.appendChild(this._toggleBtn);
    btnBar.appendChild(this._copyBtn);
    btnBar.appendChild(this._editBtn);

    this._wrapper.appendChild(this._displaySpan);
    this._wrapper.appendChild(this._editInput);
    this._wrapper.appendChild(btnBar);
    this._container.appendChild(this._wrapper);

    // Events
    this._toggleBtn.addEventListener("click", this._onToggle);
    this._copyBtn.addEventListener("click", this._onCopy);
    this._editBtn.addEventListener("click", this._onEdit);
    this._editInput.addEventListener("blur", this._onBlur);
    this._editInput.addEventListener("keydown", this._onKeyDown);
  }

  // ── Render ────────────────────────────────
  private _render(): void {
    if (this._isEditMode) {
      this._displaySpan.style.display = "none";
      this._editInput.style.display = "block";
      this._editInput.value = this._currentValue;
      this._editBtn.innerHTML = this._checkIcon();
      this._editBtn.title = "Save";
    } else {
      this._editInput.style.display = "none";
      this._displaySpan.style.display = "";

      if (this._isRevealed) {
        this._displaySpan.textContent = formatDisplay(this._currentValue, this._maskOptions.preset);
        this._displaySpan.classList.remove("fm-display--masked");
      } else {
        this._displaySpan.textContent = applyMask(this._currentValue, this._maskOptions);
        this._displaySpan.classList.add("fm-display--masked");
      }

      this._toggleBtn.innerHTML = this._eyeIcon(this._isRevealed);
      this._editBtn.innerHTML = this._pencilIcon();
      this._editBtn.title = "Edit";
    }
  }

  // ── Event handlers ────────────────────────
  private _onToggle = (): void => {
    this._isRevealed = !this._isRevealed;
    this._render();
  };

  private _onCopy = (): void => {
    if (!this._currentValue) return;
    navigator.clipboard?.writeText(this._currentValue).then(() => {
      const orig = this._copyBtn.innerHTML;
      this._copyBtn.innerHTML = this._checkIcon();
      this._copyBtn.classList.add("fm-btn--success");
      setTimeout(() => {
        this._copyBtn.innerHTML = orig;
        this._copyBtn.classList.remove("fm-btn--success");
      }, 1500);
      return;
    }).catch(() => { /* clipboard denied – silently ignore */ });
  };

  private _onEdit = (): void => {
    if (this._isEditMode) {
      // Save
      this._currentValue = this._editInput.value;
      this._isEditMode = false;
      this._notifyOutputChanged();
    } else {
      this._isEditMode = true;
    }
    this._render();
    if (this._isEditMode) this._editInput.focus();
  };

  private _onBlur = (): void => {
    // Auto-save when the input loses focus
    if (this._isEditMode) {
      this._currentValue = this._editInput.value;
      this._isEditMode = false;
      this._notifyOutputChanged();
      this._render();
    }
  };

  private _onKeyDown = (e: KeyboardEvent): void => {
    if (e.key === "Enter") {
      this._onEdit();
    } else if (e.key === "Escape") {
      this._isEditMode = false;
      this._render();
    }
  };

  // ── SVG icons (inline, no external deps) ──
  private _eyeIcon(open: boolean): string {
    return open
      ? `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
           <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/>
           <circle cx="12" cy="12" r="3"/>
         </svg>`
      : `<svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
           <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94"/>
           <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19"/>
           <line x1="1" y1="1" x2="23" y2="23"/>
         </svg>`;
  }

  private _copyIcon(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <rect x="9" y="9" width="13" height="13" rx="2" ry="2"/>
      <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/>
    </svg>`;
  }

  private _pencilIcon(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
      <path d="M11 4H4a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2v-7"/>
      <path d="M18.5 2.5a2.121 2.121 0 0 1 3 3L12 15l-4 1 1-4 9.5-9.5z"/>
    </svg>`;
  }

  private _checkIcon(): string {
    return `<svg xmlns="http://www.w3.org/2000/svg" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round">
      <polyline points="20 6 9 17 4 12"/>
    </svg>`;
  }
}
