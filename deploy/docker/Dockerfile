# ==============================================================================
# Name:             Dockerfile
# Author:           Rocky Cooper (id10tmau5)
# Version:          0.0.1
# Description:      The smallest possible Chromatarium image: an empty base
#                   ("scratch") holding only the static portable server
#                   (web app built in) and the default settings file. Runs
#                   as an unprivileged user. Settings live in /config, a
#                   volume, so they survive upgrades. The binaries are built
#                   beforehand (the release workflow does this for amd64 and
#                   arm64; deploy/docker/README.md shows how by hand), so the
#                   image builds in seconds on any platform without emulation.
# Requirements:     Docker with BuildKit; prebuilt static binaries in
#                   build/docker/linux-amd64/ and/or build/docker/linux-arm64/
# Associated Files: README.md, ../../.dockerignore, ../../apps/server/,
#                   ../../config/chromatarium.config.json,
#                   ../../.github/workflows/release.yml
# SPDX-License-Identifier: AGPL-3.0-or-later
# ==============================================================================

FROM scratch

# Set by BuildKit for each platform being built (amd64, arm64).
ARG TARGETARCH

LABEL org.opencontainers.image.title="Chromatarium" \
      org.opencontainers.image.description="Explore, convert and name colors: the portable Chromatarium app." \
      org.opencontainers.image.source="https://github.com/id10tmau5/chromatarium" \
      org.opencontainers.image.licenses="AGPL-3.0-or-later"

# The program: read and run only, owned by root so the app can't change it.
COPY --chmod=0555 build/docker/linux-${TARGETARCH}/chromatarium-server /chromatarium-server

# The settings folder, owned by the unprivileged user so Settings can save.
# A named volume starts as a copy of this; a host folder must be writable
# by user 65532 (see README.md).
COPY --chown=65532:65532 config/chromatarium.config.json config/chromatarium.schema.json /config/

# "nonroot" in distroless images; no account file is needed in scratch.
USER 65532:65532
VOLUME ["/config"]
EXPOSE 4747

# Listen on every interface inside the container (publish the port with
# -p 127.0.0.1:4747:4747 to keep it on this computer). A container's address
# is never this computer's, so saving must be allowed explicitly
# (--allow-remote-saves); publishing on 127.0.0.1 is what keeps it private.
# Extra options, such as --allow-host NAME or --read-only, can follow the
# image name.
ENTRYPOINT ["/chromatarium-server", "--host", "0.0.0.0", "--port", "4747", "--no-open", "--allow-remote-saves", "--config", "/config/chromatarium.config.json"]
