# 10: Toolchain notes

Confirmed working build setup, 2026-12-01.

```bash
# anchor-cli built from source at v1.0.1 (avm's prebuilt binary download
# kept failing; building from source worked):
avm install 1.0.1 --from-source && avm use 1.0.1

# Building for the SBF target needs platform-tools v1.52 (what Solana CLI
# 3.1.10 actually declares), not the v1.51 anchor-cli falls back to when it
# can't reach GitHub's release API. A mismatch shows up as cascading
# "feature `edition2024` is required" errors on crates like az/base64ct/
# wincode-derive, because v1.51 bundles cargo 1.84 (pre-edition2024) while
# the crates.io versions pm-AMM's committed Cargo.lock points at now need
# cargo 1.85+. v1.52 bundles cargo 1.89, which fixes all of it at once.
#
# If avm/cargo-build-sbf's own downloader times out on the ~450MB
# platform-tools tarball, download it directly and place it in the cache
# cargo-build-sbf expects:
#   https://github.com/anza-xyz/platform-tools/releases/download/v1.52/platform-tools-osx-x86_64.tar.bz2
#   -> extract into ~/.cache/solana/v1.52/platform-tools/
#
# Invoke the 3.1.10 release's own cargo-build-sbf directly (don't rely on
# `active_release`, which agave-install may have switched to match
# Anchor.toml's solana_version = "3.0.14"; that release only knows about
# the older v1.51 platform-tools):
PM_AMM_CARGO_BUILD_SBF=~/.local/share/solana/install/releases/3.1.10/solana-release/bin/cargo-build-sbf

cd ../pm-amm/anchor/programs/pm_amm && $PM_AMM_CARGO_BUILD_SBF
# -> copy target/deploy/pm_amm.so to verdict/fixtures/pm_amm.so

cd ../../../verdict/programs/verdict && $PM_AMM_CARGO_BUILD_SBF
# -> target/deploy/verdict.so

# Verdict's own Cargo.lock needed `fixed` pinned to 1.28.0 (matches pm-amm's
# working version; the default-resolved 1.31.0 needs rustc 1.93, newer than
# what even v1.52 bundles):
cargo update -p fixed --precise 1.28.0

solana program dump -u m metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s fixtures/mpl_token_metadata.so

cargo test -p verdict --test day1_integration -- --nocapture   # LiteSVM test, runs on the host

# After any change to sdk/src/*: rebuild the SDK, then regenerate and
# reinstall the tarball app/ uses (docs/09 D15 explains why it's a tarball,
# not `file:../sdk`):
cd sdk && npm run build && npm pack --pack-destination . && cd ../app && npm install ../sdk/verdict-sdk-0.0.1.tgz
```

See `docs/09-decisions-and-risks.md` for the decisions these constraints drove (D15, D16, D17).
