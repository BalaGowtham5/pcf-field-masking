# 🔐 PCF Field Masking Control — `ccwis.FieldMasking`

> A **Power Apps Component Framework (PCF)** control that masks sensitive data — SSNs, phone numbers, and any text/number field — directly inside **Dynamics 365 / Dataverse** model-driven apps, with zero JavaScript workarounds and zero external dependencies.

---

## 📋 Table of Contents

1. [Why PCF Instead of JavaScript?](#-why-pcf-instead-of-javascript)
2. [Features](#-features)
3. [Screenshots & Demo](#-screenshots--demo)
4. [Architecture Overview](#-architecture-overview)
5. [Project Structure](#-project-structure)
6. [Prerequisites](#-prerequisites)
7. [Getting Started — Build from Source](#-getting-started--build-from-source)
8. [Solution Import & Deployment](#-solution-import--deployment)
9. [Configuring the Control on a Form](#-configuring-the-control-on-a-form)
10. [Control Properties Reference](#-control-properties-reference)
11. [Mask Formats](#-mask-formats)
12. [Publisher & Solution Details](#-publisher--solution-details)
13. [Contributing](#-contributing)
14. [License](#-license)

---

## ⚡ Why PCF Instead of JavaScript?

This is the most important question for any Power Platform developer. Both PCF controls and classic JavaScript Web Resources can manipulate form fields — but they are **not equal**.

### Side-by-Side Comparison

| Capability | Classic JS Web Resource | PCF Control (this project) |
|---|:---:|:---:|
| **Officially supported by Microsoft** | ⚠️ Partially | ✅ Yes — first-class API |
| **Works in Unified Interface (UCI)** | ⚠️ Breaks frequently | ✅ Designed for UCI |
| **Works in Canvas Apps** | ❌ No | ✅ Yes |
| **Works on Mobile (Power Apps Mobile)** | ❌ No | ✅ Yes |
| **TypeScript with full type safety** | ❌ Plain JS only | ✅ Full TypeScript |
| **Lifecycle managed by framework** | ❌ Manual DOM hacks | ✅ `init / updateView / destroy` |
| **Reacts to form context changes** | ❌ Must wire manually | ✅ `updateView` fires automatically |
| **Encapsulated CSS — no global leaks** | ❌ Global scope | ✅ Shadow-DOM isolated |
| **Version controlled & packageable** | ❌ Loose files | ✅ Zipped solution artifact |
| **Deployable via CI/CD pipeline** | ⚠️ With effort | ✅ `pac solution build` |
| **Passes AppSource/ALM validation** | ❌ Often fails | ✅ Passes |
| **No dependency on `Xrm.Page` (deprecated)** | ❌ Often relies on it | ✅ Never touches it |
| **ESLint / code quality enforcement** | ❌ Optional | ✅ Built into `pcf-scripts` |

### The Core Problems with JavaScript Masking

```js
// ❌ Classic JS approach — brittle and unsupported
var fieldControl = Xrm.Page.getControl("new_ssn"); // DEPRECATED in UCI
fieldControl.setNotification("***-**-1234");        // loses value on save
document.getElementById("new_ssn").value = "***";  // breaks on next render
```

**Problems:**
- `Xrm.Page` is **deprecated** since 2018 — Microsoft can remove it any time.
- Direct DOM manipulation (`document.getElementById`) breaks when the UCI framework re-renders.
- The *actual field value* is lost if you only mask the DOM — saving the form writes the raw value back.
- No lifecycle — your script doesn't know when the form reloads, tab changes, or the record is refreshed.
- Zero support on Mobile or Canvas.

### How This PCF Control Solves It

```typescript
// ✅ PCF approach — lifecycle-driven, type-safe, supported
public updateView(context: ComponentFramework.Context<IInputs>): void {
    // Called automatically every time the field value OR form state changes
    this._syncValue(context);   // reads the real value from Dataverse
    this._render();             // renders masked display, never mutates the stored value
}
```

- The **real value** is always preserved in Dataverse — masking is **display-only**.
- `updateView` is called by the framework on every relevant state change — no brittle event wiring.
- The user can reveal, copy, or edit inline — all through a controlled, accessible UI.
- Works identically on desktop, mobile, and Canvas.

---

## ✨ Features

- **SSN Masking** — `123-45-6789` → `***-**-6789` (last 4 always visible)
- **Phone Masking** — `8005551234` → `(***) ***-1234` (last 4 always visible)
- **Custom Masking** — any text or whole-number field; configure how many trailing characters to reveal
- **👁 Show / Hide toggle** — click the eye icon to temporarily reveal the real value
- **📋 Copy to clipboard** — one-click copy of the *unmasked* real value
- **✏️ Inline editing** — edit button, Enter to save, Escape to cancel, blur auto-saves
- **🌙 Dark-mode aware** — respects `prefers-color-scheme: dark` automatically
- **♿ Accessible** — `aria-label`, `aria-live`, `focus-visible` outlines on all buttons
- **Zero external dependencies** — pure TypeScript + Vanilla CSS, no npm runtime packages
- **Unmanaged solution** — fully customizable after import, no managed layer lock-in

---

## 📸 Screenshots & Demo

```
┌─────────────────────────────────────────────────────┐
│  Field: SSN                                         │
│ ┌─────────────────────────────────┬───┬───┬───┐    │
│ │  ***-**-6789                    │ 👁 │ 📋 │ ✏️ │    │
│ └─────────────────────────────────┴───┴───┴───┘    │
│                                                     │
│  [After clicking 👁]                                │
│ ┌─────────────────────────────────┬───┬───┬───┐    │
│ │  123-45-6789                    │ 👁 │ 📋 │ ✏️ │    │
│ └─────────────────────────────────┴───┴───┴───┘    │
│                                                     │
│  Field: Phone                                       │
│ ┌─────────────────────────────────┬───┬───┬───┐    │
│ │  (***) ***-1234                 │ 👁 │ 📋 │ ✏️ │    │
│ └─────────────────────────────────┴───┴───┴───┘    │
└─────────────────────────────────────────────────────┘
```

---

## 🏗 Architecture Overview

```
Field Masking/
├── Control/                    ← PCF control project (TypeScript)
│   ├── FieldMasking/
│   │   ├── ControlManifest.Input.xml   ← property definitions
│   │   ├── index.ts                    ← control logic
│   │   └── css/
│   │       └── FieldMasking.css        ← encapsulated styles
│   ├── Control.pcfproj
│   └── package.json
│
└── FieldMaskingSolution/       ← Dataverse solution project
    ├── FieldMaskingSolution.cdsproj
    └── src/
        └── Other/
            └── Solution.xml    ← publisher + metadata
```

### Data Flow

```
Dataverse Field Value (real, never modified)
        │
        ▼
   PCF updateView()
        │
        ├─ isRevealed = false → applyMask()  → display "***-**-6789"
        └─ isRevealed = true  → formatDisplay() → display "123-45-6789"

User edits inline → getOutputs() → notifyOutputChanged() → Dataverse saves real value
```

---

## 📁 Project Structure

```
Field Masking/
│
├── README.md                                   ← you are here
│
├── Control/                                    ← PCF Control (build this first)
│   ├── Control.pcfproj
│   ├── package.json
│   ├── tsconfig.json
│   ├── eslint.config.mjs
│   └── FieldMasking/
│       ├── ControlManifest.Input.xml           ← bound properties, type-group
│       ├── index.ts                            ← all control logic
│       ├── css/
│       │   └── FieldMasking.css
│       └── generated/                          ← auto-generated, do not edit
│           └── ManifestTypes.d.ts
│
└── FieldMaskingSolution/                       ← Solution wrapper
    ├── FieldMaskingSolution.cdsproj            ← SolutionPackageType: Unmanaged
    └── src/
        └── Other/
            └── Solution.xml                    ← Managed: 0 (Unmanaged)
```

---

## 🧰 Prerequisites

| Tool | Version | Install |
|---|---|---|
| **Node.js** | ≥ 18 LTS | [nodejs.org](https://nodejs.org) |
| **npm** | ≥ 9 | Comes with Node |
| **Power Platform CLI (`pac`)** | ≥ 2.x | `dotnet tool install -g Microsoft.PowerApps.CLI.Tool` |
| **.NET SDK** | ≥ 6 | [dotnet.microsoft.com](https://dotnet.microsoft.com/download) |
| **Dataverse environment** | Any | [make.powerapps.com](https://make.powerapps.com) |

---

## 🚀 Getting Started — Build from Source

### 1. Clone the Repository

```bash
git clone https://github.com/YOUR_USERNAME/pcf-field-masking.git
cd "pcf-field-masking/Field Masking"
```

### 2. Install Control Dependencies

```bash
cd Control
npm install
```

### 3. Build the PCF Control

```bash
npm run build
```

Expected output:
```
[build] Succeeded
asset bundle.js 15.4 KiB
webpack compiled successfully
```

### 4. Test Locally (optional)

```bash
npm start watch
```

Opens the PCF test harness at `http://localhost:8181` so you can try the control in a browser without deploying to Dataverse.

### 5. Build the Solution Package

```bash
cd ../FieldMaskingSolution
dotnet build --configuration Release
```

Output: `FieldMaskingSolution/bin/Release/FieldMaskingSolution.zip`

---

## 📦 Solution Import & Deployment

### Option A — Power Apps Portal (Manual)

1. Go to [make.powerapps.com](https://make.powerapps.com)
2. Select your **environment**
3. Click **Solutions** in the left navigation
4. Click **Import solution**
5. Browse to `FieldMaskingSolution/bin/Release/FieldMaskingSolution.zip`
6. Click **Next → Import**
7. Wait for the import to complete (usually < 1 minute)

### Option B — Power Platform CLI (Automated)

```bash
# Authenticate first
pac auth create --url https://YOUR_ORG.crm.dynamics.com

# Import the unmanaged solution
pac solution import \
  --path "FieldMaskingSolution/bin/Release/FieldMaskingSolution.zip" \
  --activate-plugins
```

### Option C — CI/CD (GitHub Actions / Azure DevOps)

```yaml
# Example GitHub Actions step
- name: Import Solution
  uses: microsoft/powerplatform-actions/import-solution@v1
  with:
    environment-url: ${{ secrets.DATAVERSE_URL }}
    app-id: ${{ secrets.CLIENT_ID }}
    client-secret: ${{ secrets.CLIENT_SECRET }}
    tenant-id: ${{ secrets.TENANT_ID }}
    solution-file: FieldMaskingSolution/bin/Release/FieldMaskingSolution.zip
    force-overwrite: true
```

---

## ⚙️ Configuring the Control on a Form

After importing the solution:

1. Open **Power Apps** → your model-driven app → **Edit**
2. Navigate to the **form** containing the SSN / Phone / number field
3. Click the field → **Components** tab in the right panel
4. Click **+ Add component** → search for **FieldMasking**
5. Configure the input properties (see table below)
6. **Save and Publish** the form

---

## 📐 Control Properties Reference

| Property | Type | Usage | Description |
|---|---|---|---|
| `fieldValue` | Text / Phone / Whole Number | **Bound** (required) | The actual Dataverse column to mask |
| `maskType` | Text | Input | `SSN`, `PHONE`, or `CUSTOM` (default: `CUSTOM`) |
| `maskChar` | Text | Input | Single character used for masking (default: `*`) |
| `revealLast` | Whole Number | Input | How many trailing characters to show unmasked (default: `4`) |

**`usage="bound"`** means the control reads from AND writes back to the real Dataverse column — no data loss on save.

**`usage="input"`** properties are set once by the form customizer and don't change at runtime.

---

## 🎭 Mask Formats

### SSN (`maskType = SSN`)

| Raw value stored | Displayed (masked) | Displayed (revealed) |
|---|---|---|
| `123456789` | `***-**-6789` | `123-45-6789` |
| `000123456` | `***-**-3456` | `000-12-3456` |

Always masks the first 5 digits, always shows the last 4. Automatically formats with dashes.

### Phone (`maskType = PHONE`)

| Raw value stored | Displayed (masked) | Displayed (revealed) |
|---|---|---|
| `8005551234` | `(***) ***-1234` | `(800) 555-1234` |
| `2125559876` | `(***) ***-9876` | `(212) 555-9876` |

Always masks area code and exchange, always shows last 4. Formats as `(NXX) NXX-XXXX`.

### Custom (`maskType = CUSTOM`)

| `revealLast` | Raw value | Displayed (masked) |
|---|---|---|
| `4` | `MySecret123` | `********3123` |
| `0` | `TopSecret` | `*********` (fully masked) |
| `2` | `AB1234` | `****34` |

Works on any field type including Whole Number columns (the number is converted to string for display).

---

## 🏷️ Publisher & Solution Details

| Field | Value |
|---|---|
| **Solution Name** | `FieldMaskingSolution` |
| **Solution Type** | **Unmanaged** (fully customizable) |
| **Version** | `1.0.0` |
| **Publisher Unique Name** | `ccwis` |
| **Customization Prefix** | `cw` |
| **Control Full Name** | `ccwis.FieldMasking` |
| **Control Type** | `standard` (field-level) |

> **Unmanaged vs Managed:**
> This solution ships as **unmanaged** by design. Unmanaged solutions let you customize and extend the control after import. If you need to distribute it to customers or lock it down, build with `dotnet build --configuration Release` after changing `SolutionPackageType` to `Managed` in the `.cdsproj` file.

---

## 🤝 Contributing

Pull requests are welcome! Please follow these steps:

1. Fork the repo
2. Create a feature branch: `git checkout -b feature/your-feature`
3. Make your changes inside `Control/FieldMasking/`
4. Run `npm run build` — all ESLint checks must pass (zero warnings)
5. Rebuild the solution: `dotnet build --configuration Release`
6. Open a PR with a clear description of what changed and why

### ESLint Rules Enforced

The project uses `@typescript-eslint` with the strict rule set. Key rules:
- No `any` types
- No inferrable type annotations
- All promises must `return` from `.then()` callbacks
- No unused variables or imports

---

## 📄 License

MIT License — see [LICENSE](LICENSE) for details.

---

## 🙏 Acknowledgements

- [Microsoft Power Apps Component Framework](https://docs.microsoft.com/en-us/power-apps/developer/component-framework/overview)
- [PCF Gallery](https://pcf.gallery) — community-driven PCF showcase
- [Power Platform CLI](https://aka.ms/PowerPlatformCLI)

---

<p align="center">
  Built with ❤️ using TypeScript · Power Platform CLI · Dataverse<br/>
  Publisher: <strong>ccwis</strong> · Prefix: <strong>cw</strong>
</p>
