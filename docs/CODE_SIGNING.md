# Code signing

KAAL's release workflow (`.github/workflows/desktop.yml`) signs the Windows and
macOS builds when the secrets below exist in the GitHub repository
(**Settings → Secrets and variables → Actions → New repository secret**).
Without them the builds still succeed, unsigned, with a warning in the run.

| | Unsigned | Signed |
| --- | --- | --- |
| Windows | SmartScreen: "Windows protected your PC" → *More info → Run anyway* | Publisher name shown; SmartScreen warnings fade as the app builds reputation |
| macOS | Ad-hoc signed: "unidentified developer" → right-click → *Open*, or *System Settings → Privacy & Security → Open Anyway* | Opens normally (signed with Developer ID and notarized by Apple) |

What gets signed: the KAAL app, both AI engines (`kaal-llama-server`,
`kaal-llama-server-vulkan`) and the installers. On macOS the whole `.app` is
signed with the hardened runtime, notarized, and the ticket stapled. After
building, the workflow checks the signatures and fails if anything is unsigned.

Linux packages (`.deb`, `.AppImage`) aren't signed; that's normal for them.

---

## Windows

Since 2023, publicly trusted code-signing keys must live in hardware or a cloud
key vault, so a `.pfx` file in CI is no longer an option for new certificates.
Pick one of the two routes.

### Option A: Azure Artifact Signing (recommended)

Microsoft's managed signing service (formerly "Trusted Signing"), about
US$10/month. It signs from CI with no hardware.

1. In the Azure portal, create an **Artifact Signing account**. Note its
   region's endpoint, e.g. `https://eus.codesigning.azure.net` for East US.
2. Complete **identity validation** (Public Trust). Check Microsoft's current
   eligibility rules for organizations and individuals in your country.
3. Create a **certificate profile** (Public Trust) using that identity.
4. Create an **App registration** in Microsoft Entra ID, add a **client
   secret**, and on the signing account grant it the role
   *Artifact Signing Certificate Profile Signer*.
5. Add these secrets:

| Secret | Value |
| --- | --- |
| `AZURE_TENANT_ID` | Directory (tenant) ID of the app registration |
| `AZURE_CLIENT_ID` | Application (client) ID |
| `AZURE_CLIENT_SECRET` | The client secret's value |
| `AZURE_ARTIFACT_SIGNING_ENDPOINT` | e.g. `https://eus.codesigning.azure.net` |
| `AZURE_ARTIFACT_SIGNING_ACCOUNT` | Signing account name |
| `AZURE_ARTIFACT_SIGNING_CERTIFICATE_PROFILE` | Certificate profile name |

CI installs [`artifact-signing-cli`](https://crates.io/crates/artifact-signing-cli)
and uses it for every file.

### Option B: another certificate provider

If you have a certificate from a CA with a cloud signing service (DigiCert
KeyLocker, SSL.com eSigner, Azure Key Vault via AzureSignTool, …), set:

| Secret | Value |
| --- | --- |
| `WINDOWS_SIGN_COMMAND` | The provider's command, with `%1` where the file path goes, e.g. `smctl sign --keypair-alias=MY_KEY --input %1` |

The tool must be installed on the runner and any credentials it reads from
environment variables must be added to the *Sign AI engines (Windows)* and
`tauri-action` steps' `env:` in the workflow.

---

## macOS

Needs a paid [Apple Developer Program](https://developer.apple.com/programs/)
membership (US$99/year).

1. **Certificate.** Create a *Developer ID Application* certificate (Xcode →
   Settings → Accounts → Manage Certificates → + , or on developer.apple.com),
   then in Keychain Access export it with its private key as a `.p12` with a
   password.
2. **Identity name:**
   ```bash
   security find-identity -v -p codesigning
   ```
   It looks like `Developer ID Application: Your Name (TEAMID)`.
3. **Notarization key.** In App Store Connect → Users and Access → Integrations
   → App Store Connect API, generate a key with the *Developer* role. Note the
   Issuer ID and Key ID and download the `.p8` file (you can only download it once).
4. Add these secrets:

| Secret | Value |
| --- | --- |
| `APPLE_CERTIFICATE` | The `.p12`, base64: `base64 -i cert.p12 \| pbcopy` |
| `APPLE_CERTIFICATE_PASSWORD` | The `.p12` export password |
| `APPLE_SIGNING_IDENTITY` | From step 2 |
| `APPLE_API_ISSUER` | Issuer ID |
| `APPLE_API_KEY` | Key ID |
| `APPLE_API_PRIVATE_KEY` | Contents of the `.p8` file (or the file base64-encoded) |

Instead of the API key you can notarize with an Apple ID: set `APPLE_ID`,
`APPLE_PASSWORD` (an [app-specific password](https://support.apple.com/102654))
and `APPLE_TEAM_ID`.

---

## Checking a release

- **Windows:** right-click the installer → Properties → *Digital Signatures*,
  or in PowerShell: `Get-AuthenticodeSignature .\KAAL_0.1.0_x64-setup.exe`.
- **macOS:** `spctl --assess --type execute --verbose=4 /Applications/KAAL.app`
  should say `accepted` and `source=Notarized Developer ID`.

Locally, `node scripts/configure-signing.mjs` reads the same variables, so you
can sign a build on your own machine by setting them before `npm run desktop:build`.
