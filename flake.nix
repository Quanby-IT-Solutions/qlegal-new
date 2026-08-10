{
  description = "QLegal monorepo development environment";

  inputs = {
    nixpkgs.url = "github:NixOS/nixpkgs/nixos-unstable";
    flake-utils.url = "github:numtide/flake-utils";
  };

  outputs =
    {
      self,
      nixpkgs,
      flake-utils,
    }:
    flake-utils.lib.eachDefaultSystem (
      system:
      let
        pkgs = nixpkgs.legacyPackages.${system};

        # Node >= 22.20 required (package.json engines)
        nodejs = pkgs.nodejs_22;

        # corepack honors the `packageManager` field in package.json
        # (pnpm@10.27.0) exactly, fetching it into COREPACK_HOME on first use.
        # The shim keeps corepack's shims out of the read-only nix store.
        pnpm = pkgs.writeShellScriptBin "pnpm" ''
          export COREPACK_HOME="''${COREPACK_HOME:-$HOME/.cache/node/corepack}"
          export PATH="${nodejs}/bin:$PATH"
          exec "${pkgs.corepack}/bin/corepack" pnpm "$@"
        '';
      in
      {
        formatter = pkgs.nixfmt;

        devShells.default = pkgs.mkShell {
          packages = with pkgs; [
            nodejs
            corepack
            pnpm
            git
            curl
            jq
            yq
            docker-compose
            postgresql_16
            redis
            gcc
            gnumake
            pkg-config
            python3
          ];

          shellHook = ''
            export COREPACK_HOME="$HOME/.cache/node/corepack"
            ${pkgs.corepack}/bin/corepack prepare pnpm@10.27.0 --activate >/dev/null 2>&1 || true

            export PGDATA="$PWD/.local/pgdata"

            pg-start() {
              mkdir -p "$PGDATA"
              if [ ! -f "$PGDATA/PG_VERSION" ]; then
                initdb -D "$PGDATA" -U postgres --auth=trust >/dev/null
              fi
              pg_ctl -D "$PGDATA" -o "-p 5432 -k $PGDATA" -l "$PGDATA/postgres.log" start
            }

            pg-stop() {
              pg_ctl -D "$PGDATA" stop 2>/dev/null || true
            }

            pg-create() {
              createdb -h localhost -p 5432 -U postgres "$1" 2>/dev/null || true
            }

            echo ""
            echo "QLegal dev shell ready"
            echo "  node $(node --version)"
            echo "  pnpm $(pnpm --version)"
            echo "  postgres: pg-start && pg-create turbo-template && pg-create qlegal-enb-backup"
            echo "  redis:    redis-server --daemonize yes (or: docker compose --profile redis up -d)"
            echo ""
          '';
        };

        devShells.ai = pkgs.mkShell {
          packages = [ pkgs.python312 ];
          shellHook = ''
            cd apps/ai-service
            if [ ! -f .venv/bin/activate ]; then
              python3 -m venv .venv
            fi
            source .venv/bin/activate
            pip install -q -r requirements.txt
            cd - > /dev/null
          '';
        };

        devShells.mobile = pkgs.mkShell {
          packages = with pkgs; [
            flutter
            jdk
          ];
          shellHook = ''
            flutter config --no-analytics >/dev/null 2>&1 || true
            echo "Flutter $(flutter --version | head -n1)"
          '';
        };
      }
    );
}
