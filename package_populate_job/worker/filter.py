import logging
import re

logger = logging.getLogger(__name__)

PREFIX_BLOCKLIST = (
    # --- Nix language internals / build helpers ---
    # These are meta-derivations, not installable packages. Adding them to
    # buildEnv paths causes "cannot coerce a set to a string" nix eval errors.
    "lib.",

    # --- Desktop environments ---
    # All of these require a running display server (X11 or Wayland).
    # Useless and bloating in a headless container.
    "gnome.", "gnome-", "gnome2.", "gnome3.",
    "gnomeExtensions.",          # 816 GNOME shell extensions
    "kdePackages.", "kde-",      # KDE Frameworks + apps (Qt/Wayland)
    "plasma5Packages.", "plasma6Packages.", "plasma-",
    "lxqt.", "lxqt-",            # LXQt lightweight desktop
    "lxde.", "lxde-",            # LXDE (predecessor of LXQt)
    "xfce.", "xfce-",            # XFCE desktop
    "mate.", "mate-",            # MATE desktop (GNOME 2 fork)
    "cinnamon.", "cinnamon-",    # Cinnamon desktop (Linux Mint)
    "deepin.", "deepin-",        # Deepin desktop environment
    "pantheon.", "pantheon-",    # Pantheon/elementaryOS desktop
    "enlightenment.", "enlightenment-", # Enlightenment desktop
    "budgie.", "budgie-",        # Budgie desktop
    "lumina.", "lumina-",        # Lumina desktop
    "lomiri.", "lomiri-",        # Lomiri (Ubuntu Touch) desktop
    "expidus.", "expidus-",      # Expidus desktop
    "cosmic.", "cosmic-",        # COSMIC desktop (System76, Rust-based)
    "gnustep.", "gnustep-",      # GNUstep (OpenStep clone)

    # --- X11 / Wayland display subsystem packages ---
    # Low-level display plumbing — not needed in a container,
    # and pulling these in transitively causes image bloat.
    "xorg.",                     # X.Org server packages
    "xwayland",
    "waylandPkgs.",

    # --- Language ecosystem sub-package sets ---
    # These are individual library/module packages from language ecosystems,
    # not the runtimes themselves. The runtimes (python311, nodejs_22 etc.)
    # are top-level attrs and are NOT blocked by these prefixes.
    "python2.",                  # Python 2 is EOL
    "python2Packages.",
    "python3Packages.",          # Individual PyPI packages via nix
    "nodePackages.",             # npm packages via nix
    "nodePackages_latest.",
    "ocamlPackages.",
    "haskellPackages.",
    "perl5.",                    # Perl 5 module ecosystem
    "perl538Packages.",          # Versioned perl module sets
    "perl540Packages.",
    "rubyGems.",                 # Ruby gem packages via nix
    "luaPackages.",
    "lua51Packages.",
    "lua52Packages.",
    "lua53Packages.",
    "lua54Packages.",
    "rPackages.",                # R CRAN packages
    "phpPackages.",              # PHP composer packages
    "phpExtensions.",
    "beamPackages.",             # Erlang/Elixir BEAM ecosystem packages

    # --- Cross-compilation toolchains ---
    # These are build-time variants only useful for cross-compiling.
    # Not useful as workspace packages.
    "pkgsCross.",
    "pkgsStatic.",
    "pkgsBuildBuild.",
    "pkgsBuildHost.",
    "pkgsHostHost.",
    "pkgsHostTarget.",
    "pkgsTargetTarget.",
    "mingwW64.",
    "mingw32.",

    # --- Platform-specific packages ---
    "darwin.",                   # macOS-only packages
    "apple-",                    # Apple SDK packages

    # --- Visual/theming assets ---
    "fonts.",                    # Font packages (no binaries)
    "texlive.",                  # TeX/LaTeX distribution (use texlive.combined for full)
    "iconThemes.",
    "cursorThemes.",
    "soundThemes.",

    # --- Editor plugin ecosystems ---
    # Individual plugins — the editors themselves (neovim, vim, emacs) are fine.
    "vimPlugins.",
    "vimUtils.",
    "neovimPlugins.",
    "emacsPackages.",
    "emacsWithPackages",
    "melpaPackages.",
    "elpaPackages.",
    "jetbrains.",                # JetBrains IDEs (heavy GUI apps)
    "vscode-extensions.",        # VS Code extensions via nix
)

SUFFIX_BLOCKLIST = (
    # --- Documentation / header / debug split outputs ---
    # nixpkgs splits some packages into main + dev + doc + debug outputs.
    # The -dev output contains headers for compiling AGAINST the lib,
    # not a usable standalone package.
    "-dev", "-doc", "-man", "-info",
    "-static",                   # static library variant
    "-debug",                    # debug symbols
    "-examples",
    "-headers",
    "-locale",                   # locale data only
    "-tests",                    # test runner subpackage

    # --- Visual / desktop assets ---
    # These produce no useful binaries, only config/asset files.
    "-theme",
    "-themes",
    "-icons",
    "-icon",
    "-cursor",
    "-cursors",
    "-wallpaper",
    "-wallpapers",
    "-screensaver",
    "-sounds",
    "-backgrounds",

    # --- GUI / display wrappers ---
    # Some packages have a -gui suffix for their graphical variant
    # while the base package is CLI-only. We want the base.
    "-gui",
    "-gtk",                      # GTK wrapper variant of a CLI tool
    "-qt",                       # Qt wrapper variant
    "-desktop",                  # .desktop launcher variant

    # --- KDE/Plasma specific ---
    "-plasmoid",
    "-applet",

    # --- Build system artifacts ---
    "-unwrapped",                # Internal intermediate derivation
    "-data",                     # Data-only package (assets, configs)
    "-libs",                     # Shared libraries only, no executables
    "-common",                   # Shared common package (usually a split output)
    "-bin",                      # Sometimes used for binary-only splits
                                 # (CAUTION: some packages like writeScriptBin use -bin
                                 #  legitimately — covered by EXACT_BLOCKLIST instead)
    "Test",                      # Haskell test sub-packages
    "-udev",                     # udev rules package (kernel-level, not in containers)
    "-firmware",                 # Firmware blobs
    "-kernel-module",            # Kernel modules (irrelevant in containers)
    "-kmod",
)

CONTAINS_BLOCKLIST = (
    # --- Nix build system internals ---
    # Capital-P "Packages." catches sub-ecosystems like python3Packages.requests
    # that weren't caught by prefix (e.g. if attr is "extra.python3Packages.foo")
    "Packages.",                 # Sub-package ecosystem (capital P)
    "-test-",                    # Test packages with test in middle
    "Bootstrap",                 # Nix bootstrap toolchain internals

    # --- Build hook packages ---
    # These are nix build system hooks, not installable software
    "-hook",
    "SetupHook",
    "setup-hook",

    # --- Desktop / display components ---
    "gnome-shell",               # GNOME shell components (not extensions, the shell itself)
    "screensaver",               # Any screensaver (kscreensaver, xscreensaver etc.)
    "wallpaper",                 # Wallpaper management tools/assets
    "plasmoid",                  # KDE plasma widgets
    "-applet-",                  # Panel applets
    "kwin-",                     # KWin window manager components

    # --- Kernel / hardware level ---
    "firmware",                  # Firmware blobs (linux-firmware, sof-firmware etc.)
    "-kernel-",                  # Kernel variants/modules
    "udev-rules",                # udev hardware rules
)

EXACT_BLOCKLIST = {
    # --- Nix evaluation / build primitives ---
    # These are functions/derivations used WITHIN nix expressions.
    # They are not packages — adding them to buildEnv paths errors out.
    "stdenv",
    "stdenvNoCC",
    "stdenvAdapters",
    "buildEnv",
    "mkShell",
    "mkShellNoCC",

    # --- Fetcher derivations ---
    # Source fetchers — they download source code, not install binaries.
    "fetchurl",
    "fetchgit",
    "fetchgitPrivate",
    "fetchFromGitHub",
    "fetchFromGitLab",
    "fetchFromBitbucket",
    "fetchFromSourcehut",
    "fetchzip",
    "fetchpatch",
    "fetchsvn",
    "fetchhg",
    "fetchdarcs",
    "fetchcvs",
    "fetchFirefoxAddon",

    # --- Script / file generation helpers ---
    # These generate files at build time, they are not installable packages.
    "writeScriptBin",
    "writeShellScriptBin",
    "writeScript",
    "writeShellScript",
    "writeText",
    "writeTextFile",
    "writeTextDir",
    "writeClosure",
    "runCommand",
    "runCommandCC",
    "runCommandLocal",
    "runCommandNoCC",

    # --- Wrapper / linking helpers ---
    "symlinkJoin",
    "makeWrapper",
    "wrapProgram",
    "makeSetupHook",
    "makeBinaryWrapper",

    # --- nixpkgs internal sets exposed at top level ---
    "pkgs",
    "lib",
    "config",
    "overlays",

    # --- Platform/cross-compile evaluators ---
    "buildPackages",
    "targetPackages",
    "hostPackages",
}

# Keywords that identify non-headless / non-dev packages via their description.
# This is a secondary filter — attr_name filtering catches most cases.
# Only match on full lowercase description to avoid false positives.
DESCRIPTION_BLOCKLIST_KEYWORDS = (
    # GUI / display requirements
    "graphical user interface",
    "gtk application",
    "qt application",
    "x11 application",
    "wayland application",
    "desktop application",
    "desktop environment",
    "window manager",
    "display manager",
    "screen saver",
    "screensaver",

    # KDE/GNOME specific
    "gnome shell extension",
    "kde plasma widget",
    "plasma applet",
    "plasmoid",
    "kwin script",

    # Pure asset packages
    "icon theme",
    "cursor theme",
    "gtk theme",
    "qt theme",
    "color scheme for",
    "wallpaper collection",
    "sound theme",

    # Kernel / hardware
    "kernel module",
    "firmware for",
    "device driver",
    "udev rule",
)

# Valid nix attr_name characters for packages usable in flake expressions.
# Blocks anything that would cause a nix eval error if used as pkgs.<attr_name>
ATTR_NAME_VALID_RE = re.compile(r'^[a-zA-Z0-9][a-zA-Z0-9_\-\.]*$')

POPULAR_ATTR_NAMES = {
    "nodejs_22", "nodejs_20", "python312", "python311", "go", "rustup",
    "ruby_3_3", "jdk21", "jdk17", "php83", "dotnet-sdk_8", "elixir", "kotlin",
    "postgresql_16", "mysql80", "redis", "sqlite", "kubectl", "helm",
    "terraform", "awscli2", "docker", "git", "curl", "jq", "ripgrep",
    "fzf", "tmux", "neovim", "gh", "gcc", "clang", "cmake", "gnumake",
    "rustc", "cargo", "yarn", "pnpm", "poetry", "bun", "deno"
}

def description_blocklisted(description: str) -> bool:
    """
    Secondary filter: check description for keywords that indicate
    a package is a GUI app, desktop component, or pure asset.
    Only called when attr_name filtering passes, so this handles edge cases.
    """
    if not description:
        return False
    lowered = description.lower()
    return any(kw in lowered for kw in DESCRIPTION_BLOCKLIST_KEYWORDS)

def should_exclude(attr_name: str, description: str = "", pname: str = "") -> bool:
    """
    Return True if this package should be excluded from the dev catalogue.

    Checks (in order of cost, cheapest first):
    1. Desktop environments (whole-word and start/end matches)
    2. Exact blocklist — O(1) hash lookup
    3. Attr name structural validity — catches nix internals
    4. Prefix blocklist — desktop envs, sub-package ecosystems
    5. Suffix blocklist — split outputs, GUI wrappers, assets
    6. Substring blocklist — cross-cutting patterns
    7. Description keywords — secondary catch for edge cases
    """
    attr_lower = attr_name.lower()
    pname_lower = pname.lower()

    # Block any GNOME-related package (case-insensitive substring check is safe for GNOME)
    if "gnome" in attr_lower or "gnome" in pname_lower:
        return True

    # Block library components of other DEs (case-insensitive substring check)
    for lib_de in ("libkde", "libplasma", "libxfce", "libmate"):
        if lib_de in attr_lower or lib_de in pname_lower:
            return True

    # Block other desktop environments (checking whole-word boundaries or starts-with)
    de_list = ("kde", "plasma", "xfce", "mate", "cinnamon", "lxqt", "lxde", "budgie")
    for s in (attr_lower, pname_lower):
        if not s:
            continue
        if s.startswith(de_list):
            return True
        for target in de_list:
            idx = s.find(target)
            while idx != -1:
                before_ok = (idx == 0) or (not s[idx-1].isalnum())
                after_idx = idx + len(target)
                after_ok = (after_idx == len(s)) or (not s[after_idx].isalnum())
                if before_ok and after_ok:
                    return True
                idx = s.find(target, idx + 1)
        if "kdev-" in s:
            return True

    # 2. Exact match
    if attr_name in EXACT_BLOCKLIST:
        return True

    # 2. Structural validity
    # attr_name must start with a letter or digit and contain only
    # safe characters. Blocks things like "__functor", "<derivation>", etc.
    if not ATTR_NAME_VALID_RE.match(attr_name):
        return True

    # 3. Prefix check
    if attr_name.startswith(PREFIX_BLOCKLIST):
        return True

    # 4. Suffix check
    if attr_name.endswith(SUFFIX_BLOCKLIST):
        return True

    # 5. Substring check
    for sub in CONTAINS_BLOCKLIST:
        if sub in attr_name:
            return True

    # 6. Description keyword check (secondary, only when description provided)
    if description and description_blocklisted(description):
        return True

    return False

def parse_and_filter(raw_results: dict, category: str) -> list:
    """
    Parse raw JSON output from `nix search --json` and return cleaned,
    filtered package dicts ready for database upsert.

    Field validation enforces that only packages with complete metadata
    are stored — incomplete entries cause nix flake build failures when
    injected into dockerTools.buildLayeredImage paths.
    """
    filtered_packages = []
    skipped_counts = {
        "invalid_key": 0,
        "missing_pname": 0,
        "missing_version": 0,
        "attr_name_excluded": 0,
        "description_excluded": 0,
    }

    for key, val in raw_results.items():
        # --- Key structure validation ---
        # Expected: "legacyPackages.x86_64-linux.<attr_name>"
        # Skip keys that don't follow this pattern — they are
        # internal nix eval artifacts, not usable packages.
        parts = key.split('.')
        if len(parts) < 3:
            skipped_counts["invalid_key"] += 1
            continue
        if parts[0] != "legacyPackages":
            skipped_counts["invalid_key"] += 1
            continue

        # attr_name is everything after "legacyPackages.<system>."
        # e.g. "legacyPackages.x86_64-linux.python3Packages.requests"
        #   → attr_name = "python3Packages.requests"  (caught by prefix filter)
        # e.g. "legacyPackages.x86_64-linux.nodejs_22"
        #   → attr_name = "nodejs_22"
        attr_name = ".".join(parts[2:])

        if not isinstance(val, dict):
            skipped_counts["invalid_key"] += 1
            continue

        # --- Extract fields ---
        pname = val.get("pname", "").strip()
        version = val.get("version", "").strip()
        description = val.get("description", "").strip()

        # --- Field validation for dockerTools.buildLayeredImage ---
        # pname is required: packages without it are build helpers or
        # broken derivations that will error when added to buildEnv paths.
        if not pname:
            skipped_counts["missing_pname"] += 1
            continue

        # version is required: packages without a version string are
        # typically build system hooks or unfixed broken packages.
        # "unknown" is also treated as missing — nix derivations for real
        # installable packages always carry a version attribute.
        if not version or version == "unknown":
            skipped_counts["missing_version"] += 1
            continue

        # description defaults to "" not None — empty is acceptable,
        # just means the package has no description in nixpkgs metadata.
        if not description:
            description = ""

        # --- Filtering ---
        if should_exclude(attr_name, description, pname):
            skipped_counts["attr_name_excluded"] += 1
            continue

        is_pop = 1 if attr_name in POPULAR_ATTR_NAMES else 0

        filtered_packages.append({
            "attr_name": attr_name,
            "pname": pname,
            "version": version,
            "description": description,
            "category": category,
            "is_popular": is_pop,
        })

    logger.debug(
        "parse_and_filter complete",
        extra={
            "category": category,
            "raw_count": len(raw_results),
            "kept_count": len(filtered_packages),
            "skipped": skipped_counts,
        }
    )

    return filtered_packages
