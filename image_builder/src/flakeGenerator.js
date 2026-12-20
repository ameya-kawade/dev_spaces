/**
 * Nix Flake Generator for Dev Spaces
 * Builds OCI image using dockerTools.buildLayeredImage with gitpod/openvscode-server as base image
 */

function resolveLanguagePackage(language, languageVersion) {
  const lang = String(language).toLowerCase().trim();
  const ver = languageVersion ? String(languageVersion).trim() : '';

  if (lang === 'nodejs' || lang === 'node') {
    if (ver === '22') return 'pkgs.nodejs_22';
    if (ver === '20') return 'pkgs.nodejs_20';
    if (ver === '18') return 'pkgs.nodejs_18';
    return 'pkgs.nodejs';
  }

  if (lang === 'python') {
    if (ver === '3.11' || ver === '11') return 'pkgs.python311';
    if (ver === '3.12' || ver === '12') return 'pkgs.python312';
    if (ver === '3.10' || ver === '10') return 'pkgs.python310';
    return 'pkgs.python3';
  }

  if (lang === 'golang' || lang === 'go') {
    return 'pkgs.go';
  }

  if (lang === 'rust') {
    return 'pkgs.rustc';
  }

  // Fallback to nixpkgs attribute matching language name directly if not special-cased
  return `pkgs.${lang}`;
}

export function generateFlake(jobData) {
  const { imageName, language, languageVersion, packages = [] } = jobData;

  const langPkg = resolveLanguagePackage(language, languageVersion);

  // Collect nix package references
  const defaultPkgs = ['pkgs.bashInteractive', 'pkgs.coreutils', 'pkgs.curl', 'pkgs.git', 'pkgs.procps'];
  if (langPkg && langPkg !== 'pkgs.python3') {
    defaultPkgs.push(langPkg);
  }

  const additionalPkgs = packages
    .map(p => typeof p === 'string' ? p.trim() : (p.name || p.packageName || p.id || ''))
    .filter(Boolean)
    .map(p => (p.startsWith('pkgs.') ? p : `pkgs.${p}`));

  // Deduplicate packages
  const allPkgs = Array.from(new Set([...defaultPkgs, ...additionalPkgs]));
  const contentsFormatted = allPkgs.map(p => `        ${p}`).join('\n');

  return `{
  description = "Dev Spaces OCI Image - ${imageName}";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      system = "x86_64-linux";
      pkgs = import nixpkgs { inherit system; };

      baseImage = pkgs.dockerTools.pullImage {
        imageName    = "gitpod/openvscode-server";
        imageDigest  = "sha256:5e7b8750749f282940a799ed59ccd02fac698ef6744f9113ac01c0ef8e76485e";
        sha256       = "sha256-pDdPceqcO32dYdjxUPbLbJpCZaOFgCy2r/EPTh0Tmxs=";
        finalImageTag = "latest";
        os   = "linux";
        arch = "amd64";
      };

      pythonEnv = pkgs.python3.withPackages (ps: with ps; [
        pip
        setuptools
        wheel
        virtualenv
        ipython
      ]);

      nixPackages = with pkgs; [
        pythonEnv
${contentsFormatted}
      ];

      nixBinPath = pkgs.lib.makeBinPath nixPackages;
      ovscRoot = "/home/.openvscode-server";

    in {
      packages.\${system}.default =
        pkgs.dockerTools.buildLayeredImage {
          name      = "${imageName}";
          tag       = "latest";
          maxLayers = 125;

          fromImage = baseImage;

          contents = nixPackages;

          config = {
            Entrypoint = [ "\${ovscRoot}/bin/openvscode-server" ];

            Cmd = [
              "--host"    "0.0.0.0"
              "--port"    "3000"
              "--without-connection-token"
              "--extensions-dir" "/home/workspace/.openvscode-server/extensions"
              "--user-data-dir"  "/home/workspace/.openvscode-server/data"
            ];

            ExposedPorts = {
              "3000/tcp" = {};
            };

            WorkingDir = "/home/workspace";

            Env = [
              "OPENVSCODE_SERVER_ROOT=\${ovscRoot}"
              "HOME=/home/workspace"
              "SHELL=\${pkgs.bashInteractive}/bin/bash"
              "PATH=\${nixBinPath}:\${ovscRoot}/bin:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
              "PYTHONPATH=\${pythonEnv}/\${pythonEnv.sitePackages}"
              "PYTHONDONTWRITEBYTECODE=1"
              "PYTHONUNBUFFERED=1"
              "NIX_SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt"
              "SSL_CERT_FILE=/etc/ssl/certs/ca-certificates.crt"
              "CURL_CA_BUNDLE=/etc/ssl/certs/ca-certificates.crt"
              "GIT_SSL_CAPATH=/etc/ssl/certs/"
              "LANG=C.UTF-8"
              "LC_ALL=C.UTF-8"
            ];
          };
        };

      apps.\${system}.default = {
        type = "app";
        program = toString (pkgs.writeShellScript "load-image" ''
          set -euo pipefail
          IMAGE=\$(\${pkgs.nix}/bin/nix build .#default --print-out-paths --no-link)
          echo "Loading \$IMAGE into Docker..."
          \${\${pkgs.docker}/bin/docker} load < "\$IMAGE"
        '');
      };
    };
}
`;
}

