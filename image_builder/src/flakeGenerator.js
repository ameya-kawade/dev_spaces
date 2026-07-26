/**
 * Nix Flake Generator for Dev Spaces
 * Builds OCI image using dockerTools.buildLayeredImage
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

  // Collect nix package references (always include bash and coreutils for standard container entry)
  const defaultPkgs = ['pkgs.bash', 'pkgs.coreutils', langPkg];
  
  const additionalPkgs = packages
    .map(p => p.trim())
    .filter(Boolean)
    .map(p => (p.startsWith('pkgs.') ? p : `pkgs.${p}`));

  // Deduplicate packages
  const allPkgs = Array.from(new Set([...defaultPkgs, ...additionalPkgs]));

  const contentsFormatted = allPkgs.map(p => `          ${p}`).join('\n');

  return `{
  description = "Dev Spaces OCI Image - ${imageName}";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
  };

  outputs = { self, nixpkgs }:
    let
      system = "x86_64-linux";
      pkgs = nixpkgs.legacyPackages.\${system};
    in
    {
      packages.\${system}.default = pkgs.dockerTools.buildLayeredImage {
        name = "${imageName}";
        tag = "latest";
        contents = [
${contentsFormatted}
        ];
        config = {
          Cmd = [ "${'${pkgs.bash}'}/bin/bash" ];
          Env = [
            "PATH=/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin"
          ];
        };
      };
    };
}
`;
}
