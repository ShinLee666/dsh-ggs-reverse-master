# Reverse Master

"Reverse practice" is a global page in the DSH sidebar: the AI writes and compiles a real program for every problem, you break it and submit, and the AI audits the work before paying experience according to difficulty and hints. Levels run from Lv.1 to Lv.999, and each level costs a fixed ratio more than the last.

The page carries its own Chinese/English switch (`EN / 中文` in the header). Chinese is the default and the choice is remembered locally.

## Features

### Directions

Six directions; every problem belongs to one of them:

| Direction | id | Environment rule |
| --- | --- | --- |
| CTF reversing | `ctf` | Program lands in the problem folder; analyse with IDA / Ghidra / x64dbg / radare2 |
| Software cracking | `crack` | Same, and patches or keygen source are accepted |
| Malware analysis | `malware` | Samples compile only into the configured **malware trust folder**; static / sandbox analysis only, never run on the host |
| Binary exploitation | `pwn` | Runs and gets debugged inside the VMware `pwn-vm` guest (path and account live on the Toolchain tab) |
| APK reversing | `apk_reverse` | jadx / apktool / Frida, optionally with the configured emulator and adb |
| APK cracking | `apk_crack` | Decompile, bypass checks, repackage and sign, verify in the emulator |

### Authoring

- **Every direction is rated independently**: the six directions keep their own star level and promotion progress. The AI sets each problem's tier from its own direction's stars — a 4★ CTF record never lifts pwn — and the default curve needs about 2 qualifying solves per star and 2 failures per lost star, so it stays smooth instead of jumping tiers.
- **You can choose**: the Overview card's "What to hand out next" lets you pick a direction and 1–5★ (or "Suggested"); the AI records that choice for one problem and the automatic curve resumes afterwards (tool side: `get_profile category=… difficulty=…`, `clearPreference=true` to go back).
- **One program can carry several problems**: the AI registers a program with `create_program` (the path is verified to exist), then registers 1–N problems against it with `create_problem`; omitting `difficulty` uses that direction's current stars.
- A program is not limited to a tiny check: it can be a full tool, with problems drawn from algorithm recovery, protocols, patch points, IOCs, flags, and so on.
- 40+ languages: C, C++, assembly, Rust, Go, Zig, Python, JavaScript, TypeScript, Java, Kotlin, Scala, C#, F#, VB.NET, Object Pascal, D, Swift, Dart, Ruby, PHP, Perl, Lua, Haskell, OCaml, Elixir, Erlang, Clojure, Nim, Crystal, Fortran, COBOL, Ada, R, Julia, MATLAB, Prolog, Tcl, PowerShell, Bash, Batch, WebAssembly, Solidity, Groovy. Build/run recipes and reversing notes are stored with each problem's language.

### Experience and levels

- Five difficulty tiers worth **10 / 25 / 50 / 90 / 150** experience (the 10 of a 1★ problem is the base; higher tiers scale by 2.5 / 5 / 9 / 15).
- **The curve is per direction**: each direction starts at the default tier; about 2 qualifying solves at that tier earn one star (90+ counts 1, 80–89 counts 0.82, 70–79 counts 0.6, 60–69 counts 0.35; each hint discounts a solve by 0.12, to a 0.5 floor), and about 2 failures at the current tier cost one. Both counts are configurable on the Toolchain tab. Solving above the current rating catches the rating up to the proven tier.
- Payout = full reward × score ratio × hint factor. **Each hint multiplies the factor by 0.78**, down to a floor of 0.15; hint counts are stored on the problem and in the solve record.
- Levels span **Lv.1–Lv.999**: level L costs `100 × 1.22^(L-1)` experience, and both base and ratio are configurable. Lv.999 is the cap; lifetime experience still accumulates there. Titles follow cultivation realms, with each later realm spanning more levels: Qi Refining (Lv.1–9), Foundation Establishment (Lv.10–29), Golden Core (Lv.30–65), Nascent Soul (Lv.66–120), Spirit Transformation (Lv.121–200), Void Refinement (Lv.201–310), Body Integration (Lv.311–460), Mahayana (Lv.461–680), Tribulation Transcendence (Lv.681–999).
- Re-submitting the same problem only tops up the difference, so the score cannot be farmed.

### Profile and solve record

The profile card shows nickname, level, title, progress inside the level, experience to the next level (replaced by a maximum-level notice at the cap), solved/open counts, average score and total hints. The solve record stores each problem's **title, brief, direction, difficulty, full reward, paid experience, hint count, score and submission time**, and the Overview tab also shows every direction's current stars and promotion progress. The AI picks each problem's tier from its own direction's rating, so a strong direction never inflates the others.

The Toolchain form configures the malware trust folder, problem and source folders, VMware folder and `.vmx`, both VM accounts (pwn-vm and Kali), gdb, the Android emulator, adb, apktool, jadx, Frida, IDA, Ghidra, x64dbg, radare2, binwalk, Python, and one toolchain path per language (`tc_<language id>`).

"Check environment" really probes: whether configured paths exist, whether an unconfigured tool is on `PATH`, and which language keys are missing along with the expected command. The AI asks the user for install paths and saves them into the configuration.

**Toolchains the host lacks live in the guest**: assembly (NASM) compiles and runs inside Kali (`launch app=kali`) and the page labels it "In guest VM (Kali)" instead of "not installed"; binary exploitation happens inside pwn-vm (`launch app=vmware`).

One-click launch of VMware (through `vmrun`, falling back to the VMware UI), Kali, the Android emulator, or `adb devices`; the problem folder can also be opened directly.

## Usage

1. On first open enter a nickname to create the profile, or choose "Let the AI create it".
2. Choose "New problem" or tell the AI "give me a reversing problem": it picks a direction and that direction's current tier, writes and compiles the program, registers the problem, then hands you the objective and submission format. You can also pick the direction and star level yourself on the Overview card.
3. Ask for a hint when stuck (it discounts the reward); submit when done and the AI audits for real before paying experience.
4. Fill the missing toolchains on the Toolchain tab so the AI can author problems in those languages.

## Data and implementation

- The Host persists the profile, experience ledger, programs, problems, hints, submissions, the one-shot authoring target (direction/tier) and the configuration in `$DSH_HOME/reverse-master/state.json` (override with `dataRoot`); writes are atomic and corrupt files are backed up. Direction ratings are derived from the solve record on every read and are not stored separately. Generated programs default to `samples/` under the data folder and sources to `workspace/`.
- The page reads the same state over the DSH 0.3 Connection RPC channel `/reverse-master` and never keeps its own copy.
- Experience is computed only on the Host: the AI registers programs and problems, records hints and submits grades through the `reverse_master` tool; experience or level-ups claimed in prose never take effect.
- Authoring, hints and grading are all enforced by the tool: a program path must exist, malware samples must sit inside the trust folder, and a grade must carry verification notes.

## Limits

- Authoring and grading depend on the current session's AI; with no available session the page copies the prompt to the clipboard instead.
- The machine needs its own compilers and reversing tools; the plugin only probes paths and launches local programs, it never installs anything.
- Exploitation problems run inside the VM; the plugin only starts the VM and surfaces the account, it does not deploy the target inside the guest.
- Visuals are rendered by the page inside a real DSH; screenshot-level verification is limited to the project's own captures.
