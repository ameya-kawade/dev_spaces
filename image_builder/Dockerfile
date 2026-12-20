# syntax=docker/dockerfile:1
FROM nixos/nix:2.32.8

# Configure Nix, install required tools, and clean store/channel caches to keep image compact
RUN mkdir -p /etc/nix && \
    echo "experimental-features = nix-command flakes" >> /etc/nix/nix.conf && \
    echo "filter-syscalls = false" >> /etc/nix/nix.conf && \
    nix-channel --add https://nixos.org/channels/nixos-unstable nixpkgs && \
    nix-channel --update && \
    (nix-env -e git-minimal bash-interactive || true) && \
    nix-env -iA nixpkgs.nodejs_22 nixpkgs.gitMinimal nixpkgs.bash nixpkgs.cacert nixpkgs.skopeo && \
    nix-channel --remove nixpkgs && \
    nix-collect-garbage -d && \
    nix-store --optimise && \
    rm -rf /root/.cache/nix /root/.nix-defexpr/channels/*

# 1. Point Nix and cURL to the installed CA certificates bundle
ENV NIX_SSL_CERT_FILE="/root/.nix-profile/etc/ssl/certs/ca-bundle.crt"
ENV SSL_CERT_FILE="/root/.nix-profile/etc/ssl/certs/ca-bundle.crt"

ENV PATH="/root/.nix-profile/bin:${PATH}"

# Write default containers policy for skopeo
RUN mkdir -p /etc/containers && \
    echo '{"default": [{"type": "insecureAcceptAnything"}]}' > /etc/containers/policy.json

WORKDIR /app

COPY package*.json ./

RUN --mount=type=cache,target=/root/.npm \
    npm install --cache /root/.npm

COPY . .

RUN mkdir -p /app/tmp

EXPOSE 3000

ENV PORT=3000
ENV NODE_ENV=production

CMD ["npm", "start"]